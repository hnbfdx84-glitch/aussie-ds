import type { OrderStatus } from '@/types/order'

const ORDER_STATUS_ALIASES: Record<string, OrderStatus> = {
  '1': 'PENDING',
  pending: 'PENDING',
  unpaid: 'PENDING',
  to_pay: 'PENDING',
  topay: 'PENDING',
  '2': 'UNSHIPPED',
  paid: 'UNSHIPPED',
  unshipped: 'UNSHIPPED',
  processing: 'UNSHIPPED',
  to_ship: 'UNSHIPPED',
  toship: 'UNSHIPPED',
  '3': 'SHIPPED',
  shipped: 'SHIPPED',
  delivering: 'SHIPPED',
  delivered: 'SHIPPED',
  '5': 'CANCELLED',
  cancelled: 'CANCELLED',
  canceled: 'CANCELLED',
}

export function normalizeOrderStatus(status: unknown): OrderStatus {
  if (typeof status === 'string') {
    const normalized = ORDER_STATUS_ALIASES[status.trim().toLowerCase()]
    if (normalized) return normalized
    const upper = status.trim().toUpperCase()
    if (['PENDING', 'UNSHIPPED', 'SHIPPED', 'CANCELLED'].includes(upper)) {
      return upper as OrderStatus
    }
  }
  if (typeof status === 'number') {
    const normalized = ORDER_STATUS_ALIASES[String(status)]
    if (normalized) return normalized
  }
  return 'PENDING'
}
