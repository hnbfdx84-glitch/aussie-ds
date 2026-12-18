<script setup lang="ts">
import {computed, onMounted, ref, watch} from 'vue'
import {ElMessage, ElMessageBox} from 'element-plus'
import {CopyDocument, Delete, Download, Remove, Upload} from '@element-plus/icons-vue'
import {useRoute, useRouter} from 'vue-router'
import AdminPageShell from '@/admin-console/components/AdminPageShell.vue'
import AdminFilterCard from '@/admin-console/components/AdminFilterCard.vue'
import AdminTableCard from '@/admin-console/components/AdminTableCard.vue'
import AdminStatusTag from '@/admin-console/components/AdminStatusTag.vue'
import AdminActionButton from '@/admin-console/components/AdminActionButton.vue'
import AdminTableActions from '@/admin-console/components/AdminTableActions.vue'
import AdminDistributorSelect from '@/admin-console/components/AdminDistributorSelect.vue'
import DateTimeRangePicker from '@/components/DateTimeRangePicker.vue'
import MultiKeywordInput from '@/components/MultiKeywordInput.vue'
import OrderDetailDialog from '@/pages/OrderDetailDialog.vue'
import OrderInfoEditDialog from '@/components/order/OrderInfoEditDialog.vue'
import OrderImportDialog from '@/components/order/OrderImportDialog.vue'
import PayCountdown from '@/components/order/PayCountdown.vue'
import type {LogisticsPair, Order, OrderListParams, OrderStatus, UpdateOrderPayload} from '@/types/order'
import {getOrderStatusDisplay} from '@/utils/orderStatusDisplay'
import {copyToClipboard} from '@/utils/clipboard'
import {
  confirmAdminShipment,
  deleteAdminOrders,
  exportAdminOrders,
  fetchAdminOrderById,
  fetchAdminOrders,
  fetchAdminOrderStatusSummary,
  invalidateAdminOrders,
  type OrderStatusSummary,
  reconcileAdminOrderPayment,
  recreateAdminCancelledOrder,
  updateAdminPendingOrder,
} from '@/api/orders'
import {formatShippingAddress} from '@/utils/shippingAddress'
import {calcItemPayableAmount, formatOrderPrice as formatOrderPriceByCurrency} from '@/utils/orderPrice'
import {buildItemLogisticsPairs, getTrack718StatusText, getTrack718StatusTone} from '@/utils/track718'
import {useUserStore} from '@/stores/user'
import {getDictOptions} from '@/admin-console/utils/dict'

const statusOptions: Array<{ label: string; value: OrderStatus | '' }> = [
  { label: '全部', value: '' },
  { label: '待支付', value: 'PENDING' },
  { label: '待发货', value: 'UNSHIPPED' },
  { label: '已发货', value: 'SHIPPED' },
  { label: '已取消', value: 'CANCELLED' },
]

const filters = ref({
  orderId: '',
  platformOrderId: '',
  fullName: '',
  sku: '',
  phone: '',
  status: '' as OrderStatus | '',
  userIds: [] as number[],
})
const orderDateRange = ref<string[]>([])
const selectedStatusFilters = ref<OrderStatus[]>([])

type OrderRow = {
  id: string
  orderId: string
  platformOrderId: string
  salesChannel: string
  distributorName: string
  productTitle: string
  productImage: string
  sku: string
  skuDetails: Array<{
    lineOrderId: string
    itemTitle: string
    sku: string
    quantity: number
    cancelledQty: number
    shippingStatus: string
    imageUrl: string
    unitPriceText: string
    freightText: string
    totalPriceText: string
    payAmountText: string
    refundAmountText: string
  }>
  skuLineCount: number
  skuQuantity: number
  amount: number
  totalPayAmount: number
  totalPayRefundAmount: number
  freight: number
  currency: string
  amountText: string
  couponDeductText: string
  payAmountText: string
  refundAmountText: string
  freightText: string
  memberName: string
  buyerMessage: string
  fullName: string
  phone: string
  email: string
  company: string
  country: string
  countryCode: string
  province: string
  city: string
  street1: string
  street2: string
  zipcode: string
  address: string
  carrier: string
  carrierCode: string
  shippingService: string
  latestTrack: string
  trackingNo: string
  trackingNumber: string
  logisticsPairs: LogisticsPair[]
  shippingDetails: Array<{
    itemTitle: string
    sku: string
    quantity: number
    shippingStatus: string
    carrier: string
    carrierCode: string
    shippingService: string
    trackingNo: string
    trackingNumber: string
    logisticsPairs: LogisticsPair[]
    latestTrack: string
  }>
  status: OrderStatus
  statusText: string
  hasCancellationRequest: boolean
  cancelButtonFlag: boolean
  createdAt: string
  orderTime: string
  payExpireAt?: number | null
  payTime: string
  isPaid: boolean
  paymentStatusText: string
  refundStatusText: string
}

const loading = ref(false)
const exporting = ref(false)
const total = ref(0)
const pageNum = ref(1)
const pageSize = ref(10)
const sourceRows = ref<OrderRow[]>([])
const statusSummary = ref<OrderStatusSummary>({
  ALL: 0,
  PENDING: 0,
  UNSHIPPED: 0,
  SHIPPED: 0,
  CANCELLED: 0,
})

const selectedOrderIds = ref<string[]>([])
const logisticsVisible = ref(false)
const currentOrder = ref<Order | null>(null)
const invalidateDialogVisible = ref(false)
type ShipmentTrackingDraft = {
  key: string
  carrierCode: string
  carrierName: string
  shippingService: string
  trackingNumber: string
  trackingUrl: string
  /** 最近一次按承运商模板自动生成的链接，用来判断用户是否改过 */
  trackingUrlGenerated: string
  postcode: string
  shipDate: string
}

type LogisticsCarrierOption = {
  name: string
  urlTemplate: string
}

const LOGISTICS_DICT_CODE = 'aus_drop_logistics_url'
const POSTCODE_CARRIER_NAMES = new Set(['allied express', 'yodel'])

type ShipmentLineDraft = {
  lineOrderId: string
  sku: string
  quantity: number
  trackings: ShipmentTrackingDraft[]
}

const shipmentDialogVisible = ref(false)
const shipmentSubmitting = ref(false)
const shipmentOrder = ref<OrderRow | null>(null)
const shipmentLineDrafts = ref<ShipmentLineDraft[]>([])
const logisticsCarriers = ref<LogisticsCarrierOption[]>([])
let logisticsCarrierTask: Promise<void> | null = null
let shipmentTrackingSeed = 0
const invalidateSubmitting = ref(false)
const invalidateReason = ref('运费高')
const invalidateCustomReason = ref('')
const deleteDialogVisible = ref(false)
const deleteSubmitting = ref(false)
const recreatingOrderId = ref<string | null>(null)
const editVisible = ref(false)
const editSubmitting = ref(false)
const editingOrder = ref<Order | null>(null)
const importDialogVisible = ref(false)

const orderActionReasonOptions: Array<{ label: string; value: string }> = [
  { label: '运费高', value: '运费高' },
  { label: '无可用渠道', value: '无可用渠道' },
  { label: 'OOS', value: 'OOS' },
  { label: '风控拦截', value: '风控拦截' },
  { label: '分销商要求取消', value: '分销商要求取消' },
  { label: '其他', value: 'OTHER' },
]

function orderTimeValue(input?: string) {
  if (!input) return Number.NaN
  const timestamp = Date.parse(input)
  return Number.isFinite(timestamp) ? timestamp : Number.NaN
}

function compareNewestOrdersFirst(a: OrderRow, b: OrderRow) {
  const timeA = orderTimeValue(a.createdAt)
  const timeB = orderTimeValue(b.createdAt)
  const validA = Number.isFinite(timeA)
  const validB = Number.isFinite(timeB)
  if (validA && validB && timeB !== timeA) return timeB - timeA
  if (validA !== validB) return validA ? -1 : 1
  return String(b.id).localeCompare(String(a.id), undefined, { numeric: true })
}

const pageRows = computed(() => {
  const rows = !filters.value.phone.trim()
    ? sourceRows.value
    : sourceRows.value.filter((item) => item.phone.includes(filters.value.phone.trim()))
  return [...rows].sort(compareNewestOrdersFirst)
})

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

const selectedRows = computed(() => {
  const selectedSet = new Set(selectedOrderIds.value)
  return pageRows.value.filter((row) => selectedSet.has(row.id))
})

const selectedDirectCancelRows = computed(() =>
  selectedRows.value.filter((row) => row.status === 'UNSHIPPED' && !row.hasCancellationRequest),
)

const selectedCancelDialogDesc = computed(() => {
  const count = selectedDirectCancelRows.value.length
  return `已选择 ${count} 个订单，提交后将创建取消申请，审核通过后才会取消并退款。`
})
const router = useRouter()
const route = useRoute()
const userStore = useUserStore()

const isAllSelected = computed(
  () => pageRows.value.length > 0 && selectedOrderIds.value.length === pageRows.value.length,
)

function checkedFromEvent(event: Event) {
  return (event.target as HTMLInputElement | null)?.checked ?? false
}

function toggleAllOrders(checked: boolean) {
  selectedOrderIds.value = checked ? pageRows.value.map((row) => row.id) : []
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

function formatDateTime(input?: string) {
  if (!input) return '—'
  const date = new Date(input)
  if (Number.isNaN(date.getTime())) return input
  return date.toLocaleString('zh-CN')
}

function payStatusText(status: Order['payStatus']) {
  if (status === 'SUCCESS') return '已支付'
  if (status === 'FAILED') return '支付失败'
  if (status === 'CLOSED') return '已关闭'
  return '未支付'
}

function refundStatusText(status: Order['refundStatus']) {
  if (status === 'FULL') return '全额退款'
  if (status === 'PARTIAL') return '部分退款'
  return '无退款'
}

function pickTextField(source: Record<string, unknown>, keys: string[]) {
  for (const key of keys) {
    const value = source[key]
    if (typeof value === 'string' && value.trim()) {
      return value.trim()
    }
  }
  return ''
}

function hasDisplayValue(value?: string) {
  return Boolean(value && value.trim() && value.trim() !== '—')
}

function logisticsPairKey(pair: LogisticsPair) {
  return `${pair.carrierCode}__${pair.trackingNumber}`
}

function itemShippingStatusText(item: Order['items'][number]) {
  if (item.cancelFlag === true || item.cancelFlag === 1 || item.cancelFlag === '1') return '已取消'
  const status = item.shippingStatus ?? item.shipping?.shippingStatus
  if (status === true || status === 1 || status === '1') return '已发货'
  if (status === false || status === 0 || status === '0') return '待发货'
  if (typeof status === 'string') return status.trim()
  return ''
}

function shippingStatusClass(status?: string) {
  const text = status?.trim() || ''
  if (!text) return ''
  if (text.includes('已取消')) return 'is-cancelled'
  if (text.includes('已发货')) return 'is-shipped'
  if (text.includes('待发货')) return 'is-unshipped'
  return 'is-other'
}

function shouldShowShippingStatus(row: OrderRow, status?: string) {
  if (row.status === 'PENDING' || row.status === 'CANCELLED') return false
  return hasDisplayValue(status)
}

async function copyText(label: string, value?: string) {
  const content = String(value ?? '').trim()
  if (!content || content === '—') {
    ElMessage.warning(`${label}为空，无法复制`)
    return
  }
  try {
    await copyToClipboard(content)
    ElMessage.success(`${label}已复制`)
  } catch {
    ElMessage.error(`${label}复制失败，请手动复制`)
  }
}

function pickShippingCarrierCode(item: Order['items'][number]) {
  const values = buildItemLogisticsPairs(item).map((pair) => pair.carrierCode).filter(Boolean)
  return Array.from(new Set(values)).join(' / ')
}

function pickShippingCarrierName(item: Order['items'][number]) {
  const firstFulfillment = item.fulfillments?.[0]
  return firstFulfillment?.carrierName?.trim() || item.shipping?.carrierName?.trim() || ''
}

function pickShippingTrackingNumber(item: Order['items'][number]) {
  const values = buildItemLogisticsPairs(item).map((pair) => pair.trackingNumber).filter(Boolean)
  return Array.from(new Set(values)).join(' / ')
}

function toRow(order: Order): OrderRow {
  const items = Array.isArray(order.items) ? order.items : []
  const firstItem = items[0]
  const shipping = firstItem?.shipping
  const itemFreight = items.reduce((sum, item) => sum + Number(item.salesFreight ?? 0), 0)
  const freight = Number(order.totalSalesFreight ?? order.freight ?? 0) || itemFreight
  const skuQuantity = items.reduce((sum, item) => sum + Number(item.quantity ?? 0), 0)
  const skuLineCount = items.length
  const amount = Number(order.totalAmount ?? 0)
  const totalPayAmount = Number(order.totalPayAmount ?? 0)
  const couponDeduct = Number(order.couponDeduct ?? 0)
  const totalPayRefundAmount = Number(order.totalPayRefundAmount ?? 0)
  const currency = firstItem?.currency || order.currency || 'AUD'
  const rawOrder = order as unknown as Record<string, unknown>
  const status = normalizedStatus(order.status)
  const isPaid = order.payStatus === 'SUCCESS'
  const hasRefund = order.refundStatus === 'PARTIAL' || order.refundStatus === 'FULL'
  const hasCancellationRequest = Boolean(rawOrder.cancellation)

  const shippingAddress = order.shippingAddress
  const buyerName = shippingAddress?.fullName
    || (shippingAddress?.firstName && shippingAddress?.lastName ? `${shippingAddress.firstName} ${shippingAddress.lastName}` : '')
    || pickTextField(rawOrder, ['buyerName', 'buyer', 'memberName', 'userName', 'nickname'])

  const shippingDetails = items.map((item) => ({
    itemTitle: item.skuTitle || item.name || '—',
    sku: item.sku || '—',
    quantity: Number(item.quantity ?? 0),
    shippingStatus: itemShippingStatusText(item),
    carrier: pickShippingCarrierName(item),
    carrierCode: pickShippingCarrierCode(item),
    shippingService: item.shipping?.shippingService?.trim() || '',
    trackingNo: pickShippingTrackingNumber(item),
    trackingNumber: pickShippingTrackingNumber(item),
    logisticsPairs: buildItemLogisticsPairs(item),
    latestTrack: item.shipping?.lastEvent?.trim() || item.shipping?.status?.trim() || '',
  }))

  const skuDetails = items.map((item) => {
    const quantity = Number(item.quantity ?? 0)
    const goodsAmount = Number(item.orderAmount ?? item.subtotal ?? 0)
    const totalAmount = calcItemPayableAmount({
      ...item,
      orderAmount: goodsAmount,
    })
    const fallbackUnitPrice = quantity > 0 ? goodsAmount / quantity : goodsAmount
    const unitPrice = Number(item.price ?? item.unitPrice ?? item.salePrice ?? fallbackUnitPrice)
    return {
      lineOrderId: item.lineOrderId || '',
      itemTitle: item.skuTitle || item.name || '—',
      sku: item.sku || '—',
      quantity,
      cancelledQty: Number(item.cancelledQty ?? 0),
      shippingStatus: itemShippingStatusText(item),
      imageUrl: item.skuImageUrl || item.imageUrl || '',
      unitPriceText: formatOrderPriceByCurrency(unitPrice, item.currency || order.currency || 'AUD'),
      freightText: formatOrderPriceByCurrency(Number(item.salesFreight ?? 0), item.currency || order.currency || 'AUD'),
      totalPriceText: formatOrderPriceByCurrency(totalAmount, item.currency || order.currency || 'AUD'),
      payAmountText: Number(item.payAmount ?? 0) > 0
        ? formatOrderPriceByCurrency(Number(item.payAmount), item.currency || order.currency || 'AUD')
        : '',
      refundAmountText: Number(item.refundAmount ?? 0) > 0
        ? formatOrderPriceByCurrency(Number(item.refundAmount), item.currency || order.currency || 'AUD')
        : '',
    }
  })

  const uniqueCarriers = Array.from(new Set(shippingDetails.map((detail) => detail.carrier).filter(Boolean)))
  const uniqueCarrierCodes = Array.from(
    new Set(
      shippingDetails
        .flatMap((detail) => detail.carrierCode.split('/').map((value) => value.trim()))
        .filter(Boolean),
    ),
  )
  const uniqueServices = Array.from(new Set(shippingDetails.map((detail) => detail.shippingService).filter(Boolean)))
  const uniqueTrackingNos = Array.from(
    new Set(
      shippingDetails
        .flatMap((detail) => detail.trackingNo.split('/').map((value) => value.trim()))
        .filter(Boolean),
    ),
  )
  const logisticsPairs = Array.from(
    new Map(
      shippingDetails
        .flatMap((detail) => detail.logisticsPairs)
        .map((pair) => [logisticsPairKey(pair), pair] as const),
    ).values(),
  )
  const latestTrackedItem = shippingDetails.find((detail) => hasDisplayValue(detail.latestTrack))

  return {
    id: String(order.id),
    orderId: order.orderId || '',
    platformOrderId: order.platformOrderId || '',
    salesChannel: order.salesChannel || '',
    distributorName: order.distributorName?.trim() || '',
    productTitle: firstItem?.skuTitle || firstItem?.name || '—',
    productImage: firstItem?.skuImageUrl || firstItem?.imageUrl || '',
    sku: firstItem?.sku || '—',
    skuDetails,
    skuLineCount,
    skuQuantity,
    amount,
    totalPayAmount,
    totalPayRefundAmount,
    freight,
    currency,
    amountText: formatOrderPriceByCurrency(amount, currency),
    couponDeductText: couponDeduct > 0 ? formatOrderPriceByCurrency(couponDeduct, currency) : '',
    payAmountText: isPaid ? formatOrderPriceByCurrency(totalPayAmount, currency) : '',
    refundAmountText: hasRefund ? formatOrderPriceByCurrency(totalPayRefundAmount, currency) : '',
    freightText: formatOrderPriceByCurrency(freight, currency),
    memberName: buyerName || '',
    buyerMessage: order.buyerMessage?.trim() || '',
    fullName: shippingAddress?.fullName || buyerName || '',
    phone: shippingAddress?.phone || '',
    email: shippingAddress?.email || '',
    company: shippingAddress?.company || '',
    country: shippingAddress?.country || '',
    countryCode: shippingAddress?.countryCode || '',
    province: shippingAddress?.province || '',
    city: shippingAddress?.city || '',
    street1: shippingAddress?.street1 || '',
    street2: shippingAddress?.street2 || '',
    zipcode: shippingAddress?.zipcode || '',
    address: formatShippingAddress(shippingAddress),
    carrier: uniqueCarriers[0] || shipping?.carrierName?.trim() || '',
    carrierCode: uniqueCarrierCodes.join(' / '),
    shippingService: uniqueServices[0] || shipping?.shippingService?.trim() || '',
    latestTrack: latestTrackedItem?.latestTrack || shipping?.lastEvent?.trim() || shipping?.status?.trim() || '',
    trackingNo: uniqueTrackingNos.join(' / ') || shipping?.trackingNo?.trim() || '',
    trackingNumber: uniqueTrackingNos.join(' / ') || shipping?.trackingNo?.trim() || '',
    logisticsPairs,
    shippingDetails,
    status,
    statusText: getOrderStatusDisplay(status, 'zh-CN').label,
    hasCancellationRequest,
    cancelButtonFlag: order.cancelButtonFlag === true,
    createdAt: order.createTime || order.createdAt || '',
    orderTime: formatDateTime(order.createTime || order.createdAt),
    payExpireAt: order.payExpireAt,
    payTime: formatDateTime(order.payTime),
    isPaid,
    paymentStatusText: payStatusText(order.payStatus),
    refundStatusText: refundStatusText(order.refundStatus),
  }
}

function buildListParams(): OrderListParams {
  const statusCodes =
    filters.value.status || !selectedStatusFilters.value.length
      ? undefined
      : buildSelectedStatusCodes(selectedStatusFilters.value)
  return {
    pageNum: pageNum.value,
    pageSize: pageSize.value,
    status: filters.value.status || undefined,
    statusCodes,
    orderId: filters.value.orderId.trim() || undefined,
    platformOrderId: filters.value.platformOrderId.trim() || undefined,
    buyerName: filters.value.fullName.trim() || undefined,
    sku: filters.value.sku.trim() || undefined,
    userIds: filters.value.userIds.length ? filters.value.userIds : undefined,
    phone: filters.value.phone.trim() || undefined,
    orderStartTime: orderDateRange.value[0] || undefined,
    orderEndTime: orderDateRange.value[1] || undefined,
  }
}

function buildSummaryParams(): OrderListParams {
  const params = buildListParams()
  return {
    ...params,
    status: undefined,
    statusCodes: undefined,
    pageNum: undefined,
    pageSize: undefined,
  }
}

const locallyExpiredOrderIds = new Set<string>()

function onPayCountdownExpired(row: OrderRow) {
  const id = row.id
  if (locallyExpiredOrderIds.has(id)) return
  locallyExpiredOrderIds.add(id)
  const pendingOnly = filters.value.status === 'PENDING'
  if (pendingOnly) {
    sourceRows.value = sourceRows.value.filter((item) => item.id !== id)
    total.value = Math.max(0, total.value - 1)
  } else {
    sourceRows.value = sourceRows.value.map((item) => item.id === id
      ? { ...item, status: 'CANCELLED', statusText: '已取消', payExpireAt: null, paymentStatusText: '已关闭' }
      : item)
  }
  statusSummary.value = {
    ...statusSummary.value,
    PENDING: Math.max(0, statusSummary.value.PENDING - 1),
    CANCELLED: statusSummary.value.CANCELLED + 1,
  }
  if (currentOrder.value && String(currentOrder.value.id) === id) {
    currentOrder.value = { ...currentOrder.value, status: 'CANCELLED', payStatus: 'CLOSED', payExpireAt: null }
  }
}

function onDialogPayExpired() {
  const row = sourceRows.value.find((item) => item.orderId === currentOrder.value?.orderId)
  if (row) {
    onPayCountdownExpired(row)
    return
  }
  if (currentOrder.value) {
    currentOrder.value = { ...currentOrder.value, status: 'CANCELLED', payStatus: 'CLOSED', payExpireAt: null }
  }
}

async function loadOrders() {
  loading.value = true
  try {
    const [result, summary] = await Promise.all([
      fetchAdminOrders(buildListParams()),
      fetchAdminOrderStatusSummary(buildSummaryParams()),
    ])
    sourceRows.value = result.list.map(toRow).sort(compareNewestOrdersFirst)
    total.value = result.total
    statusSummary.value = summary
  } finally {
    loading.value = false
  }
}

function applyRouteStatus() {
  const raw = String(route.query.status || '').toUpperCase()
  if (raw === 'PENDING' || raw === 'UNSHIPPED' || raw === 'SHIPPED' || raw === 'CANCELLED') {
    filters.value.status = raw as OrderStatus
    selectedStatusFilters.value = []
  }
}

onMounted(() => {
  applyRouteStatus()
  void loadOrders()
})

async function onSearch() {
  pageNum.value = 1
  await loadOrders()
  ElMessage.success(`查询完成，共 ${total.value} 条`)
}

async function onQuickStatusChange(status: OrderStatus | '') {
  filters.value.status = status
  if (status) {
    selectedStatusFilters.value = []
  }
  pageNum.value = 1
  await loadOrders()
}

async function onReset() {
  filters.value = {
    orderId: '',
    platformOrderId: '',
    fullName: '',
    sku: '',
    phone: '',
    status: filters.value.status,
    userIds: [],
  }
  orderDateRange.value = []
  pageNum.value = 1
  await loadOrders()
  ElMessage.success('筛选条件已重置')
}

function onPageChange(page: number) {
  pageNum.value = page
  void loadOrders()
}

function onSizeChange(size: number) {
  pageSize.value = size
  pageNum.value = 1
  void loadOrders()
}

function openOrderDetail(row: OrderRow) {
  showLogistics(row)
}

function formatShipDateValue(date = new Date()) {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

function shippableLines(row: OrderRow) {
  return row.skuDetails.filter((item) => {
    if (!item.lineOrderId) return false
    if (item.shippingStatus === '已取消' || item.shippingStatus === '已发货') return false
    return item.shippingStatus === '待发货' || !item.shippingStatus
  })
}

function canMarkShipment(row: OrderRow) {
  return row.status === 'UNSHIPPED' && !row.hasCancellationRequest && shippableLines(row).length > 0
}

function ensureLogisticsCarriers() {
  if (logisticsCarriers.value.length || logisticsCarrierTask) return
  logisticsCarrierTask = getDictOptions(LOGISTICS_DICT_CODE)
    .then((options) => {
      logisticsCarriers.value = (options ?? [])
        .map((item) => ({
          name: String(item.value ?? '').trim(),
          urlTemplate: String(item.key ?? '').trim(),
        }))
        .filter((item) => item.name)
    })
    .catch(() => {
      logisticsCarriers.value = []
      logisticsCarrierTask = null
    })
}

function findLogisticsCarrier(name: string | null | undefined) {
  const target = String(name ?? '').trim().toLowerCase()
  if (!target) return undefined
  return logisticsCarriers.value.find((item) => item.name.toLowerCase() === target)
}

function templateNeedsPostcode(template: string) {
  return /\{[^{}]*(?:post\s*code|zip\s*code|postal\s*code|postcode|zipcode|postalcode|zip|postal)[^{}]*\}/i.test(template)
}

function carrierNeedsPostcode(name: string | null | undefined) {
  const normalized = String(name ?? '').trim().toLowerCase()
  if (!normalized) return false
  if (POSTCODE_CARRIER_NAMES.has(normalized)) return true
  const carrier = findLogisticsCarrier(normalized)
  return carrier ? templateNeedsPostcode(carrier.urlTemplate) : false
}

function applyTrackingUrlTemplate(template: string, trackingNumber: string, postcode: string) {
  const trackingValue = encodeURIComponent(trackingNumber)
  const postcodeValue = encodeURIComponent(postcode)
  return template.replace(/\{([^{}]+)\}/g, (match, rawName: string) => {
    const token = rawName.trim().toLowerCase().replace(/[\s_-]/g, '')
    if (['trackingnumber', 'trackingno', 'trackno', 'tracknumber', 'consignment', 'consignmentnumber', 'number'].includes(token)) {
      return trackingValue
    }
    if (['postcode', 'zipcode', 'postalcode', 'zip', 'postal'].includes(token)) {
      return postcode ? postcodeValue : match
    }
    return match
  })
}

function syncShipmentTrackingUrl(tracking: ShipmentTrackingDraft) {
  const current = tracking.trackingUrl.trim()
  const generated = tracking.trackingUrlGenerated.trim()
  if (current && current !== generated) return

  const carrier = findLogisticsCarrier(tracking.carrierCode)
  const trackingNumber = tracking.trackingNumber.trim()
  const postcode = tracking.postcode.trim()
  if (!carrier?.urlTemplate || !trackingNumber) {
    tracking.trackingUrl = ''
    tracking.trackingUrlGenerated = ''
    return
  }
  if (carrierNeedsPostcode(tracking.carrierCode) && !postcode) {
    tracking.trackingUrl = ''
    tracking.trackingUrlGenerated = ''
    return
  }

  let next = applyTrackingUrlTemplate(carrier.urlTemplate, trackingNumber, postcode)
  if (carrierNeedsPostcode(tracking.carrierCode) && postcode && /\{[^{}]+\}/.test(next)) {
    next = next.replace(/\{[^{}]+\}/g, encodeURIComponent(postcode))
  }
  tracking.trackingUrl = next
  tracking.trackingUrlGenerated = next
}

function onShipmentCarrierChange(tracking: ShipmentTrackingDraft) {
  const name = String(tracking.carrierCode ?? '').trim()
  tracking.carrierCode = name
  tracking.carrierName = name
  if (carrierNeedsPostcode(name) && !tracking.postcode.trim()) {
    tracking.postcode = shipmentOrder.value?.zipcode?.trim() || ''
  }
  if (findLogisticsCarrier(name)?.urlTemplate) {
    tracking.trackingUrlGenerated = tracking.trackingUrl.trim()
  }
  syncShipmentTrackingUrl(tracking)
}

function onShipmentTrackingNumberInput(tracking: ShipmentTrackingDraft, value: string | number) {
  tracking.trackingNumber = String(value ?? '')
  syncShipmentTrackingUrl(tracking)
}

function onShipmentPostcodeInput(tracking: ShipmentTrackingDraft, value: string | number) {
  tracking.postcode = String(value ?? '')
  syncShipmentTrackingUrl(tracking)
}

function onShipmentTrackingUrlInput(tracking: ShipmentTrackingDraft, value: string | number) {
  const next = String(value ?? '')
  tracking.trackingUrl = next
  if (next.trim() !== tracking.trackingUrlGenerated.trim()) {
    tracking.trackingUrlGenerated = ''
  }
}

watch(logisticsCarriers, () => {
  for (const line of shipmentLineDrafts.value) {
    for (const tracking of line.trackings) {
      if (carrierNeedsPostcode(tracking.carrierCode) && !tracking.postcode.trim()) {
        tracking.postcode = shipmentOrder.value?.zipcode?.trim() || ''
      }
      syncShipmentTrackingUrl(tracking)
    }
  }
})

function createShipmentTracking(source?: Partial<ShipmentTrackingDraft>): ShipmentTrackingDraft {
  shipmentTrackingSeed += 1
  return {
    key: `track-${Date.now()}-${shipmentTrackingSeed}`,
    carrierCode: source?.carrierCode || '',
    carrierName: source?.carrierName || source?.carrierCode || '',
    shippingService: source?.shippingService || '',
    trackingNumber: '',
    trackingUrl: '',
    trackingUrlGenerated: '',
    postcode: source?.postcode || '',
    shipDate: source?.shipDate || formatShipDateValue(),
  }
}

function addShipmentTracking(line: ShipmentLineDraft) {
  const previous = line.trackings[line.trackings.length - 1]
  line.trackings.push(createShipmentTracking(previous))
}

function removeShipmentTracking(line: ShipmentLineDraft, key: string) {
  if (line.trackings.length <= 1) return
  line.trackings = line.trackings.filter((item) => item.key !== key)
}

function isBlankShipmentTracking(tracking: ShipmentTrackingDraft) {
  return ![
    tracking.carrierCode,
    tracking.carrierName,
    tracking.shippingService,
    tracking.trackingNumber,
    tracking.trackingUrl,
    tracking.postcode,
  ].some((value) => String(value ?? '').trim())
}

function openShipmentDialog(row: OrderRow) {
  const lines = shippableLines(row)
  if (!lines.length) {
    ElMessage.warning('没有可标发的商品')
    return
  }
  shipmentOrder.value = row
  shipmentLineDrafts.value = lines.map((item) => ({
    lineOrderId: item.lineOrderId,
    sku: item.sku,
    quantity: item.quantity,
    trackings: [createShipmentTracking()],
  }))
  ensureLogisticsCarriers()
  shipmentDialogVisible.value = true
}

function toShipDateIso(value?: string | null) {
  const text = String(value ?? '').trim()
  if (!text) return ''
  const date = new Date(text.replace(' ', 'T'))
  if (Number.isNaN(date.getTime())) return ''
  return date.toISOString()
}

async function submitShipment() {
  const order = shipmentOrder.value
  if (!order) return
  const items: Array<{
    lineOrderId: string
    carrierCode: string
    carrierName: string
    shippingService?: string
    trackingNumber: string
    trackingUrl?: string
    shipDate: string
  }> = []
  for (const line of shipmentLineDrafts.value) {
    const trackingNumbers = new Set<string>()
    for (const tracking of line.trackings) {
      if (isBlankShipmentTracking(tracking)) continue
      const carrierCode = String(tracking.carrierCode ?? '').trim()
      const carrierName = tracking.carrierName.trim() || carrierCode
      const trackingNumber = tracking.trackingNumber.trim()
      const shippingService = tracking.shippingService.trim()
      const shipDate = toShipDateIso(tracking.shipDate)
      if (!carrierCode || !trackingNumber || !shipDate) {
        ElMessage.warning(`请完善 ${line.sku} 的承运商、跟踪号和发货时间`)
        return
      }
      if (carrierNeedsPostcode(carrierCode) && !tracking.postcode.trim()) {
        ElMessage.warning(`请填写 ${line.sku} 的邮编`)
        return
      }
      tracking.carrierCode = carrierCode
      tracking.carrierName = carrierName
      syncShipmentTrackingUrl(tracking)
      const trackingUrl = tracking.trackingUrl.trim()
      if (trackingNumbers.has(trackingNumber)) {
        ElMessage.warning(`${line.sku} 的跟踪号 ${trackingNumber} 重复`)
        return
      }
      trackingNumbers.add(trackingNumber)
      items.push({
        lineOrderId: line.lineOrderId,
        carrierCode,
        carrierName,
        shippingService: shippingService || undefined,
        trackingNumber,
        trackingUrl: trackingUrl || undefined,
        shipDate,
      })
    }
  }
  if (!items.length) {
    ElMessage.warning('请至少为一个商品填写跟踪号')
    return
  }
  shipmentSubmitting.value = true
  try {
    await confirmAdminShipment({
      orderId: order.orderId,
      items,
    })
    shipmentDialogVisible.value = false
    await loadOrders()
    ElMessage.success(`标发成功，已回传 ${items.length} 条跟踪号`)
  } catch {
    // 请求拦截器已提示错误
  } finally {
    shipmentSubmitting.value = false
  }
}

function openInvalidateDialog() {
  const rows = selectedDirectCancelRows.value
  if (!rows.length) {
    ElMessage.warning('请选择待发货且未发起取消申请的订单')
    return
  }
  selectedOrderIds.value = rows.map((row) => row.id)
  invalidateDialogVisible.value = true
}

function openDeleteDialog() {
  if (!selectedOrderIds.value.length) {
    ElMessage.warning('请至少选择一个订单')
    return
  }
  deleteDialogVisible.value = true
}

function openInvalidateDialogByRow(row: OrderRow) {
  if (row.status !== 'UNSHIPPED' || row.hasCancellationRequest) {
    ElMessage.warning('请选择待发货且未发起取消申请的订单')
    return
  }
  selectedOrderIds.value = [row.id]
  invalidateDialogVisible.value = true
}

function openDeleteDialogByRow(row: OrderRow) {
  selectedOrderIds.value = [row.id]
  deleteDialogVisible.value = true
}

async function invalidateSelectedOrders() {
  if (!selectedOrderIds.value.length) {
    ElMessage.warning('请至少选择一个订单')
    return
  }
  invalidateSubmitting.value = true
  try {
    if (invalidateReason.value === 'OTHER' && !invalidateCustomReason.value.trim()) {
      ElMessage.warning('请选择“其他”时请填写具体取消原因')
      return
    }
    const payload = {
      ids: selectedOrderIds.value.map((id) => Number(id)).filter((id) => Number.isFinite(id)),
      cancelReason: invalidateReason.value === 'OTHER' ? invalidateCustomReason.value.trim() : invalidateReason.value,
    }
    const result = await invalidateAdminOrders(payload)
    const invalidated = result?.invalidated ?? payload.ids.length
    if (currentOrder.value && selectedOrderIds.value.includes(String(currentOrder.value.id))) {
      currentOrder.value = null
      logisticsVisible.value = false
    }
    selectedOrderIds.value = []
    invalidateDialogVisible.value = false
    invalidateCustomReason.value = ''
    await loadOrders()
    ElMessage.success(`已提交 ${invalidated} 个订单的取消申请`)
  } catch {
    // ElMessage.error('取消订单失败，请稍后重试')
  } finally {
    invalidateSubmitting.value = false
  }
}

async function deleteSelectedOrders() {
  if (!selectedOrderIds.value.length) {
    ElMessage.warning('请至少选择一个订单')
    return
  }
  deleteSubmitting.value = true
  try {
    const payload = {
      ids: selectedOrderIds.value.map((id) => Number(id)).filter((id) => Number.isFinite(id)),
    }
    const result = await deleteAdminOrders(payload)
    const deleted = result?.deleted ?? payload.ids.length
    if (currentOrder.value && selectedOrderIds.value.includes(String(currentOrder.value.id))) {
      currentOrder.value = null
      logisticsVisible.value = false
    }
    selectedOrderIds.value = []
    deleteDialogVisible.value = false
    await loadOrders()
    ElMessage.success(`已删除 ${deleted} 个订单`)
  } catch {
    ElMessage.error('删除订单失败，请稍后重试')
  } finally {
    deleteSubmitting.value = false
  }
}

async function showLogistics(row: OrderRow) {
  if (!row.orderId) {
    ElMessage.warning('订单号缺失，无法查看详情')
    return
  }
  try {
    const fullOrder = await fetchAdminOrderById(String(row.orderId))
    currentOrder.value = fullOrder
    logisticsVisible.value = true
  } catch (error) {
    ElMessage.error('获取订单详情失败')
  }
}

async function recreateOrder(row: OrderRow) {
  const orderId = row.orderId?.trim()
  if (!orderId) {
    ElMessage.warning('订单号缺失，无法重新下单')
    return
  }
  try {
    await ElMessageBox.confirm(
      `确认基于取消订单 ${orderId} 重新下一笔新订单？新订单将进入待付款状态。`,
      '重新下单',
      { type: 'warning', confirmButtonText: '确认下单', cancelButtonText: '取消' },
    )
  } catch {
    return
  }
  try {
    recreatingOrderId.value = row.id
    const newOrder = await recreateAdminCancelledOrder(orderId)
    const newOrderId = newOrder.orderId?.trim()
    await loadOrders()
    ElMessage.success(newOrderId ? `已重新下单，新订单号 ${newOrderId}` : '已重新下单')
    if (newOrderId) {
      currentOrder.value = newOrder
      logisticsVisible.value = true
    }
  } catch {
    // 接口错误已由请求拦截器提示
  } finally {
    recreatingOrderId.value = null
  }
}

async function openEditOrder(row: { orderId?: string }) {
  const orderId = row.orderId?.trim()
  if (!orderId) {
    ElMessage.warning('订单号缺失，无法修改')
    return
  }
  try {
    editingOrder.value = await fetchAdminOrderById(orderId)
    editVisible.value = true
  } catch {
    ElMessage.error('获取订单详情失败')
  }
}

async function saveOrderInfo(payload: UpdateOrderPayload) {
  const orderId = editingOrder.value?.orderId?.trim()
  if (!orderId) {
    ElMessage.error('订单号缺失，无法保存')
    return
  }
  try {
    editSubmitting.value = true
    const updated = await updateAdminPendingOrder(orderId, payload)
    editingOrder.value = updated
    if (currentOrder.value?.orderId === orderId) {
      currentOrder.value = updated
    }
    editVisible.value = false
    await loadOrders()
    ElMessage.success('订单信息已更新')
  } catch {
    // 接口错误已由请求拦截器提示
  } finally {
    editSubmitting.value = false
  }
}

type AdminMenuLike = {
  path?: string
  component?: string
  componentKey?: string
  children?: AdminMenuLike[]
}

function findCancellationPagePath(menus: AdminMenuLike[]): string {
  for (const menu of menus) {
    const menuPath = typeof menu.path === 'string' ? menu.path.trim() : ''
    const componentKey = typeof menu.componentKey === 'string' ? menu.componentKey.trim() : ''
    const component = typeof menu.component === 'string' ? menu.component.trim() : ''

    if (componentKey === 'AdminOrdersCancellation' || component === 'AdminOrdersCancellation') {
      return menuPath
    }
    if (menuPath.includes('/admin/orders') && menuPath.toLowerCase().includes('cancellation')) {
      return menuPath
    }
    if (menu.children?.length) {
      const childPath = findCancellationPagePath(menu.children)
      if (childPath) return childPath
    }
  }
  return '/admin/orders/cancellation'
}

function goToCancellationHandle(row: OrderRow) {
  if (!hasDisplayValue(row.orderId)) {
    ElMessage.warning('订单号缺失，无法跳转处理')
    return
  }
  const targetPath = findCancellationPagePath(userStore.adminMenus as unknown as AdminMenuLike[])
  if (!userStore.canAccessAdminPath(targetPath)) {
    ElMessage.warning('暂无取消申请处理页权限')
    return
  }
  void router.push({
    path: targetPath,
    query: {
      orderId: row.orderId,
      tab: '1',
    },
  })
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


// 状态同步功能
// function syncOrderStatus() {
//   syncAdminShipmentStatus()
//     .then((res) => {
//       ElMessage.success(`成功同步 ${res.updated} 个订单状态`)
//       return loadOrders()
//     })
//     .catch(() => {
//       ElMessage.error('状态同步失败')
//     })
// }
//
// // 推单到ERP功能
// function pushToERP() {
//   if (selectedRows.value.length === 0) {
//     ElMessage.warning('请至少选择一个订单')
//     return
//   }
//
//   // 模拟推单到ERP的逻辑
//   const orderIds = selectedRows.value.map(item => item.orderId).join(', ')
//   ElMessage.success(`已将订单 ${orderIds} 推送到ERP系统`)
// }
//
// // 拦截订单功能
// function interceptOrder(row: OrderRow) {
//   if (row.status === 'CANCELLED') {
//     ElMessage.warning('该订单状态不允许拦截')
//     return
//   }
//   interceptAdminOrder(row.id)
//     .then(() => {
//       ElMessage.success(`订单 ${row.orderId} 已成功拦截`)
//       return loadOrders()
//     })
//     .catch(() => {
//       ElMessage.error('拦截失败')
//     })
// }

/** Webhook 丢失时按 Stripe Session / PaymentIntent 补写支付状态 */
async function reconcilePayment(row: OrderRow) {
  if (row.isPaid) {
    ElMessage.info('订单已是支付成功状态')
    return
  }
  try {
    const { value } = await ElMessageBox.prompt(
      '可留空（自动用该单最近支付流水）。也可粘贴 Stripe 交易号 pi_xxx',
      `补单：${row.orderId}`,
      {
        confirmButtonText: '确认补单',
        cancelButtonText: '取消',
        inputPlaceholder: 'pi_3U2n…（可选）',
        inputValue: '',
      },
    )
    const trimmed = String(value ?? '').trim()
    const payload = trimmed.startsWith('pi_')
      ? { paymentIntentId: trimmed }
      : trimmed.startsWith('cs_')
        ? { sessionId: trimmed }
        : trimmed
          ? { paymentIntentId: trimmed }
          : undefined
    await reconcileAdminOrderPayment(row.orderId, payload)
    ElMessage.success(`订单 ${row.orderId} 补单完成`)
    await loadOrders()
  } catch (err) {
    if (err === 'cancel' || err === 'close') return
    ElMessage.error('补单失败，请确认 Stripe 侧已支付成功')
  }
}

function buildExportParams(): OrderListParams {
  const params: OrderListParams = {
    ...buildListParams(),
    pageNum: undefined,
    pageSize: undefined,
  }
  if (selectedOrderIds.value.length) {
    params.ids = selectedOrderIds.value.map((id) => Number(id)).filter((id) => Number.isFinite(id))
  }
  return params
}

async function exportOrders() {
  exporting.value = true
  try {
    await exportAdminOrders(buildExportParams())
    ElMessage.success(selectedOrderIds.value.length ? `成功导出 ${selectedOrderIds.value.length} 条订单` : '导出成功')
  } catch {
    // interceptor already toasted
  } finally {
    exporting.value = false
  }
}

watch(pageRows, (rows) => {
  const idSet = new Set(rows.map((row) => row.id))
  selectedOrderIds.value = selectedOrderIds.value.filter((id) => idSet.has(id))
})

watch(invalidateReason, (val) => {
  if (val !== 'OTHER') {
    invalidateCustomReason.value = ''
  }
})
</script>

<template>
  <AdminPageShell>
    <div class="order-list-page">
      <AdminFilterCard class="order-list-page__filter-card">
        <div class="order-status-row">
          <div class="order-status-tabs">
            <button
              v-for="item in statusOptions"
              :key="item.value || 'all'"
              type="button"
              class="order-status-tab"
              :class="{ 'is-active': filters.status === item.value }"
              @click="onQuickStatusChange(item.value)"
            >
              {{ item.label }}({{ statusTabCount(item.value) }})
            </button>
          </div>
        </div>
        <el-form :inline="true" class="search">
          <!-- 状态下拉列表 -->
<!--          <el-form-item v-if="filters.status === ''" label="订单状态">-->
<!--            <el-select-->
<!--              v-model="selectedStatusFilters"-->
<!--              placeholder="选择状态（可多选）"-->
<!--              style="width: 240px"-->
<!--              multiple-->
<!--              clearable-->
<!--              collapse-tags-->
<!--              collapse-tags-tooltip-->
<!--            >-->
<!--              <el-option-->
<!--                  v-for="item in dropdownStatusOptions"-->
<!--                  :key="item.value"-->
<!--                  :label="item.label"-->
<!--                  :value="item.value"-->
<!--              />-->
<!--            </el-select>-->
<!--          </el-form-item>-->
          <el-form-item label="销售渠道">
            <AdminDistributorSelect v-model="filters.userIds" multiple />
          </el-form-item>
          <el-form-item label="订单号">
            <MultiKeywordInput v-model="filters.orderId" placeholder="请输入订单号" tip="多个请使用回车、逗号或空格分隔；单个右模糊，多个精确" />
          </el-form-item>
          <el-form-item label="平台订单号">
            <MultiKeywordInput v-model="filters.platformOrderId" placeholder="请输入平台订单号" tip="多个请使用回车、逗号或空格分隔；精确查询" />
          </el-form-item>
          <el-form-item label="SKU">
            <MultiKeywordInput v-model="filters.sku" placeholder="请输入SKU" tip="多个请使用回车、逗号或空格分隔；单个前后模糊，多个精确" />
          </el-form-item>
          <el-form-item label="买家姓名"><el-input v-model="filters.fullName" /></el-form-item>
          <el-form-item label="电话"><el-input v-model="filters.phone" /></el-form-item>
          <el-form-item label="下单时间">
            <DateTimeRangePicker v-model="orderDateRange" locale="zh-CN" />
          </el-form-item>
          <el-form-item class="search-actions">
            <el-button type="primary" @click="onSearch">搜索</el-button>
<!--            <el-button type="primary" @click="syncOrderStatus">状态同步</el-button>-->
            <el-button @click="onReset">重置</el-button>
            <el-button v-if="filters.status === '' || filters.status === 'PENDING'" :icon="Upload" @click="importDialogVisible = true">导入订单</el-button>
            <el-button :icon="Download" :loading="exporting"  v-hasPerm="'order:export'" @click="exportOrders">导出订单</el-button>
<!--            <el-button type="success" @click="pushToERP">推单到ERP</el-button>-->
            <el-button
              v-if="filters.status === 'UNSHIPPED'"
              :icon="Remove"
              :disabled="!selectedDirectCancelRows.length"
              @click="openInvalidateDialog"
              type="warning"
            >
              取消订单
            </el-button>
            <el-button
              v-if="filters.status === 'PENDING'"
              type="danger"
              :icon="Delete"
              :disabled="!selectedOrderIds.length"
              @click="openDeleteDialog"
              style="background-color: #ef4444; border-color: #ef4444; color: #ffffff"
            >
              删除订单
            </el-button>
          </el-form-item>
        </el-form>
      </AdminFilterCard>

      <AdminTableCard
          class="order-list-page__table-card"
          :total="total"
          :current-page="pageNum"
          :page-size="pageSize"
          @page-change="onPageChange"
          @page-size-change="onSizeChange"
      >
        <el-table
            class="order-list-table"
            :data="pageRows"
            stripe
            v-loading="loading"
            style="width: 100%"
            max-height="520"
        >
        <el-table-column width="52" align="center" class-name="order-select-col" header-class-name="order-select-col-header">
          <template #header>
            <div class="order-header-select">
              <label class="table-select-all">
                <input :checked="isAllSelected" type="checkbox" @change="toggleAllOrders(checkedFromEvent($event))" />
              </label>
            </div>
          </template>
          <template #default="{ row }">
            <div class="order-select-cell">
              <input
                :checked="selectedOrderIds.includes(row.id)"
                type="checkbox"
                @change="toggleOrderSelection(row.id, checkedFromEvent($event))"
              />
            </div>
          </template>
        </el-table-column>
        <el-table-column label="订单信息" min-width="240">
          <template #default="{ row }">
            <div class="section-block">
              <div class="order-meta-head">
                <div class="section-main link">
                  <span @click="openOrderDetail(row)">{{ row.orderId }}</span>
                  <button
                    v-if="hasDisplayValue(row.orderId)"
                    class="copy-inline-btn"
                    type="button"
                    title="复制订单号"
                    aria-label="复制订单号"
                    @click.stop="copyText('订单号', row.orderId)"
                  >
                    <el-icon><CopyDocument /></el-icon>
                  </button>
                </div>
                <AdminStatusTag :text="row.statusText" />
              </div>
              <div v-if="hasDisplayValue(row.salesChannel)" class="section-kv-row">
                <span class="section-kv-key">销售渠道：</span>
                <span class="section-kv-value">{{ row.salesChannel }}</span>
              </div>
              <div v-if="hasDisplayValue(row.distributorName)" class="section-kv-row">
                <span class="section-kv-key">分销商：</span>
                <span class="section-kv-value">{{ row.distributorName }}</span>
              </div>
              <div class="section-kv-row">
                <span class="section-kv-key">平台订单号：</span>
                <span class="section-kv-value section-kv-value--clamp">
                  {{ row.platformOrderId }}
                  <button
                      class="copy-inline-btn"
                      type="button"
                      title="复制平台订单号"
                      aria-label="复制平台订单号"
                      @click.stop="copyText('平台订单号', row.platformOrderId)"
                  >
                    <el-icon><CopyDocument /></el-icon>
                  </button>
                </span>
              </div>
              <div class="section-kv-row">
                <span class="section-kv-key">下单时间：</span>
                <span class="section-kv-value">{{ formatDate(row.orderTime) }}</span>
              </div>
              <div v-if="row.payExpireAt" class="section-kv-row">
                <span class="section-kv-key">支付时限：</span>
                <span class="section-kv-value"><PayCountdown :expire-at="row.payExpireAt" @expired="onPayCountdownExpired(row)" /></span>
              </div>
              <div v-if="hasDisplayValue(row.payTime)" class="section-kv-row">
                <span class="section-kv-key">支付时间：</span>
                <span class="section-kv-value">{{ formatDate(row.payTime) }}</span>
              </div>
              <div v-if="hasDisplayValue(row.fullName) || hasDisplayValue(row.phone)" class="section-kv-row">
                <span class="section-kv-key">买家姓名：</span>
                <span class="section-kv-value">{{ row.fullName || '—' }} ({{ row.phone || '—' }})</span>
              </div>
              <div v-if="hasDisplayValue(row.address)" class="section-kv-row">
                <span class="section-kv-key">地址：</span>
                <span class="section-kv-value section-kv-value--clamp">
                  {{ row.address }}
                  <button
                    class="copy-inline-btn"
                    type="button"
                    title="复制地址"
                    aria-label="复制地址"
                    @click.stop="copyText('地址', row.address)"
                  >
                    <el-icon><CopyDocument /></el-icon>
                  </button>
                </span>
              </div>
              <div v-if="hasDisplayValue(row.buyerMessage)" class="section-kv-row">
                <span class="section-kv-key">买家留言：</span>
                <span class="section-kv-value section-kv-value--clamp">{{ row.buyerMessage }}</span>
              </div>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="金额信息" min-width="160">
          <template #default="{ row }">
            <div class="section-block">
              <div v-if="hasDisplayValue(row.amountText)" class="section-kv-row amount-primary">
                <span class="section-kv-key">订单金额：</span>
                <strong class="section-kv-value amount-unified-text">{{ row.amountText }}</strong>
              </div>
              <div class="section-kv-row">
                <span class="section-kv-key">运费：</span>
                <strong class="section-kv-value amount-unified-text amount-freight-text">{{ row.freightText }}</strong>
              </div>
              <div v-if="hasDisplayValue(row.couponDeductText)" class="section-kv-row">
                <span class="section-kv-key">券抵扣：</span>
                <span class="section-kv-value">{{ row.couponDeductText }}</span>
              </div>
              <div v-if="hasDisplayValue(row.payAmountText)" class="section-kv-row">
                <span class="section-kv-key">实付金额：</span>
                <strong class="section-kv-value amount-unified-text">{{ row.payAmountText }}</strong>
              </div>
              <div v-if="hasDisplayValue(row.refundAmountText)" class="section-kv-row">
                <span class="section-kv-key">退款金额：</span>
                <strong class="section-kv-value amount-unified-text amount-refund-text">{{ row.refundAmountText }}</strong>
              </div>
<!--              <div v-if="hasDisplayValue(row.currency)" class="section-kv-row">-->
<!--                <span class="section-kv-key">币种：</span>-->
<!--                <span class="section-kv-value">{{ row.currency }}</span>-->
<!--              </div>-->
              <div
                v-if="hasDisplayValue(row.paymentStatusText) || hasDisplayValue(row.refundStatusText)"
                class="section-kv-row"
              >
                <span class="section-kv-key">交易状态：</span>
                <span class="section-kv-value">{{ row.paymentStatusText || '—' }} / {{ row.refundStatusText || '—' }}</span>
              </div>
              <div v-if="row.hasCancellationRequest" class="section-kv-row">
                <span class="section-kv-value">
                  <button type="button" class="order-cancellation-alert" @click="goToCancellationHandle(row)">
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
                    <span>已申请取消</span>
                  </button>
                </span>
              </div>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="SKU明细" min-width="280">
          <template #default="{ row }">
            <div class="sku-list">
              <div
                v-for="(skuItem, skuIdx) in row.skuDetails"
                :key="`${row.id}-sku-${skuIdx}`"
                class="sku-block"
              >
                <div class="sku-block__media">
                  <img
                    :src="skuItem.imageUrl || row.productImage"
                    :alt="skuItem.itemTitle"
                    class="product-image"
                  />
                  <span
                    v-if="shouldShowShippingStatus(row, row.shippingDetails[skuIdx]?.shippingStatus)"
                    class="sku-status-pill sku-block__status-under"
                    :class="shippingStatusClass(row.shippingDetails[skuIdx]?.shippingStatus)"
                  >
                    {{ row.shippingDetails[skuIdx]?.shippingStatus }}
                  </span>
                </div>
                <div class="sku-block__main">
                  <div v-if="hasDisplayValue(skuItem.itemTitle)" class="section-main section-main--clamp">{{ skuItem.itemTitle }}</div>
                  <div class="sku-meta-line">
                    <span v-if="hasDisplayValue(skuItem.sku)" class="sku-meta-chip">
                      SKU: {{ skuItem.sku }} x{{ skuItem.quantity }}
                      <span v-if="row.status !== 'CANCELLED' && skuItem.cancelledQty > 0">（已取消 x{{ skuItem.cancelledQty }}）</span>
                      <button
                        class="copy-chip-btn"
                        type="button"
                        title="复制SKU"
                        aria-label="复制SKU"
                        @click.stop="copyText('SKU', skuItem.sku)"
                      >
                        <el-icon><CopyDocument /></el-icon>
                      </button>
                    </span>
                    <span v-if="hasDisplayValue(skuItem.unitPriceText)" class="sku-meta-chip">
                      单价: {{ skuItem.unitPriceText }}
                    </span>
                    <span v-if="hasDisplayValue(skuItem.freightText)" class="sku-meta-chip sku-meta-chip--freight">
                      运费: {{ skuItem.freightText }}
                    </span>
                    <span v-if="hasDisplayValue(skuItem.totalPriceText)" class="sku-meta-chip sku-meta-chip--accent">
                      小计: {{ skuItem.totalPriceText }}
                    </span>
<!--                    <span v-if="hasDisplayValue(skuItem.payAmountText)" class="sku-meta-chip">-->
<!--                      实付: {{ skuItem.payAmountText }}-->
<!--                    </span>-->
                    <span v-if="hasDisplayValue(skuItem.refundAmountText)" class="sku-meta-chip sku-meta-chip--refund">
                      退款: {{ skuItem.refundAmountText }}
                    </span>
                  </div>
                  <div
                    v-if="row.shippingDetails[skuIdx]?.logisticsPairs?.length"
                    class="sku-logistics-line"
                  >
                    <div class="sku-logistics-pairs">
                      <div
                        v-for="(pair, pairIdx) in row.shippingDetails[skuIdx].logisticsPairs"
                        :key="`${row.id}-sku-${skuIdx}-pair-${pairIdx}-${logisticsPairKey(pair)}`"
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
                          <span v-else class="sku-logistics-pair__tracking">{{ pair.trackingNumber || '未提供跟踪号' }}</span>
                          <button
                            v-if="hasDisplayValue(pair.trackingNumber)"
                            class="copy-inline-btn"
                            type="button"
                            title="复制跟踪号"
                            aria-label="复制跟踪号"
                            @click.stop="copyText('跟踪号', pair.trackingNumber)"
                          >
                            <el-icon><CopyDocument /></el-icon>
                          </button>
                        </div>
                        <div class="sku-logistics-pair__line">
                          <span class="sku-logistics-pair__carrier">{{ pair.carrierCode || '未提供承运商名称' }}</span>
                          <button
                            v-if="hasDisplayValue(pair.carrierCode)"
                            class="copy-inline-btn"
                            type="button"
                            title="复制承运商名称"
                            aria-label="复制承运商名称"
                            @click.stop="copyText('承运商名称', pair.carrierCode)"
                          >
                            <el-icon><CopyDocument /></el-icon>
                          </button>
                        </div>
                        <div
                          v-if="getTrack718StatusText(pair.track718LastStatusCode, pair.track718LastStatus, 'zh-CN')"
                          class="sku-logistics-pair__line"
                        >
                          <span
                            class="sku-logistics-pair__status"
                            :class="`is-${getTrack718StatusTone(pair.track718LastStatusCode, pair.track718LastStatus)}`"
                          >
                            {{ getTrack718StatusText(pair.track718LastStatusCode, pair.track718LastStatus, 'zh-CN') }}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </template>
        </el-table-column>


        <el-table-column label="操作" width="120" fixed="right" align="center">
          <template #default="{ row }">
            <AdminTableActions class="order-list-actions">
              <AdminActionButton @click="showLogistics(row)">详情</AdminActionButton>
              <AdminActionButton
                v-if="row.status === 'PENDING'"
                variant="info"
                @click="openEditOrder(row)"
              >
                编辑
              </AdminActionButton>
              <AdminActionButton
                v-if="row.status === 'UNSHIPPED' && !row.hasCancellationRequest"
                variant="warning"
                @click="openInvalidateDialogByRow(row)"
              >
                取消
              </AdminActionButton>
              <AdminActionButton
                  v-if="canMarkShipment(row)"
                  variant="default"
                  @click="openShipmentDialog(row)"
              >
                标发
              </AdminActionButton>
              <AdminActionButton
                v-if="row.status === 'CANCELLED'"
                variant="success"
                :loading="recreatingOrderId === row.id"
                @click="recreateOrder(row)"
              >
                重新下单
              </AdminActionButton>
              <AdminActionButton
                v-if="row.status === 'PENDING' && !row.isPaid"
                variant="success"
                @click="reconcilePayment(row)"
              >
                补单
              </AdminActionButton>
              <AdminActionButton
                v-if="row.status === 'PENDING'"
                variant="danger"
                @click="openDeleteDialogByRow(row)"
              >
                删除
              </AdminActionButton>
            </AdminTableActions>
          </template>
        </el-table-column>
        </el-table>
      </AdminTableCard>
    </div>

    <OrderDetailDialog
      v-model:visible="logisticsVisible"
      :order="currentOrder"
      log-source="admin"
      @edit="openEditOrder"
      @pay-expired="onDialogPayExpired"
    />

    <OrderInfoEditDialog
      v-model="editVisible"
      :order="editingOrder"
      :submitting="editSubmitting"
      @submit="saveOrderInfo"
    />

    <OrderImportDialog v-model="importDialogVisible" admin @imported="loadOrders" />

    <ElDialog v-model="shipmentDialogVisible" title="标发" width="1050px" :close-on-click-modal="false">
      <div class="shipment-panel">
        <p class="shipment-panel__desc">
          订单 <strong>{{ shipmentOrder?.orderId || '—' }}</strong>。每个跟踪号单独填写发货时间，留空的商品不会标发。选择承运商并填写跟踪号后会自动生成跟踪链接；Allied Express、Yodel 还需填写邮编。没有匹配的承运商也可直接输入。
        </p>
        <div
          v-for="line in shipmentLineDrafts"
          :key="line.lineOrderId"
          class="shipment-line"
        >
          <div class="shipment-line__head">
            <div class="shipment-line__meta">
              <span class="shipment-line__sku">{{ line.sku }}</span>
              <span class="shipment-line__qty">数量 {{ line.quantity }}</span>
            </div>
            <el-button link type="primary" @click="addShipmentTracking(line)">添加跟踪号</el-button>
          </div>
          <div
            v-for="(tracking, trackingIndex) in line.trackings"
            :key="tracking.key"
            class="shipment-track"
          >
            <div class="shipment-track__bar">
              <span>物流 {{ trackingIndex + 1 }}</span>
              <el-button
                link
                type="danger"
                :disabled="line.trackings.length <= 1"
                @click="removeShipmentTracking(line, tracking.key)"
              >
                删除
              </el-button>
            </div>
            <div class="shipment-track__grid">
              <label>
                <span>承运商</span>
                <el-select
                  v-model="tracking.carrierCode"
                  filterable
                  allow-create
                  default-first-option
                  clearable
                  teleported
                  placeholder="请选择或输入承运商"
                  style="width: 100%"
                  @change="onShipmentCarrierChange(tracking)"
                >
                  <el-option
                    v-for="item in logisticsCarriers"
                    :key="item.name"
                    :label="item.name"
                    :value="item.name"
                  />
                </el-select>
              </label>
              <label>
                <span>物流跟踪号</span>
                <el-input
                  :model-value="tracking.trackingNumber"
                  maxlength="128"
                  placeholder="请输入跟踪号"
                  @update:model-value="onShipmentTrackingNumberInput(tracking, $event)"
                />
              </label>
              <label>
                <span>发货时间</span>
                <el-date-picker
                  v-model="tracking.shipDate"
                  type="datetime"
                  value-format="YYYY-MM-DD HH:mm:ss"
                  placeholder="请选择发货时间"
                  style="width: 100%"
                />
              </label>
              <label>
                <span>运送服务</span>
                <el-input v-model="tracking.shippingService" maxlength="128" placeholder="选填" />
              </label>
              <label>
                <span>跟踪链接</span>
                <el-input
                  :model-value="tracking.trackingUrl"
                  maxlength="600"
                  placeholder="选择承运商并填写跟踪号后自动生成，也可手动填写"
                  @update:model-value="onShipmentTrackingUrlInput(tracking, $event)"
                />
              </label>
              <label v-if="carrierNeedsPostcode(tracking.carrierCode)">
                <span>邮编</span>
                <el-input
                  :model-value="tracking.postcode"
                  maxlength="16"
                  placeholder="请输入邮编"
                  @update:model-value="onShipmentPostcodeInput(tracking, $event)"
                />
              </label>
            </div>
          </div>
        </div>
      </div>
      <template #footer>
        <el-button @click="shipmentDialogVisible = false">关闭</el-button>
        <el-button
          type="success"
          :loading="shipmentSubmitting"
          @click="submitShipment"
        >
          确认标发
        </el-button>
      </template>
    </ElDialog>

    <ElDialog v-model="invalidateDialogVisible" title="取消订单" width="560px" :close-on-click-modal="false">
      <div class="delete-order-panel">
        <p class="delete-order-panel__desc">
          {{ selectedCancelDialogDesc }}
        </p>
        <div class="delete-order-panel__list">
          <div class="delete-order-panel__list-title">将被取消的订单号</div>
          <div class="delete-order-panel__tags">
            <span v-for="row in selectedRows" :key="row.id" class="delete-order-panel__tag">{{ row.orderId }}</span>
          </div>
        </div>
        <div class="delete-order-panel__field">
          <span class="delete-order-panel__label">取消原因</span>
          <el-select v-model="invalidateReason" placeholder="请选择原因" style="width: 100%">
            <el-option v-for="item in orderActionReasonOptions" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </div>
        <div v-if="invalidateReason === 'OTHER'" class="delete-order-panel__field">
          <span class="delete-order-panel__label">具体原因</span>
          <el-input
            v-model="invalidateCustomReason"
            maxlength="100"
            placeholder="请输入具体取消原因"
          />
        </div>
        
      </div>
      <template #footer>
        <el-button @click="invalidateDialogVisible = false">关闭</el-button>
        <el-button
          type="warning"
          :loading="invalidateSubmitting"
          @click="invalidateSelectedOrders"
          style="background-color: #f97316; border-color: #f97316; color: #ffffff"
        >
          确认
        </el-button>
      </template>
    </ElDialog>

    <ElDialog v-model="deleteDialogVisible" title="删除订单" width="560px" :close-on-click-modal="false">
      <div class="delete-order-panel">
        <p class="delete-order-panel__desc">
          已选择 <strong>{{ selectedRows.length }}</strong> 个订单。
        </p>
        <div class="delete-order-panel__list">
          <div class="delete-order-panel__list-title">将被删除的订单号</div>
          <div class="delete-order-panel__tags">
            <span v-for="row in selectedRows" :key="row.id" class="delete-order-panel__tag">{{ row.orderId }}</span>
          </div>
        </div>
      </div>
      <template #footer>
        <el-button @click="deleteDialogVisible = false">取消</el-button>
        <el-button
          type="danger"
          :loading="deleteSubmitting"
          @click="deleteSelectedOrders"
          style="background-color: #ef4444; border-color: #ef4444; color: #ffffff"
        >
          确认删除
        </el-button>
      </template>
    </ElDialog>
  </AdminPageShell>
</template>

<style scoped>
.order-list-page {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.search {
  padding: 6px 0 0;
}

.search :deep(.el-form-item) {
  margin-right: 12px;
  margin-bottom: 10px;
}

.order-status-row {
  display: flex;
  align-items: center;
  gap: 8px;
  border-bottom: 1px solid #e5e7eb;
}

.order-status-tabs {
  display: flex;
  align-items: center;
  gap: 2px;
  /* margin-bottom: 8px; */
  flex: 1;
  min-width: 0;
  padding: 0 4px;
  /* border-bottom: 1px solid #e5e7eb; */
  /*overflow-x: auto;*/
}

.order-status-tab {
  border: none;
  background: transparent;
  color: #1a1a1a;
  padding: 6px 12px;
  font-size: var(--font-size-sm);
  font-weight: 500;
  cursor: pointer;
  border-bottom: 2px solid transparent;
  margin-bottom: -1px;
  white-space: nowrap;
  transition: color .2s ease, border-color .2s ease;
}

.order-status-tab:hover {
  color: #334155;
}

.order-status-tab.is-active {
  color: #2826c7;
  border-bottom-color: #2826c7;
  font-weight: 600;
}

.order-status-tab:focus-visible {
  outline: 2px solid #fdba74;
  outline-offset: -2px;
}

.search-actions {
  margin-left: auto;
}


.select-count {
  color: #ef4444;
  font-size: var(--font-size-xs);
  white-space: nowrap;
  margin-bottom: 6px;
  margin-left: auto;
  font-weight: 600;
}

.order-header-select {
  display: flex;
  justify-content: center;
  align-items: center;
  width: 100%;
}

.table-select-all {
  display: flex;
  align-items: center;
}

.order-select-cell {
  display: flex;
  justify-content: center;
  align-items: flex-start;
  padding-top: 0;
}

.order-list-table :deep(.order-select-col) {
  overflow: visible;
}

.order-list-table :deep(.order-select-col .cell) {
  display: flex;
  justify-content: center;
  align-items: flex-start;
  height: 100%;
  padding: 0 8px;
  overflow: visible;
}



.order-list-table :deep(.order-select-col .el-table__cell),
.order-list-table :deep(td.order-select-col),
.order-list-table :deep(th.order-select-col-header) {
  vertical-align: top;
}

.delete-order-panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.delete-order-panel__desc {
  margin: 0;
  color: #334155;
  line-height: 1.5;
}

.delete-order-panel__field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.delete-order-panel__label {
  font-size: 13px;
  color: #475569;
  font-weight: 600;
}

.delete-order-panel__list {
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  padding: 10px;
  background: #f8fafc;
}

.delete-order-panel__list-title {
  font-size: 13px;
  color: #64748b;
  margin-bottom: 8px;
}

.delete-order-panel__tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.delete-order-panel__tag {
  padding: 4px 8px;
  border-radius: 999px;
  background: #e2e8f0;
  color: #334155;
  font-size: 13px;
}

.shipment-panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
  max-height: 68vh;
  overflow: auto;
  padding-right: 2px;
}

.shipment-panel__desc {
  margin: 0;
  color: #475569;
  line-height: 1.5;
}

.shipment-line {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  background: #f8fafc;
}

.shipment-line__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.shipment-line__meta {
  display: flex;
  align-items: baseline;
  gap: 10px;
  min-width: 0;
}

.shipment-line__sku {
  color: #0f172a;
  font-size: 14px;
  font-weight: 600;
  line-height: 1.4;
  word-break: break-all;
}

.shipment-line__qty {
  flex: none;
  color: #64748b;
  font-size: 13px;
}

.shipment-track {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  background: #fff;
}

.shipment-track__bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  color: #64748b;
  font-size: 12px;
  font-weight: 600;
}

.shipment-track__grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px 12px;
}

.shipment-track__grid label {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  color: #475569;
  font-size: 12px;
  font-weight: 600;
}

.shipment-track__grid :deep(.el-select) {
  width: 100%;
}

.muted {
  color: #94a3b8;
  font-size: 13px;
}

.order-main {
  color: #1f2937;
  font-weight: 600;
  font-size: var(--font-size-sm);
}

.product-title {
  color: #1f2937;
  font-weight: 600;
  font-size: var(--font-size-sm);
}

.section-block {
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  column-gap: 6px;
  row-gap: 4px;
  min-width: 0;
}

.section-main {
  color: #0f172a;
  font-weight: 600;
  font-size: var(--font-size-sm);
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

.section-main--clamp {
  display: -webkit-box;
  line-clamp: 2;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.section-sub {
  color: #9ca3af;
  font-size: var(--font-size-xs);
  line-height: 1.45;
  word-break: break-word;
}

.order-list-table .section-sub {
  color: #9ca3af;
  font-size: var(--font-size-xs);
}

.amount-primary .section-kv-value,
.order-list-table .amount-unified-text {
  color: var(--primary-blue);
  font-family: var(--font-sans);
  font-size: var(--font-size-price-sm);
  font-weight: 700;
  line-height: 1.2;
}

.amount-refund-text {
  color: #ef4444 !important;
}

.amount-freight-text {
  color: #0d9488 !important;
}

.section-kv-row {
  display: contents;
  font-size: var(--font-size-sm);
  line-height: 1.45;

  &:has(.order-cancellation-alert) {
    display: block;
    grid-column: 1 / -1;
  }
}

.section-kv-row--compact {
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  gap: 4px;
}

.section-kv-row--inline {
  display: inline-grid;
  grid-template-columns: auto auto;
  align-items: center;
  gap: 2px;
}

.section-kv-row--inline .section-kv-key {
  text-align: left;
}

.section-kv-key {
  color: #9ca3af;
  font-size: var(--font-size-xs);
  text-align: right;
  white-space: nowrap;
  line-height: 1.45;
}

.section-kv-value {
  color: var(--text-secondary);
  font-size: var(--font-size-sm);
  min-width: 0;
  word-break: break-word;
}

.copy-inline-btn {
  margin-left: 6px;
  border: none;
  background: transparent;
  color: var(--el-color-primary);
  cursor: pointer;
  font-size: var(--font-size-xs);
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
  color: var(--el-color-primary-light-3);
}

.section-kv-value--clamp {
  display: -webkit-box;
  line-clamp: 2;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.section-sub--clamp {
  display: -webkit-box;
  line-clamp: 2;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.order-meta-head {
  grid-column: 1 / -1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  margin-bottom: 2px;
}

.order-cancellation-alert {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
  color: var(--el-color-danger);
  font-size: var(--font-size-xs);
  font-weight: 600;
  border: none;
  background: transparent;
  padding: 0;
  cursor: pointer;
  text-decoration: underline;
  text-underline-offset: 2px;
}

.order-cancellation-alert:hover {
  color: #dc2626;
}

.order-cancellation-alert__icon {
  width: 15px;
  height: 15px;
  display: inline-block;
  flex-shrink: 0;
}

.sku-block {
  display: flex;
  gap: 6px;
  align-items: flex-start;
  min-width: 0;
}

.sku-block__media {
  width: 56px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
}

.sku-list {
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
}

.sku-summary-line {
  padding-top: 4px;
  border-top: 1px dashed #e2e8f0;
}

.sku-block__main {
  min-width: 0;
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

/* 产品图片样式 */
.product-image {
  width: 40px;
  height: 40px;
  object-fit: cover;
  border-radius: 4px;
  border: 1px solid #e2e8f0;
}

.sku-block__status-under {
  max-width: 100%;
  text-align: center;
}

.product-detail-image {
  width: 68px;
  height: 68px;
  object-fit: cover;
  border-radius: 4px;
  border: 1px solid #e2e8f0;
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
  font-size: var(--font-size-xs);
  line-height: 1.3;
  color: #6b7280;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
}

.copy-chip-btn {
  margin-left: 4px;
  border: none;
  background: transparent;
  color: var(--el-color-primary);
  font-size: var(--font-size-xs);
  cursor: pointer;
  opacity: 1;
  padding: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  line-height: 1;
}

.copy-chip-btn:hover {
  color: var(--el-color-primary-light-3);
}

.sku-meta-chip--accent {
  color: var(--el-color-primary);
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

.sku-logistics-line {
  margin-top: 2px;
  padding-top: 2px;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 4px;
  min-width: 0;
  max-width: 100%;
  font-size: var(--font-size-xs);
}

.sku-status-pill {
  display: inline-flex;
  align-items: center;
  font-size: var(--font-size-xs);
  padding: 0 5px;
  border-radius: 999px;
  line-height: 1.3;
  color: #6b7280;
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
  color: var(--el-color-primary);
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

:deep(.order-list-table.el-table) {
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  overflow: hidden;
}

:deep(.order-list-table.el-table--striped .el-table__body tr.el-table__row--striped > td.el-table__cell) {
  background: #fafcff;
}

/* 表头跟随 AdminLayout 共享样式，仅保留行高与对齐 */
:deep(.order-list-table .el-table__header-wrapper th.el-table__cell .cell) {
  padding-top: 2px;
  padding-bottom: 2px;
  line-height: 1.2;
}

:deep(.order-list-table .el-table__body-wrapper td.el-table__cell) {
  padding-top: 8px;
  padding-bottom: 8px;
  vertical-align: top;
  font-size: var(--font-size-sm);
  color: var(--text-secondary);
  border-bottom: 1px solid #e2e8f0;
}

:deep(.order-list-table .el-table__body-wrapper td.el-table__cell:has(.admin-table-actions)) {
  vertical-align: top;
}

.order-list-table :deep(.order-list-actions) {
  flex-direction: column;
  flex-wrap: nowrap;
  align-items: center;
  gap: 4px;
}

.order-list-table :deep(.order-list-actions .el-button) {
  margin: 0;
}

.order-list-table :deep(.order-list-actions .el-button + .el-button) {
  margin-left: 0;
}

:deep(.order-list-page__table-card .admin-table-card__body),
:deep(.order-list-page__table-card .table-card) {
  border-radius: 10px;
}

@media (max-width: 960px) {
  .search-actions {
    margin-left: 0;
  }
}

@media (max-width: 900px) {
  .detail-top-grid {
    grid-template-columns: 1fr;
  }

  .sku-meta-row__prices,
  .sku-detail-meta-row__prices {
    margin-left: 0;
  }

  .sku-detail-item__shipping-row {
    grid-template-columns: 1fr;
  }

  .shipment-track__grid {
    grid-template-columns: 1fr;
  }
}

/* 导出按钮样式 */
.export-btn {
  margin-left: 8px;
}
</style>