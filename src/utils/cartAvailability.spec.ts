import { describe, expect, it } from 'vitest'
import {
  isCartItemDelisted,
  isCartItemOutOfStock,
  isCartItemUnavailable,
  resolveCartItemStock,
} from './cartAvailability'

describe('cartAvailability', () => {
  it('treats saleStatus 0 as delisted', () => {
    expect(isCartItemDelisted({ saleStatus: 0 })).toBe(true)
    expect(isCartItemDelisted({ saleStatus: 1 })).toBe(false)
    expect(isCartItemDelisted({})).toBe(false)
    expect(isCartItemDelisted({ saleStatus: '0' as unknown as number })).toBe(true)
  })

  it('treats stock 0 or below as out of stock', () => {
    expect(isCartItemOutOfStock({ stock: 0 })).toBe(true)
    expect(isCartItemOutOfStock({ stock: -1 })).toBe(true)
    expect(isCartItemOutOfStock({ stock: 1 })).toBe(false)
    expect(isCartItemOutOfStock({})).toBe(false)
    expect(isCartItemOutOfStock({ stock: null as unknown as number })).toBe(false)
    expect(isCartItemOutOfStock({ stock: '0' as unknown as number })).toBe(true)
    expect(isCartItemOutOfStock({ stockQuantity: 0 })).toBe(true)
    expect(isCartItemOutOfStock({ totalStock: 0 })).toBe(true)
  })

  it('resolves stock from compatible fields', () => {
    expect(resolveCartItemStock({ stockQuantity: 8 })).toBe(8)
    expect(resolveCartItemStock({ stock: 3, stockQuantity: 8 })).toBe(3)
    expect(resolveCartItemStock({ stock: 10, skuStock: 0 })).toBe(0)
    expect(resolveCartItemStock({ skuVo: { stockQuantity: 0 } })).toBe(0)
    expect(resolveCartItemStock({ stock_quantity: 0 })).toBe(0)
  })

  it('blocks checkout for delisted or zero-stock items', () => {
    expect(isCartItemUnavailable({ saleStatus: 0, stock: 10 })).toBe(true)
    expect(isCartItemUnavailable({ saleStatus: 1, stock: 0 })).toBe(true)
    expect(isCartItemUnavailable({ saleStatus: 1, stockQuantity: 0 })).toBe(true)
    expect(isCartItemUnavailable({ saleStatus: 1, skuStock: 0 })).toBe(true)
    expect(isCartItemUnavailable({ saleStatus: 1, stock: 3 })).toBe(false)
  })
})
