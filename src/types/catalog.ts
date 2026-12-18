import type {SkuAttr, SkuFreightZones} from "@/admin-console/api/product.ts";

export type MarketingBadgeType = 'default' | 'primary' | 'success' | 'warning' | 'danger' | 'info'

export interface MarketingCategoryItem {
    id: number | string
    cateName?: string
  cateCode: string
    sortIndex?: number | null
    icon?: string
    locationType?: number
    enableFlag?: number
  badge?: string
  badgeType?: MarketingBadgeType
    translations?: Record<string, string>
}

export interface SkuCategoryItem{
  id: number
  parentId?: number
  cateName: string
  cateCode?: string
  childrenList?: SkuCategoryItem[]
}

export interface SkuCategoryCount{
  cateMap: Record<number, SkuCategoryCountItem>
}

export interface SkuCategoryCountItem {
  id: number
  parentId: number
  cateName: string
  skuCount: string
}


export interface CategoryItem {
  id: string
  slug: string
  name: string
  nameEn?: string
  imageUrl: string
}

export interface ProductSummary {
  id: string
  name: string
  mid?: string
  barcode?: string
  imageUrl: string
  slug?: string
  sku?: string
  supplyPrice?: number
  retailPrice?: number
  currencyCode?: string
  cateName?: string
  symbol?: string
  minPrice?: number
  maxPrice?: number
  stock?: number
  stockQuantity?: number
  totalStock?: number
  /** 库存标识文案，来自 /mallapi/sku/list 的 stockMark 字段（如 In Stock / Out of Stock） */
  stockMark?: string
  sales?: number
  categorySlug?: string
  isBestseller?: boolean
  isPreorder?: boolean
  shippingFrom?: string
  rank?: number
  /** 品牌。详情页只读展示，缺省时显示占位 */
  brand?: string | null
}

export interface ProductSpecItem {
  label: string
  value: string
}

export interface ProductDescriptionDetail {
  summary: string
  highlights: string[]
  paragraphs: string[]
  includes?: string[]
}

export interface ProductShippingDetail {
  warehouse: string
  processingTime: string
  deliveryTime: string
  carriers: string[]
  regions: { region: string; time: string; note?: string }[]
  notes: string[]
}

export interface ImageItem{
  id:number
  url:string
  defaultFlag:number
}

export type ProductVariantDimensionKey = 'color' | 'size' | 'material'

export interface ProductVariantOption {
  value: string
  label: string
}

export interface ProductVariantDimension {
  key: ProductVariantDimensionKey
  label: string
  options: ProductVariantOption[]
}

export interface ProductSkuVariant {
  sku: string
  color: string
  size: string
  material: string
  stock: number
  supplyPrice?: number
  retailPrice?: number
  imageUrl?: string
}

export interface ProductVariantConfig {
  dimensions: ProductVariantDimension[]
  variants: ProductSkuVariant[]
}

export interface ProductDetail extends ProductSummary, SkuFreightZones {
  description?: string
  images?: ImageItem[]
  specs?: ProductSpecItem[]
  techSpecs?: ProductSpecItem[]
  boxSpecs?: ProductSpecItem[]
  descriptionDetail?: ProductDescriptionDetail
  shippingDetail?: ProductShippingDetail
  profitMargin?: number
  breadcrumbs?: SkuCategoryItem []
  skuAttrs?: SkuAttr []
  variants?: any []
  detail?: {
    skuDesc?: string
    techSpecs?: string
    shippingInfo?: string
  },
  /** 产品描述 Tab 详情图 */
  zimageList?: string[]
  subImages?: string[]
  similarSkus?: ProductSummary[]
 }

/** 列表页高级筛选（快速筛选 / 价格） */
export interface ProductAdvancedFilters {
  inStock?: boolean
  bestseller?: boolean
  freeShip?: boolean
  preorder?: boolean
  priceMin?: number
  priceMax?: number
}

export interface ProductListParams {
  pageNum?: number
  pageSize?: number
  category?: string
  sub?: string
  filter?: string
  q?: string
  skus?: string | string[]
  sort?: 'default' | 'price_asc' | 'price_desc' | 'sales' | 'newest'
  inStock?: boolean | number | string
  bestseller?: boolean | number | string
  freeShip?: boolean | number | string
  preorder?: boolean | number | string
  priceMin?: number
  priceMax?: number
}
