#!/usr/bin/env node
/**
 * 在 vite build 之后，把公开页预渲染成带标题、H1、canonical 和 JSON-LD 的 HTML。
 *
 * 原始 SPA 壳会留在 dist/spa.html。人类打开未预渲染的地址时由 server/crawler-render.mjs
 * 返回这层壳；爬虫则按公开接口现渲染。
 *
 * 用法：
 *   node scripts/prerender-seo.mjs
 *     [--dist dist]
 *     [--api-base https://www.ausdropship.com.au/ds]
 *     [--max-products 100000]
 *     [--strict]   接口失败时以非零码退出
 *
 * 环境变量：SEO_API_BASE、SITEMAP_API_BASE
 */
import {existsSync} from 'node:fs'
import {mkdir, readFile, writeFile} from 'node:fs/promises'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {build} from 'vite'
import {fetchAllProducts, fetchCategoryTree, fetchPolicies, fetchSeoMode, resolveApiBase} from './seo-api.mjs'

const DEFAULT_MAX_PRODUCTS = 100000
const FALLBACK_POLICIES = [
  {title: 'Privacy Policy', path: '/legal/policy/privacy-policy'},
  {title: 'Terms & Conditions', path: '/legal/policy/terms-conditions'},
  {title: 'Return & Refund Policy', path: '/legal/policy/return-refund'},
]

function parseArgs(argv) {
  const args = {
    dist: 'dist',
    apiBase: resolveApiBase(),
    maxProducts: DEFAULT_MAX_PRODUCTS,
    strict: false,
  }
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i]
    if (flag === '--dist') args.dist = argv[++i] || args.dist
    else if (flag === '--api-base') args.apiBase = resolveApiBase(argv[++i])
    else if (flag === '--max-products') args.maxProducts = Number(argv[++i]) || DEFAULT_MAX_PRODUCTS
    else if (flag === '--strict') args.strict = true
    else console.error(`[seo] 忽略未知参数: ${flag}`)
  }
  return args
}

function htmlFile(dist, urlPath) {
  const parts = String(urlPath || '/').split('/').filter(Boolean)
  return parts.length ? path.join(dist, ...parts, 'index.html') : path.join(dist, 'index.html')
}

async function writeHtml(dist, urlPath, html) {
  const file = htmlFile(dist, urlPath)
  const relative = path.relative(dist, file)
  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error(`拒绝写出目录之外的文件: ${urlPath}`)
  }
  await mkdir(path.dirname(file), {recursive: true})
  await writeFile(file, html)
}

async function bundleSeoDocument(dist) {
  const outDir = path.join(dist, 'server')
  await build({
    logLevel: 'warn',
    build: {
      ssr: path.resolve('src/utils/seoDocument.ts'),
      outDir,
      emptyOutDir: false,
      copyPublicDir: false,
      rollupOptions: {
        output: {
          format: 'es',
          entryFileNames: 'seo-document.js',
        },
      },
    },
    ssr: {noExternal: true},
  })
  const file = path.join(outDir, 'seo-document.js')
  if (!existsSync(file)) throw new Error(`未找到预渲染模块 ${file}`)
  return import(pathToFileURL(file).href)
}

function productRecord(product) {
  return product && typeof product === 'object' ? product : {}
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const dist = path.resolve(args.dist)
  const indexPath = path.join(dist, 'index.html')
  const spaPath = path.join(dist, 'spa.html')
  if (!existsSync(indexPath)) {
    console.error('[seo] 找不到 dist/index.html，请先执行 vite build')
    process.exit(1)
  }

  const indexHtml = await readFile(indexPath, 'utf8')
  const indexIsShell = !indexHtml.includes('id="seo-jsonld"')
  const template = indexIsShell ? indexHtml : existsSync(spaPath) ? await readFile(spaPath, 'utf8') : ''
  if (!template || !template.includes('<div id="app">')) {
    console.error('[seo] 找不到可用的 SPA 壳。请重新执行 vite build 后再预渲染')
    process.exit(1)
  }
  if (indexIsShell) await writeFile(spaPath, template)

  const seo = await bundleSeoDocument(dist)
  let failures = 0
  const pages = []
  for (const zh of [false, true]) {
    pages.push(seo.homeSeoPage(zh), seo.catalogSeoPage(zh), seo.aboutSeoPage(zh), seo.pricingSeoPage(zh), seo.helpSeoPage(zh))
  }

  try {
    const policies = await fetchPolicies(args.apiBase)
    const byPath = new Map(FALLBACK_POLICIES.map((item) => [item.path, item.title]))
    for (const policy of policies) {
      const policyPath = seo.policyPublicPath(policy)
      const title = String(policy?.title || '').trim()
      if (policyPath && title) byPath.set(policyPath, title)
    }
    for (const [policyPath, title] of byPath) {
      for (const zh of [false, true]) pages.push(seo.legalSeoPage(title, policyPath, zh))
    }
  } catch (error) {
    failures += 1
    console.error(`[seo] 读取法律条款失败（${error.message}），写入固定条款页`)
    for (const item of FALLBACK_POLICIES) {
      for (const zh of [false, true]) pages.push(seo.legalSeoPage(item.title, item.path, zh))
    }
  }

  try {
    const tree = await fetchCategoryTree(args.apiBase)
    const categories = seo.flattenSeoCategories(tree)
    for (const category of categories) {
      for (const zh of [false, true]) pages.push(seo.categorySeoPage(category.name, category.slug, zh))
    }
    console.error(`[seo] 分类页 ${categories.length} 个`)
  } catch (error) {
    failures += 1
    console.error(`[seo] 读取分类树失败（${error.message}），本次不预渲染分类页`)
  }

  const aliasWrites = []
  try {
    const mode = await fetchSeoMode(args.apiBase)
    const products = await fetchAllProducts(args.apiBase, args.maxProducts)
    const records = products.map(productRecord).filter((record) => {
      return seo.publicProductName(record) && String(record.sku || record.id || record.mid || '').trim()
    })
    const aliasPlan = seo.collectProductAliasPaths(records, mode)
    const seen = new Set()
    let count = 0
    records.forEach((record, index) => {
      const name = seo.publicProductName(record)
      const sku = String(record.sku || record.id || record.mid || '').trim()
      const productPath = aliasPlan[index]?.canonical || seo.buildPrerenderProductPath(record, mode)
      if (!productPath || seen.has(productPath)) return
      seen.add(productPath)
      const price = seo.publicProductPrice(record)
      const stock = record.stock ?? record.stockQuantity ?? record.totalStock
      const images = seo.publicProductImages(record)
      for (const zh of [false, true]) {
        const page = seo.productSeoPage({
          name,
          path: productPath,
          zh,
          sku,
          image: images,
          brand: typeof record.brand === 'string' ? record.brand : undefined,
          price,
          stock,
          stockMark: typeof record.stockMark === 'string' ? record.stockMark : undefined,
        })
        pages.push(page)
        const aliases = (aliasPlan[index]?.aliases || [])
          .map((alias) => seo.withLocale(alias, zh))
          .filter((alias) => alias && alias !== page.path && !seen.has(alias))
        aliases.forEach((alias) => seen.add(alias))
        if (aliases.length) aliasWrites.push({source: page.path, aliases})
      }
      count += 1
    })
    console.error(`[seo] 产品页 ${count} 个，另写 ${aliasWrites.reduce((sum, item) => sum + item.aliases.length, 0)} 个别名，链接模式 ${mode}`)
  } catch (error) {
    failures += 1
    console.error(`[seo] 读取产品列表失败（${error.message}），本次不预渲染产品页`)
  }

  const rendered = new Map()
  for (const seoPage of pages) {
    const html = seo.renderSeoHtml(template, seoPage)
    rendered.set(seoPage.path, html)
    await writeHtml(dist, seoPage.path, html)
  }
  // 别名文件复用规范地址的 title / h1 / canonical，避免 /product/{sku} 被静态服务器退回首页。
  for (const item of aliasWrites) {
    const html = rendered.get(item.source)
    if (!html) continue
    for (const alias of item.aliases) await writeHtml(dist, alias, html)
  }
  console.error(`[seo] 已写入 ${pages.length + aliasWrites.reduce((sum, item) => sum + item.aliases.length, 0)} 个 HTML 文件到 ${dist}`)
  if (args.strict && failures) process.exit(1)
}

main().catch((error) => {
  console.error(`[seo] 预渲染失败: ${error.stack || error.message}`)
  process.exit(1)
})
