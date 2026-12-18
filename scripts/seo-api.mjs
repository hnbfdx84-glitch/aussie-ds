/**
 * 游客可访问的公开接口。预渲染和爬虫动态渲染共用。
 */
const FETCH_TIMEOUT_MS = 30000

export function resolveApiBase(explicit) {
  const value =
    explicit ||
    process.env.SEO_API_BASE ||
    process.env.SITEMAP_API_BASE ||
    'https://www.ausdropship.com.au/ds'
  return String(value).replace(/\/+$/, '')
}

async function fetchJson(url) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
  try {
    const res = await fetch(url, {headers: {locale: 'en-US'}, signal: controller.signal})
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return await res.json()
  } finally {
    clearTimeout(timer)
  }
}

export async function apiGet(apiBase, pathname) {
  const body = await fetchJson(`${apiBase}${pathname}`)
  if (body && typeof body === 'object' && 'code' in body) {
    if (body.code !== 0 && body.code !== 200) {
      throw new Error(`接口业务错误 code=${body.code}${body.message ? ` ${String(body.message)}` : ''}`)
    }
    return body.data
  }
  return body
}

export async function fetchSeoMode(apiBase) {
  try {
    const data = await apiGet(apiBase, '/mallapi/seo/config')
    const mode = data && typeof data.productUrlMode === 'string' ? data.productUrlMode : ''
    return mode === 'id' || mode === 'slug' || mode === 'id-slug' ? mode : 'id-slug'
  } catch (error) {
    console.error(`[seo] 读取 SEO 配置失败（${error.message}），产品链接按 id-slug 生成`)
    return 'id-slug'
  }
}

export async function fetchCategoryTree(apiBase) {
  return apiGet(apiBase, '/mallapi/skuCategory/getSeoSkuCategoryTree')
}

export async function fetchPolicies(apiBase) {
  const data = await apiGet(apiBase, '/mallapi/privacy/list')
  return Array.isArray(data) ? data : []
}

export async function fetchAllProducts(apiBase, maxProducts) {
  const pageSize = 200
  const all = []
  let pageNum = 1
  while (all.length < maxProducts) {
    const data = await apiGet(apiBase, `/mallapi/sku/list?pageNum=${pageNum}&pageSize=${pageSize}`)
    const raw = data && typeof data === 'object' ? data : {}
    const list = Array.isArray(raw.list) ? raw.list : Array.isArray(raw.records) ? raw.records : []
    if (!list.length) break
    all.push(...list)
    const total = Number(raw.total ?? raw.totalCount ?? raw.count ?? 0)
    if (total && all.length >= total) break
    if (list.length < pageSize) break
    pageNum += 1
  }
  return all.slice(0, maxProducts)
}

export async function fetchProductDetail(apiBase, sku) {
  return apiGet(apiBase, `/mallapi/sku/getSkuDetail/${encodeURIComponent(sku)}`)
}
