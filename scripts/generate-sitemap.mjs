#!/usr/bin/env node
/**
 * 生成 public/sitemap.xml（静态公开页面 + 商品详情页）
 *
 * 数据来源（均为游客可访问的公开接口，无需登录态）：
 *   GET {apiBase}/mallapi/seo/config  —— 读取商品详情链接模式 productUrlMode（id / slug / id-slug）
 *   GET {apiBase}/mallapi/sku/list    —— 分页拉取商品，生成详情页规范 URL
 *
 * 详情 URL 生成逻辑复刻自 src/utils/seoLinks.ts 的 buildProductSeoPath / toSeoSlug
 * （脚本运行在纯 Node 环境，无法复用依赖浏览器环境的模块，两处需保持同步修改）。
 *
 * 用法：
 *   node scripts/generate-sitemap.mjs
 *     [--site https://www.example.com]      站点正式域名
 *     [--api-base http://host/ds]           后端 API 绝对地址
 *     [--out public/sitemap.xml]            输出文件
 *     [--max-products 100000]               详情页安全上限，默认拉全量直到接口 total 结束
 *     [--force]                             后端不可达时仍覆盖现有文件
 *     [--strict]                            任何失败以非零码退出（CI 卡点用）
 *
 * 环境变量（优先级低于命令行参数，高于默认值）：
 *   SITEMAP_SITE_URL    站点正式域名，默认 https://www.ausdropship.com.au
 *   SITEMAP_API_BASE    后端 API 绝对地址，默认 http://localhost:8181/ds（与 vite 代理一致）
 *
 * 容错：后端不可达时若输出文件已存在则保留不覆盖（旧 sitemap 仍含上次生成的详情页），
 *       不存在或传 --force 时仅写入静态页面部分；传 --strict 时失败直接以非零码退出。
 */
import {existsSync} from 'node:fs'
import {writeFile} from 'node:fs/promises'
import path from 'node:path'

const DEFAULT_SITE = 'https://www.ausdropship.com.au'
const DEFAULT_API_BASE = 'http://localhost:8181/ds'
const DEFAULT_OUT = 'public/sitemap.xml'
const PAGE_SIZE = 200
/** 安全上限，防止分页接口异常时死循环。正常会在达到 total 后停止，产品页按全量写入。 */
const DEFAULT_MAX_PRODUCTS = 100000
const FETCH_TIMEOUT_MS = 30000

/** 与 src/types/seo.ts 的 DEFAULT_PRODUCT_URL_PATTERNS 保持一致 */
const PRODUCT_URL_PATTERNS = {
  id: '/product/{id}',
  slug: '/product/{slug}',
  'id-slug': '/product/{id}--{slug}',
}

/** 无需登录的静态公开页面（与 src/router/index.ts 公开路由保持同步） */
const STATIC_ENTRIES = [
  {path: '/', changefreq: 'daily', priority: '1.0'},
  {path: '/products', changefreq: 'daily', priority: '0.9'},
  {path: '/pricing', changefreq: 'weekly', priority: '0.8'},
  {path: '/help', changefreq: 'weekly', priority: '0.7'},
  {path: '/about', changefreq: 'monthly', priority: '0.5'},
]

function warn(message) {
  console.error(`[sitemap] 警告: ${message}`)
}

function parseArgs(argv) {
  const args = {
    site: process.env.SITEMAP_SITE_URL || DEFAULT_SITE,
    apiBase: process.env.SITEMAP_API_BASE || DEFAULT_API_BASE,
    out: DEFAULT_OUT,
    maxProducts: DEFAULT_MAX_PRODUCTS,
    force: false,
    strict: false,
  }
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i]
    if (flag === '--site') args.site = argv[++i] || ''
    else if (flag === '--api-base') args.apiBase = argv[++i] || ''
    else if (flag === '--out') args.out = argv[++i] || DEFAULT_OUT
    else if (flag === '--max-products') args.maxProducts = Number(argv[++i]) || DEFAULT_MAX_PRODUCTS
    else if (flag === '--force') args.force = true
    else if (flag === '--strict') args.strict = true
    else {
      warn(`忽略未知参数: ${flag}`)
    }
  }
  args.site = args.site.replace(/\/+$/, '')
  args.apiBase = args.apiBase.replace(/\/+$/, '')
  return args
}

async function fetchJson(url) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
  try {
    // 与 src/utils/request.ts 拦截器保持一致：携带 locale 头，游客身份不带 Authorization
    const res = await fetch(url, {headers: {locale: 'en-US'}, signal: controller.signal})
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return await res.json()
  } finally {
    clearTimeout(timer)
  }
}

/** 解包 ApiResult：code 为 0 / 200 视为成功（与 src/utils/apiResult.ts isApiSuccess 一致） */
async function apiGet(apiBase, pathname) {
  const body = await fetchJson(`${apiBase}${pathname}`)
  if (body && typeof body === 'object' && 'code' in body) {
    if (body.code !== 0 && body.code !== 200) {
      throw new Error(`接口业务错误 code=${body.code}${body.message ? ` ${String(body.message)}` : ''}`)
    }
    return body.data
  }
  return body
}

/** 与 src/utils/legalPolicySeo.ts 的固定 slug 保持一致 */
function policyPath(policy) {
  const title = String((policy && policy.title) || '').trim()
  if (/return|refund|warranty|退货/i.test(title)) return '/legal/policy/return-refund'
  if (/terms|条款|服务协议/i.test(title)) return '/legal/policy/terms-conditions'
  const slug = toSeoSlug(title)
  if (slug && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return `/legal/policy/${slug}`
  if (policy && policy.id != null) return `/legal/policy/policy-${policy.id}`
  return ''
}

function walkCategoryPaths(nodes, paths) {
  for (const node of nodes || []) {
    const slug = toSeoSlug((node && (node.cateName || node.name)) || '')
    if (slug) paths.push(`/category/${slug}`)
    if (Array.isArray(node && node.childrenList)) walkCategoryPaths(node.childrenList, paths)
  }
}

/** 公开 SEO 类目树（游客可访问）。登录态类目树对游客是空的，不能用来生成链接。 */
async function fetchCategoryPaths(apiBase) {
  try {
    const data = await apiGet(apiBase, '/mallapi/skuCategory/getSeoSkuCategoryTree')
    const paths = []
    walkCategoryPaths(Array.isArray(data) ? data : [], paths)
    return paths
  } catch (error) {
    warn(`读取分类树失败（${error.message}），sitemap 不含分类页`)
    return []
  }
}

async function fetchPolicyPaths(apiBase) {
  const fallback = [
    '/legal/policy/privacy-policy',
    '/legal/policy/terms-conditions',
    '/legal/policy/return-refund',
  ]
  try {
    const data = await apiGet(apiBase, '/mallapi/privacy/list')
    const paths = (Array.isArray(data) ? data : []).map(policyPath).filter(Boolean)
    return paths.length ? paths : fallback
  } catch (error) {
    warn(`读取法律条款失败（${error.message}），使用固定条款链接`)
    return fallback
  }
}

/** 读取 SEO 配置（一次请求取全），失败时回退默认 id-slug 模式 */
async function fetchSeoConfig(apiBase) {
  try {
    const data = await apiGet(apiBase, '/mallapi/seo/config')
    const cfg = data && typeof data === 'object' ? data : {}
    return {
      mode: typeof cfg.productUrlMode === 'string' ? cfg.productUrlMode : '',
      pattern: typeof cfg.productUrlPattern === 'string' ? cfg.productUrlPattern.trim() : '',
    }
  } catch (error) {
    warn(`读取 SEO 配置失败（${error.message}），详情页按默认 id-slug 模式生成`)
    return {mode: 'id-slug', pattern: ''}
  }
}

/** 分页拉取全部商品（与前端 fetchProducts 同源同参） */
async function fetchAllProducts(apiBase, maxProducts) {
  const all = []
  let pageNum = 1
  while (all.length < maxProducts) {
    const data = await apiGet(apiBase, `/mallapi/sku/list?pageNum=${pageNum}&pageSize=${PAGE_SIZE}`)
    const raw = data && typeof data === 'object' ? data : {}
    // 兼容 list / records 两种分页结构（与 src/utils/page.ts normalizePageResult 一致）
    const list = Array.isArray(raw.list)
      ? raw.list
      : Array.isArray(raw.records)
        ? raw.records
        : []
    if (!list.length) break
    all.push(...list)
    const total = Number(raw.total ?? raw.totalCount ?? raw.count ?? 0)
    if (total && all.length >= total) break
    if (list.length < PAGE_SIZE) break
    pageNum += 1
  }
  return all.slice(0, maxProducts)
}

/* ============ 以下 URL 构建逻辑复刻自 src/utils/seoLinks.ts，需保持同步 ============ */

function toSeoSlug(input) {
  if (!input || !String(input).trim()) return ''
  return String(input)
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, '-')
    .replace(/[^\w\u4e00-\u9fff-]+/g, '')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
}

function resolveProductId(product) {
  const record = product || {}
  return String(record.sku || record.id || record.mid || '').trim()
}

function resolvePrettyProductSlug(product) {
  const record = product || {}
  return (
    String(record.slug || '').trim() ||
    toSeoSlug(record.name || record.title || record.skuName || record.productName) ||
    resolveProductId(record) ||
    'item'
  )
}

function joinIdSlug(id, slug) {
  if (!slug) return id
  if (!id) return slug
  return `${id}--${slug}`
}

function applySeoTemplate(template, vars) {
  return template
    .replace(/\{(\w+)\}/g, (_, key) => {
      const value = vars[key]
      return value == null ? '' : String(value)
    })
    .replace(/\s+/g, ' ')
    .trim()
}

function applyPattern(pattern, vars) {
  let next = pattern
  // 历史模板 {id}-{slug} 也按 -- 生成
  if (next.includes('{id}-{slug}') && !next.includes('{id}--{slug}')) {
    next = next.replaceAll('{id}-{slug}', '{id}--{slug}')
  }
  if (next.includes('{id}--{slug}')) {
    next = next.replaceAll('{id}--{slug}', joinIdSlug(vars.id, vars.slug))
  }
  const applied = applySeoTemplate(next, vars)
  return applied.startsWith('/') ? applied : `/${applied}`
}

/** 商品详情规范 URL 路径（与 buildProductSeoPath 一致：mode 有效时优先于自定义 pattern） */
function buildProductSeoPath(product, mode, fallbackPattern) {
  // 与前端 resolveProductUrlPattern 兕底优先级一致：mode 预设 > 自定义 pattern > id
  const pattern = PRODUCT_URL_PATTERNS[mode] || fallbackPattern || PRODUCT_URL_PATTERNS.id
  const id = resolveProductId(product)
  // slug 模式路径段必须可回查详情接口，因此使用 sku/id
  const slug = mode === 'slug' ? id || resolvePrettyProductSlug(product) : resolvePrettyProductSlug(product)
  const name = String((product || {}).name || slug || '').trim()
  return applyPattern(pattern, {id, slug, name})
}

/* =============================== sitemap 渲染 =============================== */

function escapeXml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function encodeSitemapUrl(site, urlPath) {
  // 中文等非 ASCII 统一 percent-encoding；encodeURI 不会转义 URL 保留字，转义交由 escapeXml
  return `${site}${encodeURI(urlPath)}`
}

function renderSitemap(site, entries, productCount, generatedAt) {
  const urlBlocks = entries.map((entry) =>
    [
      '  <url>',
      `    <loc>${escapeXml(entry.loc)}</loc>`,
      `    <changefreq>${entry.changefreq}</changefreq>`,
      `    <priority>${entry.priority}</priority>`,
      '  </url>',
    ].join('\n'),
  )
  const staticCount = entries.length - productCount
  const header = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!--',
    '  AusDropship 站点地图，由 scripts/generate-sitemap.mjs 自动生成，请勿手工编辑。',
    `  生成时间: ${generatedAt}`,
    `  组成: 静态与分类、条款 ${staticCount} 条 + 商品详情页 ${productCount} 条（详情 URL 按后台 SEO 设置的链接模式生成，商品按接口全量分页写入）。`,
    '  重新生成: npm run sitemap（生产构建前自动执行，可用 SITEMAP_SITE_URL / SITEMAP_API_BASE 指定站点与后端）。',
    '-->',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ]
  return [...header, ...urlBlocks, '</urlset>', ''].join('\n')
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const generatedAt = new Date().toISOString()

  let products = []
  let categoryPaths = []
  let policyPaths = []
  const seoConfig = await fetchSeoConfig(args.apiBase)
  const mode = seoConfig.mode
  let backendFailed = false

  try {
    ;[categoryPaths, policyPaths, products] = await Promise.all([
      fetchCategoryPaths(args.apiBase),
      fetchPolicyPaths(args.apiBase),
      fetchAllProducts(args.apiBase, args.maxProducts),
    ])
    if (!products.length) {
      warn('商品列表为空，sitemap 不含商品详情页')
    }
    if (products.length >= args.maxProducts) {
      warn(`商品数量达到安全上限 ${args.maxProducts}，请确认是否还有未写入的详情页`)
    }
  } catch (error) {
    backendFailed = true
    warn(`拉取商品列表失败（${error.message}），本次不生成详情页`)
  }

  if (backendFailed && existsSync(args.out) && !args.force) {
    warn(`后端不可达，保留现有 ${args.out}（传 --force 可强制覆盖为纯静态版本）`)
    process.exit(args.strict ? 1 : 0)
  }

  const entries = STATIC_ENTRIES.map((entry) => ({
    loc: encodeSitemapUrl(args.site, entry.path),
    changefreq: entry.changefreq,
    priority: entry.priority,
  }))

  const seen = new Set(entries.map((entry) => entry.loc))
  for (const urlPath of categoryPaths) {
    const loc = encodeSitemapUrl(args.site, urlPath)
    if (!urlPath || seen.has(loc)) continue
    seen.add(loc)
    entries.push({loc, changefreq: 'weekly', priority: '0.7'})
  }
  for (const urlPath of policyPaths) {
    const loc = encodeSitemapUrl(args.site, urlPath)
    if (!urlPath || seen.has(loc)) continue
    seen.add(loc)
    entries.push({loc, changefreq: 'monthly', priority: '0.5'})
  }
  let productCount = 0
  for (const product of products) {
    const urlPath = buildProductSeoPath(product, mode, seoConfig.pattern)
    const loc = encodeSitemapUrl(args.site, urlPath)
    if (!urlPath || urlPath === '/product/' || seen.has(loc)) continue
    seen.add(loc)
    entries.push({loc, changefreq: 'weekly', priority: '0.6'})
    productCount += 1
  }

  const xml = renderSitemap(args.site, entries, productCount, generatedAt)

  await writeFile(path.resolve(args.out), xml, 'utf8')
  console.log(
    `[sitemap] 已生成 ${args.out}: 静态页面 ${STATIC_ENTRIES.length} 条, 分类 ${categoryPaths.length} 条, 条款 ${policyPaths.length} 条, 商品详情 ${productCount} 条, 链接模式 ${mode}`,
  )
}

main().catch((error) => {
  console.error(`[sitemap] 生成失败: ${error.message}`)
  process.exit(1)
})
