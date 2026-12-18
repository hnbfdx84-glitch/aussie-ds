import { describe, expect, it } from 'vitest'
import {
  categoryPageDescription,
  categoryPageHeading,
  categoryPageTitle,
  helpPageDescription,
  HELP_PAGE_TITLE,
  HOME_PAGE_DESCRIPTION,
  HOME_PAGE_TITLE,
  pricingPageDescription,
  pricingPageTitle,
  orderPageDescription,
  productPageDescription,
  productPageHeading,
  productPageTitle,
  productsListPageDescription,
} from './pageTitles'

describe('page title templates', () => {
  it('uses the English homepage, pricing and help titles', () => {
    expect(HOME_PAGE_TITLE).toBe('Australia Dropship Supplier | 10,000+ Products | AusDropship')
    expect(pricingPageTitle(19.9)).toBe('Dropship Pricing Plans from AUD 19.90 | AusDropship')
    expect(HELP_PAGE_TITLE).toBe('Dropshipping Help Center & Guides | AusDropship')
  })

  it('fills the category and product templates', () => {
    expect(categoryPageTitle('Home Appliances')).toBe(
      'Home Appliances | Wholesale Home Appliances | AusDropship',
    )
    expect(categoryPageHeading('Home & Garden')).toBe('Home & Garden')
    expect(categoryPageTitle('Office Chair', '{categoryName}{titleSuffix}', '| AusDropship')).toBe(
      'Office Chair | Wholesale Office Chair | AusDropship',
    )
    expect(
      categoryPageTitle('Office Chair', 'Buy {categoryName} wholesale in Australia | AusDropship'),
    ).toBe('Buy Office Chair wholesale in Australia | AusDropship')
    expect(productPageTitle('Bar Stool', 89)).toBe(
      'Bar Stool | Dropship Price AUD 89.00 | AusDropship',
    )
    expect(productPageHeading('Bar Stool')).toBe('Bar Stool')
    expect(productPageHeading('  Bar Stool  ')).toBe('Bar Stool')
    expect(productPageHeading('')).toBe('Product')
  })

  it('writes a unique description with price, category and coverage', () => {
    expect(HOME_PAGE_DESCRIPTION).toContain('10,000+')
    expect(HOME_PAGE_DESCRIPTION).toContain('Sydney, Melbourne, Perth and Brisbane')
    expect(pricingPageDescription(19.9)).toContain('AUD 19.90')
    expect(helpPageDescription(19.9)).toContain('AUD 19.90')
    expect(categoryPageDescription('Home Appliances')).toContain('Home Appliances')
    expect(categoryPageDescription('Home Appliances')).not.toBe(categoryPageDescription('Sports'))
    expect(productPageDescription('Bar Stool', 89)).toContain('AUD 89.00')
    expect(productPageDescription('Bar Stool')).not.toContain('AUD')
    expect(productsListPageDescription('Best Sellers')).toContain('Best Sellers')
    expect(productsListPageDescription('全部商品')).not.toContain('全部商品')
    expect(productsListPageDescription('Browse by Category')).toBe(productsListPageDescription('All Products'))
    expect(productsListPageDescription('Browse by Category')).not.toContain('Browse by Category')
    expect(orderPageDescription('DSO-100', 88.5, 'AUD')).toContain('DSO-100')
    expect(orderPageDescription('DSO-100', 88.5, 'AUD')).toContain('AUD 88.50')
    expect(orderPageDescription('DSO-100', 88.5)).not.toBe(orderPageDescription('DSO-200', 12))
  })
})