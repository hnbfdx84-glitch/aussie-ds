import { describe, expect, it } from 'vitest'
import { resolveMarketingCategoryLabel } from './marketingCategory'

const item = {
  id: 1,
  cateCode: 'new',
  cateName: '新品上架',
  translations: {
    'zh-CN': '新品上架',
    'en-US': 'New Arrivals',
  },
}

describe('resolveMarketingCategoryLabel', () => {
  it('uses the current locale translation instead of the Chinese cateName', () => {
    expect(resolveMarketingCategoryLabel(item, 'en-US')).toBe('New Arrivals')
    expect(resolveMarketingCategoryLabel(item, 'zh-CN')).toBe('新品上架')
  })

  it('falls back to English before the Chinese cateName', () => {
    expect(resolveMarketingCategoryLabel({
      ...item,
      translations: { 'en-US': 'Hot Sellers' },
    }, 'en-AU')).toBe('Hot Sellers')
  })
})
