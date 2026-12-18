import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { BROWSE_HISTORY_STORAGE_KEY } from '@/constants/storage'
import { useBrowseHistoryStore } from './browseHistory'

describe('browseHistory store', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  it('records a new product visit and persists it', () => {
    const store = useBrowseHistoryStore()
    store.recordVisit({
      id: 'sku-1',
      name: 'Test Product',
      imageUrl: 'https://example.com/a.png',
      sku: 'SKU-1',
      supplyPrice: 12,
      stock: 8,
    })

    expect(store.entries).toHaveLength(1)
    expect(store.entries[0]).toMatchObject({
      productId: 'sku-1',
      name: 'Test Product',
      sku: 'SKU-1',
      viewCount: 1,
    })
    expect(JSON.parse(localStorage.getItem(BROWSE_HISTORY_STORAGE_KEY) || '[]')).toHaveLength(1)
  })

  it('increments view count and moves the product to the top on repeat visits', () => {
    const store = useBrowseHistoryStore()
    store.recordVisit({ id: 'a', name: 'A', imageUrl: '' })
    store.recordVisit({ id: 'b', name: 'B', imageUrl: '' })
    store.recordVisit({ id: 'a', name: 'A updated', imageUrl: 'https://example.com/a.png' })

    expect(store.entries).toHaveLength(2)
    expect(store.entries[0].viewCount + store.entries[1].viewCount).toBe(3)
    expect(store.entries[0]).toMatchObject({
      productId: 'a',
      name: 'A updated',
      viewCount: 2,
    })
    expect(store.entries[1].productId).toBe('b')
  })

  it('removes selected records and can clear all', () => {
    const store = useBrowseHistoryStore()
    store.recordVisit({ id: 'a', name: 'A', imageUrl: '' })
    store.recordVisit({ id: 'b', name: 'B', imageUrl: '' })
    store.recordVisit({ id: 'c', name: 'C', imageUrl: '' })

    store.removeMany(['a', 'c'])
    expect(store.entries.map((item) => item.productId)).toEqual(['b'])

    store.clear()
    expect(store.entries).toHaveLength(0)
    expect(JSON.parse(localStorage.getItem(BROWSE_HISTORY_STORAGE_KEY) || '[]')).toEqual([])
  })
})
