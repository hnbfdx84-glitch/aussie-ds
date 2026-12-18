import {SITE_ORIGIN} from '@/utils/hreflang'
import {formatTitleAmount, HOME_PAGE_DESCRIPTION} from '@/utils/pageTitles'

const JSON_LD_ID = 'seo-jsonld'
const ORGANIZATION_ID = `${SITE_ORIGIN}/#organization`
const WEBSITE_ID = `${SITE_ORIGIN}/#website`

export type ProductJsonLdInput = {
  name: string
  description?: string
  url: string
  sku?: string | null
  image?: Array<string | null | undefined> | string | null
  brand?: string | null
  price?: unknown
  stock?: unknown
  stockMark?: string | null
}

function plainText(value?: string | null) {
  return (value || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
}

function absoluteImage(url?: string | null) {
  const value = url?.trim() || ''
  if (!value || value.startsWith('data:')) return ''
  if (/^https?:\/\//i.test(value)) return value
  if (value.startsWith('//')) return `https:${value}`
  if (value.startsWith('/')) return `${SITE_ORIGIN}${value}`
  return ''
}

function imageList(image: ProductJsonLdInput['image']) {
  const source = Array.isArray(image) ? image : [image]
  const seen = new Set<string>()
  const images: string[] = []
  for (const item of source) {
    const url = absoluteImage(item)
    if (!url || seen.has(url)) continue
    seen.add(url)
    images.push(url)
  }
  return images
}

/** 只在能判断库存时给出 schema 可用性，避免把未知库存写成有货。 */
export function schemaAvailability(stock: unknown, stockMark?: string | null) {
  const amount = Number(stock)
  if (Number.isFinite(amount)) {
    return amount > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock'
  }
  const mark = stockMark?.trim().toLowerCase() || ''
  if (!mark || mark === '--' || mark === '—') return undefined
  if (/out of stock|unavailable|sold out|^0\b/.test(mark)) return 'https://schema.org/OutOfStock'
  if (/in stock|[1-9]/.test(mark)) return 'https://schema.org/InStock'
  return undefined
}

export function buildProductJsonLd(input: ProductJsonLdInput) {
  const name = plainText(input.name) || 'Product'
  const description = plainText(input.description)
  const url = input.url.trim()
  const price = formatTitleAmount(input.price)
  const offer: Record<string, unknown> = {
    '@type': 'Offer',
    url,
    priceCurrency: 'AUD',
    seller: {'@id': ORGANIZATION_ID},
  }
  if (price) offer.price = price
  const availability = schemaAvailability(input.stock, input.stockMark)
  if (availability) offer.availability = availability

  const product: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name,
    url,
    offers: offer,
  }
  const images = imageList(input.image)
  if (images.length) product.image = images.length === 1 ? images[0] : images
  const sku = input.sku?.trim()
  if (sku) product.sku = sku
  if (description) product.description = description
  const brand = plainText(input.brand)
  if (brand && brand !== '--') {
    product.brand = {'@type': 'Brand', name: brand}
  }
  return product
}

export function buildHomeJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': ORGANIZATION_ID,
        name: 'AusDropship',
        legalName: 'AUSSIE UNION GROUP',
        url: `${SITE_ORIGIN}/`,
        logo: `${SITE_ORIGIN}/favicon.svg`,
        email: 'info@ausdropship.com.au',
        description: HOME_PAGE_DESCRIPTION,
      },
      {
        '@type': 'WebSite',
        '@id': WEBSITE_ID,
        url: `${SITE_ORIGIN}/`,
        name: 'AusDropship',
        description: HOME_PAGE_DESCRIPTION,
        publisher: {'@id': ORGANIZATION_ID},
        potentialAction: {
          '@type': 'SearchAction',
          target: {
            '@type': 'EntryPoint',
            urlTemplate: `${SITE_ORIGIN}/products?q={search_term_string}`,
          },
          'query-input': 'required name=search_term_string',
        },
      },
    ],
  }
}

export function applyJsonLd(data: unknown | null) {
  if (typeof document === 'undefined') return
  const existing = document.getElementById(JSON_LD_ID)
  if (!data) {
    existing?.remove()
    return
  }
  const script = existing ?? document.createElement('script')
  script.id = JSON_LD_ID
  script.setAttribute('type', 'application/ld+json')
  script.textContent = JSON.stringify(data)
  if (!existing) document.head.appendChild(script)
}
