<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Back, CopyDocument, Delete, Edit, Wallet, RefreshRight, Remove, WarningFilled } from '@element-plus/icons-vue'
import { deleteMallOrders, fetchOrderById, invalidateMallOrders, recreateCancelledOrder, updatePendingOrder } from '@/api/orders'
import AvailableBalanceBar from '@/components/order/AvailableBalanceBar.vue'
import { openPayDialog } from '@/composables/payDialog'
import type { Fulfillment, Order, UpdateOrderPayload } from '@/types/order'
import { getOrderStatusDisplay } from '@/utils/orderStatusDisplay'
import { formatOrderPrice as formatOrderPriceByCurrency, calcItemPayableAmount, hasPositiveAmount } from '@/utils/orderPrice'
import { formatTrack718Time, getTrack718StatusText, getTrack718StatusTone } from '@/utils/track718'
import { copyToClipboard } from '@/utils/clipboard'
import OrderLogTimeline from '@/components/order/OrderLogTimeline.vue'
import OrderInfoEditDialog from '@/components/order/OrderInfoEditDialog.vue'
import { useI18n } from 'vue-i18n'
import Track718MoreDrawer from '@/components/order/Track718MoreDrawer.vue'
import PayCountdown from '@/components/order/PayCountdown.vue'
import { isPayExpired, usePayClock } from '@/composables/usePayCountdown'
import { useSeo } from '@/composables/useSeo'
import { orderPageDescription } from '@/utils/pageTitles'

const route = useRoute()
const router = useRouter()

const loading = ref(true)
const order = ref<Order | null>(null)
const logTimelineRef = ref<{ reload?: () => void } | null>(null)
const { t, locale } = useI18n()
const { applyContentDescription } = useSeo()
const payNow = usePayClock()
const invalidateDialogVisible = ref(false)
const invalidateSubmitting = ref(false)
const invalidateReason = ref('BUYER_CANCELLED')
const invalidateCustomReason = ref('')
const recreating = ref(false)
const deleting = ref(false)
const paying = ref(false)
const editVisible = ref(false)
const editSubmitting = ref(false)
const track718DrawerVisible = ref(false)
const track718TrackingNumber = ref('')

const invalidateReasonOptions = computed(() => [
  { label: t('orderDetail.cancelReasonDuplicate'), value: 'DUPLICATE' },
  { label: t('orderDetail.cancelReasonBuyerCancelled'), value: 'BUYER_CANCELLED' },
  { label: t('orderDetail.cancelReasonRiskControl'), value: 'RISK_CONTROL' },
  { label: t('orderDetail.cancelReasonOrderError'), value: 'ORDER_ERROR' },
  { label: t('orderDetail.cancelReasonNoReason'), value: 'NO_REASON' },
  { label: t('orderDetail.cancelReasonOther'), value: 'OTHER' },
])

const cancelReasonLabelMap = computed(() => Object.fromEntries(
    invalidateReasonOptions.value.map((item) => [item.value, item.label]),
))

const payExpired = computed(() => isPayExpired(order.value?.payExpireAt, payNow.value))

const canPay = computed(() => {
  const status = order.value?.status
  const payStatus = order.value?.payStatus
  const pending = ['PENDING', '0'].includes(String(status))
  const unpaidOrFailed = ['UNPAID', 'FAILED', '0', '2'].includes(String(payStatus ?? 'UNPAID'))
  return pending && unpaidOrFailed && !payExpired.value
})

const hasCancelRequest = computed(() => {
  if (!order.value) return false
  if (order.value.isCancelRequest === true) return true
  return !!order.value.cancellation
})

const isPendingOrder = computed(() => ['PENDING', '0'].includes(String(order.value?.status)))

const canCancel = computed(() => String(order.value?.status) === 'UNSHIPPED' && !hasCancelRequest.value)

const canDelete = computed(() => isPendingOrder.value)

const paymentStatusText = computed(() => {
  const status = order.value?.payStatus
  if (!status) return '—'
  if (status === 'UNPAID' || status === '0') return t('orderDetail.payStatusUnpaid')
  if (status === 'FAILED' || status === '2') return t('orderDetail.payStatusFailed')
  if (status === 'CLOSED' || status === '3') return t('orderDetail.payStatusClosed')
  if (status === 'SUCCESS' || status === '1') return t('orderDetail.payStatusPaid')
  return t('orderDetail.payStatusPaid')
})

const refundStatusText = computed(() => {
  const status = order.value?.refundStatus
  if (!status || status === 'NONE' || status === '0') return t('orderDetail.refundStatusNone')
  if (status === 'FULL' || status === '2') return t('orderDetail.refundStatusFull')
  if (status === 'PARTIAL' || status === '1') return t('orderDetail.refundStatusPartial')
  return t('orderDetail.refundStatusNone')
})

const totalFreight = computed(() => {
  if (!order.value) return 0
  if (order.value.totalSalesFreight != null && Number.isFinite(Number(order.value.totalSalesFreight))) {
    return Number(order.value.totalSalesFreight)
  }
  if (order.value.freight != null && Number.isFinite(Number(order.value.freight))) {
    return Number(order.value.freight)
  }
  return (order.value.items ?? []).reduce((sum, item) => sum + Number(item.salesFreight ?? 0), 0)
})

const orderDisplayNo = computed(() => {
  return order.value?.orderId || `DSO-${order.value?.id}`
})

const orderFlowSteps = computed(() => [
  t('orderDetail.orderFlowPending'),
  t('orderDetail.orderFlowUnshipped'),
  t('orderDetail.orderFlowShipped'),
])

const orderStepIndex = computed(() => {
  const status = String(order.value?.status)
  return { PENDING: 0, UNSHIPPED: 1, SHIPPED: 2, '0': 0, '1': 1, '2': 2, '3': 2 }[status] ?? 0
})

const isOrderCancelled = computed(() => {
  const status = String(order.value?.status)
  return status === 'CANCELLED' || status === '5'
})

const canRecreate = computed(() => isOrderCancelled.value && Boolean(order.value?.orderId))


const cancellationReasonText = computed(() => {
  const reason = order.value?.cancellation?.cancelReason
  if (!reason) return '—'
  return cancelReasonLabelMap.value[reason] || reason
})

const cancellationApplyTimeText = computed(() => {
  return formatDate(order.value?.cancellation?.requestTime)
})

watch(invalidateReason, (val) => {
  if (val !== 'OTHER') {
    invalidateCustomReason.value = ''
  }
})

let payCountdownReloadTimer: ReturnType<typeof setTimeout> | null = null

function onPayCountdownExpired() {
  if (payCountdownReloadTimer) return
  payCountdownReloadTimer = setTimeout(() => {
    payCountdownReloadTimer = null
    void reloadOrder()
  }, 1500)
}

onUnmounted(() => {
  if (payCountdownReloadTimer) clearTimeout(payCountdownReloadTimer)
})

function syncOrderSeo(current: Order | null) {
  if (!current) return
  const orderNo = String(current.orderId || current.id || route.params.id || '')
  applyContentDescription(orderPageDescription(orderNo, current.totalAmount, current.currency))
}

watch(order, (current) => syncOrderSeo(current))

async function reloadOrder() {
  const id = String(order.value?.orderId || route.params.id || '')
  if (!id) return
  order.value = await fetchOrderById(id)
  logTimelineRef.value?.reload?.()
}

async function confirmPayReturn(orderId: string) {
  const payResult = String(route.query.pay ?? '')
  if (!payResult) return

  // 回跳参数只触发中转/提示，不代表已付；清除 query 避免刷新重复处理
  const nextQuery = { ...route.query }
  delete nextQuery.pay
  delete nextQuery.session_id
  delete nextQuery.id

  if (payResult === 'cancel') {
    void router.replace({ query: nextQuery })
    ElMessage.info(t('orderDetail.payCancelled'))
    return
  }

  if (payResult !== 'success') {
    void router.replace({ query: nextQuery })
    return
  }

  // 支付成功 → 中转页（倒计时 / 手动返回原订单详情）；到账以 Webhook 为准
  const displayOrderId = order.value?.orderId || orderId
  const intentId = route.query.id ? String(route.query.id) : ''
  const sessionId = route.query.session_id
    ? String(route.query.session_id)
    : intentId.startsWith('int_') || intentId.startsWith('bco_')
      ? intentId
      : ''
  await router.replace({
    name: 'OrderPaymentSuccess',
    query: {
      orderId: displayOrderId,
      redirect: `/order/${encodeURIComponent(orderId)}`,
      ...(sessionId ? { session_id: sessionId } : {}),
    },
  })
}

onMounted(async () => {
  const id = route.params.id as string
  try {
    order.value = await fetchOrderById(id)
    await confirmPayReturn(id)
  } catch {
    void router.replace({ name: 'Orders' })
  } finally {
    loading.value = false
  }
})

watch(
  () => String(route.params.id || ''),
  async (id, prevId) => {
    if (!id || id === prevId || loading.value) return
    try {
      loading.value = true
      order.value = await fetchOrderById(id)
      logTimelineRef.value?.reload?.()
    } catch {
      ElMessage.error(t('orderDetail.fetchOrderFailed'))
    } finally {
      loading.value = false
    }
  },
)

function formatOrderPrice(amount: number, itemCurrencyCode?: string) {
  const currencyCode = itemCurrencyCode ?? order.value?.currency
  return formatOrderPriceByCurrency(amount, currencyCode)
}

function formatPriceOptional(amount?: number, itemCurrencyCode?: string) {
  return formatOrderPrice(amount ?? 0, itemCurrencyCode)
}

function formatNumberOptional(value?: number) {
  return value ?? 0
}

function formatDate(iso?: string) {
  if (!iso) return '—'
  const date = new Date(iso)
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  const seconds = String(date.getSeconds()).padStart(2, '0')
  return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`
}

function statusView(orderStatus?: string | number) {
  return getOrderStatusDisplay(String(orderStatus), locale.value)
}

function itemShippingStatusText(item: Order['items'][number]) {
  if (item.cancelFlag === true || item.cancelFlag === 1 || item.cancelFlag === '1') return t('orderDetail.shippingCancelled')
  const status = item.shippingStatus
  if (status === true || status === 1 || status === '1') return t('orderDetail.shippingShipped')
  if (status === false || status === 0 || status === '0') return t('orderDetail.shippingUnshipped')
  return t('orderDetail.shippingUnshipped')
}

function itemCancelledQty(item: Order['items'][number]) {
  const qty = Number(item.cancelledQty ?? 0)
  return Number.isFinite(qty) && qty > 0 ? Math.floor(qty) : 0
}

function itemShippingStatusClass(item: Order['items'][number]) {
  const text = itemShippingStatusText(item)
  if (text === t('orderDetail.shippingCancelled')) return 'is-cancelled'
  return text === t('orderDetail.shippingShipped') ? 'is-shipped' : 'is-unshipped'
}

function fulfillmentPackageLabel(fulfillment: Fulfillment, index: number) {
  return fulfillment.packageId || fulfillment.trackId || index + 1
}

function fulfillmentStatusText(fulfillment: Fulfillment) {
  return getTrack718StatusText(
    fulfillment.track718LastStatusCode,
    fulfillment.track718LastStatus,
    locale.value,
  )
}

function openTrack718More(fulfillment: Fulfillment) {
  const trackingNumber = fulfillment.trackingNumber?.trim()
  if (!trackingNumber) {
    ElMessage.warning(t('orderDetail.noTrackingNumberForTrack'))
    return
  }
  track718TrackingNumber.value = trackingNumber
  track718DrawerVisible.value = true
}

async function copyText(text?: string, label = t('orderDetail.copyContent')) {
  const content = String(text ?? '').trim()
  if (!content) {
    ElMessage.warning(t('orderDetail.copyEmpty', { label }))
    return
  }

  try {
    await copyToClipboard(content)
    ElMessage.success(t('orderDetail.copied', { label }))
  } catch {
    ElMessage.error(t('orderDetail.copyFailed'))
  }
}

const showLineShippingBadge = computed(() => {
  const status = order.value?.status
  return !['PENDING', '0'].includes(String(status))
})

function handlePay() {
  if (!order.value || payExpired.value) return
  const opened = openPayDialog([order.value], () => {
    void reloadOrder()
  })
  if (!opened) {
    ElMessage.error(t('orderDetail.orderIdMissing'))
  }
}


function openCancelDialog() {
  if (!canCancel.value) {
    if (hasCancelRequest.value) {
      ElMessage.warning(t('orderDetail.cancelAlreadyRequested'))
    }
    return
  }
  invalidateReason.value = 'BUYER_CANCELLED'
  invalidateCustomReason.value = ''
  invalidateDialogVisible.value = true
}

async function confirmCancelOrder() {
  if (!order.value) return
  const pkId = Number(order.value.id)
  if (!Number.isFinite(pkId)) {
    ElMessage.error(t('orderDetail.orderPkMissing'))
    return
  }
  if (invalidateReason.value === 'OTHER' && !invalidateCustomReason.value.trim()) {
    ElMessage.warning(t('orderDetail.cancelReasonOtherRequired'))
    return
  }

  try {
    invalidateSubmitting.value = true
    await invalidateMallOrders({
      ids: [pkId],
      cancelReason:
          invalidateReason.value === 'OTHER'
              ? invalidateCustomReason.value.trim()
              : invalidateReason.value,
    })
    invalidateDialogVisible.value = false
    invalidateCustomReason.value = ''
    await reloadOrder()
    ElMessage.success(t('orderDetail.cancelSuccess'))
  } catch (error: unknown) {
    invalidateDialogVisible.value = false
    await reloadOrder()
    const err = error as { message?: string }
    if (!err?.message) {
      ElMessage.error(t('orderDetail.cancelFailed'))
    }
  } finally {
    invalidateSubmitting.value = false
  }
}

async function handleDelete() {
  if (!order.value || !canDelete.value) return
  const pkId = Number(order.value.id)
  if (!Number.isFinite(pkId)) {
    ElMessage.error(t('orderDetail.orderPkMissingDelete'))
    return
  }
  try {
    await ElMessageBox.confirm(
        t('orderDetail.deleteConfirmMsg', { orderId: orderDisplayNo.value }),
        t('orderDetail.confirmDelete'),
        { type: 'error', confirmButtonText: t('orderDetail.confirmDelete'), cancelButtonText: t('orderDetail.close') },
    )
  } catch {
    return
  }
  try {
    deleting.value = true
    await deleteMallOrders({
      ids: [pkId],
      reason: 'USER_DELETE',
    })
    ElMessage.success(t('orderDetail.deleteSuccess'))
    void router.push({ name: 'Orders' })
  } catch (error: unknown) {
    const err = error as { message?: string }
    if (err?.message) return
  } finally {
    deleting.value = false
  }
}

async function handleRecreate() {
  if (!order.value || !canRecreate.value) return
  const orderId = String(order.value.orderId || '')
  if (!orderId) {
    ElMessage.error(t('orderDetail.orderIdMissingRecreate'))
    return
  }
  try {
    await ElMessageBox.confirm(
        t('orderDetail.recreateMsg', { orderId }),
        t('orderDetail.recreateTitle'),
        { type: 'warning', confirmButtonText: t('orderDetail.confirmRecreate'), cancelButtonText: t('orderDetail.close') },
    )
  } catch {
    return
  }
  try {
    recreating.value = true
    const newOrder = await recreateCancelledOrder(orderId)
    const newOrderId = String(newOrder.orderId || '')
    ElMessage.success(newOrderId ? t('orderDetail.recreateSuccess', { orderId: newOrderId }) : t('orderDetail.recreateSuccessNoId'))
    if (!newOrderId) return
    await router.replace({ name: 'OrderDetail', params: { id: newOrderId } })
    order.value = newOrder
    logTimelineRef.value?.reload?.()
  } catch (error: unknown) {
    const err = error as { message?: string }
    if (err?.message) return
  } finally {
    recreating.value = false
  }
}

function openEditDialog() {
  if (!isPendingOrder.value) {
    ElMessage.warning(t('orderDetail.editOnlyPending'))
    return
  }
  editVisible.value = true
}

async function saveOrderInfo(payload: UpdateOrderPayload) {
  const orderId = String(order.value?.orderId || '')
  if (!orderId) {
    ElMessage.error(t('orderDetail.orderIdMissingSave'))
    return
  }
  try {
    editSubmitting.value = true
    const updated = await updatePendingOrder(orderId, payload)
    order.value = updated
    editVisible.value = false
    logTimelineRef.value?.reload?.()
    ElMessage.success(t('orderDetail.orderInfoUpdated'))
  } catch {
    // 接口错误已由请求拦截器提示
  } finally {
    editSubmitting.value = false
  }
}
</script>

<template>
  <div v-loading="loading" class="order-detail container" :class="{ 'is-en': locale === 'en-US' }">
    <el-breadcrumb separator="/">
      <el-breadcrumb-item :to="{ name: 'Dashboard' }">{{ t('orderDetail.breadcrumbDashboard') }}</el-breadcrumb-item>
      <el-breadcrumb-item :to="{ name: 'Orders' }">{{ t('orderDetail.breadcrumbOrders') }}</el-breadcrumb-item>
      <el-breadcrumb-item>{{ orderDisplayNo }}</el-breadcrumb-item>
    </el-breadcrumb>

    <template v-if="order">
      <div class="order-detail__head">
        <div class="order-detail__head-main">
          <h1 class="order-detail__title-row">
            <span>
              {{ orderDisplayNo }}
              <el-button
                  link
                  type="primary"
                  :icon="CopyDocument"
                  :title="t('orderDetail.copyOrderId')"
                  @click="copyText(orderDisplayNo, t('orderDetail.copyOrderId'))"
              />
            </span>
            <span class="status-pill" :class="statusView(order.status).class">
              {{ statusView(order.status).icon }} {{ statusView(order.status).label }}
            </span>
            <PayCountdown
              v-if="order.payExpireAt"
              prominent
              :expire-at="order.payExpireAt"
              @expired="onPayCountdownExpired"
            />
          </h1>
          <div class="order-detail__head-meta">
            <span class="order-detail__meta-item">{{ t('orderDetail.orderTime') }}：{{ formatDate(order.createTime) }}</span>
            <span v-if="order.updateTime" class="order-detail__meta-item">{{ t('orderDetail.updateTime') }}：{{ formatDate(order.updateTime) }}</span>
            <span v-if="hasCancelRequest && !isOrderCancelled" class="order-detail__meta-item order-detail__meta-item--warn">
              <el-icon><WarningFilled /></el-icon>
              {{ t('orderDetail.cancelRequested') }}
            </span>
          </div>
          <div v-if="hasCancelRequest && !isOrderCancelled" class="order-detail__cancel-tip">
            <div class="order-detail__cancel-tip-row">
              <span>{{ t('orderDetail.cancelReason') }}：</span>
              <strong>{{ cancellationReasonText }}</strong>
            </div>
            <div class="order-detail__cancel-tip-row">
              <span>{{ t('orderDetail.cancelTime') }}：</span>
              <strong>{{ cancellationApplyTimeText }}</strong>
            </div>
          </div>
        </div>
      </div>

      <div class="order-detail__body">
        <div class="order-detail__main">
      <section class="order-detail__card order-detail__compact-card">
        <div class="order-detail__compact-head">
          <h3>{{ t('orderDetail.orderSummary') }}</h3>
          <div class="order-detail__flow order-detail__flow--summary">
            <template v-for="(step, index) in orderFlowSteps" :key="step">
              <div
                class="order-detail__flow-step"
                :class="{
                  'is-done': !isOrderCancelled && index < orderStepIndex,
                  'is-current': !isOrderCancelled && index === orderStepIndex,
                  'is-cancelled': isOrderCancelled
                }"
              >
                <span class="order-detail__flow-dot" />
                <span class="order-detail__flow-label">{{ step }}</span>
              </div>
              <span
                v-if="index < orderFlowSteps.length - 1"
                class="order-detail__flow-arrow"
                :class="{ 'is-done': !isOrderCancelled && index < orderStepIndex }"
              >
                →
              </span>
            </template>
          </div>
        </div>
        <div v-if="isOrderCancelled" class="order-detail__flow-cancelled">
          {{ t('orderDetail.orderCancelled') }}
        </div>
        <div class="order-detail__compact-grid">
          <div class="order-detail__compact-group">
            <h4>{{ t('orderDetail.orderAndPayment') }}</h4>
            <div class="order-detail__kv-list">
              <div v-if="order.platformOrderId" class="order-detail__kv-row">
                <span>{{ t('orderDetail.platformOrderId') }}</span>
                <strong>
                  {{ order.platformOrderId }}
                  <el-button
                      link
                      type="primary"
                      size="small"
                      :icon="CopyDocument"
                      :title="t('orderDetail.copyPlatformOrderId')"
                      @click="copyText(order.platformOrderId, t('orderDetail.copyPlatformOrderId'))"
                  />
                </strong>
              </div>
              <div v-if="order.createTime || order.createdAt" class="order-detail__kv-row">
                <span>{{ t('orderDetail.orderTime') }}</span>
                <strong>{{ formatDate(order.createTime || order.createdAt) }}</strong>
              </div>
              <div v-if="order.updateTime || order.updatedAt" class="order-detail__kv-row">
                <span>{{ t('orderDetail.updateTime') }}</span>
                <strong>{{ formatDate(order.updateTime || order.updatedAt) }}</strong>
              </div>
              <div v-if="order.totalAmount" class="order-detail__kv-row">
                <span>{{ t('orderDetail.orderTotalAmount') }}</span>
                <strong class="amount-highlight">{{ formatOrderPrice(order.totalAmount, order.currency) }}</strong>
              </div>
              <div class="order-detail__kv-row">
                <span>{{ t('orderDetail.totalFreight') }}</span>
                <strong class="amount-highlight amount-freight-text">{{ formatOrderPrice(totalFreight, order.currency) }}</strong>
              </div>
              <div v-if="order.totalPayAmount" class="order-detail__kv-row">
                <span>{{ t('orderDetail.paidAmount') }}</span>
                <strong class="amount-highlight">{{ formatOrderPrice(order.totalPayAmount, order.currency) }}</strong>
              </div>
              <div v-if="order.totalPayRefundAmount && order.totalPayRefundAmount > 0" class="order-detail__kv-row">
                <span>{{ t('orderDetail.refundAmount') }}</span>
                <strong class="refund-text">{{ formatOrderPrice(order.totalPayRefundAmount, order.currency) }}</strong>
              </div>
              <div v-if="hasPositiveAmount(order.totalDiscount)" class="order-detail__kv-row">
                <span>{{ t('orderDetail.discount') }}</span>
                <strong>{{ formatOrderPrice(order.totalDiscount, order.currency) }}</strong>
              </div>
              <div v-if="hasPositiveAmount(order.totalTax)" class="order-detail__kv-row">
                <span>{{ t('orderDetail.tax') }}</span>
                <strong>{{ formatOrderPrice(order.totalTax, order.currency) }}</strong>
              </div>
              <div v-if="hasPositiveAmount(order.totalPlatformFee)" class="order-detail__kv-row">
                <span>{{ t('orderDetail.platformFee') }}</span>
                <strong>{{ formatOrderPrice(order.totalPlatformFee, order.currency) }}</strong>
              </div>
              <div v-if="hasPositiveAmount(order.couponDeduct)" class="order-detail__kv-row">
                <span>{{ t('orderDetail.couponDeduct') }}</span>
                <strong>{{ formatOrderPrice(order.couponDeduct, order.currency) }}</strong>
              </div>
              <div v-if="order.currency" class="order-detail__kv-row">
                <span>{{ t('orderDetail.currency') }}</span>
                <strong>{{ order.currency }}</strong>
              </div>
              <div class="order-detail__kv-row">
                <span>{{ t('orderDetail.tradeStatus') }}</span>
                <strong>{{ paymentStatusText }} / {{ refundStatusText }}</strong>
              </div>
              <div v-if="order.payLog?.payName" class="order-detail__kv-row">
                <span>{{ t('orderDetail.payMethod') }}</span>
                <strong>{{ order.payLog.payName }}</strong>
              </div>
              <div v-if="order.payRefundLog" class="order-detail__kv-row">
                <span>{{ t('orderDetail.refundOrderNo') }}</span>
                <strong>{{ order.payRefundLog.refundSn || order.payRefundLog.refundId || '—' }}</strong>
              </div>
              <div v-if="order.payRefundLog?.createTime" class="order-detail__kv-row">
                <span>{{ t('orderDetail.refundTime') }}</span>
                <strong>{{ formatDate(order.payRefundLog.createTime) }}</strong>
              </div>
              <div v-if="order.buyerMessage || isPendingOrder" class="order-detail__kv-row">
                <span>{{ t('orderDetail.buyerMessage') }}</span>
                <strong>{{ order.buyerMessage || '—' }}</strong>
              </div>
            </div>
          </div>

          <div class="order-detail__compact-group">
            <div class="order-detail__compact-title-row">
              <h4>{{ t('orderDetail.shippingInfo') }}</h4>
              <el-button v-if="isPendingOrder" link type="primary" :icon="Edit" @click="openEditDialog">
                {{ t('orderDetail.modify') }}
              </el-button>
            </div>
            <div v-if="order.shippingAddress" class="order-detail__kv-list">
              <div v-if="order.shippingAddress.fullName || order.shippingAddress.name || (order.shippingAddress.firstName && order.shippingAddress.lastName)" class="order-detail__kv-row">
                <span>{{ t('orderDetail.receiver') }}</span>
                <strong>
                  {{ order.shippingAddress.fullName || order.shippingAddress.name || `${order.shippingAddress.firstName} ${order.shippingAddress.lastName}` }}
                  <template v-if="order.shippingAddress.phone">({{ order.shippingAddress.phone }})</template>
                </strong>
              </div>
              <div v-if="order.shippingAddress.email" class="order-detail__kv-row">
                <span>{{ t('orderDetail.email') }}</span>
                <strong>{{ order.shippingAddress.email || '—' }}</strong>
              </div>
              <div v-if="order.shippingAddress.company" class="order-detail__kv-row">
                <span>{{ t('orderDetail.company') }}</span>
                <strong>{{ order.shippingAddress.company }}</strong>
              </div>
              <div v-if="order.shippingAddress.street1" class="order-detail__kv-row">
                <span>{{ t('orderDetail.address1') }}</span>
                <strong>{{ order.shippingAddress.street1 }}</strong>
              </div>
              <div v-if="order.shippingAddress.street2" class="order-detail__kv-row">
                <span>{{ t('orderDetail.address2') }}</span>
                <strong>{{ order.shippingAddress.street2 }}</strong>
              </div>
              <div v-if="order.shippingAddress.city" class="order-detail__kv-row">
                <span>{{ t('orderDetail.city') }}</span>
                <strong>{{ order.shippingAddress.city }}</strong>
              </div>
              <div v-if="order.shippingAddress.province" class="order-detail__kv-row">
                <span>{{ t('orderDetail.province') }}</span>
                <strong>{{ order.shippingAddress.province }}</strong>
              </div>
              <div v-if="order.shippingAddress.zipcode" class="order-detail__kv-row">
                <span>{{ t('orderDetail.postcode') }}</span>
                <strong>{{ order.shippingAddress.zipcode }}</strong>
              </div>
              <div v-if="order.shippingAddress.country || order.shippingAddress.countryCode" class="order-detail__kv-row">
                <span>{{ t('orderDetail.country') }}</span>
                <strong>
                  {{ order.shippingAddress.country || '—' }}
                  <template v-if="order.shippingAddress.countryCode">({{ order.shippingAddress.countryCode }})</template>
                </strong>
              </div>
            </div>
            <div v-else class="order-detail__kv-empty">{{ t('orderDetail.noAddress') }}</div>
          </div>
        </div>
      </section>

      <section class="order-detail__card order-detail__product-card">
        <div class="order-detail__section-head">
          <h3>{{ t('orderDetail.productAndLogistics') }}</h3>
          <span class="order-detail__section-sub">{{ t('orderDetail.productCount', { count: order.items.length }) }}</span>
        </div>
        <div class="order-detail__item-list">
          <article
            v-for="(item, index) in order.items"
            :key="`${item.lineOrderId}-${item.lineItemId ?? index}`"
            class="order-detail__line-card"
          >
            <div class="order-detail__line-content">
              <div class="order-detail__line-item">
                <div class="order-detail__line-main">
                  <div class="order-detail__line-main-left">
                    <el-image
                      v-if="item.skuImageUrl || item.imageUrl"
                      :src="item.skuImageUrl || item.imageUrl"
                      fit="cover"
                    />
                    <div v-else class="no-image-placeholder">{{ t('orderDetail.noImage') }}</div>
                    <div>
                      <div class="order-detail__line-title">{{ item.skuTitle || '—' }}</div>
                      <p v-if="item.sku">SKU: {{ item.sku }} x{{item.quantity}}
                        <span v-if="!isOrderCancelled && itemCancelledQty(item)">（{{ t('orderDetail.cancelledQtyHint', { n: itemCancelledQty(item) }) }}）</span>
                      </p>
                      <p v-if="item.lineOrderId">{{ t('orderDetail.subOrderId') }}: {{ item.lineOrderId }}
                        <el-button
                            link
                            type="primary"
                            size="small"
                            :icon="CopyDocument"
                            :title="t('orderDetail.copySubOrderId')"
                            @click="copyText(item.lineOrderId, t('orderDetail.copySubOrderId'))"
                        />
                      </p>
                    </div>
                  </div>
                  <div class="order-detail__line-main-right">
                    <span>{{ t('orderDetail.subtotal') }}</span>
                    <strong>{{ formatOrderPrice(calcItemPayableAmount(item), item.currency) }}</strong>
                  </div>
                </div>

                <div class="order-detail__line-metrics">
                  <div><span>{{ t('orderDetail.unitPrice') }}</span><strong>{{ formatPriceOptional(item.salePrice ?? item.price ?? item.unitPrice, item.currency) }}</strong></div>
                  <div><span>{{ t('orderDetail.quantity') }}</span><strong>{{ formatNumberOptional(item.quantity) }}</strong></div>
                  <div v-if="hasPositiveAmount(item.discount)"><span>{{ t('orderDetail.discount') }}</span><strong>{{ formatPriceOptional(item.discount, item.currency) }}</strong></div>
                  <div v-if="hasPositiveAmount(item.taxFee)"><span>{{ t('orderDetail.tax') }}</span><strong>{{ formatPriceOptional(item.taxFee, item.currency) }}</strong></div>
                  <div v-if="hasPositiveAmount(item.platformFee)"><span>{{ t('orderDetail.platformFee') }}</span><strong>{{ formatPriceOptional(item.platformFee, item.currency) }}</strong></div>
                  <div><span>{{ t('orderDetail.freight') }}</span><strong class="amount-freight-text">{{ formatPriceOptional(item.salesFreight, item.currency) }}</strong></div>
                  <div v-if="item.payAmount"><span>{{ t('orderDetail.actualPaid') }}</span><strong>{{ formatPriceOptional(item.payAmount, item.currency) }}</strong></div>
                  <div v-if="item.refundAmount"><span>{{ t('orderDetail.refund') }}</span><strong class="refund-item-text">{{ formatPriceOptional(item.refundAmount, item.currency) }}</strong></div>
                </div>
              </div>

              <div class="order-detail__line-shipping">
                <div class="order-detail__line-shipping-head">
                  <h4>{{ t('orderDetail.logisticsInfo') }}</h4>
                  <span
                    v-if="showLineShippingBadge"
                    class="order-detail__shipping-badge"
                    :class="itemShippingStatusClass(item)"
                  >
                    {{ itemShippingStatusText(item) }}
                  </span>
                </div>
                <div v-if="item.fulfillments && item.fulfillments.length > 0" class="fulfillment-list">
                  <div
                    v-for="(fulfillment, fIndex) in item.fulfillments"
                    :key="fIndex"
                    class="fulfillment-item"
                  >
                    <p class="fulfillment-item__title">
                      <strong>{{ t('orderDetail.packageLabel', { id: fulfillmentPackageLabel(fulfillment, fIndex) }) }}</strong>
                      <el-button
                        v-if="fulfillment.trackingNumber"
                        link
                        type="primary"
                        size="small"
                        @click="openTrack718More(fulfillment)"
                      >
                        {{ t('orderDetail.viewMoreTrack') }}
                      </el-button>
                    </p>
                    <div v-if="fulfillment.trackingNumber" class="fulfillment-item__row">
                      <span>{{ t('orderDetail.trackingNumber') }}</span>
                      <div class="fulfillment-item__value">
                        <a
                          v-if="fulfillment.trackingUrl"
                          class="fulfillment-tracking-link"
                          :href="fulfillment.trackingUrl"
                          target="_blank"
                          rel="noopener noreferrer"
                        >{{ fulfillment.trackingNumber }}</a>
                        <strong v-else>{{ fulfillment.trackingNumber }}</strong>
                        <el-button
                            link
                            type="primary"
                            size="small"
                            :icon="CopyDocument"
                            :title="t('orderDetail.copyTrackingNumber')"
                            @click="copyText(fulfillment.trackingNumber, t('orderDetail.copyTrackingNumber'))"
                        />
                      </div>
                    </div>
                    <div v-if="fulfillment.carrierCode || fulfillment.carrierName" class="fulfillment-item__row">
                      <span>{{ t('orderDetail.carrier') }}</span>
                      <div class="fulfillment-item__value">
                        <strong>{{ fulfillment.carrierName || fulfillment.carrierCode }}</strong>
                        <el-button
                            link
                            type="primary"
                            size="small"
                            :icon="CopyDocument"
                            :title="t('orderDetail.copyCarrier')"
                            @click="copyText(fulfillment.carrierName || fulfillment.carrierCode, t('orderDetail.copyCarrier'))"
                        />
                      </div>
                    </div>
                    <div v-if="fulfillment.shippingService" class="fulfillment-item__row">
                      <span>{{ t('orderDetail.shippingService') }}</span><strong>{{ fulfillment.shippingService }}</strong>                    </div>
                    <div v-if="fulfillment.createTime" class="fulfillment-item__row">
                      <span>{{ t('orderDetail.shippingTime') }}</span><strong>{{ formatDate(fulfillment.createTime) }}</strong>
                    </div>
                    <div v-if="fulfillmentStatusText(fulfillment)" class="fulfillment-item__row">
                      <span>{{ t('orderDetail.logisticsStatus') }}</span>
                      <strong
                        class="fulfillment-status"
                        :class="`is-${getTrack718StatusTone(fulfillment.track718LastStatusCode, fulfillment.track718LastStatus)}`"
                      >{{ fulfillmentStatusText(fulfillment) }}</strong>
                    </div>
                    <div v-if="fulfillment.track718FirstOnlineTime" class="fulfillment-item__row">
                      <span>{{ t('orderDetail.firstOnlineTime') }}</span><strong>{{ formatTrack718Time(fulfillment.track718FirstOnlineTime) }}</strong>
                    </div>
                    <div v-if="fulfillment.track718EstimatedDelivery" class="fulfillment-item__row">
                      <span>{{ t('orderDetail.estimatedDelivery') }}</span><strong>{{ formatTrack718Time(fulfillment.track718EstimatedDelivery) }}</strong>
                    </div>
                    <div v-if="fulfillment.track718DeliveredTime" class="fulfillment-item__row">
                      <span>{{ t('orderDetail.deliveredTime') }}</span><strong>{{ formatTrack718Time(fulfillment.track718DeliveredTime) }}</strong>
                    </div>
                  </div>
                </div>
                <div v-else class="no-fulfillment">
                  <p>{{ t('orderDetail.noLogistics') }}</p>
                </div>
              </div>
            </div>
          </article>
        </div>

        <div class="order-detail__total">
          <AvailableBalanceBar compact :visible="isPendingOrder" />
          <span class="order-detail__total-amount">
            {{ t('orderDetail.orderTotal') }}：<strong>{{ formatOrderPrice(order.totalAmount, order.currency) }}</strong>
            <span v-if="order.totalPayAmount && order.totalPayAmount !== order.totalAmount" class="paid-amount">
              {{ t('orderDetail.paidSuffix', { amount: formatOrderPrice(order.totalPayAmount, order.currency) }) }}
            </span>
            <span v-if="order.totalPayRefundAmount && order.totalPayRefundAmount > 0" class="refund-amount">
              {{ t('orderDetail.refundSuffix', { amount: formatOrderPrice(order.totalPayRefundAmount, order.currency) }) }}
            </span>
          </span>
        </div>
      </section>

        </div>

        <aside class="order-detail__aside">
          <section class="order-detail__card order-detail__log-card">
            <div class="order-detail__section-head">
              <h3>{{ t('orderDetail.operationLog') }}</h3>
            </div>
            <div class="order-detail__log-body">
              <OrderLogTimeline
                ref="logTimelineRef"
                :order-id="String(order.orderId || order.id || '')"
                source="mall"
              />
            </div>
          </section>
        </aside>
      </div>

      <div class="order-detail__actions">
        <el-button :icon="Back" @click="router.push({ name: 'Orders' })">{{ t('orderDetail.backToList') }}</el-button>
        <el-button
          v-if="canDelete"
          type="danger"
          :icon="Delete"
          :loading="deleting"
          @click="handleDelete"
        >
          {{ t('orderDetail.deleteOrder') }}
        </el-button>
        <el-button
          v-if="canCancel"
          :icon="Remove"
          @click="openCancelDialog"
          style="background-color: #d97706; border-color: #d97706; color: #ffffff"
        >
          {{ t('orderDetail.cancelOrder') }}
        </el-button>
        <el-button v-else-if="hasCancelRequest && !isOrderCancelled" disabled>{{ t('orderDetail.cancelReviewing') }}</el-button>        <el-button
          v-if="canRecreate"
          type="primary"
          :icon="RefreshRight"
          :loading="recreating"
          @click="handleRecreate"
        >
          {{ t('orderDetail.recreate') }}
        </el-button>
        <el-button v-if="canPay" type="primary" :icon="Wallet" :loading="paying" @click="handlePay">{{ t('orderDetail.payNow') }}</el-button>
        <el-button v-else-if="payExpired" disabled>{{ t('orderDetail.payExpired') }}</el-button>
<!--        <el-button v-if="isPendingOrder" :icon="Edit" @click="openEditDialog">{{ t('orderDetail.editOrder') }}</el-button>-->
      </div>
    </template>

    <el-dialog
      v-model="invalidateDialogVisible"
      :title="t('orderDetail.cancelDialogTitle')"
      width="520px"
      :close-on-click-modal="false"
    >
      <div class="invalidate-panel">
        <p class="invalidate-panel__desc" v-html="t('orderDetail.cancelDialogDesc', { orderId: orderDisplayNo })">
        </p>
        <div class="invalidate-panel__field">
          <span class="invalidate-panel__label">{{ t('orderDetail.cancelReasonLabel') }}</span>
          <el-select v-model="invalidateReason" :placeholder="t('orderDetail.cancelReasonPlaceholder')" style="width: 100%">
            <el-option
                v-for="item in invalidateReasonOptions"
                :key="item.value"
                :label="item.label"
                :value="item.value"
            />
          </el-select>
        </div>
        <div v-if="invalidateReason === 'OTHER'" class="invalidate-panel__field">
          <span class="invalidate-panel__label">{{ t('orderDetail.customReasonLabel') }}</span>
          <el-input
              v-model="invalidateCustomReason"
              type="textarea"
              rows="2"
              maxlength="100"
              show-word-limit
              :placeholder="t('orderDetail.customReasonPlaceholder')"
          />
        </div>
      </div>
      <template #footer>
        <el-button @click="invalidateDialogVisible = false">{{ t('orderDetail.close') }}</el-button>
        <el-button type="warning" :loading="invalidateSubmitting" @click="confirmCancelOrder">
          {{ t('orderDetail.confirm') }}
        </el-button>
      </template>
    </el-dialog>

    <OrderInfoEditDialog
      v-model="editVisible"
      :order="order"
      :submitting="editSubmitting"
      @submit="saveOrderInfo"
    />

    <Track718MoreDrawer
      v-model:visible="track718DrawerVisible"
      :order-id="String(order?.orderId || '')"
      :tracking-number="track718TrackingNumber"
      source="mall"
    />
  </div>
</template>

<style scoped lang="scss">
@use '@/styles/order-shared.scss' as orderShared;

.order-detail {
  max-width: 1400px;
  margin: 0 auto;
  padding: 24px 16px 64px;

  .el-breadcrumb {
    margin-bottom: 20px;
  }

  &__body {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 320px;
    grid-template-rows: auto minmax(0, 1fr);
    gap: 16px;
    align-items: stretch;
    margin-bottom: 16px;
  }

  &__main {
    display: contents;
  }

  &__compact-card {
    grid-column: 1;
    grid-row: 1;
  }

  &__product-card {
    grid-column: 1;
    grid-row: 2;
    min-height: 0;
  }

  &__aside {
    grid-column: 2;
    grid-row: 1 / 3;
    position: sticky;
    top: 16px;
    min-width: 0;
    min-height: 0;
    height: 100%;
    max-height: calc(100vh - 32px);
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  &__log-card {
    flex: 1;
    min-height: 0;
    height: 100%;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  &__log-body {
    flex: 1;
    min-height: 0;
    overflow: auto;
  }

  @media (max-width: 1080px) {
    &__body {
      grid-template-columns: 1fr;
      grid-template-rows: auto;
    }

    &__compact-card,
    &__product-card,
    &__aside {
      grid-column: 1;
      grid-row: auto;
    }

    &__aside {
      position: static;
      height: auto;
      max-height: none;
    }

    &__log-card {
      height: auto;
    }

    &__log-body {
      max-height: 420px;
    }
  }

  &__head {
    background: #fff;
    border-radius: 12px;
    border: 1px solid #edf0f5;
    padding: 18px 20px;
    box-shadow: 0 2px 8px rgba(17, 24, 39, 0.04);
    margin-bottom: 24px;

    h1 { margin: 0; }
  }

  &__head-main {
    display: grid;
    gap: 10px;
  }

  &__head-meta {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  &__meta-item {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    min-height: 30px;
    padding: 0 10px;
    border-radius: 8px;
    background: #f8fafc;
    border: 1px solid #e5e7eb;
    color: #475569;
    font-size: 13px;
  }

  &__meta-item--warn {
    color: #c2410c;
    background: #fff7ed;
    border-color: #fdba74;
  }

  &__cancel-tip {
    margin-top: 4px;
    padding: 10px 12px;
    border-radius: 8px;
    background: #fff7ed;
    border: 1px solid #fed7aa;
    display: grid;
    gap: 6px;
  }

  &__cancel-tip-row {
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    font-size: 13px;
    color: #9a3412;

    span {
      color: #c2410c;
    }

    strong {
      font-weight: 600;
      color: #9a3412;
    }
  }

  &__title-row {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }

  &__flow {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    min-width: 0;
    padding-bottom: 2px;
    gap: 10px;
  }

  &__flow::-webkit-scrollbar {
    height: 4px;
  }

  &__flow::-webkit-scrollbar-thumb {
    background: #e5e7eb;
    border-radius: 999px;
  }

  &__flow-step {
    flex-shrink: 0;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: #9ca3af;
    background: #f9fafb;
    border: 1px solid #e5e7eb;
    border-radius: 999px;
    padding: 4px 14px;
  }

  &__flow-dot {
    width: 8px;
    height: 8px;
    border-radius: 999px;
    background: #d1d5db;
  }

  &__flow-label {
    font-size: 13px;
    line-height: 1.2;
    white-space: nowrap;
  }

  &__flow-step.is-done,
  &__flow-step.is-current {
    color: #334155;
  }

  &__flow-step.is-done {
    background: #f0fdf4;
    border-color: #bbf7d0;
  }

  &__flow-step.is-done .order-detail__flow-dot {
    background: #22c55e;
  }

  &__flow-step.is-current {
    background: #eff6ff;
    border-color: #bfdbfe;
  }

  &__flow-step.is-current .order-detail__flow-dot {
    background: #3b82f6;
  }

  &__flow-step.is-cancelled {
    background: #f9fafb;
    border-color: #e5e7eb;
    color: #9ca3af;
  }

  &__flow-arrow {
    flex-shrink: 0;
    color: #cbd5e1;
    font-size: 13px;
    line-height: 1;
    font-weight: 700;
  }

  &__flow-arrow.is-done {
    color: #86efac;
  }

  &__flow-cancelled {
    margin: 6px 0 10px;
    font-size: 13px;
    color: #dc2626;
  }

  &__card {
    background: #fff;
    border-radius: 12px;
    border: 1px solid #edf0f5;
    padding: 11px;
    box-shadow: 0 2px 10px rgba(0, 0, 0, 0.04);

    h3 {
      margin: 0 0 16px;
      font-size: 16px;
    }
  }

  &__section-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 16px;

    h3 {
      margin-bottom: 0;
    }
  }

  &__section-sub {
    color: #64748b;
    font-size: 13px;
    background: #f8fafc;
    border: 1px solid #e2e8f0;
    border-radius: 999px;
    padding: 4px 10px;
    white-space: nowrap;
  }

  &__item-list {
    display: flex;
    flex-direction: column;
    //gap: 12px;
    overflow: visible;
  }

  &__compact-card {
    padding: 18px;
  }

  &__compact-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
    margin-bottom: 12px;

    h3 {
      margin: 0;
      white-space: nowrap;
      flex-shrink: 0;
    }
  }

  &__flow--summary {
    flex: 1;
    min-width: 0;
    // justify-content: flex-end;
    gap: 20px;
    padding-left: 8px;
  }

  &__flow--summary .order-detail__flow-step {
    padding: 4px 12px;
  }

  &__flow--summary .order-detail__flow-arrow {
    margin: 0 2px;
  }

  &__compact-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 16px;
  }

  &__compact-group {
    border: 1px solid #edf0f5;
    border-radius: 10px;
    background: #fbfdff;
    padding: 14px;

    h4 {
      margin: 0 0 10px;
      font-size: 14px;
      color: #1f2937;
    }
  }

  &__compact-title-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 10px;

    h4 {
      margin: 0;
    }
  }

  &__kv-list {
    display: grid;
    grid-template-columns: max-content minmax(0, 1fr);
    gap: 6px 8px;
    min-width: 0;
  }

  &__kv-row {
    display: contents;
    font-size: 13px;
    line-height: 1.4;

    > span {
      color: #6b7280;
      text-align: right;
      white-space: nowrap;

      &::after {
        content: '：';
      }
    }

    > strong {
      color: #111827;
      font-weight: 500;
      min-width: 0;
      word-break: break-word;
    }
  }

  &.is-en &__kv-row > span::after,
  &.is-en .fulfillment-item__row > span::after {
    content: ':';
  }

  .amount-highlight {
    color: var(--primary-blue) !important;
    font-family: var(--font-sans);
    font-weight: 700;
    font-size: var(--font-size-price-md);
    line-height: 1.2;
  }

  .amount-freight-text {
    color: #0d9488 !important;
  }

  .refund-text {
    color: #dc2626 !important;
    font-size: var(--font-size-price-md);
    font-weight: 600;
  }

  .refund-item-text {
    color: #dc2626 !important;
    font-weight: 600;
  }

  &__kv-empty {
    font-size: 13px;
    color: #6b7280;
  }

  &__line-card {
    border: 1px solid #e8edf4;
    border-radius: 10px;
    padding: 14px;
    background: #fcfdff;
  }

  &__shipping-badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 72px;
    height: 28px;
    padding: 0 12px;
    border-radius: 999px;
    font-size: 14px;
    font-weight: 600;

    &.is-shipped {
      color: #166534;
      background: #dcfce7;
      border: 1px solid #86efac;
    }

    &.is-unshipped {
      color: #475569;
      background: #f1f5f9;
      border: 1px solid #cbd5e1;
    }

    &.is-cancelled {
      color: #64748b;
      background: #f8fafc;
      border: 1px solid #cbd5e1;
    }
  }

  &__line-main {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 12px;
    margin-bottom: 14px;
  }

  &__line-main-left {
    min-width: 0;
    display: flex;
    gap: 10px;
    align-items: center;

    .el-image {
      width: 52px;
      height: 52px;
      border-radius: 8px;
      flex-shrink: 0;
    }

    .no-image-placeholder {
      width: 52px;
      height: 52px;
      border-radius: 8px;
      background: #f3f4f6;
      display: flex;
      align-items: center;
      justify-content: center;
      color: #9ca3af;
      font-size: 13px;
      flex-shrink: 0;
    }

    small {
      display: block;
      color: #9ca3af;
    }

    p {
      margin: 2px 0 0;
      color: #6b7280;
      font-size: 13px;
    }
  }

  &__line-main-right {
    flex-shrink: 0;
    min-width: 120px;
    border: 1px solid #dbe7fb;
    background: #f8fbff;
    border-radius: 8px;
    padding: 8px 10px;
    display: flex;
    flex-direction: column;
    gap: 4px;
    align-items: flex-start;
    text-align: left;

    span {
      color: #64748b;
      font-size: 13px;
    }

    strong {
      color: #1d4ed8;
      font-size: 14px;
      font-weight: 700;
      line-height: 1.2;
    }
  }

  &__line-content {
    display: grid;
    grid-template-columns: minmax(0, 1.5fr) minmax(290px, 1fr);
    gap: 16px;
  }

  &__line-item {
    min-width: 0;
  }

  &__line-title {
    color: #111827;
    word-break: break-word;
    font-weight: 600;
    font-size: 14px;
  }

  &__line-metrics {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
    margin-bottom: 14px;

    > div {
      border: 1px solid #eceff5;
      border-radius: 8px;
      background: #fff;
      padding: 9px;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    span {
      color: #6b7280;
      font-size: 13px;
    }

    strong {
      color: #1f2937;
      font-size: 13px;
    }
  }

  &__line-shipping {
    border: 1px solid #eceff5;
    border-radius: 8px;
    background: #fbfdff;
    padding: 12px;
    display: flex;
    flex-direction: column;
    gap: 8px;

    h4 {
      margin: 0;
      color: #1f2937;
      font-size: 14px;
    }

    p {
      margin: 0;
      font-size: 13px;
      color: #374151;
    }
  }

  &__line-shipping-head {
    grid-column: 1 / -1;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 4px;
  }

  &__total {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    flex-wrap: wrap;
    gap: 8px 12px;
    text-align: right;
    padding-top: 16px;
    font-size: 16px;

    strong {
      color: var(--primary-blue);
      font-size: 24px;
    }

    .paid-amount {
      margin-left: 8px;
      color: #6b7280;
      font-size: 14px;
    }

    .refund-amount {
      margin-left: 8px;
      color: #dc2626;
      font-size: 14px;
      font-weight: 600;
    }
  }

  &__actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 12px;
    justify-content: flex-end;

    :deep(.el-button) {
      height: 32px;
      padding: 8px 15px;
      font-size: var(--el-font-size-base);
      line-height: 1;
    }
  }

  &__back {
    margin-right: auto;
  }

}

.status-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 12px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 600;

  &.status--red {
    background: #ffe3e5;
    color: #fa2d48;
  }

  &.status--orange {
    background: #ffe8d9;
    color: #f97316;
  }

  &.status--green {
    background: #dcfce7;
    color: #15803d;
  }

  &.status--gray {
    background: #f3f4f6;
    color: #6b7280;
  }
}

.fulfillment-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.fulfillment-item {
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  gap: 6px 8px;
  padding: 10px;
  background: #f9fafb;
  border-radius: 6px;
  border: 1px solid #eef2f7;
  border-left: 3px solid #bfdbfe;
  min-width: 0;

  p {
    margin: 0;
    font-size: 13px;
  }
}

.fulfillment-item__title {
  grid-column: 1 / -1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 2px !important;

  :deep(.el-button) {
    padding: 0;
    height: auto;
    line-height: 1.2;
    flex-shrink: 0;
  }
}

.fulfillment-item__row {
  display: contents;

  > span {
    color: #64748b;
    font-size: 13px;
    white-space: nowrap;
    text-align: right;

    &::after {
      content: '：';
    }
  }

  > strong {
    color: #1f2937;
    font-size: 13px;
    min-width: 0;
    word-break: break-word;
  }
}

.fulfillment-item__value {
  min-width: 0;
  display: flex;
  align-items: center;
  justify-content: flex-start;
  gap: 6px;

  strong {
    min-width: 0;
    max-width: 100%;
  }

  :deep(.el-button) {
    padding: 0;
    height: auto;
    line-height: 1.2;
    white-space: nowrap;
    font-size: 14px;
  }
}

.fulfillment-tracking-link {
  color: #1d4ed8;
  font-weight: 600;
  font-size: 13px;
  word-break: break-word;
  text-decoration: none;

  &:hover {
    text-decoration: underline;
  }
}

.fulfillment-status {
  display: inline-flex;
  align-items: center;
  width: fit-content;
  padding: 0 8px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  line-height: 1.7;
  white-space: nowrap;
  color: #64748b;
  background: #f1f5f9;
  border: 1px solid #e2e8f0;

  &.is-success {
    color: #166534;
    background: #ecfdf3;
    border-color: #bbf7d0;
  }

  &.is-primary {
    color: #1d4ed8;
    background: #eff6ff;
    border-color: #bfdbfe;
  }

  &.is-warning {
    color: #9a3412;
    background: #fff7ed;
    border-color: #fed7aa;
  }

  &.is-danger {
    color: #b42318;
    background: #fef3f2;
    border-color: #fecdca;
  }
}

.no-fulfillment {
  text-align: center;
  padding: 16px;
  color: #9ca3af;
  font-size: 13px;
}

@media (max-width: 768px) {
  .order-detail {
    padding: 16px 12px 52px;
  }

  .order-detail__head {
    padding: 14px;
  }

  .order-detail__title-row {
    gap: 8px;
  }

  .order-detail__meta-item {
    width: 100%;
    justify-content: flex-start;
  }

  .order-detail__compact-grid { grid-template-columns: 1fr; }

  .order-detail__compact-head {
    align-items: flex-start;
    flex-direction: column;
    gap: 15px;
  }

  .order-detail__flow {
    gap: 10px;
  }

  .order-detail__flow--summary {
    width: 100%;
    justify-content: flex-start;
    gap: 6px;
    padding-left: 0;
  }

  .order-detail__compact-group {
    padding: 12px;
  }

  .order-detail__line-content {
    grid-template-columns: 1fr;
  }

  .order-detail__line-main {
    flex-direction: column;
  }

  .order-detail__line-main-right {
    width: 100%;
    align-items: flex-start;
  }

  .order-detail__line-metrics {
    grid-template-columns: 1fr 1fr;
  }

  .order-detail__section-head {
    align-items: flex-start;
    flex-direction: column;
  }

  .order-detail__kv-row {
    display: contents;
  }

  .order-detail__actions {
    justify-content: stretch;
    flex-direction: column-reverse;
    gap: 10px;
  }

  .order-detail__actions .el-button {
    width: 100%;
  }
}

@include orderShared.invalidate-panel;
@include orderShared.mall-order-action-colors;
</style>

<style lang="scss">
.order-detail__actions .el-button {
  height: 32px !important;
  min-height: 32px !important;
  padding: 8px 15px !important;
  font-size: 14px !important;
  line-height: 1 !important;
}
</style>
