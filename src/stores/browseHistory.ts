import { ref } from 'vue'
import { defineStore } from 'pinia'
import { BROWSE_HISTORY_STORAGE_KEY } from '@/constants/storage'
import type { ProductSummary } from '@/types/catalog'

const MAX_ENTRIES = 200

export interface BrowseHistoryEntry {
  productId: string
  name: string
  imageUrl: string
  sku?: string
  supplyPrice?: number
  stock?: number
  viewCount: number
  lastViewedAt: number
  firstViewedAt: number
}

function isValidEntry(value: unknown): value is BrowseHistoryEntry {
  if (!value || typeof value !== 'object') return false
  const item = value as BrowseHistoryEntry
  return Boolean(item.productId) && typeof item.lastViewedAt === 'number'
}

function readEntries(): BrowseHistoryEntry[] {
  try {
    const raw = localStorage.getItem(BROWSE_HISTORY_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.filter(isValidEntry)
  } catch {
    return []
  }
}

export const useBrowseHistoryStore = defineStore('browseHistory', () => {
  const entries = ref<BrowseHistoryEntry[]>(readEntries())

  function persist() {
    try {
      localStorage.setItem(BROWSE_HISTORY_STORAGE_KEY, JSON.stringify(entries.value))
    } catch {
      /* ignore quota / private mode */
    }
  }

  function recordVisit(product: Pick<ProductSummary, 'id' | 'name' | 'imageUrl' | 'sku' | 'supplyPrice' | 'stock'>) {
    const productId = String(product.id || '').trim()
    if (!productId) return

    const now = Date.now()
    const existing = entries.value.find((item) => item.productId === productId)
    const next: BrowseHistoryEntry = existing
      ? {
          ...existing,
          name: product.name || existing.name,
          imageUrl: product.imageUrl || existing.imageUrl,
          sku: product.sku || existing.sku,
          supplyPrice: product.supplyPrice ?? existing.supplyPrice,
          stock: product.stock ?? existing.stock,
          viewCount: (existing.viewCount || 1) + 1,
          lastViewedAt: now,
        }
      : {
          productId,
          name: product.name || '',
          imageUrl: product.imageUrl || '',
          sku: product.sku,
          supplyPrice: product.supplyPrice,
          stock: product.stock,
          viewCount: 1,
          lastViewedAt: now,
          firstViewedAt: now,
        }

    entries.value = [next, ...entries.value.filter((item) => item.productId !== productId)].slice(0, MAX_ENTRIES)
    persist()
  }

  function remove(productId: string) {
    entries.value = entries.value.filter((item) => item.productId !== productId)
    persist()
  }

  function removeMany(productIds: string[]) {
    const idSet = new Set(productIds)
    entries.value = entries.value.filter((item) => !idSet.has(item.productId))
    persist()
  }

  function clear() {
    entries.value = []
    persist()
  }

  return {
    entries,
    recordVisit,
    remove,
    removeMany,
    clear,
  }
})
