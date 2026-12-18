import type { CartItem } from '@/types/order'

export type CartStockSource = Pick<CartItem, 'stock'> & {
  stockQuantity?: number | string | null
  totalStock?: number | string | null
  skuStock?: number | string | null
  availableStock?: number | string | null
  [key: string]: unknown
}

const STOCK_KEYS = [
  'stock',
  'stockQuantity',
  'totalStock',
  'skuStock',
  'availableStock',
  'stockNum',
  'stockQty',
  'inventory',
  'remainStock',
  'surplusStock',
  'realStock',
  'availableNum',
  'goodsStock',
  'stock_quantity',
  'total_stock',
  'sku_stock',
  'available_stock',
] as const

const NESTED_KEYS = [
  'sku',
  'skuVo',
  'skuInfo',
  'skuDTO',
  'product',
  'variant',
  'skuVariant',
] as const

function toStockNumber(value: unknown): number | undefined {
  if (value == null || value === '') return undefined
  const num = Number(value)
  return Number.isFinite(num) ? num : undefined
}

function collectStockValues(source: Record<string, unknown>): number[] {
  const values: number[] = []
  for (const key of STOCK_KEYS) {
    const num = toStockNumber(source[key])
    if (num != null) values.push(num)
  }
  return values
}

export function resolveCartItemStock(item: CartStockSource): number | undefined {
  const record = item as Record<string, unknown>
  const values = collectStockValues(record)
  for (const key of NESTED_KEYS) {
    const nested = record[key]
    if (nested && typeof nested === 'object') {
      values.push(...collectStockValues(nested as Record<string, unknown>))
    }
  }
  if (!values.length) return undefined
  return Math.min(...values)
}

export function isCartItemDelisted(item: Pick<CartItem, 'saleStatus'>) {
  return item.saleStatus != null && Number(item.saleStatus) === 0
}

export function isCartItemOutOfStock(item: CartStockSource) {
  const stock = resolveCartItemStock(item)
  return stock != null && stock <= 0
}

export function isCartItemUnavailable(item: Pick<CartItem, 'saleStatus'> & CartStockSource) {
  return isCartItemDelisted(item) || isCartItemOutOfStock(item)
}
