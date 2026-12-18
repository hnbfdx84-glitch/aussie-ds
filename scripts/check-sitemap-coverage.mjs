import {readFileSync} from 'node:fs'

const xml = readFileSync('public/sitemap.xml', 'utf8')
const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1])
const productLocs = locs.filter((url) => url.includes('/product/'))
const categoryLocs = locs.filter((url) => url.includes('/category/'))

function skuFromLoc(loc) {
  const path = decodeURIComponent(new URL(loc).pathname)
  const segment = path.split('/product/')[1] || ''
  return segment.includes('--') ? segment.slice(0, segment.indexOf('--')) : segment
}

const sitemapSkus = new Set(productLocs.map(skuFromLoc))

async function api(pathname) {
  const response = await fetch(`https://www.ausdropship.com.au/ds${pathname}`, {
    headers: {locale: 'en-US'},
  })
  const body = await response.json()
  if (body.code !== 200 && body.code !== 0) {
    throw new Error(`${pathname} ${body.code} ${body.message || ''}`)
  }
  return body.data
}

const products = []
let page = 1
while (page < 30) {
  const data = await api(`/mallapi/sku/list?pageNum=${page}&pageSize=200`)
  const list = data.records || data.list || []
  if (!list.length) break
  products.push(...list)
  if (products.length >= Number(data.total || 0)) break
  if (list.length < 200) break
  page += 1
}

const bySku = new Map()
for (const product of products) {
  const sku = String(product.sku || product.id || '').trim()
  if (!bySku.has(sku)) bySku.set(sku, product)
}

const missing = [...bySku.keys()].filter((sku) => !sitemapSkus.has(sku))
const extra = [...sitemapSkus].filter((sku) => !bySku.has(sku))
const sampleSku = [...bySku.keys()][0]
const detail = await api(`/mallapi/sku/getSkuDetail/${encodeURIComponent(sampleSku)}`)

console.log(JSON.stringify({
  sitemapUrls: locs.length,
  sitemapProducts: productLocs.length,
  sitemapCategories: categoryLocs.length,
  apiRows: products.length,
  uniqueSkus: bySku.size,
  missingCount: missing.length,
  missing: missing.slice(0, 15),
  extraCount: extra.length,
  extra: extra.slice(0, 5),
  sampleSku,
  detailKeys: Object.keys(detail),
}, null, 2))
