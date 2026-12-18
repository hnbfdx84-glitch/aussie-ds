import type { ProductCardData } from '@/components/product/ProductCard.vue'
import type { ProductSummary } from '@/types/catalog'
import { displayCurrency } from '@/utils/currencyDisplay'

type ProductListRaw = ProductSummary & {
  totalStock?: number | string | null
  stockQuantity?: number | string | null
}

/** 兼容列表接口多种库存字段命名 */
export function resolveProductStock(product: ProductListRaw): number | undefined {
  const candidates = [product.stock, product.stockQuantity, product.totalStock]
  for (const value of candidates) {
    if (value == null || value === '') continue
    const num = Number(value)
    if (!Number.isNaN(num)) return num
  }
  return undefined
}

/** 将列表/接口商品数据统一为 ProductCard 展示字段（与首页一致） */
export function toProductCardData(product: ProductSummary): ProductCardData {
  const minPrice = product.minPrice ?? product.supplyPrice
  const maxPrice = product.maxPrice ?? minPrice ?? product.supplyPrice
  const stock = resolveProductStock(product)

  return {
    id: product.id,
    name: product.name,
    mid: product.mid ?? product.id,
    imageUrl: product.imageUrl,
    sku: product.sku,
    slug: product.slug,
    supplyPrice: product.supplyPrice,
    retailPrice: product.retailPrice,
    minPrice: minPrice ?? undefined,
    maxPrice: maxPrice ?? undefined,
    currencyCode: displayCurrency(product.currencyCode),
    stock,
    stockMark: product.stockMark,
    sales: product.sales,
    shippingFrom: product.shippingFrom,
    isBestseller: product.isBestseller,
    isPreorder: product.isPreorder
  }
}

export function mapProductCardList(products: ProductSummary[]): ProductCardData[] {
  return products.map(toProductCardData)
}
