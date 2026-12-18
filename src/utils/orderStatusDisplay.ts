import type { OrderStatus } from '@/types/order'
import { getLocale, tInLocale } from '@/i18n'
import type { Locale } from '@/i18n/types'

export type OrderStatusDisplay = {
  label: string
  class: string
  icon: string
}

const FALLBACK_STATUS: OrderStatus = 'PENDING'

const ORDER_STATUS_META: Record<OrderStatus, Omit<OrderStatusDisplay, 'label'> & { labelKey: string }> = {
  PENDING: { labelKey: 'dashboard.statusPending', class: 'status--red', icon: '⏳' },
  UNSHIPPED: { labelKey: 'dashboard.statusUnshipped', class: 'status--orange', icon: '📦' },
  SHIPPED: { labelKey: 'dashboard.statusShipped', class: 'status--green', icon: '🚚' },
  CANCELLED: { labelKey: 'dashboard.statusCancelled', class: 'status--gray', icon: '✕' },
}

function resolveStatus(status?: string): OrderStatus {
  const key = String(status || '').toUpperCase() as OrderStatus
  return ORDER_STATUS_META[key] ? key : FALLBACK_STATUS
}

export function getOrderStatusDisplay(status?: string, locale?: string): OrderStatusDisplay {
  const resolved = resolveStatus(status)
  const meta = ORDER_STATUS_META[resolved]
  const lang: Locale = locale === 'en-US' ? 'en-US' : locale === 'zh-CN' ? 'zh-CN' : getLocale()
  return {
    label: tInLocale(meta.labelKey, lang),
    class: meta.class,
    icon: meta.icon,
  }
}

export const ORDER_STATUS_DISPLAY: Record<OrderStatus, OrderStatusDisplay> = {
  PENDING: getOrderStatusDisplay('PENDING', 'zh-CN'),
  UNSHIPPED: getOrderStatusDisplay('UNSHIPPED', 'zh-CN'),
  SHIPPED: getOrderStatusDisplay('SHIPPED', 'zh-CN'),
  CANCELLED: getOrderStatusDisplay('CANCELLED', 'zh-CN'),
}
