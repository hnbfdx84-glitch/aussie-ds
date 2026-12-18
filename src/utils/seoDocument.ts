import {SITE_ORIGIN} from '@/utils/hreflang'
import {buildHomeJsonLd, buildProductJsonLd} from '@/utils/jsonLd'
import {
  ABOUT_PAGE_DESCRIPTION,
  CATALOG_PAGE_HEADING,
  HELP_PAGE_TITLE,
  HOME_PAGE_DESCRIPTION,
  HOME_PAGE_TITLE,
  categoryPageDescription,
  categoryPageHeading,
  categoryPageTitle,
  formatTitleAmount,
  helpPageDescription,
  legalPolicyPageDescription,
  pricingPageDescription,
  pricingPageTitle,
  productPageDescription,
  productPageHeading,
  productPageTitle,
  productsListPageDescription,
} from '@/utils/pageTitles'

export {formatTitleAmount}

export type SeoHtmlPage = {
  lang: 'en-AU' | 'zh-CN'
  path: string
  title: string
  description: string
  h1: string
  jsonLd?: unknown
}

const PRODUCT_URL_PATTERNS: Record<string, string> = {
  id: '/product/{id}',
  slug: '/product/{slug}',
  'id-slug': '/product/{id}--{slug}',
}

const CRAWLER_RE =
  /googlebot|google-inspectiontool|storebot-google|adsbot-google|mediapartners-google|bingbot|duckduckbot|baiduspider|yandexbot|slurp|applebot|facebookexternalhit|twitterbot|linkedinbot|embedly|pinterestbot|slackbot|semrushbot|ahrefsbot|petalbot|bytespider/i

/** 与 scripts/generate-sitemap.mjs、src/utils/seoLinks.ts 的 toSeoSlug 保持同步。 */
export function toSeoSlug(input?: string | null): string {
  if (!input?.trim()) return ''
  return input
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, '-')
    .replace(/[^\w\u4e00-\u9fff-]+/g, '')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export function isSearchCrawler(userAgent?: string | null): boolean {
  return CRAWLER_RE.test(userAgent || '')
}

export function withLocale(path: string, zh: boolean): string {
  const bare = (path || '/').replace(/^\/zh(?=\/|$)/, '') || '/'
  const normalized = bare.startsWith('/') ? bare : `/${bare}`
  if (!zh) return normalized
  if (normalized === '/') return '/zh'
  return `/zh${normalized}`
}

export function absoluteUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`
  return `${SITE_ORIGIN}${encodeURI(normalized)}`
}

function joinIdSlug(id: string, slug: string) {
  if (!slug) return id
  if (!id) return slug
  return `${id}--${slug}`
}

function applyPattern(pattern: string, vars: Record<string, string>) {
  let next = pattern
  if (next.includes('{id}-{slug}') && !next.includes('{id}--{slug}')) {
    next = next.replaceAll('{id}-{slug}', '{id}--{slug}')
  }
  if (next.includes('{id}--{slug}')) {
    next = next.replaceAll('{id}--{slug}', joinIdSlug(vars.id || '', vars.slug || ''))
  }
  const applied = next
    .replace(/\{(\w+)\}/g, (_, key: string) => vars[key] ?? '')
    .replace(/\s+/g, ' ')
    .trim()
  return applied.startsWith('/') ? applied : `/${applied}`
}

type ProductPathRef = {
  sku?: string | null
  id?: string | number | null
  mid?: string | null
  slug?: string | null
  name?: string | null
  title?: string | null
}

/** 商品公开路径。默认 id-slug，与线上 SEO 配置一致。 */
export function buildPrerenderProductPath(product: ProductPathRef, mode = 'id-slug', fallbackPattern = ''): string {
  const pattern = PRODUCT_URL_PATTERNS[mode] || fallbackPattern || PRODUCT_URL_PATTERNS.id
  const id = String(product.sku || product.id || product.mid || '').trim()
  const pretty = String(product.slug || '').trim() || toSeoSlug(product.name || product.title) || id || 'item'
  const slug = mode === 'slug' ? id || pretty : pretty
  const name = String(product.name || slug || '').trim()
  return applyPattern(pattern, {id, slug, name})
}

function isSafePathSegment(value: string) {
  return Boolean(value) && value !== '.' && value !== '..' && !/[\\/?#]/.test(value)
}

/**
 * 同一个商品还要能从 /product/{sku} 和唯一的 /product/{slug} 打开。
 * 这些地址如果没有自己的 HTML，静态站点会退回首页，title 和 h1 就变成首页的。
 * 重名 slug 不写别名，避免后一个商品覆盖前一个。
 */
export function collectProductAliasPaths(products: ProductPathRef[], mode = 'id-slug') {
  const slugOwners = new Map<string, number>()
  for (const product of products) {
    const slug = toSeoSlug(publicProductName(product) || product?.name || product?.title)
    if (!slug) continue
    slugOwners.set(slug, (slugOwners.get(slug) || 0) + 1)
  }
  return products.map((product) => {
    const canonical = buildPrerenderProductPath(product, mode)
    const aliases: string[] = []
    const id = String(product?.sku || product?.id || product?.mid || '').trim()
    if (isSafePathSegment(id)) {
      const skuPath = `/product/${id}`
      if (skuPath !== canonical) aliases.push(skuPath)
    }
    const slug = toSeoSlug(publicProductName(product) || product?.name || product?.title)
    if (slug && slugOwners.get(slug) === 1) {
      const slugPath = `/product/${slug}`
      if (slugPath !== canonical && !aliases.includes(slugPath)) aliases.push(slugPath)
    }
    return {canonical, aliases}
  })
}

/** 用 SKU 或唯一 slug 把错误的商品路径对回列表里的商品。 */
export function matchCatalogProduct(
  products: Array<Record<string, unknown>> | null | undefined,
  key: string,
): Record<string, unknown> | null {
  let full = key || ''
  try {
    full = decodeURIComponent(full)
  } catch {
    full = key || ''
  }
  full = full.trim().toLowerCase()
  const skuKey = skuFromProductKey(full).trim().toLowerCase()
  if (!full && !skuKey) return null
  const list = products || []
  const bySku = list.filter((item) => {
    const sku = String(item.sku || item.id || item.mid || '').trim().toLowerCase()
    return Boolean(sku) && (sku === skuKey || sku === full)
  })
  if (bySku.length) return bySku[0]
  const bySlug = list.filter((item) => {
    const slug = toSeoSlug(publicProductName(item))
    return Boolean(slug) && (slug === full || slug === skuKey)
  })
  return bySlug.length === 1 ? bySlug[0] : null
}

export function skuFromProductKey(key: string): string {
  let value = key || ''
  try {
    value = decodeURIComponent(value)
  } catch {
    value = key || ''
  }
  const splitAt = value.indexOf('--')
  return (splitAt > 0 ? value.slice(0, splitAt) : value).trim()
}

export type SeoCategoryNode = {
  name: string
  slug: string
  path: string
}

export function flattenSeoCategories(nodes: unknown): SeoCategoryNode[] {
  const out: SeoCategoryNode[] = []
  const seen = new Set<string>()
  const walk = (list: unknown) => {
    if (!Array.isArray(list)) return
    for (const node of list) {
      if (!node || typeof node !== 'object') continue
      const record = node as {cateName?: string; name?: string; childrenList?: unknown}
      const name = String(record.cateName || record.name || '').trim()
      const slug = toSeoSlug(name)
      if (name && slug && !seen.has(slug)) {
        seen.add(slug)
        out.push({name, slug, path: `/category/${slug}`})
      }
      walk(record.childrenList)
    }
  }
  walk(nodes)
  return out
}

/** 与 scripts/generate-sitemap.mjs 的条款路径保持同步。 */
export function policyPublicPath(policy: {id?: string | number | null; title?: string | null}): string {
  const title = String(policy?.title || '').trim()
  if (/return|refund|warranty|退货/i.test(title)) return '/legal/policy/return-refund'
  if (/terms|条款|服务协议/i.test(title)) return '/legal/policy/terms-conditions'
  const slug = toSeoSlug(title)
  if (slug && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return `/legal/policy/${slug}`
  if (policy?.id != null && String(policy.id).trim()) return `/legal/policy/policy-${policy.id}`
  return ''
}

export type PublicRoute =
  | {kind: 'home' | 'catalog' | 'about' | 'pricing' | 'help'; zh: boolean}
  | {kind: 'category'; zh: boolean; slug: string}
  | {kind: 'product'; zh: boolean; key: string; sku: string}
  | {kind: 'legal'; zh: boolean; slug: string}
  | {kind: 'other'; zh: boolean; path: string}

export function parsePublicRoute(input: string): PublicRoute {
  const raw = (input || '/').split('?')[0].split('#')[0]
  let path = raw
  try {
    path = decodeURIComponent(raw)
  } catch {
    path = raw
  }
  if (!path.startsWith('/')) path = `/${path}`
  path = path.replace(/\/{2,}/g, '/')
  if (path.length > 1) path = path.replace(/\/+$/, '')
  const zh = path === '/zh' || path.startsWith('/zh/')
  const rest = zh ? path.slice(3) || '/' : path
  const bare = rest.startsWith('/') ? rest : `/${rest}`
  if (bare === '/') return {kind: 'home', zh}
  if (bare === '/products') return {kind: 'catalog', zh}
  if (bare === '/about') return {kind: 'about', zh}
  if (bare === '/pricing') return {kind: 'pricing', zh}
  if (bare === '/help') return {kind: 'help', zh}
  const category = bare.match(/^\/category\/([^/]+)$/)
  if (category?.[1]) return {kind: 'category', zh, slug: category[1].toLowerCase()}
  const product = bare.match(/^\/product\/([^/]+)$/)
  if (product?.[1]) return {kind: 'product', zh, key: product[1], sku: skuFromProductKey(product[1])}
  const legal = bare.match(/^\/legal\/policy\/([^/]+)$/)
  if (legal?.[1]) return {kind: 'legal', zh, slug: legal[1]}
  return {kind: 'other', zh, path: bare}
}

const APP_EXACT_PATHS = new Set([
  '/',
  '/products',
  '/pricing',
  '/dashboard',
  '/cart',
  '/orders',
  '/wallet',
  '/about',
  '/help',
  '/login',
  '/forgot-password',
  '/register',
  '/admin',
  '/favorites',
  '/footprint',
  '/account',
  '/bills',
])

const APP_PREFIXES = ['/product/', '/category/', '/order/', '/help/', '/legal/', '/register/', '/admin/']

/** 能交给 Vue 路由处理的地址。其余视为错误链接。 */
export function isKnownAppPath(input: string): boolean {
  const route = parsePublicRoute(input)
  if (route.kind !== 'other') return true
  if (APP_EXACT_PATHS.has(route.path)) return true
  return APP_PREFIXES.some((prefix) => route.path.startsWith(prefix))
}

/** 错误链接的默认页：后台回到入口，前台回到对应语言首页。 */
export function fallbackPublicPath(input: string): string {
  const route = parsePublicRoute(input)
  const bare = route.kind === 'other' ? route.path : '/'
  if (bare === '/admin' || bare.startsWith('/admin/')) return '/admin'
  return route.zh ? '/zh' : '/'
}

function page(zh: boolean, path: string, title: string, description: string, h1: string, jsonLd?: unknown): SeoHtmlPage {
  return {
    lang: zh ? 'zh-CN' : 'en-AU',
    path: withLocale(path, zh),
    title,
    description,
    h1,
    jsonLd,
  }
}

export function homeSeoPage(zh: boolean): SeoHtmlPage {
  return page(
    zh,
    '/',
    HOME_PAGE_TITLE,
    HOME_PAGE_DESCRIPTION,
    zh ? '立即开启您的分销事业' : 'Start Your Dropshipping Business',
    buildHomeJsonLd(),
  )
}

export function catalogSeoPage(zh: boolean): SeoHtmlPage {
  return page(
    zh,
    '/products',
    `${CATALOG_PAGE_HEADING} | AusDropship`,
    productsListPageDescription(),
    CATALOG_PAGE_HEADING,
  )
}

export function aboutSeoPage(zh: boolean): SeoHtmlPage {
  return page(zh, '/about', 'About Us | AusDropship', ABOUT_PAGE_DESCRIPTION, zh ? '关于 AusDropship' : 'About AusDropship')
}

export function pricingSeoPage(zh: boolean, amount?: unknown): SeoHtmlPage {
  return page(zh, '/pricing', pricingPageTitle(amount), pricingPageDescription(amount), zh ? '价格方案' : 'Pricing')
}

export function helpSeoPage(zh: boolean, amount?: unknown): SeoHtmlPage {
  return page(zh, '/help', HELP_PAGE_TITLE, helpPageDescription(amount), zh ? '帮助中心' : 'Help Center')
}

export function staticSeoPage(kind: 'home' | 'catalog' | 'about' | 'pricing' | 'help', zh: boolean): SeoHtmlPage {
  if (kind === 'home') return homeSeoPage(zh)
  if (kind === 'catalog') return catalogSeoPage(zh)
  if (kind === 'about') return aboutSeoPage(zh)
  if (kind === 'pricing') return pricingSeoPage(zh)
  return helpSeoPage(zh)
}

export function categorySeoPage(name: string, slug: string, zh: boolean): SeoHtmlPage {
  return page(zh, `/category/${slug}`, categoryPageTitle(name), categoryPageDescription(name), categoryPageHeading(name))
}

export function legalSeoPage(title: string, policyPath: string, zh: boolean): SeoHtmlPage {
  const name = title.trim() || 'Legal terms'
  return page(zh, policyPath, `${name} | AusDropship`, legalPolicyPageDescription(name), name)
}

export function publicProductName(record: Record<string, unknown> | null | undefined): string {
  if (!record) return ''
  for (const key of ['name', 'title', 'skuName', 'productName']) {
    const value = record[key]
    if (typeof value === 'string' && value.trim()) return value.trim()
  }
  return ''
}

/** 只接受正数价格。掩码 *** 和空值都不会进入标题或 Offer。 */
export function publicProductPrice(record: Record<string, unknown> | null | undefined): number | undefined {
  if (!record) return undefined
  for (const key of ['supplyPrice', 'price', 'minPrice', 'retailPrice']) {
    const amount = formatTitleAmount(record[key])
    if (amount) return Number(amount)
  }
  return undefined
}

export function publicProductImages(record: Record<string, unknown> | null | undefined): string[] {
  if (!record) return []
  const images: string[] = []
  const push = (value: unknown) => {
    if (typeof value === 'string' && value.trim()) images.push(value.trim())
    else if (value && typeof value === 'object' && typeof (value as {url?: unknown}).url === 'string') {
      const url = (value as {url: string}).url.trim()
      if (url) images.push(url)
    }
  }
  push(record.imageUrl)
  if (Array.isArray(record.subImages)) record.subImages.forEach(push)
  if (Array.isArray(record.images)) record.images.forEach(push)
  return images
}

export function productSeoPage(input: {
  name: string
  path: string
  zh: boolean
  sku?: string | null
  image?: string[] | string | null
  brand?: string | null
  price?: unknown
  stock?: unknown
  stockMark?: string | null
}): SeoHtmlPage {
  const description = productPageDescription(input.name, input.price)
  const url = absoluteUrl(withLocale(input.path, input.zh))
  return page(
    input.zh,
    input.path,
    productPageTitle(input.name, input.price),
    description,
    productPageHeading(input.name, input.price),
    buildProductJsonLd({
      name: input.name,
      description,
      url,
      sku: input.sku,
      image: input.image,
      brand: input.brand,
      price: input.price,
      stock: input.stock,
      stockMark: input.stockMark,
    }),
  )
}

function hreflangLinks(path: string) {
  const english = absoluteUrl(withLocale(path, false))
  const chinese = absoluteUrl(withLocale(path, true))
  return [
    `<link rel="canonical" href="${escapeHtml(absoluteUrl(path))}" />`,
    `<link rel="alternate" hreflang="en-AU" href="${escapeHtml(english)}" />`,
    `<link rel="alternate" hreflang="zh-CN" href="${escapeHtml(chinese)}" />`,
    `<link rel="alternate" hreflang="x-default" href="${escapeHtml(english)}" />`,
  ].join('\n    ')
}

function jsonLdScript(data: unknown) {
  if (!data) return ''
  const json = JSON.stringify(data).replace(/</g, '\\u003c')
  return `<script type="application/ld+json" id="seo-jsonld">${json}</script>`
}

/**
 * 把 Vite 产出的空壳 HTML 填成爬虫可读的文档。
 * 保留构建后的 script / css，Vue 挂载后仍会接管 #app。
 */
export function renderSeoHtml(template: string, seoPage: SeoHtmlPage): string {
  let html = template
  html = html.replace(/<html\b([^>]*)>/i, (_match, attrs: string) => {
    const cleaned = String(attrs || '').replace(/\s+lang\s*=\s*(["']).*?\1/i, '')
    return `<html lang="${seoPage.lang}"${cleaned}>`
  })
  const titleTag = `<title>${escapeHtml(seoPage.title)}</title>`
  if (/<title>[\s\S]*?<\/title>/i.test(html)) html = html.replace(/<title>[\s\S]*?<\/title>/i, () => titleTag)
  else html = html.replace('</head>', `${titleTag}\n</head>`)

  html = html
    .replace(/\s*<link\s+rel=["']canonical["'][^>]*>/gi, '')
    .replace(/\s*<link\s+rel=["']alternate["']\s+hreflang=["'][^"']+["'][^>]*>/gi, '')
    .replace(/\s*<meta\s+name=["']description["'][^>]*>/gi, '')
    .replace(/\s*<meta\s+name=["']robots["'][^>]*>/gi, '')
    .replace(/\s*<script[^>]*id=["']seo-jsonld["'][^>]*>[\s\S]*?<\/script>/gi, '')

  const head = [
    `<meta name="description" content="${escapeHtml(seoPage.description)}" />`,
    '<meta name="robots" content="index,follow" />',
    hreflangLinks(seoPage.path),
    jsonLdScript(seoPage.jsonLd),
  ]
    .filter(Boolean)
    .join('\n    ')
  if (!html.includes('</head>')) throw new Error('HTML 模板缺少 </head>')
  html = html.replace('</head>', `    ${head}\n  </head>`)

  const app = seoPage.h1.trim()
    ? `<div id="app"><h1>${escapeHtml(seoPage.h1)}</h1></div>`
    : '<div id="app"></div>'
  if (!/<div id="app">[\s\S]*?<\/div>/.test(html)) throw new Error('HTML 模板缺少 #app')
  html = html.replace(/<div id="app">[\s\S]*?<\/div>/, () => app)
  return html
}
