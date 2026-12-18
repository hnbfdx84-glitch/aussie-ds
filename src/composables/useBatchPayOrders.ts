import { ref } from 'vue'
import { ElMessage } from 'element-plus'
import { useI18n } from 'vue-i18n'
import { openPayDialog } from '@/composables/payDialog'
import type { Order } from '@/types/order'
import { isPayExpired } from '@/composables/usePayCountdown'

export function isPendingPayableOrder(order: Order) {
  const pending = ['PENDING', '0'].includes(String(order.status))
  const unpaidOrFailed = ['UNPAID', 'FAILED', '0', '2'].includes(String(order.payStatus ?? 'UNPAID'))
  return pending && unpaidOrFailed
}

export function useBatchPayOrders() {
  const { t } = useI18n()
  const batchPaying = ref(false)

  async function paySelectedOrders(selected: Order[], onAlreadyPaid: () => Promise<void> | void) {
    if (!selected.length) {
      ElMessage.warning(t('dashboard.pleaseSelectOrders'))
      return
    }
    const payable = selected.filter(isPendingPayableOrder)
    if (!payable.length || payable.length !== selected.length) {
      ElMessage.warning(t('dashboard.batchPayOnlyPending'))
      return
    }
    if (payable.some((order) => isPayExpired(order.payExpireAt))) {
      ElMessage.warning(t('dashboard.batchPayExpired'))
      return
    }
    const currencies = new Set(
      payable.map((order) => String(order.currency || 'AUD').trim().toUpperCase()),
    )
    if (currencies.size > 1) {
      ElMessage.warning(t('dashboard.batchPaySameCurrency'))
      return
    }
    openPayDialog(payable, () => {
      void onAlreadyPaid()
    })
  }

  return { batchPaying, paySelectedOrders }
}
