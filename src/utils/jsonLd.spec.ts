import {describe, expect, it} from 'vitest'
import {applyJsonLd, buildHomeJsonLd, buildProductJsonLd} from './jsonLd'

describe('product json-ld', () => {
  it('writes Product and Offer with the real price', () => {
    const data = buildProductJsonLd({
      name: 'Bar Stool',
      description: 'Dropship Bar Stool across Australia.',
      url: 'https://www.ausdropship.com.au/product/AD-1--bar-stool',
      sku: 'AD-1',
      image: ['https://oss.ausdropship.com.au/image/bar.jpg'],
      brand: 'AusDropship',
      price: 89,
      stock: 4,
    })
    expect(data['@type']).toBe('Product')
    expect(data.name).toBe('Bar Stool')
    expect(data.sku).toBe('AD-1')
    const offer = data.offers as Record<string, unknown>
    expect(offer['@type']).toBe('Offer')
    expect(offer.price).toBe('89.00')
    expect(offer.priceCurrency).toBe('AUD')
    expect(offer.availability).toBe('https://schema.org/InStock')
  })

  it('does not turn a masked price into an offer price', () => {
    const data = buildProductJsonLd({
      name: 'Walking Pad',
      url: 'https://www.ausdropship.com.au/product/AD-2--walking-pad',
      price: '***',
      stockMark: '0 available',
    })
    const offer = data.offers as Record<string, unknown>
    expect(offer.price).toBeUndefined()
    expect(offer.availability).toBe('https://schema.org/OutOfStock')
    expect(JSON.stringify(data)).not.toContain('***')
  })
})

describe('home json-ld', () => {
  it('includes Organization and WebSite', () => {
    const data = buildHomeJsonLd()
    const graph = data['@graph'] as Array<Record<string, unknown>>
    expect(graph.map((item) => item['@type'])).toEqual(['Organization', 'WebSite'])
    expect(graph[0].name).toBe('AusDropship')
    expect(graph[0].url).toBe('https://www.ausdropship.com.au/')
    const action = graph[1].potentialAction as Record<string, unknown>
    const target = action.target as Record<string, unknown>
    expect(target.urlTemplate).toBe('https://www.ausdropship.com.au/products?q={search_term_string}')
  })

  it('replaces the json-ld script in the document head', () => {
    applyJsonLd(buildHomeJsonLd())
    const script = document.getElementById('seo-jsonld')
    expect(script?.getAttribute('type')).toBe('application/ld+json')
    expect(script?.textContent).toContain('Organization')
    applyJsonLd(null)
    expect(document.getElementById('seo-jsonld')).toBeNull()
  })
})
