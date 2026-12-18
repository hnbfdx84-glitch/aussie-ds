import { describe, expect, it } from 'vitest'
import {
  canonicalUrl,
  hreflangUrls,
  lockPublicLocale,
  notePublicPath,
  shouldPrefixZh,
  stripLocalePrefix,
  toZhPath,
} from './hreflang'

describe('public canonical and hreflang', () => {
  it('points English and Chinese pages at themselves', () => {
    lockPublicLocale('en-US')
    expect(canonicalUrl('/products')).toBe('https://www.ausdropship.com.au/products')
    expect(hreflangUrls('/products')).toEqual({
      'en-AU': 'https://www.ausdropship.com.au/products',
      'zh-CN': 'https://www.ausdropship.com.au/zh/products',
      'x-default': 'https://www.ausdropship.com.au/products',
    })

    lockPublicLocale('zh-CN')
    expect(canonicalUrl('/zh/category/electronics')).toBe('https://www.ausdropship.com.au/zh/category/electronics')
    expect(canonicalUrl('/')).toBe('https://www.ausdropship.com.au/zh')
    expect(hreflangUrls('/products?filter=ranking')).toEqual({
      'en-AU': 'https://www.ausdropship.com.au/products?filter=ranking',
      'zh-CN': 'https://www.ausdropship.com.au/zh/products?filter=ranking',
      'x-default': 'https://www.ausdropship.com.au/products?filter=ranking',
    })
  })

  it('keeps the Chinese prefix across unprefixed navigations', () => {
    lockPublicLocale('en-US')
    notePublicPath('/zh/pricing')
    expect(shouldPrefixZh('/help')).toBe(true)
    expect(toZhPath('/help')).toBe('/zh/help')
    expect(stripLocalePrefix('/zh/help')).toBe('/help')
    lockPublicLocale('en-US')
    expect(shouldPrefixZh('/help')).toBe(false)
  })
})