import { computed, ref,onMounted } from 'vue'
import { defineStore } from 'pinia'

import request from '@/utils/request'
import type { ApiResult } from '@/types/api'
import type { ProductSummary } from '@/types/catalog'



export interface FavoriteItem {
  id?: number
  skuId: string | number
  sku?: string | null
  name: string
  imageUrl: string
  currencyCode: string
  symbol: string
  cateName: string
  mid?: string
  price?: number
  stockQuantity?: number
  stockMark?: string
  retailPrice?: number
  shippingFrom?: string
  saleStatus?: number
}


function mapApiItemToEntry(item: FavoriteItem): FavoriteEntry {
  const skuId = String(item.skuId ?? item.id ?? '')
  return {
    key: resolveFavoriteKey(skuId, item.sku),
    skuId,
    sku: item.sku || undefined,
    name: item.name || '',
    imageUrl: item.imageUrl || '',
    mid: item.mid,
    supplyPrice: item.price,
    retailPrice: item.retailPrice,
    currencyCode: item.currencyCode,
    cateName: item.cateName,
    symbol: item.symbol,
    stock: item.stockQuantity ?? 0,
    stockMark: item.stockMark,
    shippingFrom: item.shippingFrom,
  }
}


/** 收藏条目 */
export interface FavoriteEntry {
  /** 唯一键：skuId 或 skuId_sku */
  key: string
  skuId: string
  sku?: string
  name: string
  imageUrl: string
  currencyCode: string
  cateName: string
  symbol: string
  mid?: string
  supplyPrice?: number
  retailPrice?: number
  stock?: number
  stockQuantity?: number
  stockMark?: string
  shippingFrom?: string
}


export function fetchFavorites(pageNum = 1, pageSize = 30, keyword?: string) {
  const params: Record<string, unknown> = { pageNum, pageSize }
  if (keyword) params.keyword = keyword
  return request.get<unknown, ApiResult<{ records: FavoriteItem[]; total: number }>>(
      '/mallapi/skuFavorite/list',
      { params, silent: true }
  )
      .then((res) => {
        const inner = (res as any).data ?? res
        const records = Array.isArray(inner)
            ? inner
            : (inner && Array.isArray(inner.records) ? inner.records : [])
        const total = inner?.total ?? records.length
        return { records: records as FavoriteItem[], total }
      })
}


export function addFavorite(data: { skuId: string; sku?: string | null }) {
  return request.post<unknown, ApiResult<void>>('/mallapi/skuFavorite/add', data)
}

export function removeFavorite(data: { skuId: string; sku?: string | null }) {
  return request.post<unknown, ApiResult<void>>('/mallapi/skuFavorite/remove', data)
}

export function batchAddFavorite(skuIds: string[]) {
  return request.post<unknown, ApiResult<void>>('/mallapi/skuFavorite/batchAdd', { skuIds })
}

export function resolveFavoriteKey(skuId: string, sku?: string | null) {
  const s = sku?.trim()
  return s ? `${skuId}_${s}` : skuId
}

function toEntry(
    product: ProductSummary,
    sku?: string | null,
    extras?: Partial<Pick<FavoriteEntry, 'imageUrl' | 'supplyPrice' | 'retailPrice' | 'stock'>>,
): FavoriteEntry {
  const s = sku?.trim() || undefined
  return {
    key: resolveFavoriteKey(product.id, s),
    skuId: product.id,
    sku: s,
    name: product.name,
    imageUrl: extras?.imageUrl || product.imageUrl,
    mid: product.mid,
    supplyPrice: extras?.supplyPrice ?? product.supplyPrice,
    retailPrice: extras?.retailPrice ?? product.retailPrice,
    stock: extras?.stock ?? product.stock,
    stockMark: product.stockMark,
    shippingFrom: product.shippingFrom,
  }
}



export const useFavoritesStore = defineStore('favorites', () => {
  const entries = ref<FavoriteEntry[]>([])
  const loaded = ref(false)
  const total = ref(0)
  const page = ref(1)
  const pageSize = ref(20)

  const count = computed(() => entries.value.length)

  const isFavorite = (productId: string) =>
      entries.value.some((e) => String(e.skuId) === String(productId))

  const isFavoriteSku = (skuId: string, sku?: string | null) => {
    const key = resolveFavoriteKey(skuId, sku)
    return entries.value.some((e) => e.key === key)
  }

  const productIds = computed(() => [...new Set(entries.value.map((e) => e.skuId))])

  async function loadFavorites() {
    if (loaded.value) return
    try {
      const { records, total: apiTotal } = await fetchFavorites(1, 9999)
      entries.value = records.map(mapApiItemToEntry)
      total.value = apiTotal
      loaded.value = true
    } catch (err) {
      console.error('[favorites] loadFavorites失败:', err)
      entries.value = []
    }
  }
  async function refreshFavorites(pageNum?: number, size?: number, keyword?: string) {
    try {
      const pn = pageNum ?? page.value
      const ps = size ?? pageSize.value
      const { records, total: apiTotal } = await fetchFavorites(pn, ps, keyword)

      console.log('[favorites] refreshFavorites - records:', records.length, 'total:', apiTotal)

      entries.value = records.map(mapApiItemToEntry)
      total.value = apiTotal
      page.value = pn
      pageSize.value = ps
      loaded.value = true

      console.log('[favorites] entries after map:', entries.value.length)
    } catch (err) {
      console.error('[favorites] refreshFavorites失败:', err)
      entries.value = []
    }
  }
  function toggle(product: ProductSummary) {
    const id = String(product.id)
    if (isFavorite(id)) {
      entries.value = entries.value.filter((e) => String(e.skuId) !== id)
      void removeFavorite({ skuId: id })
      return false
    }
    const entry = toEntry({ ...product, id } as ProductSummary)
    entries.value.push(entry)
    void addFavorite({ skuId: entry.skuId, sku: entry.sku })
    return true
  }


  function batchAdd(products: ProductSummary[]) {
    const newProducts = products.filter((p) => !isFavorite(p.id))
    if (newProducts.length === 0) return 0
    const newEntries = newProducts.map((p) => {
      const id = String(p.id)
      return toEntry({ ...p, id } as ProductSummary)
    })
    entries.value.push(...newEntries)
    const skuIds = newEntries.map((e) => e.skuId)
    void batchAddFavorite(skuIds)
    return newProducts.length
  }

  function toggleSku(
      product: ProductSummary,
      variant: {
        sku?: string
        imageUrl?: string
        price?: number
        stockQuantity?: number
      },
  ) {
    const sku = variant.sku?.trim()
    if (!sku) {
      return toggle(product)
    }
    const key = resolveFavoriteKey(product.id, sku)
    const idx = entries.value.findIndex((e) => e.key === key)
    if (idx >= 0) {
      entries.value.splice(idx, 1)
      void removeFavorite({ skuId: product.id, sku })
      return false
    }
    const entry: FavoriteEntry = {
      key,
      skuId: product.id,
      sku,
      name: product.name,
      imageUrl: variant.imageUrl || product.imageUrl,
      mid: product.mid,
      supplyPrice: variant.price,
      retailPrice: product.retailPrice,
      stock: variant.stockQuantity,
      stockMark: product.stockMark,
      shippingFrom: product.shippingFrom,
    }
    entries.value.push(entry)
    void addFavorite({ skuId: entry.skuId, sku: entry.sku })
    return true
  }

  function remove(keyOrSkuId: string) {
    const entry = entries.value.find(
        (e) => e.key === keyOrSkuId || e.skuId === keyOrSkuId,
    )
    entries.value = entries.value.filter(
        (e) => e.key !== keyOrSkuId && e.skuId !== keyOrSkuId,
    )
    if (entry) void removeFavorite({ skuId: entry.skuId, sku: entry.sku })
  }

  function removeEntry(key: string) {
    const entry = entries.value.find((e) => e.key === key)
    entries.value = entries.value.filter((e) => e.key !== key)
    if (entry) void removeFavorite({ skuId: entry.skuId, sku: entry.sku })
  }

  const items = computed(() =>
      entries.value.map((e): ProductSummary => ({
        id: e.skuId,
        name: e.name,
        mid: e.mid,
        imageUrl: e.imageUrl,
        sku: e.sku,
        supplyPrice: e.supplyPrice,
        retailPrice: e.retailPrice,
        stock: e.stock,
        stockMark: e.stockMark,
        shippingFrom: e.shippingFrom,
      })),
  )

  return {
    entries,
    productIds,
    count,
    items,
    loaded,
    total,
    page,
    pageSize,
    isFavorite,
    isFavoriteSku,
    loadFavorites,
    refreshFavorites,
    toggle,
    toggleSku,
    batchAdd,
    remove,
    removeEntry,
  }
})