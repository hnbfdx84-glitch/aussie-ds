import {describe, expect, it} from 'vitest'
import {
  buildPrerenderProductPath,
  collectProductAliasPaths,
  matchCatalogProduct,
  categorySeoPage,
  homeSeoPage,
  isSearchCrawler,
  fallbackPublicPath,
  isKnownAppPath,
  parsePublicRoute,
  policyPublicPath,
  productSeoPage,
  publicProductPrice,
  renderSeoHtml,
} from './seoDocument'

const SHELL = `<!doctype html>
<html lang="en-AU">
  <head>
    <meta charset="UTF-8" />
    <link rel="canonical" href="https://www.ausdropship.com.au/"/>
    <link rel="alternate" hreflang="en-AU" href="https://www.ausdropship.com.au/"/>
    <link rel="alternate" hreflang="zh-CN" href="https://www.ausdropship.com.au/zh"/>
    <link rel="alternate" hreflang="x-default" href="https://www.ausdropship.com.au/"/>
    <link rel="alternate" type="text/markdown" href="https://www.ausdropship.com.au/llms.txt" />
    <title>AusDropship</title>
  </head>
  <body>
    <div id="app"></div>
    <script type="module" src="/assets/index-abc.js"></script>
  </body>
</html>`

describe('seo document', () => {
  it('fills the shell with title, h1, canonical and json-ld', () => {
    const html = renderSeoHtml(SHELL, homeSeoPage(false))
    expect(html).toContain('<html lang="en-AU"')
    expect(html).toContain('<title>Australia Dropship Supplier | 10,000+ Products | AusDropship</title>')
    expect(html).toContain('<h1>Start Your Dropshipping Business</h1>')
    expect(html).toContain('<link rel="canonical" href="https://www.ausdropship.com.au/" />')
    expect(html).toContain('hreflang="zh-CN" href="https://www.ausdropship.com.au/zh"')
    expect(html).toContain('"@type":"Organization"')
    expect(html).toContain('"@type":"WebSite"')
    expect(html).toContain('search_term_string')
    expect(html).toContain('/assets/index-abc.js')
    expect(html).toContain('llms.txt')
    expect(html.match(/rel="canonical"/g)).toHaveLength(1)
  })

  it('uses the real category name in the title and h1', () => {
    const html = renderSeoHtml(SHELL, categorySeoPage('Home & Garden', 'home-garden', true))
    expect(html).toContain('<html lang="zh-CN"')
    expect(html).toContain('Home &amp; Garden | Wholesale Home &amp; Garden | AusDropship')
    expect(html).toContain('<h1>Home &amp; Garden</h1>')
    expect(html).not.toContain('Dropshipping Australia')
    expect(html).toContain('href="https://www.ausdropship.com.au/zh/category/home-garden"')
    expect(html).not.toContain('{categoryName}')
  })

  it('writes the product name and price, and keeps a masked price out of the html', () => {
    const priced = renderSeoHtml(
      SHELL,
      productSeoPage({
        name: 'Bar Stool',
        path: '/product/AD-1--bar-stool',
        zh: false,
        sku: 'AD-1',
        price: 89,
        stock: 4,
        image: 'https://oss.ausdropship.com.au/bar.jpg',
      }),
    )
    expect(priced).toContain('<title>Bar Stool | Dropship Price AUD 89.00 | AusDropship</title>')
    expect(priced).toContain('<h1>Bar Stool | AUD 89.00</h1>')
    expect(priced).toContain('<meta name="robots" content="index,follow" />')
    expect(priced).toContain('rel="canonical" href="https://www.ausdropship.com.au/product/AD-1--bar-stool"')
    expect(priced).not.toContain('10,000+ Products | AusDropship')
    expect(priced).toContain('"@type":"Product"')
    expect(priced).toContain('"@type":"Offer"')
    expect(priced).toContain('"price":"89.00"')
    expect(priced).toContain('"priceCurrency":"AUD"')

    const masked = renderSeoHtml(
      SHELL,
      productSeoPage({
        name: 'Walking Pad',
        path: '/product/AD-2--walking-pad',
        zh: false,
        sku: 'AD-2',
        price: publicProductPrice({maskedPrice: '***', supplyPrice: null}),
      }),
    )
    expect(masked).toContain('<title>Walking Pad | AusDropship</title>')
    expect(masked).toContain('<h1>Walking Pad</h1>')
    expect(masked).not.toContain('***')
    expect(masked).not.toContain('"price"')
  })

  it('builds the public product path and recognises crawlers', () => {
    expect(buildPrerenderProductPath({sku: 'AD-1', name: 'Bar Stool'}, 'id-slug')).toBe('/product/AD-1--bar-stool')
    expect(policyPublicPath({id: 3, title: 'Privacy Policy'})).toBe('/legal/policy/privacy-policy')
    expect(isSearchCrawler('Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)')).toBe(true)
    expect(isSearchCrawler('Mozilla/5.0 Chrome/120.0.0.0 Safari/537.36')).toBe(false)
    expect(parsePublicRoute('/zh/product/AD-1--bar-stool')).toMatchObject({kind: 'product', zh: true, sku: 'AD-1'})
    expect(parsePublicRoute('/category/home-garden')).toMatchObject({kind: 'category', slug: 'home-garden', zh: false})
  })

  it('sends a broken link to the locale homepage and keeps real app paths', () => {
    expect(isKnownAppPath('/this-page-does-not-exist')).toBe(false)
    expect(isKnownAppPath('/zh/not-a-real-page')).toBe(false)
    expect(fallbackPublicPath('/this-page-does-not-exist')).toBe('/')
    expect(fallbackPublicPath('/zh/not-a-real-page')).toBe('/zh')
    expect(fallbackPublicPath('/zh/product/missing-sku')).toBe('/zh')
    expect(fallbackPublicPath('/admin/missing')).toBe('/admin')
    expect(isKnownAppPath('/products')).toBe(true)
    expect(isKnownAppPath('/zh/category/home-garden')).toBe(true)
    expect(isKnownAppPath('/favorites')).toBe(true)
    expect(isKnownAppPath('/admin/login')).toBe(true)
  })

  it('gives every sku its own page and keeps a shared slug off the alias list', () => {
    const chairs = {sku: 'AD-CHAIR-2X', name: 'ALFORDSON 2x Dining Chairs Velvet Grey'}
    const bedside = {sku: 'AD-BED-3D', name: 'ALFORDSON Mirrored Bedside Table 3 Drawers Nightstand Grey'}
    const duplicateName = {sku: 'AD-BED-3D-B', name: bedside.name}
    const paths = collectProductAliasPaths([chairs, bedside, duplicateName])
    expect(paths[0]).toEqual({
      canonical: '/product/AD-CHAIR-2X--alfordson-2x-dining-chairs-velvet-grey',
      aliases: ['/product/AD-CHAIR-2X', '/product/alfordson-2x-dining-chairs-velvet-grey'],
    })
    expect(paths[1].aliases).toEqual(['/product/AD-BED-3D'])
    expect(paths[2].aliases).toEqual(['/product/AD-BED-3D-B'])
    expect(matchCatalogProduct([chairs, bedside], 'AD-CHAIR-2X')).toMatchObject({sku: 'AD-CHAIR-2X'})
    expect(matchCatalogProduct([chairs, bedside], 'alfordson-2x-dining-chairs-velvet-grey')).toMatchObject({
      sku: 'AD-CHAIR-2X',
    })
    expect(matchCatalogProduct([bedside, duplicateName], 'alfordson-mirrored-bedside-table-3-drawers-nightstand-grey')).toBeNull()
  })
})
