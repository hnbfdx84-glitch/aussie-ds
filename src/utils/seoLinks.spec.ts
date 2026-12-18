import { describe, expect, it } from 'vitest'
import { createDefaultSeoSettings } from '@/types/seo'
import {
  buildCategorySeoPath,
  categoryMatchesSeoKey,
  canonicalCategoryLabel,
  findCategoryBySeoKey,
  humanizeCategorySlug,
  isGenericCategoryLabel,
  parseCategorySeoKey,
  toSeoSlug,
} from './seoLinks'

const idSlugSettings = createDefaultSeoSettings()

describe('toSeoSlug', () => {
  it('turns category names into url-safe slugs', () => {
    expect(toSeoSlug('Home Appliances')).toBe('home-appliances')
    expect(toSeoSlug('Portable Air Conditioner')).toBe('portable-air-conditioner')
    expect(toSeoSlug('Home & Garden')).toBe('home-garden')
  })
})

describe('category display name', () => {
  it('rejects generic labels and restores a name from the slug', () => {
    expect(isGenericCategoryLabel('Browse by Category')).toBe(true)
    expect(isGenericCategoryLabel('按分类浏览')).toBe(true)
    expect(isGenericCategoryLabel('Bar Stool')).toBe(false)
    expect(humanizeCategorySlug('bar-stool')).toBe('Bar Stool')
    expect(humanizeCategorySlug('11--bar-stool')).toBe('Bar Stool')
    expect(humanizeCategorySlug('11')).toBe('')
  })
})

describe('buildCategorySeoPath', () => {
  it('uses only the category name slug', () => {
    expect(
      buildCategorySeoPath(
        {id: 37, cateCode: '37', cateName: 'Home Appliances'},
        idSlugSettings,
      ),
    ).toBe('/category/home-appliances')
  })

  it('ignores numeric slug/cateCode fallbacks when a name exists', () => {
    expect(
      buildCategorySeoPath(
        {id: '2', slug: '2', cateCode: '2', name: 'TEST_CAR'},
        idSlugSettings,
      ),
    ).toBe('/category/test-car')
  })
})

describe('parseCategorySeoKey', () => {
  it('reads the name slug and still accepts legacy id-slug paths', () => {
    expect(parseCategorySeoKey('home-appliances', idSlugSettings)).toBe('home-appliances')
    expect(parseCategorySeoKey('37--home-appliances', idSlugSettings)).toBe('home-appliances')
    expect(parseCategorySeoKey('37--37', idSlugSettings)).toBe('37')
  })
})

describe('findCategoryBySeoKey', () => {
  const tree = [
    {
      id: 37,
      cateName: 'Home Appliances',
      cateCode: '37',
      childrenList: [{id: 38, cateName: 'Ice Maker', cateCode: '38'}],
    },
  ]

  it('matches by id or slugified name', () => {
    expect(findCategoryBySeoKey(tree, '37')?.cateName).toBe('Home Appliances')
    expect(findCategoryBySeoKey(tree, 'home-appliances')?.id).toBe(37)
    expect(findCategoryBySeoKey(tree, 'ice-maker')?.cateName).toBe('Ice Maker')
    expect(categoryMatchesSeoKey(tree[0], 'Home Appliances')).toBe(true)
  })

  it('restores the official category name for titles and headings', () => {
    const named = [
      {id: 1, cateName: 'Home & Garden'},
      {id: 8, cateName: 'Office Chair'},
    ]
    expect(canonicalCategoryLabel('Home Garden', named)).toBe('Home & Garden')
    expect(canonicalCategoryLabel('office chair', named)).toBe('Office Chair')
    expect(canonicalCategoryLabel('Browse by Category', named)).toBe('')
    expect(canonicalCategoryLabel('{categoryName}', named)).toBe('')
  })
})
