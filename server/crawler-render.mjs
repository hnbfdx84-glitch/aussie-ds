#!/usr/bin/env node
/**
 * 公开页服务器。
 *
 * 商品、分类、条款在请求时按公开接口生成 HTML，并写入规范地址对应的文件。
 * 同一份 HTML 同时给访客和谷歌：200、商品自己的 title / h1、canonical、index,follow、JSON-LD。
 * /product/{sku} 和 /product/{slug} 301 到规范的 id-slug 地址，避免重复收录。
 * 确认不存在的资源才 301 到对应语言首页。无效帮助文章编号同样 301。接口故障时保留已有静态文件，不把首页套到商品地址上。
 * /sitemap.xml 按当前商品目录现生成，新 SKU 不需要重新构建就能被发现。
 *
 * 环境变量：
 *   PORT            默认 4173
 *   SEO_DIST        默认 dist
 *   SEO_API_BASE    公开接口，默认 https://www.ausdropship.com.au/ds
 */
import fs from 'node:fs'
import http from 'node:http'
import https from 'node:https'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {
  apiGet,
  fetchAllProducts,
  fetchCategoryTree,
  fetchPolicies,
  fetchProductDetail,
  fetchSeoMode,
  resolveApiBase,
} from '../scripts/seo-api.mjs'

const dist = path.resolve(process.env.SEO_DIST || 'dist')
const apiBase = resolveApiBase()
const port = Number(process.env.PORT) || 4173
const CACHE_MS = 10 * 60 * 1000
const seoFile = path.join(dist, 'server', 'seo-document.js')
const spaFile = path.join(dist, 'spa.html')
if (!fs.existsSync(seoFile) || !fs.existsSync(spaFile)) {
  console.error('[seo] 缺少 dist/spa.html 或 dist/server/seo-document.js，请先执行 npm run build')
  process.exit(1)
}

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.map': 'application/json; charset=utf-8',
}

const GENERATED_KINDS = new Set(['product', 'category', 'legal'])
const SITEMAP_PATHS = ['/', '/products', '/pricing', '/help', '/about']
const INDEXABLE_HEADERS = {
  'content-type': 'text/html; charset=utf-8',
  'cache-control': 'public, max-age=600',
  'x-robots-tag': 'index, follow',
  'x-seo-render': 'dynamic',
}

const seoModuleUrl = pathToFileURL(seoFile).href
const seo = await import(seoModuleUrl)
const template = fs.readFileSync(spaFile, 'utf8')

const memory = new Map()

function remember(key, value, ttl = CACHE_MS) {
  memory.set(key, {value, expires: Date.now() + ttl})
  return value
}

function recall(key) {
  const hit = memory.get(key)
  if (!hit || hit.expires <= Date.now()) return undefined
  return hit.value
}

async function rememberAsync(key, loader) {
  const hit = recall(key)
  if (hit !== undefined) return hit
  const value = await loader()
  return remember(key, value)
}

function insideDist(urlPath) {
  let decoded = urlPath.split('?')[0]
  try {
    decoded = decodeURIComponent(decoded)
  } catch {
    return null
  }
  const parts = decoded.split('/').filter(Boolean)
  if (parts.some((part) => part === '..' || part === '.')) return null
  const full = path.resolve(dist, ...parts)
  const relative = path.relative(dist, full)
  if (relative.startsWith('..') || path.isAbsolute(relative)) return null
  return full
}

function requestPathname(pathname) {
  let value = String(pathname || '/').split('?')[0]
  try {
    value = decodeURIComponent(value)
  } catch {
    return null
  }
  value = value.replace(/\/{2,}/g, '/')
  if (value.length > 1) value = value.replace(/\/+$/, '')
  return value || '/'
}

function canonicalFile(urlPath) {
  const parts = String(urlPath || '/').split('/').filter(Boolean)
  if (parts.some((part) => part === '.' || part === '..' || /[\\?#]/.test(part))) return null
  const file = parts.length ? path.resolve(dist, ...parts, 'index.html') : path.resolve(dist, 'index.html')
  const relative = path.relative(dist, file)
  if (relative.startsWith('..') || path.isAbsolute(relative)) return null
  return file
}

function persistHtml(urlPath, html) {
  const file = canonicalFile(urlPath)
  if (!file) return
  fs.mkdirSync(path.dirname(file), {recursive: true})
  const tmp = `${file}.${process.pid}.tmp`
  fs.writeFileSync(tmp, html)
  fs.renameSync(tmp, file)
}

function publishedProductHtml(html) {
  const title = html.match(/<title>([^<]*)<\/title>/i)?.[1] || ''
  const heading = html.match(/<h1>([^<]*)<\/h1>/i)?.[1] || ''
  return !/10,000\+ Products/i.test(title) && !/Start Your Dropshipping Business|立即开启您的分销事业/.test(heading)
}

function send(res, status, body, headers = {}) {
  res.writeHead(status, {'cache-control': 'no-cache', ...headers})
  res.end(body)
}

function sendFile(res, file) {
  const isHtml = file.endsWith('.html')
  const type = TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream'
  res.writeHead(200, {
    'content-type': type,
    'cache-control': isHtml ? 'public, max-age=600' : 'public, max-age=86400',
  })
  fs.createReadStream(file).pipe(res)
}

function proxyApi(req, res) {
  const target = new URL(req.url, new URL(apiBase).origin)
  const lib = target.protocol === 'https:' ? https : http
  const headers = {...req.headers, host: target.host}
  const proxyReq = lib.request(target, {method: req.method, headers}, (proxyRes) => {
    res.writeHead(proxyRes.statusCode || 502, proxyRes.headers)
    proxyRes.pipe(res)
  })
  proxyReq.on('error', () => {
    if (!res.headersSent) send(res, 502, 'Bad gateway', {'content-type': 'text/plain; charset=utf-8'})
    else res.end()
  })
  req.pipe(proxyReq)
}

function escapeXml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

async function loadProduct(sku) {
  try {
    return await rememberAsync(`product:${sku}`, () => fetchProductDetail(apiBase, sku))
  } catch (error) {
    const message = String(error?.message || '')
    if (/code=1001|code=404|skuDetail|不存在|not found/i.test(message)) return null
    throw error
  }
}

async function categoryName(slug) {
  const tree = await rememberAsync('category-tree', () => fetchCategoryTree(apiBase))
  return seo.flattenSeoCategories(tree).find((item) => item.slug === slug)?.name || ''
}

async function policyTitle(slug) {
  const policies = await rememberAsync('policies', () => fetchPolicies(apiBase))
  const found = policies.find((item) => seo.policyPublicPath(item).endsWith(`/${slug}`))
  return String(found?.title || '').trim()
}

function detailRecord(data) {
  if (!data || typeof data !== 'object') return {}
  if (data.skuInfo && typeof data.skuInfo === 'object') return {...data, ...data.skuInfo}
  return data
}

function renderPage(seoPage) {
  return {html: seo.renderSeoHtml(template, seoPage), path: seoPage.path}
}

async function renderDynamic(route) {
  if (route.kind === 'home' || route.kind === 'catalog' || route.kind === 'about' || route.kind === 'pricing' || route.kind === 'help') {
    return renderPage(seo.staticSeoPage(route.kind, route.zh))
  }
  if (route.kind === 'category') {
    const name = await categoryName(route.slug)
    if (!name) return {status: 404}
    return renderPage(seo.categorySeoPage(name, route.slug, route.zh))
  }
  if (route.kind === 'legal') {
    const title = await policyTitle(route.slug)
    if (!title) return {status: 404}
    return renderPage(seo.legalSeoPage(title, `/legal/policy/${route.slug}`, route.zh))
  }
  if (route.kind === 'product') {
    const data = await resolveProduct(route)
    if (!data) return {status: 404}
    const record = detailRecord(data)
    const name = seo.publicProductName(record)
    if (!name) return {status: 404}
    const mode = await rememberAsync('product-mode', () => fetchSeoMode(apiBase))
    const productPath = seo.buildPrerenderProductPath(record, mode)
    return renderPage(
      seo.productSeoPage({
        name,
        path: productPath || `/product/${route.key}`,
        zh: route.zh,
        sku: String(record.sku || route.sku || route.key),
        image: seo.publicProductImages(record),
        brand: typeof record.brand === 'string' ? record.brand : undefined,
        price: seo.publicProductPrice(record),
        stock: record.stock ?? record.stockQuantity ?? record.totalStock,
        stockMark: typeof record.stockMark === 'string' ? record.stockMark : undefined,
      }),
    )
  }
  return null
}

/** 详情接口按 SKU 查询。只带 slug、或 slug 与预渲染文件不一致时，再从商品列表对回 SKU。 */
async function resolveProduct(route) {
  const directKey = route.key.includes('--') ? route.sku : route.key
  if (directKey) {
    const direct = await loadProduct(directKey)
    if (direct) return direct
  }
  const catalog = await rememberAsync('catalog', () => fetchAllProducts(apiBase, 100000))
  const match = seo.matchCatalogProduct(Array.isArray(catalog) ? catalog : [], route.key)
  if (!match) return null
  const sku = String(match.sku || match.id || match.mid || '').trim()
  if (!sku) return match
  return (await loadProduct(sku)) || match
}

async function renderSitemap() {
  const [mode, products, tree, policies] = await Promise.all([
    rememberAsync('product-mode', () => fetchSeoMode(apiBase)),
    rememberAsync('catalog', () => fetchAllProducts(apiBase, 100000)),
    rememberAsync('category-tree', () => fetchCategoryTree(apiBase)),
    rememberAsync('policies', () => fetchPolicies(apiBase)),
  ])
  const paths = new Set(SITEMAP_PATHS)
  for (const category of seo.flattenSeoCategories(tree)) paths.add(category.path)
  for (const policy of Array.isArray(policies) ? policies : []) {
    const policyPath = seo.policyPublicPath(policy)
    if (policyPath) paths.add(policyPath)
  }
  for (const item of Array.isArray(products) ? products : []) {
    const record = detailRecord(item)
    const name = seo.publicProductName(record)
    const sku = String(record.sku || record.id || record.mid || '').trim()
    if (!name || !sku) continue
    const productPath = seo.buildPrerenderProductPath(record, mode)
    if (productPath.startsWith('/product/')) paths.add(productPath)
  }
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ]
  for (const urlPath of paths) {
    lines.push(`  <url><loc>${escapeXml(seo.absoluteUrl(urlPath))}</loc></url>`)
    const zhPath = seo.withLocale(urlPath, true)
    if (zhPath !== urlPath) lines.push(`  <url><loc>${escapeXml(seo.absoluteUrl(zhPath))}</loc></url>`)
  }
  lines.push('</urlset>', '')
  return lines.join('\n')
}

function redirectDefault(res, pathname) {
  send(res, 301, '', {location: seo.fallbackPublicPath(pathname)})
}

function isAdminPreview(search) {
  return new URLSearchParams(search || '').get('adminPreview') === '1'
}

/** 只保留后台预览参数。普通请求和谷歌爬虫的跳转地址不变。 */
function withAdminPreview(location, search) {
  if (!isAdminPreview(search)) return location
  const url = new URL(location, 'http://127.0.0.1')
  url.searchParams.set('adminPreview', '1')
  return `${url.pathname}${url.search}`
}

function helpArticleKey(pathname) {
  const current = requestPathname(pathname)
  if (!current) return null
  const match = current.match(/^(?:\/zh)?\/help\/article\/([^/]+)$/)
  if (!match) return null
  return {id: match[1]}
}

/** 帮助文章不存在时接口用 code=500 且文案为 does not exist，不能按普通 5xx 处理。 */
async function lookupHelpArticle(id) {
  if (!/^[1-9]\d*$/.test(id)) return {missing: true}
  const cacheKey = `help-article:${id}`
  const cached = recall(cacheKey)
  if (cached) return cached
  try {
    const data = await apiGet(apiBase, `/mallapi/help/article/${id}`)
    const title = String(data?.title || '').trim()
    const found = title ? {article: data} : {missing: true}
    return remember(cacheKey, found)
  } catch (error) {
    const message = String(error?.message || '')
    if (/does not exist|不存在|not found|code=404|code=1001/i.test(message)) {
      return remember(cacheKey, {missing: true})
    }
    throw error
  }
}

async function serveGenerated(res, pathname, route, search = '') {
  const cacheKey = `doc:${route.zh ? 'zh' : 'en'}:${route.kind}:${route.key || route.slug || route.kind}`
  let doc = recall(cacheKey)
  const fresh = !doc
  if (!doc) {
    doc = await renderDynamic(route)
    if (doc?.html && (route.kind !== 'product' || publishedProductHtml(doc.html))) remember(cacheKey, doc)
  }
  if (doc?.status === 404) {
    if (route.kind === 'product' && isAdminPreview(search) && fs.existsSync(spaFile)) {
      send(res, 200, fs.readFileSync(spaFile, 'utf8'), {
        'content-type': 'text/html; charset=utf-8',
        'x-robots-tag': 'noindex, nofollow',
      })
      return
    }
    redirectDefault(res, pathname)
    return
  }
  if (!doc?.html) {
    send(res, 503, 'Temporarily unavailable', {'content-type': 'text/plain; charset=utf-8'})
    return
  }
  if (route.kind === 'product' && !publishedProductHtml(doc.html)) {
    send(res, 503, 'Product document unavailable', {'content-type': 'text/plain; charset=utf-8'})
    return
  }
  if (fresh) persistHtml(doc.path, doc.html)
  const current = requestPathname(pathname)
  if (current && current !== doc.path) {
    send(res, 301, '', {location: withAdminPreview(doc.path, search), 'cache-control': 'public, max-age=86400'})
    return
  }
  const headers = isAdminPreview(search)
    ? {...INDEXABLE_HEADERS, 'x-robots-tag': 'noindex, nofollow'}
    : INDEXABLE_HEADERS
  send(res, 200, doc.html, headers)
}

function staticFallback(pathname) {
  const current = requestPathname(pathname)
  if (!current) return ''
  const file = canonicalFile(current)
  if (file && fs.existsSync(file)) return file
  return ''
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', 'http://127.0.0.1')
    if (url.pathname === '/ds' || url.pathname.startsWith('/ds/')) {
      proxyApi(req, res)
      return
    }
    if (url.pathname === '/sitemap.xml') {
      const xml = await rememberAsync('sitemap', renderSitemap)
      send(res, 200, xml, {
        'content-type': 'application/xml; charset=utf-8',
        'cache-control': 'public, max-age=600',
      })
      return
    }

    const route = seo.parsePublicRoute(url.pathname)
    if (GENERATED_KINDS.has(route.kind)) {
      try {
        await serveGenerated(res, url.pathname, route, url.search)
      } catch (error) {
        console.error(`[seo] ${error.message}`)
        const fallback = staticFallback(url.pathname)
        if (fallback) sendFile(res, fallback)
        else if (!res.headersSent) send(res, 503, 'Temporarily unavailable', {'content-type': 'text/plain; charset=utf-8'})
      }
      return
    }

    const file = insideDist(url.pathname)
    if (file && fs.existsSync(file) && fs.statSync(file).isFile()) {
      sendFile(res, file)
      return
    }
    const indexFile = file ? path.join(file, 'index.html') : ''
    if (indexFile && fs.existsSync(indexFile)) {
      sendFile(res, indexFile)
      return
    }
    if (path.extname(url.pathname)) {
      send(res, 404, 'Not found', {'content-type': 'text/plain; charset=utf-8'})
      return
    }
    const helpKey = helpArticleKey(url.pathname)
    if (helpKey) {
      try {
        const helpArticle = await lookupHelpArticle(helpKey.id)
        if (helpArticle.missing) {
          redirectDefault(res, url.pathname)
          return
        }
      } catch (error) {
        console.error(`[seo] ${error.message}`)
      }
    }
    if (!seo.isKnownAppPath(url.pathname)) {
      redirectDefault(res, url.pathname)
      return
    }
    if (seo.isSearchCrawler(req.headers['user-agent']) && route.kind !== 'other') {
      const html = await renderDynamic(route)
      if (typeof html?.html === 'string') {
        send(res, 200, html.html, INDEXABLE_HEADERS)
        return
      }
    }

    if (fs.existsSync(spaFile)) {
      sendFile(res, spaFile)
      return
    }
    send(res, 500, 'spa.html missing', {'content-type': 'text/plain; charset=utf-8'})
  } catch (error) {
    console.error(`[seo] ${error.message}`)
    if (!res.headersSent) send(res, 503, 'Temporarily unavailable', {'content-type': 'text/plain; charset=utf-8'})
  }
})

server.listen(port, '127.0.0.1', () => {
  console.error(`[seo] http://127.0.0.1:${port}  目录 ${dist}  接口 ${apiBase}`)
})
