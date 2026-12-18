import { MOCK_PRODUCTS } from '@/data/mockProducts'

export interface SubCategoryFilter {
  id: string
  slug: string
  name: string
  count: number
}

export interface CategoryFilterNode {
  id: string
  slug: string
  name: string
  icon: string
  count: number
  subcategories: SubCategoryFilter[]
}

function countBySlug(slug: string) {
  return MOCK_PRODUCTS.filter((p) => p.categorySlug === slug).length
}

/** 侧栏分类树（含数量），对齐 Figma ProductList */
export const SIDEBAR_CATEGORIES: CategoryFilterNode[] = [
  {
    id: 'all',
    slug: 'all',
    name: '全部产品',
    icon: '📦',
    count: MOCK_PRODUCTS.length,
    subcategories: [],
  },
  {
    id: '1',
    slug: 'electronics',
    name: '电子产品',
    icon: '📱',
    count: countBySlug('electronics') || 4,
    subcategories: [
      { id: 'headphones', slug: 'headphones', name: '耳机与音箱', count: 245 },
      { id: 'smart-devices', slug: 'smart-devices', name: '智能设备', count: 189 },
      { id: 'accessories', slug: 'accessories', name: '配件', count: 456 },
    ],
  },
  {
    id: 'fashion',
    slug: 'fashion',
    name: '时尚配饰',
    icon: '👗',
    count: countBySlug('fashion') || 2,
    subcategories: [
      { id: 'clothing', slug: 'clothing', name: '服装', count: 892 },
      { id: 'shoes', slug: 'shoes', name: '鞋类与运动鞋', count: 567 },
      { id: 'bags', slug: 'bags', name: '包包与配饰', count: 423 },
    ],
  },
  {
    id: 'home',
    slug: 'home',
    name: '家居园艺',
    icon: '🏡',
    count: countBySlug('home') || 2,
    subcategories: [
      { id: 'decor', slug: 'decor', name: '家居装饰', count: 456 },
      { id: 'kitchen', slug: 'kitchen', name: '厨房餐具', count: 389 },
      { id: 'garden', slug: 'garden', name: '园艺工具', count: 234 },
    ],
  },
  {
    id: 'sports',
    slug: 'sports',
    name: '运动健身',
    icon: '⛺',
    count: countBySlug('sports') || 1,
    subcategories: [
      { id: 'camping', slug: 'camping', name: '露营装备', count: 345 },
      { id: 'sports-gear', slug: 'sports-gear', name: '运动器材', count: 289 },
      { id: 'fitness', slug: 'fitness', name: '健身', count: 258 },
    ],
  },
  {
    id: 'beauty',
    slug: 'beauty',
    name: '美容健康',
    icon: '💄',
    count: countBySlug('beauty') || 1,
    subcategories: [
      { id: 'skincare', slug: 'skincare', name: '护肤', count: 234 },
      { id: 'health', slug: 'health', name: '健康保健', count: 189 },
    ],
  },
  {
    id: 'toys',
    slug: 'toys',
    name: '玩具儿童',
    icon: '🧸',
    count: countBySlug('toys') || 1,
    subcategories: [
      { id: 'kids-toys', slug: 'kids-toys', name: '儿童玩具', count: 445 },
      { id: 'educational', slug: 'educational', name: '教育玩具', count: 234 },
    ],
  },
]

export function findCategoryNode(slug?: string) {
  if (!slug || slug === 'all') return SIDEBAR_CATEGORIES[0]
  return SIDEBAR_CATEGORIES.find((c) => c.slug === slug)
}


