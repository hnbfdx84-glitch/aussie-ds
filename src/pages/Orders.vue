<script setup lang="ts">
import {computed, onMounted, reactive, ref, watch} from 'vue'
import {useRoute, useRouter} from 'vue-router'
import {ElMessage, ElMessageBox} from 'element-plus'
import {CopyDocument, Delete, Download, Remove, Upload, Wallet} from '@element-plus/icons-vue'
import {
  deleteMallOrders,
  exportMallOrders,
  fetchOrderById,
  fetchOrders,
  fetchOrderStatusSummary,
  invalidateMallOrders,
  type OrderStatusSummary,
  recreateCancelledOrder,
  updatePendingOrder,
} from '@/api/orders'
import AfterSaleApplyDialog from '@/components/afterSale/AfterSaleApplyDialog.vue'
import OrderInfoEditDialog from '@/components/order/OrderInfoEditDialog.vue'
import OrderImportDialog from '@/components/order/OrderImportDialog.vue'
import DateTimeRangePicker from '@/components/DateTimeRangePicker.vue'
import type {LogisticsPair, Order, OrderListParams, OrderStatus, UpdateOrderPayload} from '@/types/order'
import {getOrderStatusDisplay} from '@/utils/orderStatusDisplay'
import {formatShippingAddress} from '@/utils/shippingAddress'
import {calcItemPayableAmount, formatOrderPrice as formatOrderPriceByCurrency} from '@/utils/orderPrice'
import {useI18n} from 'vue-i18n'
import {buildItemLogisticsPairs, getTrack718StatusText, getTrack718StatusTone} from '@/utils/track718'
import {copyToClipboard} from '@/utils/clipboard'
import {useBatchPayOrders} from '@/composables/useBatchPayOrders'
import AvailableBalanceBar from '@/components/order/AvailableBalanceBar.vue'
import {applyLocalPayTimeout, isPayExpired, usePayClock} from '@/composables/usePayCountdown'
import PayCountdown from '@/components/order/PayCountdown.vue'
import MallOrderMobileCards from '@/components/order/MallOrderMobileCards.vue'
import MultiKeywordInput from '@/components/MultiKeywordInput.vue'

const router = useRouter()
const route = useRoute()
const { t, locale } = useI18n()
const payNow = usePayClock()
const loading = ref(false)
const exporting = ref(false)
const { batchPaying, paySelectedOrders: paySelectedBatch } = useBatchPayOrders()
const orders = ref<Order[]>([])
const selectedOrderIds = ref<string[]>([])
const invalidateDialogVisible = ref(false)
const invalidateSubmitting = ref(false)
const invalidateReason = ref('DUPLICATE')
const invalidateCustomReason = ref('')
const afterSaleDialogRef = ref<{ open: (order: Order, item?: Order['items'][number]) => Promise<void> } | null>(null)
const recreatingOrderId = ref<string | null>(null)
const editVisible = ref(false)
const editSubmitting = ref(false)
const editingOrder = ref<Order | null>(null)
const importDialogVisible = ref(false)
const total = ref(0)
const page = ref(1)
const pageSize = ref(10)
const dateRange = ref<string[]>([])
const statusSummary = ref<OrderStatusSummary>({
  ALL: 0,
  PENDING: 0,
  UNSHIPPED: 0,
  SHIPPED: 0,
  CANCELLED: 0,
})
const queryForm = reactive<{
  status: OrderStatus | ''
  orderId: string
  platformOrderId: string
  buyerName: string
  zipcode: string
  sku: string
  salesChannel: string
}>({
  status: '',
  orderId: '',
  platformOrderId: '',
  buyerName: '',
  zipcode: '',
  sku: '',
  salesChannel: '',
})

const statusOptions = computed(() => [
  { label: t('dashboard.statusAll'), value: '' as OrderStatus | '' },
  { label: t('dashboard.statusPending'), value: 'PENDING' as OrderStatus },
  { label: t('dashboard.statusUnshipped'), value: 'UNSHIPPED' as OrderStatus },
  { label: t('dashboard.statusShipped'), value: 'SHIPPED' as OrderStatus },
  { label: t('dashboard.statusCancelled'), value: 'CANCELLED' as OrderStatus },
])

const dropdownStatusOptions = computed(() =>
    statusOptions.value.filter(
        (option): option is { label: string; value: OrderStatus } => option.value !== '',
    ),
)
const selectedStatusFilters = ref<OrderStatus[]>([])

function handleStatusQuickChange(status: OrderStatus | '') {
  queryForm.status = status
  if (status) {
    selectedStatusFilters.value = []
  }
  handleSearch()
}

function normalizedStatus(status: OrderStatus | string): OrderStatus {
  if (status === 'PENDING') return 'PENDING'
  if (status === 'UNSHIPPED') return 'UNSHIPPED'
  if (status === 'SHIPPED') return 'SHIPPED'
  if (status === 'CANCELLED') return 'CANCELLED'
  return 'PENDING'
}

function statusTabCount(status: OrderStatus | '') {
  if (!status) return statusSummary.value.ALL
  const key = normalizedStatus(status)
  if (key === 'PENDING') return statusSummary.value.PENDING
  if (key === 'UNSHIPPED') return statusSummary.value.UNSHIPPED
  if (key === 'SHIPPED') return statusSummary.value.SHIPPED
  if (key === 'CANCELLED') return statusSummary.value.CANCELLED
  return 0
}

function mapStatusToCodes(status: OrderStatus) {
  if (status === 'PENDING') return [1]
  if (status === 'UNSHIPPED') return [2]
  if (status === 'SHIPPED') return [3]
  if (status === 'CANCELLED') return [6]
  return []
}

function buildSelectedStatusCodes(statuses: OrderStatus[]) {
  const codeSet = new Set<number>()
  statuses.forEach((status) => {
    mapStatusToCodes(status).forEach((code) => codeSet.add(code))
  })
  return Array.from(codeSet)
}

const orderIdList = computed(() => orders.value.map((order) => String(order.id)))
const isAllOrdersSelected = computed(
  () => orderIdList.value.length > 0 && selectedOrderIds.value.length === orderIdList.value.length,
)
const selectedOrders = computed(() => {
  const idSet = new Set(selectedOrderIds.value)
  return orders.value.filter((order) => idSet.has(String(order.id)))
})

const invalidateReasonOptions = computed(() => [
  { label: t('dashboard.invalidateReasonDuplicate'), value: 'DUPLICATE' },
  { label: t('dashboard.invalidateReasonBuyerCancelled'), value: 'BUYER_CANCELLED' },
  { label: t('dashboard.invalidateReasonRiskControl'), value: 'RISK_CONTROL' },
  { label: t('dashboard.invalidateReasonOrderError'), value: 'ORDER_ERROR' },
  { label: t('dashboard.invalidateReasonNotReason'), value: 'NO_REASON' },
  { label: t('dashboard.invalidateReasonOther'), value: 'OTHER' },
])

function buildOrderListParams(): OrderListParams {
  const statusCodes =
    queryForm.status || !selectedStatusFilters.value.length
      ? undefined
      : buildSelectedStatusCodes(selectedStatusFilters.value)
  return {
    pageNum: page.value,
    pageSize: pageSize.value,
    status: queryForm.status || undefined,
    statusCodes,
    orderId: queryForm.orderId.trim() || undefined,
    platformOrderId: queryForm.platformOrderId.trim() || undefined,
    buyerName: queryForm.buyerName.trim() || undefined,
    zipcode: queryForm.zipcode.trim() || undefined,
    sku: queryForm.sku.trim() || undefined,
    salesChannel: queryForm.salesChannel.trim() || undefined,
    orderStartTime: dateRange.value[0] || undefined,
    orderEndTime: dateRange.value[1] || undefined,
  }
}

function buildSummaryParams(): OrderListParams {
  const params = buildOrderListParams()
  return {
    ...params,
    status: undefined,
    statusCodes: undefined,
    pageNum: undefined,
    pageSize: undefined,
  }
}

const locallyExpiredOrderIds = new Set<string>()

function onPayCountdownExpired(order: Order) {
  const id = String(order.id)
  if (locallyExpiredOrderIds.has(id)) return
  locallyExpiredOrderIds.add(id)
  const pendingOnly = queryForm.status === 'PENDING'
  orders.value = applyLocalPayTimeout(orders.value, id, pendingOnly)
  if (pendingOnly) {
    total.value = Math.max(0, total.value - 1)
  }
  statusSummary.value = {
    ...statusSummary.value,
    PENDING: Math.max(0, statusSummary.value.PENDING - 1),
    CANCELLED: statusSummary.value.CANCELLED + 1,
  }
}

async function loadOrders() {
  loading.value = true
  try {
    const [result, summary] = await Promise.all([
      fetchOrders(buildOrderListParams()),
      fetchOrderStatusSummary(buildSummaryParams()),
    ])
    orders.value = result.list
    total.value = result.total
    statusSummary.value = summary
  } finally {
    loading.value = false
  }
}

async function handlePayReturn() {
  const payResult = String(route.query.pay ?? '')
  if (!payResult) return
  const nextQuery = { ...route.query }
  delete nextQuery.pay
  delete nextQuery.session_id
  delete nextQuery.id
  if (payResult === 'cancel') {
    void router.replace({ query: nextQuery })
    ElMessage.info(t('dashboard.payCancelled'))
    return
  }
  if (payResult === 'success') {
    const intentId = route.query.id ? String(route.query.id) : ''
    const returnOrderId = route.query.orderId ? String(route.query.orderId) : ''
    const sessionId = route.query.session_id
      ? String(route.query.session_id)
      : intentId.startsWith('int_') || intentId.startsWith('bco_')
        ? intentId
        : undefined
    await router.replace({
      name: 'OrderPaymentSuccess',
      query: {
        redirect: '/orders',
        ...(returnOrderId ? { orderId: returnOrderId } : {}),
        ...(sessionId ? { session_id: sessionId } : {}),
      },
    })
  }
}

onMounted(async () => {
  await loadOrders()
  await handlePayReturn()
})

watch(page, () => {
  void loadOrders()
})

watch(orderIdList, (ids) => {
  const idSet = new Set(ids)
  selectedOrderIds.value = selectedOrderIds.value.filter((id) => idSet.has(id))
})

watch(invalidateReason, (val) => {
  if (val !== 'OTHER') {
    invalidateCustomReason.value = ''
  }
})

function handleSearch() {
  page.value = 1
  void loadOrders()
}

async function handleExport() {
  exporting.value = true
  try {
    const params: OrderListParams = {
      ...buildOrderListParams(),
      pageNum: undefined,
      pageSize: undefined,
    }
    if (selectedOrderIds.value.length) {
      params.ids = selectedOrderIds.value.map((id) => Number(id)).filter((id) => Number.isFinite(id))
    }
    await exportMallOrders(params)
    ElMessage.success(selectedOrderIds.value.length ? t('dashboard.exportOrdersSuccess', { count: selectedOrderIds.value.length }) : t('common.exportSuccess'))
  } catch {
    // interceptor already toasted
  } finally {
    exporting.value = false
  }
}

function handleReset() {
  queryForm.orderId = ''
  queryForm.platformOrderId = ''
  queryForm.buyerName = ''
  queryForm.zipcode = ''
  queryForm.sku = ''
  queryForm.salesChannel = ''
  dateRange.value = []
  handleSearch()
}

function checkedFromEvent(event: Event) {
  return (event.target as HTMLInputElement | null)?.checked ?? false
}

function openOrderDetail(order: Order) {
  const orderId = order.orderId?.trim()
  if (!orderId) {
    ElMessage.warning(t('common.missingOrderId'))
    return
  }
  void router.push({ name: 'OrderDetail', params: { id: orderId } })
}

async function openAfterSaleDialog(order: Order, item?: Order['items'][number]) {
  await afterSaleDialogRef.value?.open(order, item)
}

async function recreateOrder(order: Order) {
  const orderId = order.orderId?.trim()
  if (!orderId) {
    ElMessage.warning(t('dashboard.missingOrderIdCannotRecreate'))
    return
  }
  try {
    await ElMessageBox.confirm(
        t('dashboard.confirmRecreateOrder', { orderId }),
        t('dashboard.recreateOrderTitle'),
        { type: 'warning', confirmButtonText: t('dashboard.confirmRecreate'), cancelButtonText: t('common.cancel') },
    )
  } catch {
    return
  }
  try {
    recreatingOrderId.value = String(order.id)
    const newOrder = await recreateCancelledOrder(orderId)
    const newOrderId = newOrder.orderId?.trim()
    await loadOrders()
    ElMessage.success(newOrderId ? t('dashboard.orderRecreated', { orderId: newOrderId }) : t('dashboard.orderRecreatedSimple'))
    if (newOrderId) {
      void router.push({ name: 'OrderDetail', params: { id: newOrderId } })
    }
  } catch {
    // 接口错误已由请求拦截器提示
  } finally {
    recreatingOrderId.value = null
  }
}

async function openEditOrder(order: Order) {
  const orderId = order.orderId?.trim()
  if (!orderId) {
    ElMessage.warning(t('dashboard.missingOrderIdCannotEdit'))
    return
  }
  try {
    editingOrder.value = await fetchOrderById(orderId)
    editVisible.value = true
  } catch {
    ElMessage.error(t('common.getOrderDetailFailed'))
  }
}

async function saveOrderInfo(payload: UpdateOrderPayload) {
  const orderId = editingOrder.value?.orderId?.trim()
  if (!orderId) {
    ElMessage.error(t('dashboard.missingOrderIdCannotSave'))
    return
  }
  try {
    editSubmitting.value = true
    await updatePendingOrder(orderId, payload)
    editVisible.value = false
    await loadOrders()
    ElMessage.success(t('dashboard.orderInfoUpdated'))
  } catch {
    // 接口错误已由请求拦截器提示
  } finally {
    editSubmitting.value = false
  }
}

function toggleAllOrders(checked: boolean) {
  selectedOrderIds.value = checked ? [...orderIdList.value] : []
}

function toggleOrderSelection(orderId: string, checked: boolean) {
  if (checked) {
    if (!selectedOrderIds.value.includes(orderId)) {
      selectedOrderIds.value.push(orderId)
    }
    return
  }
  selectedOrderIds.value = selectedOrderIds.value.filter((id) => id !== orderId)
}


function hasPendingCancelRequest(order: Order) {
  return order.isCancelRequest === true || Boolean(order.cancellation)
}

function canCancelOrder(order: Order) {
  return String(order.status) === 'UNSHIPPED' && !hasPendingCancelRequest(order)
}

async function rejectBatchCancelIfExpired() {
  if (!selectedOrders.value.length) {
    ElMessage.warning(t('dashboard.pleaseSelectOrders'))
    return true
  }
  const allPresent = selectedOrders.value.length === selectedOrderIds.value.length
  if (selectedOrders.value.some(hasPendingCancelRequest)) {
    ElMessage.warning(t('orderDetail.cancelAlreadyRequested'))
    invalidateDialogVisible.value = false
    selectedOrderIds.value = []
    await loadOrders()
    return true
  }
  const allCancelable = selectedOrders.value.every((order) => canCancelOrder(order))
  if (allPresent && allCancelable) {
    return false
  }
  ElMessage.warning(t('dashboard.batchCancelExpired'))
  invalidateDialogVisible.value = false
  selectedOrderIds.value = []
  await loadOrders()
  return true
}

async function openInvalidateDialog() {
  if (!selectedOrderIds.value.length) {
    ElMessage.warning(t('dashboard.pleaseSelectOrders'))
    return
  }
  if (await rejectBatchCancelIfExpired()) {
    return
  }
  invalidateDialogVisible.value = true
}

function canDeleteOrder(order: Order) {
  return ['PENDING', '0'].includes(String(order.status))
}

function openInvalidateDialogByRow(row: Order) {
  selectedOrderIds.value = [String(row.id)]
  invalidateDialogVisible.value = true
}

async function deleteOrderByRow(row: Order) {
  const pkId = Number(row.id)
  if (!Number.isFinite(pkId)) {
    ElMessage.warning(t('dashboard.pleaseSelectOrders'))
    return
  }
  try {
    await ElMessageBox.confirm(t('dashboard.confirmDeleteOrders', { count: 1 }), t('common.deleteConfirm'), {
      type: 'error',
    })
  } catch {
    return
  }
  try {
    const result = await deleteMallOrders({
      ids: [pkId],
      reason: 'USER_DELETE',
    })
    selectedOrderIds.value = selectedOrderIds.value.filter((id) => id !== String(row.id))
    await loadOrders()
    ElMessage.success(t('dashboard.ordersDeleted', { count: result?.deleted ?? 1 }))
  } catch {
    ElMessage.error(t('common.deleteFailed') + t('common.retryLater'))
  }
}

async function invalidateSelectedOrders() {
  if (await rejectBatchCancelIfExpired()) {
    return
  }
  if (invalidateReason.value === 'OTHER' && !invalidateCustomReason.value.trim()) {
    ElMessage.warning(t('dashboard.fillCancelReason'))
    return
  }
  const ids = selectedOrders.value.map((order) => Number(order.id)).filter((id) => Number.isFinite(id))
  try {
    invalidateSubmitting.value = true
    const payload = {
      ids,
      cancelReason: invalidateReason.value === 'OTHER' ? invalidateCustomReason.value.trim() : invalidateReason.value,
    }
    await invalidateMallOrders(payload)
    selectedOrderIds.value = []
    invalidateDialogVisible.value = false
    invalidateCustomReason.value = ''
    await loadOrders()
    ElMessage.success(t('dashboard.ordersCancelApplied', { count: ids.length }))
  } catch {
    invalidateDialogVisible.value = false
    selectedOrderIds.value = []
    await loadOrders()
  } finally {
    invalidateSubmitting.value = false
  }
}

async function paySelectedOrders() {
  await paySelectedBatch(selectedOrders.value, async () => {
    selectedOrderIds.value = []
    await loadOrders()
  })
}

async function deleteSelectedOrders() {
  if (!selectedOrderIds.value.length) {
    ElMessage.warning(t('dashboard.pleaseSelectOrders'))
    return
  }
  try {
    await ElMessageBox.confirm(t('dashboard.confirmDeleteOrders', { count: selectedOrderIds.value.length }), t('common.deleteConfirm'), {
      type: 'error',
    })
  } catch {
    return
  }
  try {
    const payload = {
      ids: selectedOrderIds.value.map((id) => Number(id)).filter((id) => Number.isFinite(id)),
      reason: 'USER_DELETE',
    }
    const result = await deleteMallOrders(payload)
    selectedOrderIds.value = []
    await loadOrders()
    ElMessage.success(t('dashboard.ordersDeleted', { count: result?.deleted ?? payload.ids.length }))
  } catch {
    ElMessage.error(t('common.deleteFailed') + t('common.retryLater'))
  }
}

function formatOrderPrice(order: Order, amount?: number, itemCurrencyCode?: string) {
  return formatOrderPriceByCurrency(amount, itemCurrencyCode ?? order.currency)
}

function itemGoodsAmount(item: Order['items'][number]) {
  if (typeof item.orderAmount === 'number') return item.orderAmount
  if (typeof item.subtotal === 'number') return item.subtotal
  if (typeof item.unitPrice === 'number') return item.unitPrice * item.quantity
  if (typeof item.salePrice === 'number') return item.salePrice * item.quantity
  if (typeof item.price === 'number') return item.price * item.quantity
  return 0
}

function itemTotalAmount(item: Order['items'][number]) {
  return calcItemPayableAmount({
    ...item,
    orderAmount: itemGoodsAmount(item),
  })
}

function itemUnitAmount(item: Order['items'][number]) {
  if (typeof item.unitPrice === 'number') return item.unitPrice
  if (typeof item.price === 'number') return item.price
  const total = itemGoodsAmount(item)
  if (item.quantity > 0) return total / item.quantity
  return 0
}

function itemPayAmount(item: Order['items'][number]) {
  return Number(item.payAmount ?? 0)
}

function itemRefundAmount(item: Order['items'][number]) {
  return Number(item.refundAmount ?? 0)
}

function orderSkuLineCount(order: Order) {
  return order.items.length
}

function orderSkuQuantity(order: Order) {
  return order.items.reduce((sum, item) => sum + item.quantity, 0)
}

function formatDate(iso: string) {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  const seconds = String(date.getSeconds()).padStart(2, '0')
  return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`
}

function shippingAddressText(order: Order) {
  return formatShippingAddress(order.shippingAddress)
}

function pickFirstText(record: Record<string, unknown>, keys: string[]) {
  for (const key of keys) {
    const value = record[key]
    if (typeof value === 'string' && value.trim()) return value.trim()
    if (typeof value === 'number') return String(value)
  }
  return ''
}

function cancellationRecord(order: Order) {
  const rawOrder = order as unknown as Record<string, unknown>
  const cancellation = rawOrder.cancellation
  if (cancellation && typeof cancellation === 'object') {
    return cancellation as Record<string, unknown>
  }
  return {} as Record<string, unknown>
}

function getCancellationReason(order: Order) {
  const cancellation = cancellationRecord(order)
  return pickFirstText(cancellation, ['cancelReason']) || '—'
}

function getCancellationApplyTime(order: Order) {
  const cancellation = cancellationRecord(order)
  const rawTime = pickFirstText(cancellation, ['requestTime'])
  return rawTime ? formatDate(rawTime) : '—'
}

function getBuyerName(shippingAddress?: Order['shippingAddress']) {
  if (!shippingAddress) return '—'
  return shippingAddress.fullName
    || `${shippingAddress.firstName || ''} ${shippingAddress.lastName || ''}`.trim()
    || '—'
}

function getBuyerPhone(shippingAddress?: Order['shippingAddress']) {
  return shippingAddress?.phone || '—'
}

function getOrderId(order: Order) {
  return order.orderId || String(order.id)
}

function getCreateTime(order: Order) {
  return order.createTime || ''
}

function getTotalAmount(order: Order) {
  return order.totalAmount ?? 0
}

function getFreight(order: Order) {
  if (order.totalSalesFreight != null && Number.isFinite(Number(order.totalSalesFreight))) {
    return Number(order.totalSalesFreight)
  }
  if (order.freight != null && Number.isFinite(Number(order.freight))) {
    return Number(order.freight)
  }
  return (order.items ?? []).reduce((sum, item) => sum + Number(item.salesFreight ?? 0), 0)
}

function statusView(status: OrderStatus | string) {
  return getOrderStatusDisplay(normalizedStatus(status), locale.value)
}

function getPayStatusText(payStatus: string) {
  const map: Record<string, string> = {
    UNPAID: t('dashboard.payStatusUnpaid'),
    SUCCESS: t('dashboard.payStatusPaid'),
    FAILED: t('dashboard.payStatusFailed'),
    CLOSED: t('dashboard.payStatusClosed'),
  }
  return map[payStatus] || payStatus
}

function getRefundStatusText(refundStatus?: string | null) {
  if (!refundStatus || refundStatus === 'NONE') return t('dashboard.refundStatusNone')
  const map: Record<string, string> = {
    PARTIAL: t('dashboard.refundStatusPartial'),
    FULL: t('dashboard.refundStatusFull'),
  }
  return map[refundStatus] || ''
}

function getItemShippingStatusText(item: Order['items'][number]) {
  if (item.cancelFlag === true || item.cancelFlag === 1 || item.cancelFlag === '1') return t('dashboard.statusCancelled')
  const status = item.shippingStatus ?? item.shipping?.shippingStatus
  if (status === true || status === 1 || status === '1') return t('dashboard.statusShipped')
  if (status === false || status === 0 || status === '0') return t('dashboard.statusUnshipped')
  if (typeof status === 'string') return status || ''
  return ''
}

function itemCancelledQty(item: Order['items'][number]) {
  const qty = Number(item.cancelledQty ?? 0)
  return Number.isFinite(qty) && qty > 0 ? Math.floor(qty) : 0
}

function shippingStatusClass(item: Order['items'][number]) {
  if (item.cancelFlag === true || item.cancelFlag === 1 || item.cancelFlag === '1') return 'is-cancelled'
  const status = item.shippingStatus ?? item.shipping?.shippingStatus
  if (status === true || status === 1 || status === '1') return 'is-shipped'
  if (status === false || status === 0 || status === '0') return 'is-unshipped'
  return 'is-other'
}

function shouldShowShippingStatus(order: Order, status?: string) {
  if (order.status === 'PENDING' || order.status === 'CANCELLED') return false
  return Boolean(status && status.trim())
}

async function copyText(label: string, value?: string) {
  const content = String(value ?? '').trim()
  if (!content || content === '—') {
    ElMessage.warning(t('dashboard.copyEmpty', { label }))
    return
  }
  try {
    await copyToClipboard(content)
    ElMessage.success(t('dashboard.copySuccess', { label }))
  } catch {
    ElMessage.error(t('dashboard.copyFailed', { label }))
  }
}

function logisticsPairKey(pair: LogisticsPair) {
  return `${pair.carrierCode}__${pair.trackingNumber}`
}

function getItemLogisticsPairs(item: Order['items'][number]) {
  return buildItemLogisticsPairs(item)
}

</script>

<template>
  <div class="orders-page">
    <div class="container orders-page__inner">
    <div class="orders-page__panel">
      <div class="orders-page__panel-head">
        <h1>{{ t('nav.myOrders') }}</h1>
        <!-- <span class="orders-page__result-count">共 {{ total }} 条</span> -->
      </div>
      <div class="orders-page__status-tabs">
        <button
          v-for="opt in statusOptions"
          :key="opt.value || 'all'"
          type="button"
          class="orders-page__status-tab"
          :class="{ 'is-active': queryForm.status === opt.value }"
          @click="handleStatusQuickChange(opt.value)"
        >
          {{ opt.label }}({{ statusTabCount(opt.value) }})
        </button>
        <AvailableBalanceBar compact :visible="true" />
<!--        <span class="select-count">{{ t('dashboard.currentTotal', { total, selected: selectedOrderIds.length }) }}</span>     -->
      </div>
      <el-form :inline="true" class="orders-page__filters">
        <el-form-item :label="t('dashboard.orderId')">
          <MultiKeywordInput v-model="queryForm.orderId" :placeholder="t('dashboard.orderIdPlaceholder')" :tip="t('dashboard.orderIdTip')" />
        </el-form-item>
        <el-form-item :label="t('dashboard.platformOrderId')">
          <MultiKeywordInput v-model="queryForm.platformOrderId" :placeholder="t('dashboard.platformOrderIdPlaceholder')" :tip="t('dashboard.platformOrderIdTip')" />
        </el-form-item>
<!--        <el-form-item v-if="queryForm.status === ''" label="订单状态">-->
<!--          <el-select-->
<!--            v-model="selectedStatusFilters"-->
<!--            placeholder="选择状态（可多选）"-->
<!--            style="width: 240px"-->
<!--            multiple-->
<!--            clearable-->
<!--            collapse-tags-->
<!--            collapse-tags-tooltip-->
<!--          >-->
<!--            <el-option-->
<!--              v-for="opt in dropdownStatusOptions"-->
<!--              :key="opt.value || 'all'"-->
<!--              :label="opt.label"-->
<!--              :value="opt.value"-->
<!--            />-->
<!--          </el-select>-->
<!--        </el-form-item>-->
        <el-form-item label="SKU">
          <MultiKeywordInput v-model="queryForm.sku" :placeholder="t('dashboard.skuPlaceholder')" :tip="t('dashboard.skuTip')" />
        </el-form-item>
        <el-form-item :label="t('dashboard.buyerName')">
          <el-input v-model="queryForm.buyerName" :placeholder="t('dashboard.buyerNamePlaceholder')" clearable />
        </el-form-item>
        <el-form-item :label="t('dashboard.orderTime')">
          <DateTimeRangePicker v-model="dateRange" />
        </el-form-item>
        <el-form-item class="orders-page__actions">
          <el-button type="primary" @click="handleSearch">{{ t('common.search') }}</el-button>
          <el-button @click="handleReset">{{ t('dashboard.reset') }}</el-button>
          <el-button v-if="queryForm.status === '' || queryForm.status === 'PENDING'" :icon="Upload" @click="importDialogVisible = true">{{ t('dashboard.importOrders') }}</el-button>
          <el-button :icon="Download" :loading="exporting" @click="handleExport">{{ t('dashboard.exportOrders') }}</el-button>
          <el-button
              v-if="queryForm.status === 'UNSHIPPED'"
              :icon="Remove"
              :disabled="!selectedOrderIds.length"
              @click="openInvalidateDialog"
              type="warning"
          >
            {{ t('dashboard.cancelOrders') }}
          </el-button>
          <el-button
              v-if="queryForm.status === 'PENDING'"
              type="primary"
              :icon="Wallet"
              :disabled="!selectedOrderIds.length"
              :loading="batchPaying"
              @click="paySelectedOrders"
          >
            {{ t('dashboard.batchPay') }}
          </el-button>
          <el-button
              v-if="queryForm.status === 'PENDING'"
              type="danger"
              :icon="Delete"
              :disabled="!selectedOrderIds.length"
              @click="deleteSelectedOrders"
          >
            {{ t('dashboard.deleteOrders') }}
          </el-button>
        </el-form-item>
      </el-form>
    </div>

    <div class="orders-page__list-wrap" v-loading="loading">
      <el-empty v-if="!orders.length && !loading" :description="t('dashboard.noOrders')" />
      <div v-if="orders.length">
        <MallOrderMobileCards
          :orders="orders"
          :selected-ids="selectedOrderIds"
          :recreating-order-id="recreatingOrderId"
          :pay-now="payNow"
          :can-delete="canDeleteOrder"
          :can-cancel="canCancelOrder"
          @toggle="toggleOrderSelection"
          @detail="openOrderDetail"
          @edit="openEditOrder"
          @delete="deleteOrderByRow"
          @cancel="openInvalidateDialogByRow"
          @recreate="recreateOrder"
        />
        <el-table class="orders-page__table" :class="{ 'is-en': locale === 'en-US' }" :data="orders" stripe style="width: 100%">
          <el-table-column width="36" align="center" class-name="orders-check-col" label-class-name="orders-check-col">
            <template #header>
              <input
                :checked="isAllOrdersSelected"
                type="checkbox"
                @change="toggleAllOrders(checkedFromEvent($event))"
              />
            </template>
            <template #default="{ row }">
              <input
                :checked="selectedOrderIds.includes(String(row.id))"
                type="checkbox"
                @change="toggleOrderSelection(String(row.id), checkedFromEvent($event))"
              />
            </template>
          </el-table-column>
          <el-table-column :label="t('dashboard.orderInfo')" min-width="220">
            <template #default="{ row }">
              <div class="section-block">
                <div class="order-meta-head">
                  <div class="section-main link">
                    <span @click="openOrderDetail(row)">{{ getOrderId(row) }}</span>
                    <button
                        v-if="getOrderId(row) !== '—'"
                        class="copy-inline-btn"
                        type="button"
                        :title="t('dashboard.copyOrderId')"
                        :aria-label="t('dashboard.copyOrderId')"
                        @click.stop="copyText(t('dashboard.orderId'), getOrderId(row))"
                    >
                      <el-icon><CopyDocument /></el-icon>
                    </button>
                  </div>
                  <!-- 只有全部才展示订单状态 -->
                  <span v-if="queryForm.status === ''" class="status-pill" :class="statusView(row.status).class">
                    {{ statusView(row.status).icon }} {{ statusView(row.status).label }}
                  </span>
                </div>
                <div class="section-kv-row">
                  <span class="section-kv-key">{{ t('dashboard.platformOrderId') }}</span>
                  <span class="section-kv-value section-kv-value--clamp">
                  {{ row.platformOrderId }}
                   <button
                       class="copy-inline-btn"
                       type="button"
                       :title="t('dashboard.copyPlatformOrderId')"
                       :aria-label="t('dashboard.copyPlatformOrderId')"
                       @click.stop="copyText(t('dashboard.platformOrderId'), row.platformOrderId)"
                   >
                    <el-icon><CopyDocument /></el-icon>
                  </button>
                </span>
                </div>
                <div class="section-kv-row">
                  <span class="section-kv-key">{{ t('dashboard.orderTime') }}</span>
                  <span class="section-kv-value">{{ formatDate(getCreateTime(row)) }}</span>
                </div>
                <div v-if="row.payExpireAt" class="section-kv-row">
                  <span class="section-kv-key">{{ t('dashboard.payCountdownLabel') }}</span>
                  <span class="section-kv-value"><PayCountdown :expire-at="row.payExpireAt" @expired="onPayCountdownExpired(row)" /></span>
                </div>
                <div class="section-kv-row">
                  <span class="section-kv-key">{{ t('dashboard.buyerLabel') }}</span>
                  <span class="section-kv-value">{{ getBuyerName(row.shippingAddress) }} ({{ getBuyerPhone(row.shippingAddress) }})</span>
                </div>
                <div class="section-kv-row">
                  <span class="section-kv-key">{{ t('dashboard.skuStats') }}</span>
                  <span class="section-kv-value">{{ t('dashboard.skuStatsValue', { count: orderSkuLineCount(row), qty: orderSkuQuantity(row) }) }}</span>
                </div>
                <div class="section-kv-row">
                  <span class="section-kv-key">{{ t('dashboard.address') }}</span>
                  <span class="section-kv-value section-kv-value--clamp">
                  {{ shippingAddressText(row) }}
                  <button
                      class="copy-inline-btn"
                      type="button"
                      :title="t('dashboard.address')"
                      :aria-label="t('dashboard.address')"
                      @click.stop="copyText(t('dashboard.address'), shippingAddressText(row))"
                  >
                    <el-icon><CopyDocument /></el-icon>
                  </button>
                </span>
                </div>
                <div v-if="row.buyerMessage" class="section-kv-row">
                  <span class="section-kv-key">{{ t('dashboard.buyerMessage') }}</span>
                  <span class="section-kv-value section-kv-value--clamp">{{ row.buyerMessage }}</span>
                </div>
              </div>
            </template>
          </el-table-column>
          <el-table-column :label="t('dashboard.amountInfo')" min-width="160">
            <template #default="{ row }">
              <div class="section-block">
                <div class="section-kv-row amount-primary">
                  <span class="section-kv-key">{{ t('dashboard.orderAmount') }}</span>
                  <strong class="section-kv-value amount-unified-text">{{ formatOrderPrice(row, getTotalAmount(row)) }}</strong>
                </div>
                <div class="section-kv-row">
                  <span class="section-kv-key">{{ t('dashboard.freight') }}</span>
                  <strong class="section-kv-value amount-unified-text amount-freight-text">{{ formatOrderPrice(row, getFreight(row)) }}</strong>
                </div>
                <div v-if="row.totalDiscount !== undefined && row.totalDiscount !== null && row.totalDiscount > 0" class="section-kv-row">
                  <span class="section-kv-key">{{ t('dashboard.discountAmount') }}</span>
                  <span class="section-kv-value">-{{ formatOrderPrice(row, row.totalDiscount) }}</span>
                </div>
                <div v-if="row.couponDeduct != null && Number(row.couponDeduct) > 0" class="section-kv-row">
                  <span class="section-kv-key">{{ t('orderDetail.couponDeduct') }}</span>
                  <span class="section-kv-value">{{ formatOrderPrice(row, row.couponDeduct) }}</span>
                </div>
                <div v-if="row.totalTax !== undefined && row.totalTax !== null && row.totalTax > 0" class="section-kv-row">
                  <span class="section-kv-key">{{ t('dashboard.tax') }}</span>
                  <span class="section-kv-value">{{ formatOrderPrice(row, row.totalTax) }}</span>
                </div>
                <div v-if="row.totalPayAmount !== undefined && row.totalPayAmount !== null && row.totalPayAmount > 0" class="section-kv-row">
                  <span class="section-kv-key">{{ t('dashboard.actualPayAmount') }}</span>
                  <strong class="section-kv-value amount-unified-text">{{ formatOrderPrice(row, row.totalPayAmount) }}</strong>
                </div>
                <div v-if="row.totalPayRefundAmount !== undefined && row.totalPayRefundAmount !== null && row.totalPayRefundAmount > 0" class="section-kv-row">
                  <span class="section-kv-key">{{ t('dashboard.refundAmount') }}</span>
                  <strong class="section-kv-value amount-unified-text amount-refund-text">{{ formatOrderPrice(row, row.totalPayRefundAmount) }}</strong>
                </div>
                <div class="section-kv-row">
                  <span class="section-kv-key">{{ t('dashboard.tradeStatus') }}</span>
                  <span class="section-kv-value">{{ getPayStatusText(row.payStatus) }} / {{ getRefundStatusText(row.refundStatus) }}</span>
                </div>
                <div v-if="row.cancellation" class="section-kv-row">
                  <el-popover
                      placement="top"
                      trigger="hover"
                      :width="280"
                      popper-class="order-cancellation-popover"
                  >
                    <template #reference>
                    <span class="section-kv-value order-cancellation-alert">
                      <svg
                          class="order-cancellation-alert__icon"
                          viewBox="0 0 24 24"
                          aria-hidden="true"
                      >
                        <path
                            fill="currentColor"
                            d="M12.97 3.13a1.2 1.2 0 0 0-1.94 0L1.9 15.64a1.2 1.2 0 0 0 .97 1.9h18.26a1.2 1.2 0 0 0 .97-1.9L12.97 3.13Zm-1.77 4.54h1.6v5.42h-1.6V7.67Zm.8 8.46a1.1 1.1 0 1 1 0-2.2 1.1 1.1 0 0 1 0 2.2Z"
                        />
                      </svg>
                      <span>{{ t('dashboard.cancelApplied') }}</span>
                    </span>
                    </template>
                    <div class="order-cancellation-detail">
                      <div class="order-cancellation-detail__row">
                        <span class="order-cancellation-detail__label">{{ t('dashboard.applyReason') }}</span>
                        <span class="order-cancellation-detail__value">{{ getCancellationReason(row) }}</span>
                      </div>
                      <div class="order-cancellation-detail__row">
                        <span class="order-cancellation-detail__label">{{ t('dashboard.applyTime') }}</span>
                        <span class="order-cancellation-detail__value">{{ getCancellationApplyTime(row) }}</span>
                      </div>
                    </div>
                  </el-popover>
                </div>
              </div>
            </template>
          </el-table-column>
          <el-table-column :label="t('dashboard.skuDetail')" min-width="280">
            <template #default="{ row }">
              <div class="sku-list">
                <div
                  v-for="(item, idx) in row.items"
                  :key="`${item.productId}-${item.lineItemId ?? idx}`"
                  class="sku-item"
                >
                  <div class="sku-item__media">
                    <el-image :src="item.skuImageUrl || item.imageUrl" fit="cover" class="sku-item__img" />
                    <span
                      v-if="shouldShowShippingStatus(row, getItemShippingStatusText(item) || item.shipping?.status)"
                      class="sku-status-pill sku-item__status-under"
                      :class="shippingStatusClass(item)"
                    >
                      {{ getItemShippingStatusText(item) || item.shipping?.status }}
                    </span>
                  </div>
                  <div class="sku-item__info">
                    <div class="sku-item__name">{{ item.skuTitle || '—' }}</div>                  
                      <div class="sku-meta-line">
                      <span v-if="item.sku" class="sku-meta-chip">
                        SKU: {{ item.sku }} x{{ item.quantity }}
                        <span v-if="row.status !== 'CANCELLED' && itemCancelledQty(item)">（{{ t('dashboard.cancelledQtyHint', { n: itemCancelledQty(item) }) }}）</span>
                         <button
                             class="copy-chip-btn"
                             type="button"
                             title="SKU"
                             aria-label="SKU"
                             @click.stop="copyText('SKU', item.sku)"
                         >
                          <el-icon><CopyDocument /></el-icon>
                        </button>
                      </span>
                        <span class="sku-meta-chip">{{ t('dashboard.unitPrice') }}: {{ formatOrderPrice(row, itemUnitAmount(item), item.currency) }}</span>
                        <span class="sku-meta-chip sku-meta-chip--freight">
                          {{ t('dashboard.freight') }}: {{ formatOrderPrice(row, item.salesFreight, item.currency) }}
                        </span>
                        <span class="sku-meta-chip sku-meta-chip--accent">{{ t('dashboard.subtotal') }}: {{ formatOrderPrice(row, itemTotalAmount(item), item.currency) }}</span>
<!--                        <span v-if="itemPayAmount(item) > 0" class="sku-meta-chip">-->
<!--                      {{ t('dashboard.actualPay') }}: {{ formatOrderPrice(row, itemPayAmount(item), item.currency) }}-->
<!--                    </span>-->
                        <span v-if="itemRefundAmount(item) > 0" class="sku-meta-chip sku-meta-chip--refund">
                      {{ t('dashboard.refund') }}: {{ formatOrderPrice(row, itemRefundAmount(item), item.currency) }}
                    </span>
                    </div>
                    <div
                      v-if="getItemLogisticsPairs(item).length"
                      class="sku-logistics-line"
                    >
                      <div class="sku-logistics-pairs">
                        <div
                          v-for="(pair, pairIdx) in getItemLogisticsPairs(item)"
                          :key="`${row.id}-${item.lineItemId ?? idx}-pair-${pairIdx}-${logisticsPairKey(pair)}`"
                          class="sku-logistics-pair"
                        >
                          <div class="sku-logistics-pair__line">
                            <a
                              v-if="pair.trackingNumber && pair.trackingUrl"
                              class="sku-logistics-pair__tracking is-link"
                              :href="pair.trackingUrl"
                              target="_blank"
                              rel="noopener noreferrer"
                              @click.stop
                            >{{ pair.trackingNumber }}</a>
                            <span v-else class="sku-logistics-pair__tracking">{{ pair.trackingNumber || t('dashboard.noTrackingNumber') }}</span>
                            <button
                                v-if="pair.trackingNumber"
                                class="copy-inline-btn"
                                type="button"
                                :title="t('dashboard.copyTrackingNumber')"
                                :aria-label="t('dashboard.copyTrackingNumber')"
                                @click.stop="copyText(t('dashboard.copyTrackingNumber'), pair.trackingNumber)"
                            >
                              <el-icon><CopyDocument /></el-icon>
                            </button>
                          </div>
                          <div class="sku-logistics-pair__line">
                            <span class="sku-logistics-pair__carrier">{{ pair.carrierCode || t('dashboard.noCarrierCode') }}</span>
                            <button
                                v-if="pair.carrierCode"
                                class="copy-inline-btn"
                                type="button"
                                :title="t('dashboard.copyCarrierCode')"
                                :aria-label="t('dashboard.copyCarrierCode')"
                                @click.stop="copyText(t('dashboard.copyCarrierCode'), pair.carrierCode)"
                            >
                              <el-icon><CopyDocument /></el-icon>
                            </button>
                          </div>
                          <div
                            v-if="getTrack718StatusText(pair.track718LastStatusCode, pair.track718LastStatus, locale)"
                            class="sku-logistics-pair__line"
                          >
                            <span
                              class="sku-logistics-pair__status"
                              :class="`is-${getTrack718StatusTone(pair.track718LastStatusCode, pair.track718LastStatus)}`"
                            >
                              {{ getTrack718StatusText(pair.track718LastStatusCode, pair.track718LastStatus, locale) }}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                    <div v-if="row.status === 'SHIPPED'" class="sku-item__action">
                      <el-button type="danger" size="small" @click.stop="openAfterSaleDialog(row, item)">
                        {{ t('dashboard.applyAfterSale') }}
                      </el-button>
                    </div>
                  </div>
                </div>
                <el-empty
                    v-if="!row.items.length"
                    :image-size="56"
                    :description="t('dashboard.noSkuDetail')"
                    class="sku-detail-card__empty"
                />
              </div>
            </template>
          </el-table-column>
          <el-table-column :label="t('dashboard.actions')" width="120" fixed="right" align="center">
            <template #default="{ row }">
              <div class="order-actions">
                <el-button
                  class="order-action-detail"
                  size="small"
                  @click="openOrderDetail(row)"
                >
                  {{ t('dashboard.detail') }}
                </el-button>
                <el-button
                  v-if="row.status === 'PENDING'"
                  type="primary"
                  size="small"
                  :disabled="isPayExpired(row.payExpireAt, payNow)"
                  @click="openOrderDetail(row)"
                >
                  {{ t('dashboard.goToPay') }}
                </el-button>
                <el-button
                  v-if="row.status === 'PENDING'"
                  size="small"
                  @click="openEditOrder(row)"
                >
                  {{ t('common.edit') }}
                </el-button>
                <el-button
                  v-if="canDeleteOrder(row)"
                  type="danger"
                  size="small"
                  @click="deleteOrderByRow(row)"
                >
                  {{ t('common.delete') }}
                </el-button>
                <el-button
                  v-if="canCancelOrder(row)"
                  type="warning"
                  size="small"
                  @click="openInvalidateDialogByRow(row)"
                >
                  {{ t('common.cancel') }}
                </el-button>
                <el-button
                  v-if="row.status === 'CANCELLED'"
                  type="primary"
                  size="small"
                  :loading="recreatingOrderId === String(row.id)"
                  @click="recreateOrder(row)"
                >
                  {{ t('dashboard.recreate') }}
                </el-button>
              </div>
            </template>
          </el-table-column>
        </el-table>
      </div>

      <div v-if="total > 0" class="orders-page__pager">
        <el-button
          v-if="queryForm.status === 'PENDING'"
          type="primary"
          :icon="Wallet"
          :disabled="!selectedOrderIds.length"
          :loading="batchPaying"
          @click="paySelectedOrders"
        >
          {{ t('dashboard.batchPay') }}
        </el-button>
        <span class="orders-page__pager-total">{{ t('dashboard.totalRecords', { total }) }}</span>
        <el-pagination
          v-model:current-page="page"
          :page-size="pageSize"
          :total="total"
          layout="prev, pager, next"
          background
        />
      </div>
    </div>

    </div>

    <AfterSaleApplyDialog ref="afterSaleDialogRef"/>

    <OrderInfoEditDialog
      v-model="editVisible"
      :order="editingOrder"
      :submitting="editSubmitting"
      @submit="saveOrderInfo"
    />

    <OrderImportDialog v-model="importDialogVisible" @imported="loadOrders" />

    <el-dialog v-model="invalidateDialogVisible" :title="t('dashboard.cancelOrder')" width="520px" :close-on-click-modal="false">
      <div class="invalidate-panel">
        <p class="invalidate-panel__desc" v-html="t('dashboard.cancelOrderDesc', { count: selectedOrders.length })"></p>
        <div class="invalidate-panel__field">
          <span class="invalidate-panel__label">{{ t('dashboard.selectCancelReason') }}</span>
          <el-select v-model="invalidateReason" :placeholder="t('dashboard.cancelReasonPlaceholder')" style="width: 100%">
            <el-option v-for="item in invalidateReasonOptions" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </div>
        <div v-if="invalidateReason === 'OTHER'" class="invalidate-panel__field">
          <span class="invalidate-panel__label">{{ t('dashboard.specificReason') }}</span>
          <el-input v-model="invalidateCustomReason" type="textarea" rows="2" maxlength="100" :placeholder="t('dashboard.specificReasonPlaceholder')" />
        </div>
      </div>
      <template #footer>
        <el-button @click="invalidateDialogVisible = false">{{ t('dashboard.close') }}</el-button>
        <el-button type="warning" :loading="invalidateSubmitting" @click="invalidateSelectedOrders">{{ t('common.confirm') }}</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped lang="scss">
@use '../styles/order-shared.scss' as orderShared;

.orders-page {
  background: #f9fafb;
  padding: 32px 0 64px;
  min-height: calc(100vh - 160px);

  &__inner {
    padding: 0 16px;
  }

  &__panel {
    border: 1px solid #e5e7eb;
    border-radius: 12px;
    background: #fff;
    box-shadow: 0 2px 10px rgba(15, 23, 42, 0.06);
    margin-bottom: 10px;
    overflow: hidden;
  }

  &__panel-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 8px 16px 10px;

    h1 {
      margin: 0;
      color: var(--primary-blue);
      font-size: 24px;
    }
  }

  &__result-count {
    color: #64748b;
    font-size: 14px;
  }

  &__pager {
    margin-top: 24px;
    display: flex;
    justify-content: flex-end;
    align-items: center;
    gap: 12px;
  }

  &__pager-total {
    color: #64748b;
    font-size: 14px;
  }

  &__filters {
    margin-bottom: 0;
    padding: 8px 16px 4px;
    background: #fafafa;
    border-top: 1px solid #e5e7eb;
    border-radius: 0;
    box-shadow: none;
  }

  &__status-tabs {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 2px 8px;
    margin-bottom: 10px;
    padding: 0 4px;
  }

  &__actions {
    margin-left: auto;
  }

  &__list-wrap {
    border: 1px solid #e5e7eb;
    border-radius: 12px;
    background: #fff;
    //padding: 8px;
    box-shadow: 0 2px 10px rgba(15, 23, 42, 0.06);
  }

  &__status-tab {
    border: none;
    background: transparent;
    color: #64748b;
    padding: 8px 14px;
    font-size: 14px;
    font-weight: 500;
    cursor: pointer;
    border-bottom: 2px solid transparent;
    margin-bottom: -1px;
    white-space: nowrap;
    transition: color .2s ease, border-color .2s ease;

    &:hover {
      color: #334155;
    }

    &.is-active {
      color: #2826c7;
      border-bottom-color: #2826c7;
      font-weight: 600;
    }

    &:focus-visible {
      outline: 2px solid #fdba74;
      outline-offset: -2px;
    }
  }
}

:deep(.orders-page__filters .el-form-item) {
  margin-right: 12px;
  margin-bottom: 10px;
}

:deep(.orders-page__filters .el-form-item__label) {
  white-space: nowrap;
}

@media (max-width: 992px) {
  :deep(.orders-page__filters .el-form-item) {
    display: flex;
    width: 100%;
    margin-right: 0;
  }

  :deep(.orders-page__filters .el-form-item__content) {
    flex: 1;
    min-width: 0;
  }

  :deep(.orders-page__filters .el-date-editor) {
    width: 100% !important;
    max-width: 100%;
  }
}

.orders-toolbar {
  display: flex;
  align-items: center;
  gap: 12px;
  background: #fff;
  border: 1px solid #e8edf3;
  border-radius: 12px;
  padding: 10px 14px;
  box-shadow: 0 2px 10px rgba(15, 23, 42, 0.04);

  &__count {
    color: #64748b;
    font-size: 14px;
  }
}

.orders-page__status-tabs .select-count {
  margin-left: auto;
  padding-left: 12px;
  white-space: nowrap;
  font-size: 13px;
  color: #64748b;
}

.orders-page__table {
  margin-top: 12px;
  width: 100%;
}

:deep(.orders-page__table .el-table__cell) {
  vertical-align: top;
  padding: 8px;
}

:deep(.orders-page__table .el-table__header .el-table__cell) {
  padding: 8px;
}

:deep(.orders-page__table .orders-check-col) {
  overflow: visible;
}

:deep(.orders-page__table .orders-check-col .cell) {
  padding: 0 8px;
  overflow: visible;
}

:deep(.orders-page__table .status-pill) {
  padding: 2px 8px;
  font-size: 12px;
  gap: 2px;
  line-height: 1.4;
}

.section-block {
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  column-gap: 6px;
  row-gap: 4px;
  min-width: 0;
}

.order-meta-head {
  grid-column: 1 / -1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  margin-bottom: 2px;
}

.section-main {
  color: #0f172a;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  word-break: break-all;
}

.section-main.link span {
  cursor: pointer;
}

.section-main.link span:hover {
  color: #1d4ed8;
  text-decoration: underline;
}

.section-kv-row {
  display: contents;
  font-size: 12px;
  line-height: 1.45;
  color: #64748b;

  &:has(.order-cancellation-alert) {
    display: block;
    grid-column: 1 / -1;
  }
}

.section-kv-key {
  white-space: nowrap;
  text-align: right;
  font-size: 12px;
  line-height: 1.45;
  color: #64748b;

  &::after {
    content: '：';
  }
}

.is-en .section-kv-key::after {
  content: ':';
}

.section-kv-value {
  color: #0b1324;
  min-width: 0;
  word-break: break-word;
  line-height: 1.45;
}

.section-kv-value--clamp {
  align-items: flex-start;
  gap: 2px;
}

.amount-primary .section-kv-value {
  font-weight: 700;
}

.amount-unified-text {
  color: var(--primary-blue);
  font-family: var(--font-sans);
  font-size: var(--font-size-price-sm);
  font-weight: 700;
  line-height: 1.2;
}

.amount-refund-text {
  color: #ef4444;
}

.amount-freight-text {
  color: #0d9488;
}

.order-cancellation-alert {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
  color: #ef4444;
  font-size: 13px;
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 2px;
  cursor: pointer;
}

.order-cancellation-alert__icon {
  width: 15px;
  height: 15px;
  display: inline-block;
  flex-shrink: 0;
}

.order-cancellation-detail {
  display: flex;
  flex-direction: column;
  gap: 6px;
  color: #334155;
  font-size: 13px;
  line-height: 1.45;
}

.order-cancellation-detail__row {
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  align-items: start;
  gap: 8px;
}

.order-cancellation-detail__label {
  white-space: nowrap;
  color: #64748b;
}

.order-cancellation-detail__value {
  color: #0f172a;
  word-break: break-word;
}

:deep(.order-cancellation-popover) {
  padding: 10px 12px;
}

.sku-list {
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
}

.order-actions {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}

.order-actions :deep(.el-button) {
  margin: 0;
}

.order-actions :deep(.el-button + .el-button) {
  margin-left: 0;
}

.sku-item {
  &__media {
    width: auto;
    min-width: 40px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    flex-shrink: 0;
  }

  &__status-under {
    width: max-content;
    max-width: none;
    justify-content: center;
    text-align: center;
    white-space: nowrap;
    font-size: 11px;
    padding: 1px 5px;
    box-sizing: border-box;
    line-height: 1.25;
  }

  &__action {
    display: flex;
    justify-content: flex-end;
    margin-top: auto;
    padding-top: 6px;
  }
}

@include orderShared.order-stream;
@include orderShared.invalidate-panel;
@include orderShared.status-pill;
@include orderShared.mall-order-action-colors;

.order-card {
  background: #fff;
  border: 1px solid #e8edf3;
  border-radius: 14px;
  box-shadow: 0 2px 10px rgba(15, 23, 42, 0.04);
  padding: 10px;
  margin-bottom: 3px;

  &__header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    padding-bottom: 8px;
    margin-bottom: 10px;
    border-bottom: 1px solid #edf1f7;
  }

  &__header-left,
  &__header-right {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }

  &__check {
    width: 16px;
    height: 16px;
    cursor: pointer;
  }

  &__top-no {
    font-size: 14px;
    font-weight: 700;
    color: #0f172a;
    word-break: break-all;
    border: none;
    background: transparent;
    padding: 0;
    text-align: left;
  }

  &__top-no--link {
    cursor: pointer;
  }

  &__top-no--link:hover {
    color: #1d4ed8;
    text-decoration: underline;
  }

  &__detail-btn {
    height: 28px;
    padding: 0 10px;
    border-radius: 8px;
    font-weight: 600;
  }

  &__content {
    display: grid;
    grid-template-columns: 350px 260px 1fr;
    gap: 12px;
    margin-bottom: 10px;
  }

  &__footer {
    padding-top: 8px;
    border-top: 1px solid #edf1f7;
  }

  &__actions {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }
}

.order-info-card,
.amount-info-card,
.sku-detail-card {
  border: 1px solid #edf1f7;
  border-radius: 10px;
  background: #f8fafc;
  overflow: hidden;
  display: flex;
  flex-direction: column;

  &__title {
    padding: 8px 10px;
    font-size: 13px;
    font-weight: 600;
    color: #334155;
    background: #f1f5f9;
    border-bottom: 1px solid #e2e8f0;
    flex-shrink: 0;
  }

  &__body {
    padding: 10px;
    flex: 1;
    overflow: auto;
  }
}

.order-info-row,
.amount-info-row {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 6px;
  padding: 6px 0;
  border-bottom: 1px dashed #e2e8f0;

  &:last-child {
    border-bottom: none;
  }

  &__label {
    font-size: 13px;
    color: #64748b;
    flex-shrink: 0;
    white-space: nowrap;
  }

  &__value {
    font-size: 13px;
    color: #0b1324;
    text-align: left;
    word-break: break-word;
    font-weight: 500;
    flex: 1;
  }

  &__message {
    color: #64748b;
    font-size: 13px;
    line-height: 1.4;
  }
}

.amount-info-row {
  &__total {
    font-size: 14px;
    font-weight: 700;
    color: var(--primary-blue);
  }

  &__value {
    color: #0a66c2;
  }

  &__refund {
    color: #ef4444;
    font-weight: 600;
  }
}

.sku-detail-card {
  &__body {
    padding: 10px;
    max-height: 320px;
    overflow-y: auto;
  }

  &__empty {
    margin-top: 8px;
  }
}

.sku-item {
  display: flex;
  gap: 6px;
  padding: 5px 6px;
  border-radius: 6px;
  background: #fff;
  border: 1px solid #e2e8f0;
  margin-bottom: 0;
  min-width: 0;

  &__img {
    width: 40px;
    height: 40px;
    border-radius: 6px;
    flex-shrink: 0;
  }

  &__info {
    display: flex;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
    flex: 1;
  }

  &__name {
    font-size: 13px;
    font-weight: 600;
    color: #0f172a;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: normal;
  }

  &__meta {
    display: flex;
    gap: 8px;
    font-size: 13px;
    color: #64748b;
  }

  &__price > strong {
    color: var(--primary-blue);
    font-family: var(--font-sans);
    font-size: var(--font-size-price-sm);
    font-weight: 700;
    line-height: 1.2;
  }
}

.sku-meta-line {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.sku-meta-chip {
  display: inline-flex;
  align-items: center;
  padding: 0 5px;
  border-radius: 999px;
  font-size: 12px;
  line-height: 1.3;
  color: #475569;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
}

.copy-chip-btn {
  margin-left: 4px;
  border: none;
  background: transparent;
  color: #2563eb;
  font-size: 13px;
  cursor: pointer;
  opacity: 1;
  padding: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  line-height: 1;
}

.copy-chip-btn:hover {
  color: #1d4ed8;
}

.sku-meta-chip--accent {
  color: #1d4ed8;
  background: #eff6ff;
  border-color: #bfdbfe;
}

.sku-meta-chip--freight {
  color: #0d9488;
  background: #f0fdfa;
  border-color: #99f6e4;
}

.sku-meta-chip--refund {
  color: #b42318;
  background: #fef3f2;
  border-color: #fecdca;
}

.sku-status-pill {
  display: inline-flex;
  align-items: center;
  font-size: 12px;
  padding: 0 5px;
  border-radius: 999px;
  line-height: 1.3;
  color: #334155;
  background: #f1f5f9;
  border: 1px solid #e2e8f0;
}

.sku-status-pill.is-shipped {
  color: #166534;
  background: #ecfdf3;
  border-color: #bbf7d0;
}

.sku-status-pill.is-unshipped {
  color: #9a3412;
  background: #fff7ed;
  border-color: #fed7aa;
}

.sku-status-pill.is-cancelled {
  color: #64748b;
  background: #f1f5f9;
  border-color: #cbd5e1;
}

.sku-status-pill.is-other {
  color: #1e40af;
  background: #eff6ff;
  border-color: #bfdbfe;
}

.sku-logistics-line {
    margin-top: 2px;
    padding-top: 2px;
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 4px;
    min-width: 0;
    max-width: 100%;
    font-size: 12px;
}

.sku-logistics-pairs {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 4px;
  width: 100%;
  min-width: 0;
}

.sku-logistics-pair {
  display: inline-flex;
  flex-direction: row;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  flex: 0 1 auto;
  min-width: 0;
  max-width: 100%;
  box-sizing: border-box;
  padding: 2px 6px;
  border-radius: 6px;
  border: 1px solid #e2e8f0;
  background: #fafcff;
}

.sku-logistics-pair__line {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  max-width: 100%;
}

.sku-logistics-pair__carrier {
  color: #64748b;
  white-space: nowrap;
}

.sku-logistics-pair__tracking {
  color: #1d4ed8;
  font-weight: 500;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;
  min-width: 0;
  max-width: 100%;
  white-space: normal;
  overflow-wrap: anywhere;
  word-break: break-all;

  &.is-link {
    text-decoration: none;
    cursor: pointer;

    &:hover {
      text-decoration: underline;
    }
  }
}

.sku-logistics-pair__status {
  display: inline-flex;
  align-items: center;
  padding: 0 6px;
  border-radius: 999px;
  line-height: 1.3;
  font-size: 12px;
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

.copy-inline-btn {
  margin-left: 4px;
  border: none;
  background: transparent;
  color: #2563eb;
  cursor: pointer;
  font-size: 13px;
  padding: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  line-height: 1;
  flex-shrink: 0;
  position: relative;
  z-index: 1;
}

.copy-inline-btn:hover {
  color: #1d4ed8;
}

.orders-page {
  &__message {
    color: #64748b;
    font-size: 13px;
    line-height: 1.5;
    word-break: break-word;
  }
}

@media (max-width: 1200px) {
  .order-card {
    &__content {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .sku-detail-card {
      grid-column: span 2;
    }
  }
}

@media (max-width: 768px) {
  .orders-page {
    padding: 24px 0 48px;
  }

  .orders-page__table {
    display: none;
  }

  .orders-page__actions {
    margin-left: 0;
  }

  .order-card {
    &__header {
      flex-direction: column;
      align-items: flex-start;
      gap: 8px;
    }

    &__header-right {
      width: 100%;
      justify-content: space-between;
    }

    &__content {
      grid-template-columns: 1fr;
    }

    .sku-detail-card {
      grid-column: span 1;
    }
  }

  .sku-item {
    &__name {
      max-width: 100%;
    }
  }
}
</style>