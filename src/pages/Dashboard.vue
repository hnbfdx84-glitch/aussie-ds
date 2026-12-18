<script setup lang="ts">
import {computed, onMounted, reactive, ref, watch} from 'vue'
import {useRoute, useRouter} from 'vue-router'
import {ElMessage, ElMessageBox} from 'element-plus'
import AfterSaleApplyDialog from '@/components/afterSale/AfterSaleApplyDialog.vue'
import OrderDetailDialog from '@/pages/OrderDetailDialog.vue'
import OrderInfoEditDialog from '@/components/order/OrderInfoEditDialog.vue'
import OrderImportDialog from '@/components/order/OrderImportDialog.vue'
import AvailableBalanceBar from '@/components/order/AvailableBalanceBar.vue'
import DashboardSidebar from '@/components/dashboard/DashboardSidebar.vue'
import MessagesPanel from '@/components/dashboard/MessagesPanel.vue'
import BillsInvoicesPanel from '@/components/dashboard/BillsInvoicesPanel.vue'
import AfterSalesPanel from '@/components/dashboard/AfterSalesPanel.vue'
import SelectionLibrary from '@/components/dashboard/SelectionLibrary.vue'
import BrowseHistory from '@/components/dashboard/BrowseHistory.vue'
import StockExport from '@/components/dashboard/StockExport.vue'
import PostcodeExport from '@/components/dashboard/PostcodeExport.vue'
import AccountSettings from '@/pages/Account.vue'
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
import {
  type DashboardOverview,
  type DashboardRange,
  exportFinanceTransactions,
  fetchDashboardOverview,
  fetchFinanceSummary,
  fetchFinanceTransactions,
  type FinanceSummary,
  type FinanceTransaction,
  type FinanceTxnType,
} from '@/api/dashboard'
import type {LogisticsPair, Order, OrderListParams, OrderStatus, UpdateOrderPayload} from '@/types/order'
import {useNoticeStore} from '@/stores/notice'
import {getOrderStatusDisplay} from '@/utils/orderStatusDisplay'
import {formatShippingAddress} from '@/utils/shippingAddress'
import {calcItemPayableAmount, formatOrderPrice as formatOrderPriceByCurrency} from '@/utils/orderPrice'
import {buildItemLogisticsPairs, getTrack718StatusText, getTrack718StatusTone} from '@/utils/track718'
import {copyToClipboard} from '@/utils/clipboard'
import {
  CopyDocument,
  Delete,
  Download,
  Money,
  Remove,
  ShoppingCart,
  TrendCharts,
  Upload,
  View,
  Wallet,
  Warning
} from '@element-plus/icons-vue'
import TrendBoard from '@/components/dashboard/TrendBoard.vue'
import FinanceTrendBoard from '@/components/dashboard/FinanceTrendBoard.vue'
import RangeFilterBar from '@/components/dashboard/RangeFilterBar.vue'
import DateTimeRangePicker from '@/components/DateTimeRangePicker.vue'
import {useI18n} from 'vue-i18n'
import {fetchWalletSummary, type WalletSummary} from '@/api/wallet'
import {useBatchPayOrders} from '@/composables/useBatchPayOrders'
import {applyLocalPayTimeout, isPayExpired, usePayClock} from '@/composables/usePayCountdown'
import PayCountdown from '@/components/order/PayCountdown.vue'
import MallOrderMobileCards from '@/components/order/MallOrderMobileCards.vue'
import MultiKeywordInput from '@/components/MultiKeywordInput.vue'

const { t, locale } = useI18n()
const payNow = usePayClock()
const noticeStore = useNoticeStore()
const router = useRouter()
const route = useRoute()

type DashboardTab =
    'overview'
    | 'orders'
    | 'selection'
    | 'footprint'
    | 'stockExport'
    | 'finance'
    | 'bills'
    | 'afterSales'
    | 'messages'
    | 'products'
    | 'settings'

const activeTab = ref<DashboardTab>('overview')
const recentOrders = ref<Order[]>([])
const orderTabOrders = ref<Order[]>([])
const selectedOrderIds = ref<string[]>([])
const pendingCount = ref(0)
const showOrderDetail = ref(false)
const selectedOrder = ref<Order | null>(null)
const invalidateDialogVisible = ref(false)
const invalidateSubmitting = ref(false)
const invalidateReason = ref('DUPLICATE')
const invalidateCustomReason = ref('')
const orderTabLoading = ref(false)
const orderExporting = ref(false)
const { batchPaying, paySelectedOrders: paySelectedBatch } = useBatchPayOrders()
const afterSaleDialogRef = ref<{ open: (order: Order, item?: Order['items'][number]) => Promise<void> } | null>(null)
const afterSaleCheckingOrderId = ref<string | null>(null)
const recreatingOrderId = ref<string | null>(null)
const editVisible = ref(false)
const editSubmitting = ref(false)
const editingOrder = ref<Order | null>(null)
const importDialogVisible = ref(false)
const orderDateRange = ref<string[]>([])
const orderTotal = ref(0)
const orderPage = ref(1)
const orderPageSize = ref(10)
const orderStatusSummary = ref<OrderStatusSummary>({
  ALL: 0,
  PENDING: 0,
  UNSHIPPED: 0,
  SHIPPED: 0,
  CANCELLED: 0,
})
const orderStatusOptions: { label: string; value: OrderStatus | '' }[] = [
  { label: t('dashboard.statusAll'), value: '' },
  { label: t('dashboard.statusPending'), value: 'PENDING' },
  { label: t('dashboard.statusUnshipped'), value: 'UNSHIPPED' },
  { label: t('dashboard.statusShipped'), value: 'SHIPPED' },
  { label: t('dashboard.statusCancelled'), value: 'CANCELLED' },
]
const dashboardDropdownStatusOptions = orderStatusOptions.filter(
  (option): option is { label: string; value: OrderStatus } => option.value !== '',
)
const dashboardSelectedStatusFilters = ref<OrderStatus[]>([])
const orderQueryForm = reactive<{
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

const overviewRange = ref<DashboardRange>('7d')
const overviewCustomRange = ref<string[]>([])
const overviewLoading = ref(false)
const overview = ref<DashboardOverview | null>(null)
const walletSummary = ref<WalletSummary | null>(null)

const financeRange = ref<DashboardRange>('7d')
const financeCustomRange = ref<string[]>([])
const financeLoading = ref(false)
const financeSummary = ref<FinanceSummary | null>(null)
const financeTxnType = ref<FinanceTxnType | ''>('')
const financeTxnPage = ref(1)
const financeTxnPageSize = ref(10)
const financeTxnTotal = ref(0)
const financeTransactions = ref<FinanceTransaction[]>([])
const financeTxnLoading = ref(false)
const financeExporting = ref(false)

const financeTypeOptions: { label: string; value: FinanceTxnType | '' }[] = [
  { label: t('dashboard.financeTypeAll'), value: '' },
  { label: t('dashboard.financeTypeOrderPay'), value: 'ORDER_PAY' },
  { label: t('dashboard.financeTypeFullRefund'), value: 'FULL_REFUND' },
  { label: t('dashboard.financeTypePartialRefund'), value: 'PARTIAL_REFUND' },
  { label: t('dashboard.financeTypeEntryFee'), value: 'ENTRY_FEE' },
]

const orderIdList = computed(() => orderTabOrders.value.map((order) => String(order.id)))
const isAllOrdersSelected = computed(
    () => orderIdList.value.length > 0 && selectedOrderIds.value.length === orderIdList.value.length,
)
const selectedOrders = computed(() => {
  const idSet = new Set(selectedOrderIds.value)
  return orderTabOrders.value.filter((order) => idSet.has(String(order.id)))
})

const invalidateReasonOptions: Array<{ label: string; value: string }> = [
  { label: t('dashboard.invalidateReasonDuplicate'), value: 'DUPLICATE' },
  { label: t('dashboard.invalidateReasonBuyerCancelled'), value: 'BUYER_CANCELLED' },
  { label: t('dashboard.invalidateReasonRiskControl'), value: 'RISK_CONTROL' },
  { label: t('dashboard.invalidateReasonNotReason'), value: 'NOT_REASON' },
  { label: t('dashboard.invalidateReasonOther'), value: 'OTHER' },
]

watch(orderIdList, (ids) => {
  const idSet = new Set(ids)
  selectedOrderIds.value = selectedOrderIds.value.filter((id) => idSet.has(id))
})

watch(invalidateReason, (val) => {
  if (val !== 'OTHER') {
    invalidateCustomReason.value = ''
  }
})

const overviewStats = computed(() => {
  const data = overview.value
  const balance = walletSummary.value
  return [
    {
      label: t('wallet.availableBalance'),
      value: balance ? formatMoney(balance.available, balance.currency) : '—',
      hint: t('dashboard.clickToWallet'),
      hintUp: false,
      hintNeutral: true,
      icon: Wallet,
      iconClass: 'stat-icon--teal',
      clickable: true,
      onClick: () => router.push({ name: 'Wallet' }),
    },
    {
      label: t('dashboard.expenditureAmount'),
      value: formatMoney(data?.expenditureAmount),
      hint: formatMomHint(data?.expenditureMomRate),
      hintUp: (data?.expenditureMomRate ?? 0) > 0,
      hintNeutral: data?.expenditureMomRate == null,
      icon: Money,
      iconClass: 'stat-icon--green',
    },
    {
      label: t('dashboard.paidOrders'),
      value: String(data?.paidOrderCount ?? 0),
      hint: formatMomHint(data?.orderCountMomRate),
      hintUp: (data?.orderCountMomRate ?? 0) > 0,
      hintNeutral: data?.orderCountMomRate == null,
      icon: ShoppingCart,
      iconClass: 'stat-icon--primary',
    },
    {
      label: t('dashboard.statusUnshipped'),
      value: String(data?.unshippedCount ?? 0),
      hint: t('dashboard.clickToViewUnshipped'),
      hintUp: false,
      hintNeutral: true,
      icon: TrendCharts,
      iconClass: 'stat-icon--orange',
      clickable: true,
      onClick: goUnshippedOrders,
    },
    {
      label: t('dashboard.statusPending'),
      value: String(data?.pendingPaymentCount ?? pendingCount.value),
      hint: t('dashboard.clickToViewPending'),
      hintUp: false,
      hintNeutral: true,
      icon: Warning,
      iconClass: 'stat-icon--purple',
      clickable: true,
      onClick: goPendingOrders,
    },
  ]
})

const chartLightboxVisible = ref(false)
const financeChartLightboxVisible = ref(false)

const trendPeriodText = computed(() => {
  const start = overview.value?.startTime
  const end = overview.value?.endTime
  if (!start || !end) return ''
  return `${start} ~ ${end}`
})

const financePeriodText = computed(() => {
  const start = financeSummary.value?.startTime
  const end = financeSummary.value?.endTime
  if (!start || !end) return ''
  return `${start} ~ ${end}`
})

const chartLightboxWidth = computed(() => {
  const n = Math.max(1, overview.value?.trend?.length ?? 1)
  const ideal = 560 + n * 28
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1200
  return `${Math.min(Math.max(ideal, 720), Math.floor(vw * 0.92))}px`
})

const financeChartLightboxWidth = computed(() => {
  const n = Math.max(1, financeSummary.value?.trend?.length ?? 1)
  const ideal = 560 + n * 28
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1200
  return `${Math.min(Math.max(ideal, 720), Math.floor(vw * 0.92))}px`
})

watch(
    () => route.query.tab,
    (tab) => {
      if (tab && typeof tab === 'string') {
        activeTab.value = tab as DashboardTab
      }
    },
    { immediate: true },
)

watch(activeTab, (tab) => {
  if (tab === 'products') {
    void router.push({ name: 'Products' })
    return
  }
  void router.replace({ query: { ...route.query, tab } })
})

onMounted(async () => {
  try {
    const [result, summary] = await Promise.all([
      fetchOrders({ page: 1, pageSize: 10 }),
      fetchOrderStatusSummary(),
    ])
    recentOrders.value = result.list
    orderTabOrders.value = result.list
    orderTotal.value = result.total
    orderStatusSummary.value = summary
    pendingCount.value = summary.PENDING
  } catch {
    pendingCount.value = 0
  }
  void noticeStore.loadUnreadCount()
  if (activeTab.value === 'finance') {
    void loadFinance()
  } else if (activeTab.value === 'overview') {
    void loadOverview()
    void loadWalletBalance()
  }
})

watch(activeTab, (tab) => {
  if (tab === 'orders' && !orderTabOrders.value.length) {
    void loadDashboardOrders()
  }
  if (tab === 'overview') {
    void loadOverview()
    void loadWalletBalance()
  }
  if (tab === 'finance') {
    void loadFinance()
  }
})

watch(overviewRange, (range) => {
  if (range === 'custom') {
    overviewCustomRange.value = []
    return
  }
  if (activeTab.value === 'overview') {
    void loadOverview()
  }
})

watch(overviewCustomRange, (range) => {
  if (overviewRange.value !== 'custom') return
  if (!hasCompleteCustomRange(range)) return
  if (activeTab.value === 'overview') {
    void loadOverview()
  }
})

watch(financeRange, (range) => {
  if (range === 'custom') {
    financeCustomRange.value = []
    return
  }
  if (activeTab.value === 'finance') {
    financeTxnPage.value = 1
    void loadFinance()
  }
})

watch(financeCustomRange, (range) => {
  if (financeRange.value !== 'custom') return
  if (!hasCompleteCustomRange(range)) return
  if (activeTab.value === 'finance') {
    financeTxnPage.value = 1
    void loadFinance()
  }
})

watch(financeTxnType, () => {
  financeTxnPage.value = 1
  if (activeTab.value === 'finance') {
    void loadFinance()
  }
})

watch(financeTxnPage, () => {
  if (activeTab.value === 'finance') {
    void loadFinanceTransactions()
  }
})

watch(orderPage, () => {
  void loadDashboardOrders()
})

function hasCompleteCustomRange(range: string[] | null | undefined) {
  return Boolean(range?.[0] && range?.[1])
}

function buildDashboardQuery(range: DashboardRange, customRange: string[]) {
  if (range !== 'custom') {
    return { range }
  }
  if (!hasCompleteCustomRange(customRange)) {
    return null
  }
  return {
    range: 'custom' as const,
    startDate: customRange[0],
    endDate: customRange[1],
  }
}

async function loadWalletBalance() {
  try {
    walletSummary.value = await fetchWalletSummary('AU')
  } catch {
    walletSummary.value = null
  }
}

async function loadOverview() {
  const params = buildDashboardQuery(overviewRange.value, overviewCustomRange.value)
  if (!params) return
  overviewLoading.value = true
  try {
    overview.value = await fetchDashboardOverview(params)
    pendingCount.value = overview.value.pendingPaymentCount
  } catch {
    overview.value = null
  } finally {
    overviewLoading.value = false
  }
}

async function loadFinance() {
  const params = buildDashboardQuery(financeRange.value, financeCustomRange.value)
  if (!params) return
  financeLoading.value = true
  try {
    await Promise.all([loadFinanceSummary(), loadFinanceTransactions()])
  } finally {
    financeLoading.value = false
  }
}

async function loadFinanceSummary() {
  const params = buildDashboardQuery(financeRange.value, financeCustomRange.value)
  if (!params) return
  try {
    financeSummary.value = await fetchFinanceSummary(params)
  } catch {
    financeSummary.value = null
  }
}

async function loadFinanceTransactions() {
  const params = buildDashboardQuery(financeRange.value, financeCustomRange.value)
  if (!params) return
  financeTxnLoading.value = true
  try {
    const page = await fetchFinanceTransactions({
      ...params,
      type: financeTxnType.value || undefined,
      pageNum: financeTxnPage.value,
      pageSize: financeTxnPageSize.value,
    })
    financeTransactions.value = page.list
    financeTxnTotal.value = page.total
  } catch {
    financeTransactions.value = []
    financeTxnTotal.value = 0
  } finally {
    financeTxnLoading.value = false
  }
}

function formatMoney(amount?: number | null, currency = 'AUD') {
  return formatOrderPriceByCurrency(amount ?? 0, currency)
}

function formatMomHint(rate: number | null | undefined) {
  if (rate == null) return t('dashboard.noMomData')
  const pct = (rate * 100).toFixed(1)
  const prefix = rate > 0 ? '+' : ''
  return `${t('dashboard.momPrefix')} ${prefix}${pct}%`
}

function formatTxnType(type: string) {
  const map: Record<string, string> = {
    ORDER_PAY: t('dashboard.financeTypeOrderPay'),
    ENTRY_FEE: t('dashboard.financeTypeEntryFee'),
    FULL_REFUND: t('dashboard.financeTypeFullRefund'),
    PARTIAL_REFUND: t('dashboard.financeTypePartialRefund'),
  }
  return map[type] || type
}

function formatTxnStatus(status: string) {
  const map: Record<string, string> = {
    SUCCESS: t('dashboard.txnStatusSuccess'),
    PENDING: t('dashboard.txnStatusPending'),
    FAILED: t('dashboard.txnStatusFailed'),
    CLOSED: t('dashboard.txnStatusClosed'),
    UNPAID: t('dashboard.txnStatusUnpaid'),
  }
  return map[status] || status
}

function txnStatusTagType(status: string): 'success' | 'warning' | 'danger' | 'info' {
  if (status === 'SUCCESS') return 'success'
  if (status === 'PENDING' || status === 'UNPAID') return 'warning'
  if (status === 'FAILED') return 'danger'
  return 'info'
}

function txnTypeTagType(type: string): 'success' | 'warning' | 'danger' | 'info' | 'primary' {
  if (type === 'FULL_REFUND' || type === 'PARTIAL_REFUND') return 'danger'
  if (type === 'ENTRY_FEE') return 'warning'
  return 'primary'
}

async function openFinanceOrder(orderId?: string) {
  const id = orderId?.trim()
  if (!id) return
  try {
    const fullOrder = await fetchOrderById(id)
    selectedOrder.value = fullOrder
    showOrderDetail.value = true
  } catch {
    ElMessage.error(t('common.getOrderDetailFailed'))
  }
}

function goPendingOrders() {
  orderQueryForm.status = 'PENDING'
  dashboardSelectedStatusFilters.value = []
  activeTab.value = 'orders'
  void loadDashboardOrders()
}

function goUnshippedOrders() {
  orderQueryForm.status = 'UNSHIPPED'
  dashboardSelectedStatusFilters.value = []
  activeTab.value = 'orders'
  void loadDashboardOrders()
}

/**
 * 售后订单列表点击订单号：切到订单模块并按订单号筛选。
 * 复用订单列表既有的状态快捷筛选与查询逻辑，仅追加订单号条件。
 */
function goOrderByOrderNo(orderNo: string) {
  const keyword = String(orderNo || '').trim()
  if (!keyword) return
  dashboardSelectedStatusFilters.value = []
  orderQueryForm.orderId = keyword
  activeTab.value = 'orders'
  handleDashboardStatusQuickChange('')
}

async function exportFinanceExcel() {
  const params = buildDashboardQuery(financeRange.value, financeCustomRange.value)
  if (!params) {
    ElMessage.warning(t('dashboard.pleaseSelectTimeRange'))
    return
  }
  financeExporting.value = true
  try {
    await exportFinanceTransactions({
      ...params,
      type: financeTxnType.value || undefined,
    })
    ElMessage.success(t('common.exportSuccess'))
  } catch {
    // interceptor already toasted
  } finally {
    financeExporting.value = false
  }
}

function buildDashboardOrderParams(): OrderListParams {
  const statusCodes =
    orderQueryForm.status || !dashboardSelectedStatusFilters.value.length
      ? undefined
      : buildSelectedStatusCodes(dashboardSelectedStatusFilters.value)
  return {
    pageNum: orderPage.value,
    pageSize: orderPageSize.value,
    status: orderQueryForm.status || undefined,
    statusCodes,
    orderId: orderQueryForm.orderId.trim() || undefined,
    platformOrderId: orderQueryForm.platformOrderId.trim() || undefined,
    buyerName: orderQueryForm.buyerName.trim() || undefined,
    zipcode: orderQueryForm.zipcode.trim() || undefined,
    sku: orderQueryForm.sku.trim() || undefined,
    salesChannel: orderQueryForm.salesChannel.trim() || undefined,
    orderStartTime: orderDateRange.value[0] || undefined,
    orderEndTime: orderDateRange.value[1] || undefined,
  }
}

function buildDashboardSummaryParams(): OrderListParams {
  const params = buildDashboardOrderParams()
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
  const pendingOnly = orderQueryForm.status === 'PENDING'
  orderTabOrders.value = applyLocalPayTimeout(orderTabOrders.value, id, pendingOnly)
  recentOrders.value = applyLocalPayTimeout(recentOrders.value, id, false)
  if (pendingOnly) {
    orderTotal.value = Math.max(0, orderTotal.value - 1)
  }
  orderStatusSummary.value = {
    ...orderStatusSummary.value,
    PENDING: Math.max(0, orderStatusSummary.value.PENDING - 1),
    CANCELLED: orderStatusSummary.value.CANCELLED + 1,
  }
  pendingCount.value = orderStatusSummary.value.PENDING
  if (showOrderDetail.value && String(selectedOrder.value?.id) === id && selectedOrder.value) {
    selectedOrder.value = { ...selectedOrder.value, status: 'CANCELLED', payStatus: 'CLOSED', payExpireAt: null }
  }
}

async function loadDashboardOrders() {
  orderTabLoading.value = true
  try {
    const [result, summary] = await Promise.all([
      fetchOrders(buildDashboardOrderParams()),
      fetchOrderStatusSummary(buildDashboardSummaryParams()),
    ])
    orderTabOrders.value = result.list
    orderTotal.value = result.total
    orderStatusSummary.value = summary
  } finally {
    orderTabLoading.value = false
  }
}

function handleDashboardOrderSearch() {
  orderPage.value = 1
  void loadDashboardOrders()
}

function handleDashboardStatusQuickChange(status: OrderStatus | '') {
  orderQueryForm.status = status
  if (status) {
    dashboardSelectedStatusFilters.value = []
  }
  orderPage.value = 1
  void loadDashboardOrders()
}

function normalizedStatus(status: OrderStatus | string): OrderStatus {
  if (status === 'PENDING') return 'PENDING'
  if (status === 'UNSHIPPED') return 'UNSHIPPED'
  if (status === 'SHIPPED') return 'SHIPPED'
  if (status === 'CANCELLED') return 'CANCELLED'
  return 'PENDING'
}

function orderStatusTabCount(status: OrderStatus | '') {
  if (!status) return orderStatusSummary.value.ALL
  const key = normalizedStatus(status)
  if (key === 'PENDING') return orderStatusSummary.value.PENDING
  if (key === 'UNSHIPPED') return orderStatusSummary.value.UNSHIPPED
  if (key === 'SHIPPED') return orderStatusSummary.value.SHIPPED
  if (key === 'CANCELLED') return orderStatusSummary.value.CANCELLED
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

function handleDashboardOrderReset() {
  orderQueryForm.orderId = ''
  orderQueryForm.platformOrderId = ''
  orderQueryForm.buyerName = ''
  orderQueryForm.zipcode = ''
  orderQueryForm.sku = ''
  orderQueryForm.salesChannel = ''
  orderDateRange.value = []
  orderPage.value = 1
  void loadDashboardOrders()
}

async function handleDashboardOrderExport() {
  orderExporting.value = true
  try {
    const params: OrderListParams = {
      ...buildDashboardOrderParams(),
      pageNum: undefined,
      pageSize: undefined,
    }
    if (selectedOrderIds.value.length) {
      params.ids = selectedOrderIds.value.map((id) => Number(id)).filter((id) => Number.isFinite(id))
    }
    await exportMallOrders(params)
    ElMessage.success(selectedOrderIds.value.length ? t('dashboard.exportOrdersSuccess', {count: selectedOrderIds.value.length}) : t('common.exportSuccess'))
  } catch {
    // interceptor already toasted
  } finally {
    orderExporting.value = false
  }
}

function orderSkuLineCount(order: Order) {
  return order.items.length
}

function orderSkuQuantity(order: Order) {
  return order.items.reduce((sum, item) => sum + item.quantity, 0)
}

function itemGoodsAmount(item: Order['items'][number]) {
  if (typeof item.orderAmount === 'number') return item.orderAmount
  if (typeof item.subtotal === 'number') return item.subtotal
  if (typeof item.unitPrice === 'number') return item.unitPrice * item.quantity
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

function formatDateTime(iso?: string) {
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

function getBuyerName(shippingAddress?: Order['shippingAddress']) {
  if (!shippingAddress) return '—'
  return shippingAddress.fullName
    || `${shippingAddress.firstName || ''} ${shippingAddress.lastName || ''}`.trim()
    || '—'
}

function getBuyerPhone(shippingAddress?: Order['shippingAddress']) {
  return shippingAddress?.phone || '—'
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

function formatOrderPrice(order: Order, amount?: number, itemCurrencyCode?: string) {
  return formatOrderPriceByCurrency(amount, itemCurrencyCode ?? order.currency)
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
  return pickFirstText(cancellation, ['cancelReason', 'applyReason', 'reason', 'remark']) || '—'
}

function getCancellationApplyTime(order: Order) {
  const cancellation = cancellationRecord(order)
  return pickFirstText(cancellation, ['requestTime']) ? formatDateTime(pickFirstText(cancellation, ['requestTime'])) : '—'
}

function statusView(status: OrderStatus | string) {
  return getOrderStatusDisplay(normalizedStatus(status), locale.value)
}

async function openOrder(order: Order) {
  const orderId = order.orderId?.trim()
  if (!orderId) {
    ElMessage.warning(t('common.missingOrderId'))
    return
  }
  try {
    const fullOrder = await fetchOrderById(orderId)
    selectedOrder.value = fullOrder
    showOrderDetail.value = true
  } catch (error) {
    ElMessage.error(t('common.getOrderDetailFailed'))
  }
}

function openOrderDetail(order: Order) {
  const orderId = order.orderId?.trim()
  if (!orderId) {
    ElMessage.warning(t('common.missingOrderId'))
    return
  }
  void router.push({ name: 'OrderDetail', params: { id: orderId } })
}

function goOrders() {
  void router.push({ name: 'Orders' })
}

function checkedFromEvent(event: Event) {
  return (event.target as HTMLInputElement | null)?.checked ?? false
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
    await loadDashboardOrders()
    return true
  }
  const allCancelable = selectedOrders.value.every((order) => canCancelOrder(order))
  if (allPresent && allCancelable) {
    return false
  }
  ElMessage.warning(t('dashboard.batchCancelExpired'))
  invalidateDialogVisible.value = false
  selectedOrderIds.value = []
  await loadDashboardOrders()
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
    await ElMessageBox.confirm(t('dashboard.confirmDeleteOrders', { count: 1 }), t('common.deleteConfirm'), { type: 'error' })
  } catch {
    return
  }
  try {
    const result = await deleteMallOrders({
      ids: [pkId],
      reason: 'DASHBOARD_DELETE',
    })
    selectedOrderIds.value = selectedOrderIds.value.filter((id) => id !== String(row.id))
    await loadDashboardOrders()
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
    await loadDashboardOrders()
    ElMessage.success(t('dashboard.ordersCancelApplied', { count: ids.length }))
  } catch {
    invalidateDialogVisible.value = false
    selectedOrderIds.value = []
    await loadDashboardOrders()
  } finally {
    invalidateSubmitting.value = false
  }
}

async function paySelectedOrders() {
  await paySelectedBatch(selectedOrders.value, async () => {
    selectedOrderIds.value = []
    await loadDashboardOrders()
  })
}

async function deleteSelectedOrders() {
  if (!selectedOrderIds.value.length) {
    ElMessage.warning(t('dashboard.pleaseSelectOrders'))
    return
  }
  try {
    await ElMessageBox.confirm(t('dashboard.confirmDeleteOrders', {count: selectedOrderIds.value.length}), t('common.deleteConfirm'), { type: 'error' })
  } catch {
    return
  }
  try {
    const payload = {
      ids: selectedOrderIds.value.map((id) => Number(id)).filter((id) => Number.isFinite(id)),
      reason: 'DASHBOARD_DELETE',
    }
    const result = await deleteMallOrders(payload)
    selectedOrderIds.value = []
    await loadDashboardOrders()
    ElMessage.success(t('dashboard.ordersDeleted',{count: result?.deleted ?? payload.ids.length}))
  } catch {
    ElMessage.error(t('common.deleteFailed') + t('common.retryLater'))
  }
}

async function openAfterSaleDialog(order: Order, item?: Order['items'][number]) {
  afterSaleCheckingOrderId.value = String(order.id)
  try {
    await afterSaleDialogRef.value?.open(order, item)
  } finally {
    afterSaleCheckingOrderId.value = null
  }
}

async function recreateOrder(order: Order) {
  const orderId = order.orderId?.trim()
  if (!orderId) {
    ElMessage.warning(t('common.missingOrderId'))
    return
  }
  try {
    await ElMessageBox.confirm(
        t('dashboard.confirmRecreateOrder', {orderId}),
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
    await loadDashboardOrders()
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
    const updated = await updatePendingOrder(orderId, payload)
    editingOrder.value = updated
    if (selectedOrder.value?.orderId === orderId) {
      selectedOrder.value = updated
    }
    editVisible.value = false
    await loadDashboardOrders()
    ElMessage.success(t('dashboard.orderInfoUpdated'))
  } catch {
    // 接口错误已由请求拦截器提示
  } finally {
    editSubmitting.value = false
  }
}
</script>

<template>
  <div class="dashboard-page">
    <div class="container dashboard-page__inner">
      <div class="dashboard-page__layout">
        <DashboardSidebar
            v-model:active-tab="activeTab"
            :order-badge="pendingCount"
            :message-badge="noticeStore.unreadCount"
        />

        <div class="dashboard-page__content">
          <!-- 概览 -->
          <template v-if="activeTab === 'overview'">
            <div class="dashboard-page__toolbar">
              <RangeFilterBar v-model:range="overviewRange" v-model:custom-range="overviewCustomRange" />
            </div>

            <div v-loading="overviewLoading" class="dashboard-page__stats">
              <div
                v-for="item in overviewStats"
                :key="item.label"
                class="stat-card"
                :class="{ 'stat-card--clickable': item.clickable }"
                @click="item.onClick?.()"
              >
                <div class="stat-card__head">
                  <span>{{ item.label }}</span>
                  <el-icon :class="item.iconClass">
                    <component :is="item.icon"/>
                  </el-icon>
                </div>
                <div
                  class="stat-card__value"
                  :style="{ '--len': String(item.value).length || 1 }"
                >{{ item.value }}</div>
                <div
                  class="stat-card__hint"
                  :class="{ 'is-up': item.hintUp && !item.hintNeutral, 'is-neutral': item.hintNeutral }"
                >
                  <el-icon v-if="item.hintUp && !item.hintNeutral">
                    <TrendCharts/>
                  </el-icon>
                  {{ item.hint }}
                </div>
              </div>
            </div>

            <div class="dashboard-page__charts">
              <TrendBoard
                :title="t('dashboard.expenditureTrend')"
                :period-text="trendPeriodText"
                :trend="overview?.trend ?? []"
                :loading="overviewLoading"
                :show-expand="true"
                @expand="chartLightboxVisible = true"
              />
            </div>

            <div class="panel-card">
              <div class="panel-card__head">
                <h3>{{ t('dashboard.recentOrders') }}</h3>
                <button type="button" class="link-btn" @click="goOrders">{{ t('dashboard.viewAll') }}</button>
              </div>
              <div class="table-wrap">
                <table class="orders-table">
                  <colgroup>
                    <col class="orders-table__col-id" />
                    <col class="orders-table__col-time" />
                    <col style="max-width: 110px;"/>
                    <col class="orders-table__col-num" />
                    <col class="orders-table__col-num" />
                    <col class="orders-table__col-amount" />
                    <col class="orders-table__col-trade" />
                    <col class="orders-table__col-status" />
                    <col class="orders-table__col-actions" />
                  </colgroup>
                  <thead>
                  <tr>
                    <th>{{ t('dashboard.orderId') }}</th>
                    <th>{{ t('dashboard.orderTime') }}</th>
                    <th>{{ t('dashboard.buyer') }}</th>
                    <th>{{ t('dashboard.skuCount') }}</th>
                    <th>{{ t('dashboard.skuQuantity') }}</th>
                    <th>{{ t('dashboard.totalAmount') }}</th>
                    <th>{{ t('dashboard.tradeStatus') }}</th>
                    <th>{{ t('dashboard.orderStatus') }}</th>
                    <th>{{ t('dashboard.actions') }}</th>
                  </tr>
                  </thead>
                  <tbody>
                  <tr
                      v-for="order in recentOrders"
                      :key="order.id"
                      @click="openOrder(order)"
                  >
                    <td class="orders-table__id">
                      <button
                        type="button"
                        class="orders-table__id-link"
                        @click.stop="openOrder(order)"
                      >
                        {{ getOrderId(order) }}
                      </button>
                    </td>
                    <td class="orders-table__time">{{ formatDateTime(getCreateTime(order)) }}</td>
                    <td>{{ getBuyerName(order.shippingAddress) }}</td>
                    <td>{{ orderSkuLineCount(order) }}</td>
                    <td>{{ orderSkuQuantity(order) }}</td>
                    <td class="price-sm">{{ formatOrderPrice(order, getTotalAmount(order)) }}</td>
                    <td class="orders-table__trade">{{ getPayStatusText(order.payStatus) }} / {{ getRefundStatusText(order.refundStatus) }}</td>
                    <td>
                        <div class="orders-table__status">
                        <span class="status-pill" :class="statusView(order.status).class">
                          {{ statusView(order.status).icon }} {{ statusView(order.status).label }}
                        </span>
                        <PayCountdown v-if="order.payExpireAt" :expire-at="order.payExpireAt" @expired="onPayCountdownExpired(order)" />
                        </div>
                    </td>
                    <td>
                      <button type="button" class="icon-btn" @click.stop="openOrder(order)">
                        <el-icon>
                          <View/>
                        </el-icon>
                      </button>
                    </td>
                  </tr>
                  <tr v-if="!recentOrders.length">
                    <td colspan="9" class="table-empty">{{ t('dashboard.noOrders') }}</td>
                  </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </template>

          <!-- 订单 -->
          <template v-else-if="activeTab === 'orders'">
            <div class="panel-card" v-loading="orderTabLoading">
              <div class="dashboard-status-tabs">
                <button
                  v-for="opt in orderStatusOptions"
                  :key="opt.value || 'all'"
                  type="button"
                  class="dashboard-status-tab"
                  :class="{ 'is-active': orderQueryForm.status === opt.value }"
                  @click="handleDashboardStatusQuickChange(opt.value)"
                >
                  {{ opt.label }}({{ orderStatusTabCount(opt.value) }})
                </button>
                <AvailableBalanceBar compact :visible="true" />
                <span class="select-count">{{ t('dashboard.currentTotal', { total: orderTotal, selected: selectedOrderIds.length }) }}</span>
              </div>
              <el-form :inline="true" class="dashboard-order-filters">
                <el-form-item :label="t('dashboard.orderId')">
                  <MultiKeywordInput v-model="orderQueryForm.orderId" :placeholder="t('dashboard.orderIdPlaceholder')" :tip="t('dashboard.orderIdTip')" />
                </el-form-item>
                <el-form-item :label="t('dashboard.platformOrderId')">
                  <MultiKeywordInput v-model="orderQueryForm.platformOrderId" :placeholder="t('dashboard.platformOrderIdPlaceholder')" :tip="t('dashboard.platformOrderIdTip')" />
                </el-form-item>
<!--                <el-form-item v-if="orderQueryForm.status === ''" label="订单状态">-->
<!--                  <el-select-->
<!--                    v-model="dashboardSelectedStatusFilters"-->
<!--                    placeholder="选择状态（可多选）"-->
<!--                    style="width: 240px"-->
<!--                    multiple-->
<!--                    clearable-->
<!--                    collapse-tags-->
<!--                    collapse-tags-tooltip-->
<!--                  >-->
<!--                    <el-option-->
<!--                      v-for="opt in dashboardDropdownStatusOptions"-->
<!--                      :key="opt.value"-->
<!--                      :label="opt.label"-->
<!--                      :value="opt.value"-->
<!--                    />-->
<!--                  </el-select>-->
<!--                </el-form-item>-->
                <el-form-item label="SKU">
                  <MultiKeywordInput v-model="orderQueryForm.sku" :placeholder="t('dashboard.skuPlaceholder')" :tip="t('dashboard.skuTip')" />
                </el-form-item>
                <el-form-item :label="t('dashboard.buyerName')">
                  <el-input v-model="orderQueryForm.buyerName" :placeholder="t('dashboard.buyerNamePlaceholder')" clearable />
                </el-form-item>
                <el-form-item :label="t('dashboard.orderTime')">
                  <DateTimeRangePicker v-model="orderDateRange" />
                </el-form-item>
                <el-form-item>
                  <el-button type="primary" @click="handleDashboardOrderSearch">{{ t('common.search') }}</el-button>
                  <el-button @click="handleDashboardOrderReset">{{ t('dashboard.reset') }}</el-button>
                  <el-button v-if="orderQueryForm.status === '' || orderQueryForm.status === 'PENDING'" :icon="Upload" @click="importDialogVisible = true">{{ t('dashboard.importOrders') }}</el-button>
                  <el-button :icon="Download" :loading="orderExporting" @click="handleDashboardOrderExport">{{ t('dashboard.exportOrders') }}</el-button>
                  <el-button
                    v-if="orderQueryForm.status === 'UNSHIPPED'"
                    :icon="Remove"
                    :disabled="!selectedOrderIds.length"
                    @click="openInvalidateDialog"
                    type="warning"
                  >
                    {{ t('dashboard.cancelOrders') }}
                  </el-button>
                  <el-button
                    v-if="orderQueryForm.status === 'PENDING'"
                    type="primary"
                    :icon="Wallet"
                    :disabled="!selectedOrderIds.length"
                    :loading="batchPaying"
                    @click="paySelectedOrders"
                  >
                    {{ t('dashboard.batchPay') }}
                  </el-button>
                  <el-button
                    v-if="orderQueryForm.status === 'PENDING'"
                    type="danger"
                    :icon="Delete"
                    :disabled="!selectedOrderIds.length"
                    @click="deleteSelectedOrders"
                  >
                    {{ t('dashboard.deleteOrders') }}
                  </el-button>
                </el-form-item>
              </el-form>

              <MallOrderMobileCards
                :orders="orderTabOrders"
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
              <el-table class="dashboard-orders-table" :class="{ 'is-en': locale === 'en-US' }" :data="orderTabOrders" stripe style="width: 100%">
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
                          <span @click="openOrder(row)">{{ getOrderId(row) }}</span>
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
                        <span v-if="orderQueryForm.status === ''" class="status-pill" :class="statusView(row.status).class">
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
                        <span class="section-kv-value">{{ formatDateTime(getCreateTime(row)) }}</span>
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
                                :title="t('dashboard.copySku')"
                                :aria-label="t('dashboard.copySku')"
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
<!--                            <span v-if="itemPayAmount(item) > 0" class="sku-meta-chip">-->
<!--                              {{ t('dashboard.actualPay') }}: {{ formatOrderPrice(row, itemPayAmount(item), item.currency) }}-->
<!--                            </span>-->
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
                        @click="openOrder(row)"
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
              <el-empty v-if="!orderTabOrders.length && !orderTabLoading" :description="t('dashboard.noOrders')" />
              <div v-if="orderTotal > 0" class="dashboard-orders-pager">
                <el-button
                  v-if="orderQueryForm.status === 'PENDING'"
                  type="primary"
                  :icon="Wallet"
                  :disabled="!selectedOrderIds.length"
                  :loading="batchPaying"
                  @click="paySelectedOrders"
                >
                  {{ t('dashboard.batchPay') }}
                </el-button>
                <span class="dashboard-orders-pager__total">{{ t('dashboard.totalRecords', { total: orderTotal }) }}</span>
                <el-pagination
                  v-model:current-page="orderPage"
                  :page-size="orderPageSize"
                  :total="orderTotal"
                  layout="prev, pager, next"
                  background
                />
              </div>
            </div>
          </template>

          <!-- 选品库（合并原收藏夹） -->
          <template v-else-if="activeTab === 'selection'">
            <div class="panel-card">
              <SelectionLibrary />
            </div>
          </template>

          <!-- 浏览足迹 -->
          <template v-else-if="activeTab === 'footprint'">
            <div class="panel-card">
              <BrowseHistory />
            </div>
          </template>

          <!-- SKU 信息导出 -->
          <template v-else-if="activeTab === 'stockExport'">
            <div class="export-panels">
              <div class="panel-card">
                <StockExport />
              </div>
              <div class="panel-card postcode-export-card">
                <PostcodeExport />
              </div>
            </div>
          </template>

          <!-- 财务 -->
          <template v-else-if="activeTab === 'finance'">
            <div v-loading="financeLoading" class="panel-card finance-panel">
              <div class="finance-panel__head">
                <h2>{{ t('dashboard.financeOverview') }}</h2>
                <div class="finance-panel__filters">
                  <RangeFilterBar v-model:range="financeRange" v-model:custom-range="financeCustomRange" />
                </div>
              </div>
              <div class="finance-panel__cards">
                <div class="finance-card finance-card--green">
                  <span>{{ t('dashboard.paid') }}</span>
                  <strong>{{ formatMoney(financeSummary?.paidAmount) }}</strong>
                  <small>{{ financeSummary?.paidCount ?? 0 }} {{ t('dashboard.selectCount') }}</small>
                </div>
                <div class="finance-card finance-card--blue">
                  <span>{{ t('dashboard.refundLabel') }}</span>
                  <strong>{{ formatMoney(financeSummary?.refundAmount) }}</strong>
                  <small>{{ financeSummary?.refundCount ?? 0 }} {{ t('dashboard.selectCount') }}</small>
                </div>
                <div class="finance-card finance-card--purple">
                  <span>{{ t('dashboard.netExpenditure') }}</span>
                  <strong>{{ formatMoney(financeSummary?.netAmount) }}</strong>
                  <small>{{ t('dashboard.paidMinusRefund') }}</small>
                </div>
              </div>
              <div class="finance-panel__chart">
                <FinanceTrendBoard
                    :title="t('dashboard.financeTrend')"
                    :period-text="financePeriodText"
                    :trend="financeSummary?.trend ?? []"
                    :loading="financeLoading"
                    :show-expand="true"
                    :paid-label="t('dashboard.paid')"
                    :refund-label="t('dashboard.refundLabel')"
                    @expand="financeChartLightboxVisible = true"
                />
              </div>
            </div>
            <div class="panel-card">
              <div class="panel-card__head">
                <h3>{{ t('dashboard.transactionFlow') }}</h3>
                <div class="finance-panel__actions">
                  <el-select v-model="financeTxnType" :placeholder="t('dashboard.typePlaceholder')" clearable style="width: 140px">
                    <el-option
                        v-for="opt in financeTypeOptions"
                        :key="opt.label"
                        :label="opt.label"
                        :value="opt.value"
                    />
                  </el-select>
                  <el-button :loading="financeExporting" @click="exportFinanceExcel">
                    <el-icon>
                      <Download/>
                    </el-icon>
                    {{ t('dashboard.export') }}
                  </el-button>
                </div>
              </div>
              <div v-loading="financeTxnLoading" class="txn-list">
                <article
                  v-for="row in financeTransactions"
                  :key="row.id"
                  class="txn-item"
                  :class="row.direction === 'IN' ? 'is-in' : 'is-out'"
                >
                  <div class="txn-item__main">
                    <div class="txn-item__top">
                      <div class="txn-item__tags">
                        <el-tag :type="txnTypeTagType(row.type)" size="small" effect="plain">
                          {{ formatTxnType(row.type) }}
                        </el-tag>
                        <el-tag :type="txnStatusTagType(row.status)" size="small">
                          {{ formatTxnStatus(row.status) }}
                        </el-tag>
                      </div>
                      <strong :class="row.direction === 'IN' ? 'txn-item__plus' : 'txn-item__minus'">
                        {{ row.direction === 'IN' ? '+' : '-' }}{{ formatMoney(row.amount) }}
                      </strong>
                    </div>
                    <div class="txn-item__meta">
                      <template v-if="row.orderId && row.type !== 'ENTRY_FEE'">
                        <button type="button" class="txn-item__link" @click="openFinanceOrder(row.orderId)">
                          {{ row.orderId }}
                        </button>
                        <button type="button" class="copy-inline-btn" @click="copyText(t('dashboard.orderId'), row.orderId)">
                          <el-icon><CopyDocument /></el-icon>
                        </button>
                      </template>
                      <i class="txn-item__dot">·</i>
                      <span>{{ t('dashboard.txnTime') }}{{ row.createTime }}</span>                      <!-- <template v-if="row.stripeRef">
                        <i class="txn-item__dot">·</i>
                        <span class="mono txn-item__stripe" :title="row.stripeRef">{{ row.stripeRef }}</span>
                        <button type="button" class="copy-inline-btn" @click="copyText('Stripe流水号', row.stripeRef)">
                          <el-icon><CopyDocument /></el-icon>
                        </button>
                      </template> -->
                      <template v-if="row.remark">
                        <i class="txn-item__dot">·</i>
                        <span class="txn-item__remark" :title="row.remark">{{ t('dashboard.remark') }}{{ row.remark }}</span>                      </template>
                    </div>
                  </div>
                </article>
                <p v-if="!financeTransactions.length" class="table-empty">{{ t('dashboard.noTransactions') }}</p>              </div>
              <div v-if="financeTxnTotal > 0" class="dashboard-orders-pager">
                <span class="dashboard-orders-pager__total">{{ t('dashboard.totalRecords', { total: financeTxnTotal }) }}</span>                <el-pagination
                  v-model:current-page="financeTxnPage"
                  :page-size="financeTxnPageSize"
                  layout="prev, pager, next"
                  :total="financeTxnTotal"
                  background
                />
              </div>
            </div>
          </template>

          <!-- 账单和发票 -->
          <template v-else-if="activeTab === 'bills'">
            <BillsInvoicesPanel />
          </template>

          <template v-else-if="activeTab === 'afterSales'">
            <AfterSalesPanel @view-order="goOrderByOrderNo"/>
          </template>

          <!-- 消息 -->
          <template v-else-if="activeTab === 'messages'">
            <MessagesPanel />
          </template>
          <template v-else-if="activeTab === 'settings'">
            <AccountSettings />
          </template>
        </div>
      </div>
    </div>

    <OrderDetailDialog
      v-model:visible="showOrderDetail"
      :order="selectedOrder"
      log-source="mall"
      @edit="openEditOrder"
      @pay-expired="selectedOrder && onPayCountdownExpired(selectedOrder)"
    />

    <OrderInfoEditDialog
      v-model="editVisible"
      :order="editingOrder"
      :submitting="editSubmitting"
      @submit="saveOrderInfo"
    />

    <OrderImportDialog v-model="importDialogVisible" @imported="loadDashboardOrders" />

    <AfterSaleApplyDialog ref="afterSaleDialogRef"/>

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

    <el-dialog
      v-model="chartLightboxVisible"
      :width="chartLightboxWidth"
      top="4vh"
      class="chart-lightbox-dialog"
      append-to-body
      destroy-on-close
    >
      <TrendBoard
        :title="t('dashboard.expenditureTrend')"
        :period-text="trendPeriodText"
        :trend="overview?.trend ?? []"
        :loading="overviewLoading"
        :height="420"
        :show-expand="false"
      />
    </el-dialog>

    <el-dialog
      v-model="financeChartLightboxVisible"
      :width="financeChartLightboxWidth"
      top="4vh"
      class="chart-lightbox-dialog"
      append-to-body
      destroy-on-close
    >
      <FinanceTrendBoard
          :title="t('dashboard.financeTrend')"
          :period-text="financePeriodText"
          :trend="financeSummary?.trend ?? []"
          :loading="financeLoading"
          :height="420"
          :show-expand="false"
          :paid-label="t('dashboard.paid')"
          :refund-label="t('dashboard.refundLabel')"
      />
    </el-dialog>
  </div>
</template>

<style scoped lang="scss">
@use '../styles/order-shared.scss' as orderShared;

.dashboard-page {
  background: #f9fafb;
  padding: 32px 0 64px;
  min-height: calc(100vh - 160px);

  &__inner {
    padding: 0 16px;
    width: 100%;
    overflow: visible;
  }

  &__layout {
    display: flex;
    gap: 24px;
    align-items: stretch;
    overflow: visible;
  }

  &__content {
    flex: 1;
    min-width: 0;
    overflow: visible;
  }

  &__stats {
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    gap: 10px;
    margin-bottom: 15px;
  }

  &__charts {
    display: grid;
    grid-template-columns: 1fr;
    gap: 20px;
    margin-bottom: 24px;

    &--combo {
      grid-template-columns: 1fr;
    }
  }

  &__toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: 12px;
    margin-bottom: 8px;
  }
}

.stat-card {
  min-width: 0;
  container-type: inline-size;
  background: #fff;
  border: 1px solid #e5e7eb;
  border-radius: 12px;
  padding: 15px;
  box-shadow: 0 2px 10px rgba(15, 23, 42, 0.06);

  &--clickable {
    cursor: pointer;
    transition: border-color 0.15s ease, box-shadow 0.15s ease;

    &:hover {
      border-color: #93c5fd;
      box-shadow: 0 4px 14px rgba(37, 99, 235, 0.12);
    }
  }

  &__head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 14px;
    color: #6b7280;
    margin-bottom: 8px;
  }

  &__value {
    font-size: min(24px, calc(100cqi / var(--len, 8) / 0.64));
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    line-height: 1.2;
    white-space: nowrap;
    color: #111827;
    margin-bottom: 4px;
  }

  &__hint {
    font-size: 13px;
    color: #6b7280;
    display: flex;
    align-items: center;
    gap: 4px;

    &.is-up {
      color: #16a34a;
    }

    &.is-neutral {
      color: #6b7280;
    }
  }
}

.stat-icon--green {
  color: #16a34a;
}

.stat-icon--teal {
  color: #0f766e;
}

.stat-icon--primary {
  color: var(--primary-blue);
}

.stat-icon--purple {
  color: #9333ea;
}

.stat-icon--orange {
  color: #ea580c;
}

.chart-card {
  background: #fff;
  border: 1px solid #e5e7eb;
  border-radius: 12px;
  padding: 20px;
  box-shadow: 0 2px 10px rgba(15, 23, 42, 0.06);
  min-width: 0;

  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 12px;

    h3 {
      margin: 0;
      font-size: 18px;
      font-weight: 700;
    }
  }

  &__title-wrap {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 12px 20px;
    min-width: 0;
  }

  &__legend {
    display: inline-flex;
    align-items: center;
    gap: 14px;

    &--lightbox {
      margin-bottom: 12px;
    }
  }

  &__expand {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    border: 1px solid #e5e7eb;
    background: #fff;
    color: #4b5563;
    border-radius: 8px;
    padding: 4px 10px;
    font-size: 12px;
    cursor: pointer;
    line-height: 1.4;

    &:hover {
      color: #1d4ed8;
      border-color: #93c5fd;
      background: #eff6ff;
    }
  }

  &__plot {
    display: flex;
    align-items: stretch;
    justify-content: space-around;
    gap: 10px;
    height: 260px;
    padding: 8px 4px 0;
    min-height: 260px;

    &--preview {
      overflow-x: auto;
      overflow-y: hidden;
      justify-content: flex-start;

      &.is-sparse {
        justify-content: center;
      }

      &.is-dense {
        height: 200px;
        min-height: 200px;
        gap: 4px;
      }
    }

    &--lightbox {
      height: 420px;
      min-height: 420px;
      justify-content: space-around;
      gap: 8px;
      padding: 12px 8px 0;
      box-sizing: border-box;

      &:not(.is-sparse) {
        justify-content: flex-start;
      }
    }

    &--combo {
      position: relative;
      z-index: 1;
      width: 100%;
      height: 100% !important;
      min-height: 0 !important;
      padding: 0;
      overflow: visible;
    }

    &.is-sparse {
      gap: 28px;
    }
  }

  &__empty {
    width: 100%;
    align-self: center;
    text-align: center;
    color: #9ca3af;
    font-size: 14px;
    margin: 0;
  }
}

.chart-legend {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: #64748b;
  font-weight: 500;

  &::before {
    content: '';
    display: inline-block;
    flex-shrink: 0;
  }

  &--bar::before {
    width: 12px;
    height: 12px;
    border-radius: 3px;
    background: #94a3b8;
  }

  &--line::before {
    width: 16px;
    height: 2px;
    border-radius: 999px;
    background: #0d9488;
  }
}

.trend-chart {
  position: relative;
  width: 100%;

  &__tooltip {
    position: absolute;
    top: 0;
    right: 0;
    z-index: 6;
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 8px 14px;
    padding: 8px 12px;
    border-radius: 10px;
    background: rgba(15, 23, 42, 0.92);
    color: #f8fafc;
    font-size: 12px;
    line-height: 1.3;
    pointer-events: none;
    box-shadow: 0 8px 20px rgba(15, 23, 42, 0.18);

    strong {
      font-size: 12px;
      font-weight: 700;
      color: #fff;
    }

    span {
      color: #cbd5e1;
    }
  }

  &__body {
    position: relative;
    height: 240px;
    border-radius: 12px;
    background: #f8fafc;
    border: 1px solid #eef2f7;
    overflow: hidden;
  }

  &__grid {
    position: absolute;
    inset: 0;
    background-image: linear-gradient(to top, rgba(148, 163, 184, 0.16) 1px, transparent 1px);
    background-size: 100% 25%;
    background-position: bottom;
    pointer-events: none;
  }

  &__svg {
    position: absolute;
    inset: 12px 8px 8px;
    width: calc(100% - 16px);
    height: calc(100% - 20px);
    pointer-events: none;
    z-index: 2;
    overflow: visible;
  }

  &__line {
    stroke: #0d9488;
    stroke-width: 2;
    stroke-linecap: round;
    stroke-linejoin: round;
    vector-effect: non-scaling-stroke;
  }

  &__cols {
    position: absolute;
    inset: 12px 8px 8px;
    display: flex;
    align-items: stretch;
    justify-content: space-between;
    gap: 6px;
    z-index: 3;
  }

  &__labels {
    display: flex;
    justify-content: space-between;
    gap: 6px;
    margin-top: 10px;
    padding: 0 8px;
  }

  &__label {
    flex: 1 1 0;
    min-width: 0;
    text-align: center;
    font-size: 11px;
    color: #94a3b8;
    font-weight: 500;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    transition: color 0.15s ease;

    &.is-active {
      color: #0f172a;
      font-weight: 700;
    }
  }

  &.is-dense {
    .trend-chart__body {
      height: 200px;
    }

    .trend-chart__cols {
      gap: 2px;
    }

    .trend-chart__labels {
      gap: 2px;
    }

    .trend-chart__label {
      font-size: 10px;
      transform: rotate(-35deg);
      transform-origin: center;
      height: 28px;
      line-height: 28px;
    }

    .trend-bar {
      width: 70%;
      max-width: 14px;
      border-radius: 3px 3px 1px 1px;
    }

    .trend-dot {
      width: 6px;
      height: 6px;
      margin-left: -3px;
      margin-bottom: -3px;
    }
  }

  &.is-sparse {
    .trend-bar {
      width: 42%;
      max-width: 42px;
    }

    .trend-chart__label {
      font-size: 12px;
    }
  }

  &--lightbox {
    .trend-chart__body {
      height: 380px;
    }

    .trend-chart__cols {
      gap: 8px;
    }

    .trend-col {
      flex: 0 0 auto;
      width: 44px;
      min-width: 44px;
    }

    .trend-chart__labels {
      gap: 8px;
    }

    .trend-chart__label {
      flex: 0 0 auto;
      width: 44px;
      min-width: 44px;
      font-size: 12px;
      transform: none;
      height: auto;
    }

    .trend-bar {
      width: 28px;
      max-width: 28px;
    }
  }
}

.trend-col {
  flex: 1 1 0;
  min-width: 0;
  height: 100%;
  display: flex;
  align-items: stretch;
  justify-content: center;
  border-radius: 8px;
  transition: background 0.15s ease;

  &.is-active {
    background: rgba(13, 148, 136, 0.06);
  }

  &__track {
    position: relative;
    width: 100%;
    height: 100%;
    display: flex;
    align-items: flex-end;
    justify-content: center;
  }
}

.trend-bar {
  width: 56%;
  max-width: 36px;
  min-width: 8px;
  border-radius: 6px 6px 2px 2px;
  background: linear-gradient(180deg, #cbd5e1 0%, #94a3b8 100%);
  transition: height 0.2s ease, background 0.15s ease, opacity 0.15s ease;

  .trend-col.is-active & {
    background: linear-gradient(180deg, #64748b 0%, #475569 100%);
  }

  &.is-zero {
    height: 0 !important;
    opacity: 0;
  }
}

.trend-dot {
  position: absolute;
  left: 50%;
  width: 8px;
  height: 8px;
  margin-left: -4px;
  margin-bottom: -4px;
  border-radius: 50%;
  background: #0d9488;
  border: 2px solid #fff;
  box-shadow: 0 0 0 1px rgba(13, 148, 136, 0.25);
  z-index: 4;

  &.is-zero {
    display: none;
  }

  .trend-col.is-active & {
    transform: scale(1.15);
    box-shadow: 0 0 0 3px rgba(13, 148, 136, 0.18);
  }
}

.chart-lightbox__hint {
  margin: 0 0 12px;
  font-size: 13px;
  color: #6b7280;
}

.chart-lightbox__scroll {
  overflow-x: auto;
  overflow-y: hidden;
  padding-bottom: 8px;

  &.is-centered {
    overflow-x: hidden;
  }
}

.export-panels {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.postcode-export-card {
  padding: 16px 18px;
}

.panel-card {
  background: #fff;
  border: 1px solid #e5e7eb;
  border-radius: 12px;
  padding: 10px;
  box-shadow: 0 2px 10px rgba(15, 23, 42, 0.06);

  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 12px;

    h3 {
      margin: 0;
      font-size: 16px;
      font-weight: 700;
    }
  }

  &__toolbar {
    display: flex;
    align-items: center;
    gap: 16px;
    margin-bottom: 20px;
    flex-wrap: wrap;

    label {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 14px;
    }
  }

  &__toolbar-actions {
    margin-left: auto;
    display: flex;
    gap: 8px;
  }
}

.link-btn {
  border: none;
  background: none;
  color: var(--primary-blue);
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;

  &:hover {
    text-decoration: underline;
  }
}

.table-wrap {
  overflow: hidden;
}

.orders-table {
  width: 100%;
  table-layout: auto;
  border-collapse: collapse;
  font-family: var(--font-sans);
  font-size: var(--font-size-sm);
  color: var(--text-primary);

  &__col-id,
  &__col-time {
    width: 1%;
  }

  &__col-num {
    width: 8%;
  }

  &__col-amount {
    width: 10%;
  }

  &__col-trade {
    width: 14%;
  }

  &__col-status {
    width: 12%;
  }

  &__status {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 6px;
  }

  &__col-actions {
    width: 48px;
  }

  th,
  td {
    overflow: hidden;
    text-overflow: ellipsis;
  }

  th {
    text-align: center;
    padding: 10px 8px;
    border-bottom: 1px solid #e5e7eb;
    color: var(--text-secondary);
    font-weight: 600;
    font-size: var(--font-size-sm);
    line-height: 1.4;
    white-space: nowrap;
    overflow: visible;
  }

  td {
    text-align: center;
    padding: 8px;
    border-bottom: 1px solid #f3f4f6;
    font-size: var(--font-size-sm);
    white-space: nowrap;
  }

  &__id,
  &__time {
    overflow: visible;
    text-overflow: clip;
    white-space: nowrap;
  }

  &__id-link {
    border: none;
    padding: 0;
    background: none;
    color: var(--primary-blue);
    font-family: inherit;
    font-size: inherit;
    font-weight: 500;
    line-height: inherit;
    cursor: pointer;

    &:hover {
      text-decoration: underline;
    }
  }

  &__trade {
    white-space: nowrap;
  }

  tbody tr {
    cursor: pointer;

    &:hover {
      background: #f9fafb;
    }
  }
}

.icon-btn {
  border: none;
  background: none;
  color: var(--primary-blue);
  cursor: pointer;
  padding: 4px;
}

.text-muted {
  font-size: 14px;
  color: #6b7280;
}

@include orderShared.status-pill;
@include orderShared.invalidate-panel;
@include orderShared.order-stream;
@include orderShared.mall-order-action-colors;

.order-cards {
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: 100%;
  min-width: 0;
}

.order-card {
  background: #fff;
  border: 1px solid #e8edf3;
  border-radius: 14px;
  box-shadow: 0 2px 10px rgba(15, 23, 42, 0.04);
  padding: 12px 14px;
  margin-bottom: 0;
  display: flex;
  align-items: center;
  gap: 14px;
  width: 100%;
  min-width: 0;
  box-sizing: border-box;

  &__check {
    width: 16px;
    height: 16px;
    flex-shrink: 0;
    cursor: pointer;
  }

  &__img {
    width: 80px;
    height: 80px;
    flex-shrink: 0;
    border-radius: 10px;
    overflow: hidden;
  }

  &__body {
    flex: 1 1 auto;
    min-width: 0;
    max-width: 100%;
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 6px;

    h4 {
      margin: 0;
      font-size: 14px;
      font-weight: 650;
      color: #0f172a;
      line-height: 1.4;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  }

  &__title-link {
    cursor: pointer;
    transition: color 0.15s ease;

    &:hover {
      color: var(--el-color-primary, #409eff);
    }
  }

  &__meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 14px;
    margin: 0;
    font-size: 13px;
    color: #64748b;
    line-height: 1.4;

  }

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
    align-items: center;
    flex-shrink: 0;
    margin-left: auto;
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
    min-width: 64px;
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

  &__media {
    width: auto;
    min-width: 40px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    flex-shrink: 0;
  }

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
    white-space: normal;
    overflow-wrap: anywhere;
    word-break: break-word;
    line-height: 1.4;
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

  &__action {
    display: flex;
    justify-content: flex-end;
    margin-top: auto;
    padding-top: 6px;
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

.finance-panel {
  margin-bottom: 24px;

  h2 {
    margin: 0;
    font-size: 22px;
  }

  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    margin-bottom: 12px;
    flex-wrap: wrap;
  }

  &__filters {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: 12px;
  }

  &__actions {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  &__cards {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 20px;
  }

  &__chart {
    margin-top: 20px;

    :deep(.finance-trend) {
      border: 0;
      box-shadow: none;
      padding: 8px 0 0;
    }
  }
}

.finance-card {
  padding: 24px;
  border-radius: 8px;

  span {
    display: block;
    font-size: 14px;
    color: #6b7280;
    margin-bottom: 8px;
  }

  strong {
    font-size: 24px;
    display: block;
    margin-bottom: 8px;
  }

  small {
    font-size: 13px;
    color: #6b7280;
  }

  &--green {
    background: linear-gradient(135deg, #f0fdf4, #dcfce7);
  }

  &--blue {
    background: linear-gradient(135deg, #eef2ff, #e0e7ff);
  }

  &--purple {
    background: linear-gradient(135deg, #faf5ff, #f3e8ff);
  }
}

.txn-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.txn-item {
  position: relative;
  padding: 12px 16px 12px 18px;
  border: 1px solid #e8ecf3;
  border-radius: 10px;
  background: #f8fafc;
  overflow: hidden;

  &::before {
    content: '';
    position: absolute;
    left: 0;
    top: 0;
    bottom: 0;
    width: 4px;
  }

  &.is-in::before {
    background: #16a34a;
  }

  &.is-out::before {
    background: #dc2626;
  }

  &__main {
    min-width: 0;
  }

  &__top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }

  &__tags {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  &__plus,
  &__minus {
    flex: 0 0 auto;
    font-size: 18px;
    font-weight: 700;
    line-height: 1.2;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  &__plus {
    color: #15803d;
  }

  &__minus {
    color: #b91c1c;
  }

  &__meta {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 4px 6px;
    margin-top: 8px;
    min-width: 0;
    font-size: 12px;
    color: #94a3b8;
  }

  &__dot {
    font-style: normal;
    opacity: 0.6;
  }

  &__stripe {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    max-width: 220px;
  }

  &__link {
    border: 0;
    padding: 0;
    background: none;
    color: #2563eb;
    font-size: 12px;
    cursor: pointer;
    line-height: 1.4;
    white-space: nowrap;

    &:hover {
      text-decoration: underline;
    }
  }

  &__remark {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    max-width: 220px;
  }
}

.table-empty {
  text-align: center;
  color: #9ca3af;
  padding: 24px 0;
  margin: 0;
}

.order-detail-modal {
  display: flex;
  flex-direction: column;
  gap: 12px;

  &__header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;

    h4 {
      margin: 0;
      font-size: 16px;
      color: #111827;
    }

    p {
      margin: 4px 0 0;
      font-size: 13px;
      color: #6b7280;
    }
  }

  &__metrics {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
  }

  &__metric {
    border: 1px solid #e8ecf3;
    border-radius: 8px;
    background: #fafbfc;
    padding: 8px 10px;
    display: flex;
    flex-direction: column;
    gap: 4px;

    span {
      font-size: 13px;
      color: #6b7280;
    }

    strong {
      font-size: 13px;
      color: #111827;
      font-weight: 600;
    }
  }

  &__grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
  }
}

.order-detail-card {
  border: 1px solid #e8ecf3;
  border-radius: 8px;
  background: #fff;
  padding: 10px;

  h5 {
    margin: 0 0 8px;
    font-size: 13px;
    color: #111827;
  }

  p {
    margin: 0 0 6px;
    font-size: 13px;
    display: grid;
    grid-template-columns: 84px 1fr;
    gap: 8px;
    align-items: start;

    span {
      color: #6b7280;
      text-align: right;
      padding-right: 6px;
    }

    strong {
      color: #111827;
      font-weight: 500;
      word-break: break-word;
    }
  }
}

.order-detail-items {
  border-top: 1px solid #eef2f7;
  padding-top: 12px;

  h5 {
    margin: 0 0 10px;
    font-size: 14px;
    color: #111827;
  }

  &__row {
    display: flex;
    gap: 10px;
    padding: 8px 0;
    border-bottom: 1px dashed #eef2f7;
  }

  &__img {
    width: 44px;
    height: 44px;
    border-radius: 6px;
    flex-shrink: 0;
  }

  &__main {
    min-width: 0;
    flex: 1;
  }

  &__title {
    color: #11182a;
    font-size: 13px;
    font-weight: 600;
    margin-bottom: 4px;
  }

  &__meta {
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 13px;
    color: #64748b;
  }

  &__meta-line {
    display: flex;
    gap: 10px;
    flex-wrap: wrap;
    align-items: center;
  }

  &__prices {
    margin-left: auto;
    display: inline-flex;
    gap: 12px;
    align-items: center;
    white-space: nowrap;
  }

  &__price {
    color: #475569;
  }

  &__price strong {
    color: var(--primary-blue);
    font-family: var(--font-sans);
    font-size: var(--font-size-price-sm);
    font-weight: 700;
    line-height: 1.2;
  }
}

.text-muted {
  font-size: 14px;
  color: #6b7280;
}

.dashboard-order-filters {
  margin-bottom: 14px;
  padding: 14px 16px 2px;
  background: #fafafa;
  border-radius: 10px;
  border: 1px solid #e5e7eb;

  :deep(.el-form-item) {
    margin-right: 12px;
    margin-bottom: 10px;
  }

  :deep(.el-form-item__label) {
    white-space: nowrap;
  }
}

@media (max-width: 992px) {
  .dashboard-order-filters {
    :deep(.el-form-item) {
      display: flex;
      width: 100%;
      margin-right: 0;
    }

    :deep(.el-form-item__content) {
      flex: 1;
      min-width: 0;
    }

    :deep(.el-date-editor) {
      width: 100% !important;
      max-width: 100%;
    }
  }
}

.dashboard-orders-pager {
  margin-top: 20px;
  display: flex;
  justify-content: flex-end;
  align-items: center;
  gap: 12px;
}

.dashboard-orders-pager__total {
  font-size: 14px;
  color: #64748b;
}

.dashboard-orders-table {
  margin-top: 12px;
  width: 100%;
}

:deep(.dashboard-orders-table .el-table__cell) {
  vertical-align: top;
  padding: 4px;
}

:deep(.dashboard-orders-table .el-table__header .el-table__cell) {
  padding: 3px;
}

:deep(.dashboard-orders-table .orders-check-col) {
  overflow: visible;
}

:deep(.dashboard-orders-table .orders-check-col .cell) {
  padding: 0 4px;
  overflow: visible;
}

:deep(.dashboard-orders-table .status-pill) {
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
  gap: 4px;
}

.amount-primary .section-kv-value {
  font-weight: 700;
}

.amount-unified-text {
  font-size: var(--font-size-price-sm);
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
  display: flex;
  align-items: flex-start;
}

.order-cancellation-detail__label {
  flex-shrink: 0;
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

.dashboard-status-tabs {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 2px 8px;
  margin-bottom: 12px;
  padding: 0 10px;
  background: #fff;
  border-radius: 10px 10px 0 0;
}

.dashboard-status-tabs .select-count {
  margin-left: auto;
  padding-left: 12px;
  white-space: nowrap;
  font-size: 13px;
  color: #64748b;
}

.dashboard-status-tab {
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

@media (max-width: 1200px) {
  .dashboard-page__stats {
    grid-template-columns: repeat(2, 1fr);
  }

  .order-card {
    &__content {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .sku-detail-card {
      grid-column: span 2;
    }
  }
}

@media (max-width: 992px) {
  .dashboard-page {
    padding: 24px 0 48px;
  }

  .dashboard-page__layout {
    flex-direction: column;
    align-items: stretch;
  }

  .dashboard-page__charts {
    grid-template-columns: 1fr;
  }

  .finance-panel__cards {
    grid-template-columns: 1fr;
  }

  .panel-card__toolbar-actions {
    margin-left: 0;
    width: 100%;
    justify-content: flex-start;
    flex-wrap: wrap;
  }

  .order-card {
    flex-wrap: wrap;
    align-items: flex-start;

    &__body {
      flex: 1 1 calc(100% - 120px);
      order: 0;
    }

    &__actions {
      width: 100%;
      margin-left: 0;
      justify-content: flex-end;
    }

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

@media (max-width: 768px) {
  .dashboard-orders-table {
    display: none;
  }
}

@media (max-width: 640px) {
  .order-card {
    &__body {
      flex: 1 1 100%;

      h4 {
        white-space: normal;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
      }
    }

    &__meta {
      gap: 6px 10px;
      font-size: 13px;
    }

    &__actions {
      width: 100%;

      .el-button {
        flex: 1;
      }
    }
  }
}
</style>
