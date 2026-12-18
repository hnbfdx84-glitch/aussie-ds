import request from '@/utils/request'
import type { ProductSummary } from '@/types/catalog'

export function fetchFavorites() {
  return request.get<unknown, ProductSummary[]>('/favorites', { silent: true })
}

export function syncFavorites(productIds: string[]) {
  return request.put('/favorites', { productIds })
}