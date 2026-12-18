import { reactive } from 'vue'
import type { Order } from '@/types/order'

export interface PayTarget {
  id: number
  orderId: string
  totalAmount: number
  currency?: string
}

export const payDialogState = reactive({
  visible: false,
  orders: [] as PayTarget[],
})

let refresh: (() => void) | null = null

export function setPayRefresh(fn: (() => void) | null) {
  refresh = fn
}

export function notifyPayFinished() {
  payDialogState.visible = false
  refresh?.()
}

export function openPayDialog(orders: Order[], onFinished?: () => void) {
  const targets: PayTarget[] = []
  for (const order of orders) {
    const id = Number(order.id)
    if (!Number.isFinite(id)) continue
    targets.push({
      id,
      orderId: String(order.orderId || id),
      totalAmount: Number(order.totalAmount ?? 0),
      currency: order.currency,
    })
  }
  if (!targets.length) return false
  if (onFinished) refresh = onFinished
  payDialogState.orders = targets
  payDialogState.visible = true
  return true
}
