<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import type { UploadProps, UploadUserFile } from 'element-plus'
import { CopyDocument, Delete, Document, Plus, ZoomIn } from '@element-plus/icons-vue'
import { copyToClipboard } from '@/utils/clipboard'
import { useRoute } from 'vue-router'
import AdminPageShell from '@/admin-console/components/AdminPageShell.vue'
import AdminFilterCard from '@/admin-console/components/AdminFilterCard.vue'
import AdminTableCard from '@/admin-console/components/AdminTableCard.vue'
import AdminDistributorSelect from '@/admin-console/components/AdminDistributorSelect.vue'
import DateTimeRangePicker from '@/components/DateTimeRangePicker.vue'
import AdminActionButton from '@/admin-console/components/AdminActionButton.vue'
import AdminTableActions from '@/admin-console/components/AdminTableActions.vue'
import OrderDetailDialog from '@/pages/OrderDetailDialog.vue'
import FileViewer from '@/components/file/FileViewer.vue'
import {
  auditAdminOrderCancellation,
  fetchAdminOrderById,
  fetchAdminOrderCancellationDetail,
  fetchAdminOrderCancellationList,
  previewAdminCancelSupplement,
  supplementAdminCancelRequest,
  type AdminCancelSupplementPreview,
  type AdminOrderCancellationListParams,
  type AdminOrderCancellationRecord,
} from '@/api/orders'
import { formatOrderPrice } from '@/utils/orderPrice'

const IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.bmp', '.svg']
const PDF_EXTENSION = '.pdf'

function getUrlPath(url: string): string {
  try {
    return new URL(url, window.location.origin).pathname.toLowerCase()
  } catch {
    return String(url || '').split('?')[0].split('#')[0].toLowerCase()
  }
}

function isImageUrl(url?: string): boolean {
  if (!url) return false
  return IMAGE_EXTENSIONS.some((ext) => getUrlPath(url).endsWith(ext))
}

function isPdfUrl(url?: string): boolean {
  if (!url) return false
  return /\.pdf(?:$|[?#])/i.test(url) || getUrlPath(url).endsWith(PDF_EXTENSION)
}

function getFileNameFromUrl(url: string): string {
  const path = getUrlPath(url)
  const name = decodeURIComponent(path.split('/').pop() || '')
  return name || '附件'
}

type TabKey = '0' | '1' | '2'

type CancellationItem = {
  lineOrderId: string
  sku: string
  skuTitle: string
  quantity: number
  payAmount: number
}

type CancellationRow = {
  id: string
  orderPkId: string
  orderId: string
  auditStatus: 1 | 2 | 3
  salesChannel: string
  cancelReason: string
  rejectReason: string
  rejectImageUrls: string[]
  applyTime: string
  auditTime: string
  applicantName: string
  auditName: string
  rejectRemark: string
  skuText: string
  refundAmount: number | null
  remainRefundAmount: number
  currency: string
  skuPayAmount: number
  items: CancellationItem[]
  history: CancellationRow[]
}

const loading = ref(false)
const pageNum = ref(1)
const pageSize = ref(10)
const total = ref(0)
const activeTab = ref<TabKey>('0')
const route = useRoute()
const rows = ref<CancellationRow[]>([])
const pageRef = ref<HTMLElement | null>(null)
const tableHostRef = ref<HTMLElement | null>(null)
const tableHeight = ref(360)
let tableResizeObserver: ResizeObserver | null = null

const filters = reactive({
  orderId: '',
  auditStatus: [] as number[],
  userId: undefined as number | undefined,
  applyDateRange: [] as string[],
})

const allAuditStatusOptions = [
  { label: '待处理', value: 1 },
  { label: '同意', value: 2 },
  { label: '已拒绝', value: 3 },
]
const handledAuditStatusOptions = allAuditStatusOptions.filter((item) => item.value !== 1)
const auditStatusOptions = computed(() => (activeTab.value === '2' ? handledAuditStatusOptions : allAuditStatusOptions))

const rejectReasonOptions = [
  { label: '取消原因无效', value: '取消原因无效' },
  { label: '商品已发货，请等待物流更新', value: '商品已发货，请等待物流更新' },
  { label: '已与客户达成一致', value: '已与客户达成一致' },
  { label: '订单信息异常', value: '订单信息异常' },
  { label: '风控审核未通过', value: '风控审核未通过' },
  { label: '库存或渠道不可用', value: '库存或渠道不可用' },
  { label: '其他', value: '其他' },
]

const orderDetailVisible = ref(false)
const currentOrder = ref<any>(null)
const requestDetailVisible = ref(false)
const requestDetailLoading = ref(false)
const requestDetail = ref<CancellationRow | null>(null)

const rejectDialogVisible = ref(false)
const rejectSubmitting = ref(false)
const rejectTargetIds = ref<string[]>([])
const rejectTargetOrderIds = ref<string[]>([])
const rejectForm = reactive({
  reason: '',
  rejectRemark: '',
  imageUrls: [] as string[],
})
const rejectUploadFiles = ref<UploadUserFile[]>([])

const approveDialogVisible = ref(false)
const approveConfirmVisible = ref(false)
const approveTarget = ref<CancellationRow | null>(null)
const approveRefundAmount = ref<number | undefined>(undefined)
const approveRemark = ref('')

type SupplementLine = {
  lineOrderId: string
  sku: string
  skuTitle: string
  quantity: number
  cancelledQty: number
  pendingQty: number
  remainingQty: number
  selectable: boolean
  blockedReason: string
  applyQty: number
}

const supplementVisible = ref(false)
const supplementOrderId = ref('')
const supplementLoading = ref(false)
const supplementSubmitting = ref(false)
const supplementReason = ref('')
const supplementPreview = ref<AdminCancelSupplementPreview | null>(null)
const supplementLines = ref<SupplementLine[]>([])

const canSubmitSupplement = computed(() => {
  if (!supplementPreview.value?.eligible || !supplementReason.value.trim()) return false
  return supplementLines.value.some((line) => line.selectable && line.applyQty > 0)
})

function openSupplementDialog() {
  supplementOrderId.value = filters.orderId.trim()
  supplementReason.value = ''
  supplementPreview.value = null
  supplementLines.value = []
  supplementVisible.value = true
}

async function querySupplementOrder() {
  const orderId = supplementOrderId.value.trim()
  if (!orderId) {
    ElMessage.warning('请输入订单号')
    return
  }
  supplementLoading.value = true
  supplementPreview.value = null
  supplementLines.value = []
  try {
    const preview = await previewAdminCancelSupplement(orderId)
    supplementPreview.value = preview
    supplementLines.value = (preview.items || []).map((item) => {
      const remainingQty = Number(item.remainingQty ?? 0)
      const selectable = Boolean(item.selectable) && Boolean(preview.eligible)
      return {
        lineOrderId: item.lineOrderId || '',
        sku: item.sku || '',
        skuTitle: item.skuTitle || '',
        quantity: Number(item.quantity ?? 0),
        cancelledQty: Number(item.cancelledQty ?? 0),
        pendingQty: Number(item.pendingQty ?? 0),
        remainingQty,
        selectable,
        blockedReason: item.blockedReason || '',
        applyQty: selectable ? remainingQty : 0,
      }
    })
  } catch {
    supplementPreview.value = null
    supplementLines.value = []
  } finally {
    supplementLoading.value = false
  }
}

async function submitSupplement() {
  const preview = supplementPreview.value
  if (!preview?.orderId || !preview.eligible) return
  const cancelReason = supplementReason.value.trim()
  if (!cancelReason) {
    ElMessage.warning('请填写申请原因')
    return
  }
  const items = supplementLines.value
    .filter((line) => line.selectable && line.applyQty > 0 && line.sku)
    .map((line) => ({
      lineOrderId: line.lineOrderId || undefined,
      sku: line.sku,
      quantity: line.applyQty,
    }))
  if (!items.length) {
    ElMessage.warning('请填写本次取消数量')
    return
  }
  supplementSubmitting.value = true
  try {
    await supplementAdminCancelRequest({
      orderId: preview.orderId,
      cancelReason,
      items,
    })
    ElMessage.success('已补录取消申请')
    supplementVisible.value = false
    await loadRows()
  } finally {
    supplementSubmitting.value = false
  }
}

function statusText(status: number) {
  if (status === 1) return '待处理'
  if (status === 2) return '同意'
  if (status === 3) return '已拒绝'
  return '未知'
}

function statusTagType(status: number) {
  if (status === 1) return 'warning'
  if (status === 2) return 'success'
  if (status === 3) return 'danger'
  return 'info'
}

function hasDisplayValue(value?: string) {
  return Boolean(value && value.trim() && value.trim() !== '—')
}

function displayText(value?: string) {
  return hasDisplayValue(value) ? String(value).trim() : '—'
}

function skuTooltip(row: CancellationRow) {
  if (row.items.length) {
    return row.items
      .map((item) => {
        const code = formatCancelSkuText(item)
        return item.skuTitle ? `${code} ${item.skuTitle}` : code
      })
      .join('\n')
  }
  return row.skuText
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

function normalizeAuditStatus(value: unknown): 1 | 2 | 3 {
  if (value === 2 || value === '2') return 2
  if (value === 3 || value === '3') return 3
  return 1
}

function pickFirstText(record: Record<string, unknown>, keys: string[]) {
  for (const key of keys) {
    const value = record[key]
    if (typeof value === 'string' && value.trim()) return value.trim()
    if (typeof value === 'number') return String(value)
  }
  return ''
}

function normalizeUrlList(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .map((item) => {
        if (typeof item === 'string') return item.trim()
        if (item && typeof item === 'object' && 'url' in item) {
          const url = (item as { url?: unknown }).url
          return typeof url === 'string' ? url.trim() : ''
        }
        return ''
      })
      .filter(Boolean)
  }
  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (!trimmed) return []
    if (trimmed.startsWith('[')) {
      try {
        return normalizeUrlList(JSON.parse(trimmed))
      } catch {
        // fall through
      }
    }
    return trimmed
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)
  }
  return []
}

function formatDateTime(value: string) {
  if (!value || value === '—') return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  const seconds = String(date.getSeconds()).padStart(2, '0')
  return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`
}

function toNumber(value: unknown): number {
  const num = Number(value)
  return Number.isFinite(num) ? num : 0
}

function normalizeItems(value: unknown): CancellationItem[] {
  if (!Array.isArray(value)) return []
  return value.map((raw) => {
    const item = (raw || {}) as Record<string, unknown>
    return {
      lineOrderId: typeof item.lineOrderId === 'string' ? item.lineOrderId : String(item.lineOrderId ?? ''),
      sku: typeof item.sku === 'string' ? item.sku : String(item.sku ?? ''),
      skuTitle: typeof item.skuTitle === 'string' ? item.skuTitle : String(item.skuTitle ?? ''),
      quantity: toNumber(item.quantity),
      payAmount: toNumber(item.payAmount),
    }
  })
}

function formatCancelSkuText(item: Pick<CancellationItem, 'sku' | 'lineOrderId' | 'quantity'>) {
  const sku = item.sku || item.lineOrderId || '—'
  return item.quantity > 0 ? `${sku} x${item.quantity}` : sku
}

function normalizeRow(item: AdminOrderCancellationRecord, withHistory = true): CancellationRow {
  const record = item as Record<string, unknown>
  const id = pickFirstText(record, ['id', 'cancellationId', 'applyId']) || Math.random().toString(36).slice(2)
  const orderId = pickFirstText(record, ['orderId', 'orderNo', 'orderSn']) || '—'
  const orderPkId = pickFirstText(record, ['orderPkId', 'orderPk', 'orderIdPk', 'orderId']) || orderId
  const auditStatus = normalizeAuditStatus(record.auditStatus)
  const items = normalizeItems(record.items)
  const skuText =
    pickFirstText(record, ['skuText']) ||
    items.map((rowItem) => formatCancelSkuText(rowItem)).filter((text) => text && text !== '—').join(' / ') ||
    '—'
  const historySource = withHistory && Array.isArray(record.history) ? record.history : []
  return {
    id,
    orderPkId,
    orderId,
    auditStatus,
    salesChannel: pickFirstText(record, ['salesChannel']) || '—',
    cancelReason: pickFirstText(record, ['cancelReason']) || '—',
    rejectReason: pickFirstText(record, ['rejectReason']) || '—',
    rejectImageUrls: normalizeUrlList(
      record.rejectImageUrls ??
        record.rejectImages ??
        record.rejectImageUrl ??
        record.reject_image_urls ??
        record.imageUrls,
    ),
    applyTime: formatDateTime(pickFirstText(record, ['createTime']) || '—'),
    auditTime: formatDateTime(pickFirstText(record, ['updateTime']) || '—'),
    applicantName: pickFirstText(record, ['applicantName', 'createBy', 'requester']) || '—',
    auditName: pickFirstText(record, ['auditName']) || '—',
    rejectRemark: pickFirstText(record, ['rejectRemark', 'reasonAdditional', 'remark', 'auditRemark']) || '—',
    skuText,
    refundAmount: record.refundAmount == null || record.refundAmount === '' ? null : toNumber(record.refundAmount),
    remainRefundAmount: toNumber(record.remainRefundAmount),
    currency: pickFirstText(record, ['currency']) || 'AUD',
    skuPayAmount: toNumber(record.skuPayAmount),
    items,
    history: historySource.map((historyItem) => normalizeRow(historyItem as AdminOrderCancellationRecord, false)),
  }
}

function getTabAuditStatus() {
  const selectedHandledStatuses = filters.auditStatus.filter((status) => status === 2 || status === 3)
  if (activeTab.value === '1') return [1]
  if (activeTab.value === '2') return selectedHandledStatuses.length ? [...selectedHandledStatuses] : [2, 3]
  return filters.auditStatus.length ? [...filters.auditStatus] : undefined
}

function pickQueryTab(value: unknown): TabKey | '' {
  if (value === '0' || value === '1' || value === '2') return value
  return ''
}

function applyRouteQueryToFilters() {
  const queryOrderId = typeof route.query.orderId === 'string' ? route.query.orderId.trim() : ''
  const queryTab = pickQueryTab(route.query.tab)
  let changed = false

  if (queryTab && activeTab.value !== queryTab) {
    activeTab.value = queryTab
    changed = true
  }
  if (queryOrderId && filters.orderId !== queryOrderId) {
    filters.orderId = queryOrderId
    changed = true
  }
  return changed
}

function buildParams(): AdminOrderCancellationListParams {
  return {
    pageNum: pageNum.value,
    pageSize: pageSize.value,
    orderId: filters.orderId.trim() || undefined,
    auditStatusList: getTabAuditStatus(),
    userId: filters.userId,
    applyStartTime: filters.applyDateRange[0] || undefined,
    applyEndTime: filters.applyDateRange[1] || undefined,
  }
}

async function loadRows() {
  loading.value = true
  try {
    const result = await fetchAdminOrderCancellationList(buildParams())
    rows.value = result.list.map((item) => normalizeRow(item))
    total.value = result.total
  } finally {
    loading.value = false
  }
}

function onSearch() {
  pageNum.value = 1
  void loadRows()
}

function onReset() {
  filters.orderId = ''
  filters.auditStatus = []
  filters.userId = undefined
  filters.applyDateRange = []
  pageNum.value = 1
  void loadRows()
}

function onPageChange(page: number) {
  pageNum.value = page
  void loadRows()
}

function onSizeChange(size: number) {
  pageSize.value = size
  pageNum.value = 1
  void loadRows()
}

function onTabChange() {
  if (activeTab.value === '1') {
    filters.auditStatus = []
  } else if (activeTab.value === '2') {
    filters.auditStatus = filters.auditStatus.filter((status) => status === 2 || status === 3)
  }
  pageNum.value = 1
  void loadRows()
}

function updateTableHeight() {
  const host = tableHostRef.value
  if (!host) return
  const next = Math.max(Math.floor(host.clientHeight), 220)
  if (Math.abs(next - tableHeight.value) > 1) {
    tableHeight.value = next
  }
}

async function showOrderDetail(row: CancellationRow) {
  if (!row.orderId || row.orderId === '—') {
    ElMessage.warning('订单号缺失，无法查看详情')
    return
  }
  try {
    currentOrder.value = await fetchAdminOrderById(row.orderId)
    orderDetailVisible.value = true
  } catch {
    ElMessage.error('获取订单详情失败')
  }
}

async function showRequestDetail(row: CancellationRow) {
  requestDetail.value = { ...row, history: row.history?.length ? row.history : [] }
  requestDetailLoading.value = true
  requestDetailVisible.value = true
  try {
    const detail = await fetchAdminOrderCancellationDetail(row.id)
    if (!detail) {
      ElMessage.error('获取申请记录详情失败')
      return
    }
    requestDetail.value = normalizeRow(detail as AdminOrderCancellationRecord)
  } catch {
    ElMessage.error('获取申请记录详情失败')
  } finally {
    requestDetailLoading.value = false
  }
}

const approveSubmitting = ref(false)

async function openApproveDialog(row: CancellationRow) {
  if (row.auditStatus !== 1) return
  approveSubmitting.value = true
  try {
    const detail = await fetchAdminOrderCancellationDetail(row.id)
    const normalized = normalizeRow(detail as AdminOrderCancellationRecord)
    approveTarget.value = normalized
    const remain = Number(normalized.remainRefundAmount ?? 0)
    approveRefundAmount.value = Number.isFinite(remain) && remain <= 0 ? 0 : undefined
    approveRemark.value = ''
    approveConfirmVisible.value = false
    approveDialogVisible.value = true
  } catch {
    ElMessage.error('获取申请记录详情失败')
  } finally {
    approveSubmitting.value = false
  }
}

function fillMaxRefund() {
  const max = Number(approveTarget.value?.remainRefundAmount ?? 0)
  if (!Number.isFinite(max) || max <= 0) return
  approveRefundAmount.value = Number(max.toFixed(2))
}

function approveRefundAmountValue() {
  const target = approveTarget.value
  if (!target) {
    ElMessage.warning('缺少待处理记录')
    return null
  }
  const remain = Number(target.remainRefundAmount ?? 0)
  const amount = Number(approveRefundAmount.value ?? (remain <= 0 ? 0 : Number.NaN))
  if (!Number.isFinite(amount) || amount < 0) {
    ElMessage.warning('请填写退款金额')
    return null
  }
  if (remain > 0 && amount <= 0) {
    ElMessage.warning('请填写退款金额')
    return null
  }
  if (amount > remain) {
    ElMessage.warning('退款金额不能超过可退余额')
    return null
  }
  return Number(amount.toFixed(2))
}

function openApproveConfirm() {
  if (approveRefundAmountValue() == null) return
  approveConfirmVisible.value = true
}

async function submitApprove() {
  const target = approveTarget.value
  const amount = approveRefundAmountValue()
  if (!target || amount == null) {
    approveConfirmVisible.value = false
    return
  }
  approveSubmitting.value = true
  try {
    await auditAdminOrderCancellation({
      ids: [target.id],
      auditStatus: 2,
      refundAmount: amount,
      rejectRemark: approveRemark.value.trim() || undefined,
    })
    ElMessage.success('已同意取消申请，退款已发起')
    approveConfirmVisible.value = false
    approveDialogVisible.value = false
    approveTarget.value = null
    requestDetailVisible.value = false
    await nextTick()
    await loadRows()
  } finally {
    approveSubmitting.value = false
  }
}

async function handleSingleApprove(row: CancellationRow) {
  if (row.auditStatus !== 1) return
  await openApproveDialog(row)
}

function resetRejectForm() {
  rejectForm.reason = ''
  rejectForm.rejectRemark = ''
  rejectForm.imageUrls = []
  rejectUploadFiles.value = []
}

function openRejectDialogByRows(targetRows: CancellationRow[]) {
  const pendingRows = targetRows.filter((row) => row.auditStatus === 1)
  if (!pendingRows.length) {
    ElMessage.warning('请选择待处理记录')
    return
  }
  rejectTargetIds.value = pendingRows.map((row) => row.id)
  rejectTargetOrderIds.value = pendingRows.map((row) => row.orderId)
  resetRejectForm()
  rejectDialogVisible.value = true
}

function handleSingleReject(row: CancellationRow) {
  if (row.auditStatus !== 1) return
  openRejectDialogByRows([row])
}

function extractUploadUrl(response: any) {
  const data = response?.data
  if (typeof data === 'string') return data
  if (typeof data?.url === 'string') return data.url
  if (typeof response?.url === 'string') return response.url
  return ''
}

function syncRejectUploadUrls(fileList: UploadUserFile[]) {
  rejectUploadFiles.value = fileList
  rejectForm.imageUrls = fileList
    .map((file) => file.url)
    .filter((urlItem): urlItem is string => Boolean(urlItem))
}

const fileViewerVisible = ref(false)
const fileViewerIndex = ref(0)
const fileViewerFiles = ref<Array<{ fileUrl: string; fileName?: string; fileType?: 'image' | 'pdf' }>>([])

function openInNewWindow(url?: string) {
  if (!url) {
    ElMessage.warning('附件地址不存在')
    return
  }
  window.open(url, '_blank', 'noopener,noreferrer')
}

function openFileViewer(
  files: Array<string | { fileUrl: string; fileName?: string; fileType?: 'image' | 'pdf' }>,
  index = 0,
) {
  const list = files
    .map((item) => {
      if (typeof item === 'string') {
        return {
          fileUrl: item,
          fileName: getFileNameFromUrl(item),
          fileType: isImageUrl(item) ? ('image' as const) : ('pdf' as const),
        }
      }
      return item
    })
    .filter((item) => Boolean(item.fileUrl))
  if (!list.length) {
    ElMessage.warning('附件地址不存在')
    return
  }

  const current = list[Math.min(Math.max(index, 0), list.length - 1)]
  if (!isImageUrl(current.fileUrl)) {
    openInNewWindow(current.fileUrl)
    return
  }

  fileViewerFiles.value = list.filter((item) => isImageUrl(item.fileUrl))
  const imageIndex = fileViewerFiles.value.findIndex((item) => item.fileUrl === current.fileUrl)
  fileViewerIndex.value = imageIndex >= 0 ? imageIndex : 0
  fileViewerVisible.value = true
}

function previewRejectDetailFile(index: number) {
  if (!requestDetail.value?.rejectImageUrls?.length) return
  const url = requestDetail.value.rejectImageUrls[index]
  if (!isImageUrl(url)) {
    openInNewWindow(url)
    return
  }
  openFileViewer(requestDetail.value.rejectImageUrls, index)
}

const beforeUpload: UploadProps['beforeUpload'] = (rawFile) => {
  const name = rawFile.name.toLowerCase()
  const isImage =
    rawFile.type.startsWith('image/') || IMAGE_EXTENSIONS.some((ext) => name.endsWith(ext))
  const isPdf = rawFile.type === 'application/pdf' || name.endsWith(PDF_EXTENSION)
  if (!isImage && !isPdf) {
    ElMessage.error('仅支持上传图片或 PDF 文件')
    return false
  }
  const isLt5M = rawFile.size / 1024 / 1024 < 5
  if (!isLt5M) {
    ElMessage.error('文件大小不能超过 5MB')
    return false
  }
  return true
}

const handleUploadSuccess: UploadProps['onSuccess'] = (response, uploadFile, fileList) => {
  const url = extractUploadUrl(response)
  if (!url) {
    ElMessage.error('上传成功但未获取到文件地址')
    return
  }
  uploadFile.url = url
  if (!uploadFile.name && uploadFile.raw?.name) {
    uploadFile.name = uploadFile.raw.name
  }
  syncRejectUploadUrls(fileList)
}

const handleUploadRemove: UploadProps['onRemove'] = (_uploadFile, fileList) => {
  syncRejectUploadUrls(fileList)
}

const handleUploadPreview: UploadProps['onPreview'] = (uploadFile) => {
  if (!uploadFile.url) {
    ElMessage.warning('附件地址不存在')
    return
  }
  if (isUploadPdf(uploadFile) || !isImageUrl(uploadFile.url)) {
    openInNewWindow(uploadFile.url)
    return
  }
  const files = rejectUploadFiles.value
    .filter((file) => Boolean(file.url) && !isUploadPdf(file) && isImageUrl(String(file.url)))
    .map((file) => ({
      fileUrl: String(file.url),
      fileName: file.name || getFileNameFromUrl(String(file.url)),
      fileType: 'image' as const,
    }))
  const index = files.findIndex((file) => file.fileUrl === uploadFile.url)
  openFileViewer(files, index >= 0 ? index : 0)
}

function removeUploadFile(file: UploadUserFile) {
  const next = rejectUploadFiles.value.filter((item) => item.uid !== file.uid)
  syncRejectUploadUrls(next)
}

function isUploadPdf(file: UploadUserFile) {
  const name = String(file.name || '').toLowerCase()
  return isPdfUrl(file.url) || name.endsWith(PDF_EXTENSION) || file.raw?.type === 'application/pdf'
}

async function submitReject() {
  if (!rejectTargetIds.value.length) {
    ElMessage.warning('缺少待处理记录')
    return
  }
  if (!rejectForm.reason) {
    ElMessage.warning('请选择拒绝原因')
    return
  }
  if (rejectForm.reason === '其他' && !rejectForm.rejectRemark.trim()) {
    ElMessage.warning('请填写其他原因')
    return
  }
  rejectSubmitting.value = true
  try {
    await auditAdminOrderCancellation({
      ids: rejectTargetIds.value,
      auditStatus: 3,
      rejectReason: rejectForm.reason,
      rejectImageUrls: rejectForm.imageUrls,
      rejectRemark: rejectForm.rejectRemark.trim() || undefined,
    })
    ElMessage.success('已拒绝取消申请')
    rejectDialogVisible.value = false
    await loadRows()
  } finally {
    rejectSubmitting.value = false
  }
}

watch(
  () => [route.query.orderId, route.query.tab],
  () => {
    const changed = applyRouteQueryToFilters()
    if (changed) {
      pageNum.value = 1
    }
    void loadRows()
  },
  { immediate: true },
)

onMounted(() => {
  updateTableHeight()
  tableResizeObserver = new ResizeObserver(() => updateTableHeight())
  if (pageRef.value) tableResizeObserver.observe(pageRef.value)
  if (tableHostRef.value) tableResizeObserver.observe(tableHostRef.value)
})

onBeforeUnmount(() => {
  tableResizeObserver?.disconnect()
  tableResizeObserver = null
})
</script>

<template>
  <AdminPageShell>
    <div ref="pageRef" class="order-cancellation-page">
      <AdminFilterCard title="取消申请筛选">
        <el-tabs v-model="activeTab" class="status-tabs" @tab-change="onTabChange">
          <el-tab-pane label="全部" name="0" />
          <el-tab-pane label="待处理" name="1" />
          <el-tab-pane label="已处理" name="2" />
        </el-tabs>

        <el-form :inline="true" class="search-form">
          <el-form-item label="订单号" style="width:260px">
            <el-input v-model="filters.orderId" placeholder="请输入订单号" clearable/>
          </el-form-item>
          <el-form-item v-if="activeTab !== '1'" label="审批状态">
            <el-select
              v-model="filters.auditStatus"
              multiple
              collapse-tags
              collapse-tags-tooltip
              clearable
              placeholder="可多选"
              style="width: 170px"
            >
              <el-option v-for="item in auditStatusOptions" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="销售渠道">
            <AdminDistributorSelect v-model="filters.userId" />
          </el-form-item>
          <el-form-item label="申请时间">
            <DateTimeRangePicker v-model="filters.applyDateRange" />
          </el-form-item>
          <el-form-item class="search-actions">
            <el-button type="primary" @click="onSearch">搜索</el-button>
            <el-button @click="onReset">重置</el-button>
            <el-button type="warning" @click="openSupplementDialog">补录申请</el-button>
          </el-form-item>
        </el-form>
      </AdminFilterCard>

      <AdminTableCard
        class="cancel-record-card"
        :total="total"
        :current-page="pageNum"
        :page-size="pageSize"
        @page-change="onPageChange"
        @page-size-change="onSizeChange"
      >
        <div ref="tableHostRef" class="cancel-record-table-host">
        <el-table
          class="cancel-record-table"
          :data="rows"
          :height="tableHeight"
          stripe
          border
          style="width: 100%"
          v-loading="loading || approveSubmitting"
        >
          <el-table-column label="订单号" min-width="220" fixed="left" align="center" header-align="center">
            <template #default="{ row }">
              <span class="order-id-cell">
                <span class="order-id-link" @click="showOrderDetail(row)">{{ row.orderId }}</span>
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
              </span>
            </template>
          </el-table-column>
          <el-table-column label="审批状态" width="108" align="center" header-align="center">
            <template #default="{ row }">
              <span class="status-pill" :class="`status-pill--${row.auditStatus}`">
                {{ statusText(row.auditStatus) }}
              </span>
            </template>
          </el-table-column>
          <el-table-column label="销售渠道" min-width="140" align="center" header-align="center" show-overflow-tooltip>
            <template #default="{ row }">
              <span :class="hasDisplayValue(row.salesChannel) ? 'channel-cell' : 'muted-dash'">
                {{ displayText(row.salesChannel) }}
              </span>
            </template>
          </el-table-column>
          <el-table-column label="SKU" min-width="200" align="left" header-align="center">
            <template #default="{ row }">
              <el-tooltip
                v-if="row.items.length || hasDisplayValue(row.skuText)"
                :content="skuTooltip(row)"
                placement="top"
                :show-after="280"
                popper-class="sku-cell-tooltip"
              >
                <div class="sku-cell">
                  <template v-if="row.items.length">
                    <div
                      v-for="item in row.items.slice(0, 2)"
                      :key="`${item.lineOrderId}-${item.sku}`"
                      class="sku-cell__line"
                    >
                      <span class="sku-cell__code">{{ item.sku || item.lineOrderId || '—' }}</span>
                      <span v-if="item.quantity > 0" class="sku-cell__qty">x{{ item.quantity }}</span>
                    </div>
                    <div v-if="row.items.length > 2" class="sku-cell__more">共 {{ row.items.length }} 项</div>
                  </template>
                  <span v-else class="sku-cell__code">{{ row.skuText }}</span>
                </div>
              </el-tooltip>
              <span v-else class="muted-dash">—</span>
            </template>
          </el-table-column>
          <el-table-column label="申请原因" min-width="180" align="left" header-align="center">
            <template #default="{ row }">
              <el-tooltip
                v-if="hasDisplayValue(row.cancelReason)"
                :content="row.cancelReason"
                placement="top"
                :show-after="280"
              >
                <span class="reason-cell">{{ row.cancelReason }}</span>
              </el-tooltip>
              <span v-else class="muted-dash">—</span>
            </template>
          </el-table-column>
          <el-table-column label="拒绝原因" min-width="180" align="left" header-align="center">
            <template #default="{ row }">
              <el-tooltip
                v-if="hasDisplayValue(row.rejectReason)"
                :content="row.rejectReason"
                placement="top"
                :show-after="280"
              >
                <span class="reason-cell">{{ row.rejectReason }}</span>
              </el-tooltip>
              <span v-else class="muted-dash">—</span>
            </template>
          </el-table-column>
          <el-table-column label="审批人" width="120" align="center" header-align="center" show-overflow-tooltip>
            <template #default="{ row }">
              <span :class="hasDisplayValue(row.auditName) ? '' : 'muted-dash'">{{ displayText(row.auditName) }}</span>
            </template>
          </el-table-column>
          <el-table-column label="申请时间" width="168" align="center" header-align="center">
            <template #default="{ row }">
              <span :class="hasDisplayValue(row.applyTime) ? 'time-cell' : 'muted-dash'">{{ displayText(row.applyTime) }}</span>
            </template>
          </el-table-column>
          <el-table-column label="审批时间" width="168" align="center" header-align="center">
            <template #default="{ row }">
              <span :class="hasDisplayValue(row.auditTime) ? 'time-cell' : 'muted-dash'">{{ displayText(row.auditTime) }}</span>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="210" fixed="right" align="center" header-align="center">
            <template #default="{ row }">
              <AdminTableActions>
                <AdminActionButton @click="showRequestDetail(row)">详情</AdminActionButton>
                <AdminActionButton
                  v-if="row.auditStatus === 1"
                  variant="success"
                  :disabled="approveSubmitting"
                  :loading="approveSubmitting"
                  @click="handleSingleApprove(row)"
                >
                  同意
                </AdminActionButton>
                <AdminActionButton
                  v-if="row.auditStatus === 1"
                  variant="danger"
                  :disabled="approveSubmitting"
                  @click="handleSingleReject(row)"
                >
                  拒绝
                </AdminActionButton>
              </AdminTableActions>
            </template>
          </el-table-column>
        </el-table>
        </div>
      </AdminTableCard>
    </div>

    <el-dialog
      v-model="supplementVisible"
      title="补录取消申请"
      width="760px"
      :close-on-click-modal="false"
      destroy-on-close
    >
      <div v-loading="supplementLoading" class="supplement-panel">
        <p class="supplement-hint">ERP 取消请求失败时，在这里补建一条待处理申请。提交后仍需审批，不会直接退款或改订单状态。</p>
        <div class="supplement-query">
          <el-input
            v-model="supplementOrderId"
            placeholder="请输入订单号"
            clearable
            @keyup.enter="querySupplementOrder"
          />
          <el-button type="primary" :loading="supplementLoading" @click="querySupplementOrder">查询</el-button>
        </div>
        <template v-if="supplementPreview">
          <dl class="approve-meta">
            <div class="approve-meta__row">
              <dt>订单号</dt>
              <dd>{{ supplementPreview.orderId }}</dd>
            </div>
            <div class="approve-meta__row">
              <dt>销售渠道</dt>
              <dd>{{ supplementPreview.salesChannel || '—' }}</dd>
            </div>
            <div class="approve-meta__row">
              <dt>订单状态</dt>
              <dd>{{ supplementPreview.statusText || '—' }}</dd>
            </div>
          </dl>
          <el-alert
            v-if="supplementPreview.message"
            class="supplement-alert"
            :title="supplementPreview.message"
            type="warning"
            show-icon
            :closable="false"
          />
          <el-table :data="supplementLines" size="small" class="supplement-table">
            <el-table-column label="SKU" min-width="140">
              <template #default="{ row }">
                <div>{{ row.sku || '—' }}</div>
                <div v-if="row.skuTitle" class="supplement-sku-title">{{ row.skuTitle }}</div>
              </template>
            </el-table-column>
            <el-table-column prop="quantity" label="购买" width="70" align="center" />
            <el-table-column prop="pendingQty" label="待处理" width="80" align="center" />
            <el-table-column prop="remainingQty" label="可取消" width="80" align="center" />
            <el-table-column label="本次取消" width="140" align="center">
              <template #default="{ row }">
                <el-input-number
                  v-if="row.selectable"
                  v-model="row.applyQty"
                  class="supplement-qty"
                  :min="0"
                  :max="row.remainingQty"
                  :step="1"
                  :precision="0"
                  controls-position="right"
                  size="small"
                />
                <span v-else class="supplement-blocked">{{ row.blockedReason || '不可取消' }}</span>
              </template>
            </el-table-column>
          </el-table>
          <el-form label-position="top" class="supplement-reason">
            <el-form-item label="申请原因" required>
              <el-input
                v-model="supplementReason"
                type="textarea"
                :rows="3"
                maxlength="500"
                show-word-limit
                placeholder="填写 ERP 侧的取消原因"
                :disabled="!supplementPreview.eligible"
              />
            </el-form-item>
          </el-form>
        </template>
      </div>
      <template #footer>
        <el-button @click="supplementVisible = false">关闭</el-button>
        <el-button
          type="primary"
          :loading="supplementSubmitting"
          :disabled="!canSubmitSupplement"
          @click="submitSupplement"
        >
          提交补录
        </el-button>
      </template>
    </el-dialog>

    <OrderDetailDialog
      v-model:visible="orderDetailVisible"
      :order="currentOrder"
      log-source="admin"
    />

    <el-dialog
      v-model="requestDetailVisible"
      title="申请记录详情"
      :width="requestDetailLoading || requestDetail?.history.length ? '1120px' : '720px'"
      align-center
      destroy-on-close
    >
      <div
        v-loading="requestDetailLoading"
        class="request-detail-panel"
        :class="{ 'has-history': Boolean(requestDetail?.history.length) }"
      >
        <template v-if="requestDetail">
        <dl class="detail-kv request-detail-main">
          <div class="detail-kv__row">
            <dt>订单号</dt>
            <dd>
              <span class="order-id-cell">
                <span>{{ requestDetail.orderId }}</span>
                <button
                  v-if="hasDisplayValue(requestDetail.orderId)"
                  class="copy-inline-btn"
                  type="button"
                  title="复制订单号"
                  aria-label="复制订单号"
                  @click.stop="copyText('订单号', requestDetail.orderId)"
                >
                  <el-icon><CopyDocument /></el-icon>
                </button>
              </span>
            </dd>
          </div>
          <div class="detail-kv__row">
            <dt>销售渠道</dt>
            <dd>{{ requestDetail.salesChannel }}</dd>
          </div>
          <div class="detail-kv__row">
            <dt>申请 SKU</dt>
            <dd>
              <div v-if="requestDetail.items.length" class="request-detail-skus">
                <div class="request-detail-skus__head">
                  <span>SKU</span>
                  <span>实付</span>
                </div>
                <div v-for="item in requestDetail.items" :key="`${item.lineOrderId}-${item.sku}`" class="request-detail-sku">
                  <div class="request-detail-sku__main">
                    <strong>{{ formatCancelSkuText(item) }}</strong>
                    <span v-if="item.skuTitle">{{ item.skuTitle }}</span>
                  </div>
                  <div class="request-detail-sku__pay">
                    {{ item.payAmount ? formatOrderPrice(item.payAmount, requestDetail.currency) : '—' }}
                  </div>
                </div>
              </div>
              <span v-else>{{ requestDetail.skuText }}</span>
            </dd>
          </div>
          <div class="detail-kv__row">
            <dt>申请原因</dt>
            <dd>{{ requestDetail.cancelReason }}</dd>
          </div>
          <div class="detail-kv__row">
            <dt>审批状态</dt>
            <dd>
              <el-tag :type="statusTagType(requestDetail.auditStatus)" size="small">{{ statusText(requestDetail.auditStatus) }}</el-tag>
            </dd>
          </div>
          <div class="detail-kv__row">
            <dt>退款金额</dt>
            <dd>{{ requestDetail.refundAmount != null ? formatOrderPrice(requestDetail.refundAmount, requestDetail.currency) : '—' }}</dd>
          </div>
          <div class="detail-kv__row">
            <dt>拒绝原因</dt>
            <dd>{{ requestDetail.rejectReason }}</dd>
          </div>
          <div class="detail-kv__row">
            <dt>拒绝原因补充附件</dt>
            <dd>
              <div v-if="requestDetail.rejectImageUrls.length" class="request-detail-images">
                <button
                  v-for="(fileUrl, idx) in requestDetail.rejectImageUrls"
                  :key="`${fileUrl}-${idx}`"
                  type="button"
                  class="request-detail-file"
                  :title="getFileNameFromUrl(fileUrl)"
                  @click="previewRejectDetailFile(idx)"
                >
                  <img
                    v-if="isImageUrl(fileUrl)"
                    :src="fileUrl"
                    alt="附件预览"
                    class="request-detail-image"
                  />
                  <div v-else class="request-detail-pdf">
                    <el-icon :size="22"><Document /></el-icon>
                    <span>PDF</span>
                  </div>
                </button>
              </div>
              <span v-else>—</span>
            </dd>
          </div>
          <div class="detail-kv__row">
            <dt>补充说明</dt>
            <dd>{{ requestDetail.rejectRemark }}</dd>
          </div>
          <div class="detail-kv__row">
            <dt>申请时间</dt>
            <dd>{{ requestDetail.applyTime }}</dd>
          </div>
          <div class="detail-kv__row">
            <dt>审批时间</dt>
            <dd>{{ requestDetail.auditTime }}</dd>
          </div>
          <div class="detail-kv__row">
            <dt>审批人</dt>
            <dd>{{ requestDetail.auditName }}</dd>
          </div>
        </dl>
        <aside v-if="requestDetail.history.length" class="request-history">
          <h4 class="request-history__title">本订单申请时间线</h4>
          <el-timeline>
            <el-timeline-item
              v-for="item in requestDetail.history"
              :key="item.id"
              :type="item.id === requestDetail.id ? 'primary' : statusTagType(item.auditStatus)"
              hide-timestamp
            >
              <div class="request-history__card" :class="{ 'is-current': item.id === requestDetail.id }">
                <div class="request-history__head">
                  <el-tag :type="statusTagType(item.auditStatus)" size="small">{{ statusText(item.auditStatus) }}</el-tag>
                  <span v-if="item.id === requestDetail.id" class="request-history__current">当前</span>
                  <span class="request-history__time">{{ item.applyTime }}</span>
                </div>
                <dl class="detail-kv detail-kv--compact">
                  <div class="detail-kv__row">
                    <dt>SKU</dt>
                    <dd>{{ item.skuText }}</dd>
                  </div>
                  <div class="detail-kv__row">
                    <dt>申请原因</dt>
                    <dd>{{ item.cancelReason }}</dd>
                  </div>
                  <div v-if="item.refundAmount != null" class="detail-kv__row">
                    <dt>退款金额</dt>
                    <dd>{{ formatOrderPrice(item.refundAmount, item.currency || requestDetail.currency) }}</dd>
                  </div>
                  <div v-if="item.auditStatus === 3" class="detail-kv__row">
                    <dt>拒绝原因</dt>
                    <dd>{{ item.rejectReason }}</dd>
                  </div>
                  <div class="detail-kv__row">
                    <dt>处理时间</dt>
                    <dd>{{ item.auditStatus === 1 ? '—' : item.auditTime }}</dd>
                  </div>
                  <div class="detail-kv__row">
                    <dt>审批人</dt>
                    <dd>{{ item.auditName }}</dd>
                  </div>
                </dl>
              </div>
            </el-timeline-item>
          </el-timeline>
        </aside>
        </template>
      </div>
      <template #footer>
        <el-button @click="requestDetailVisible = false">关闭</el-button>
      </template>
    </el-dialog>

    <el-dialog
      v-model="rejectDialogVisible"
      title="拒绝取消申请"
      width="620px"
      :close-on-click-modal="false"
      destroy-on-close
    >
      <el-form label-width="96px">
        <el-form-item label="订单号">
          <div class="reject-order-list">
            <el-tag v-for="orderNo in rejectTargetOrderIds" :key="orderNo" class="reject-order-tag">
              {{ orderNo }}
            </el-tag>
          </div>
        </el-form-item>
        <el-form-item label="拒绝原因" required>
          <el-select v-model="rejectForm.reason" placeholder="请选择拒绝原因" style="width: 100%">
            <el-option v-for="item in rejectReasonOptions" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="上传附件">
          <div class="reject-upload-wrap">
            <el-upload
              v-model:file-list="rejectUploadFiles"
              action="/ds/mallapi/common/uploadFile/upload"
              list-type="picture-card"
              :limit="5"
              :before-upload="beforeUpload"
              :on-success="handleUploadSuccess"
              :on-remove="handleUploadRemove"
              :on-preview="handleUploadPreview"
              accept="image/*,.pdf,application/pdf"
            >
              <el-icon><Plus /></el-icon>
              <template #file="{ file }">
                <div class="reject-upload-item">
                  <img
                    v-if="!isUploadPdf(file) && file.url"
                    class="reject-upload-thumb"
                    :src="file.url"
                    alt="附件"
                  />
                  <div v-else class="reject-upload-pdf">
                    <el-icon :size="28"><Document /></el-icon>
                    <span>PDF</span>
                  </div>
                  <span class="reject-upload-actions">
                    <span class="reject-upload-action" @click.stop="handleUploadPreview(file)">
                      <el-icon><ZoomIn /></el-icon>
                    </span>
                    <span class="reject-upload-action" @click.stop="removeUploadFile(file)">
                      <el-icon><Delete /></el-icon>
                    </span>
                  </span>
                </div>
              </template>
            </el-upload>
            <div class="reject-upload-tip">支持 JPG / PNG / WebP / GIF / PDF，单个不超过 5MB，最多 5 个</div>
          </div>
        </el-form-item>
        <el-form-item label="补充说明">
          <el-input
            v-model="rejectForm.rejectRemark"
            type="textarea"
            :rows="4"
            maxlength="300"
            show-word-limit
            placeholder="请填写补充说明；选择“其他”时必填"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="rejectDialogVisible = false">关闭</el-button>
        <el-button type="danger" :loading="rejectSubmitting" @click="submitReject">确认拒绝</el-button>
      </template>
    </el-dialog>

    <el-dialog
      v-model="approveDialogVisible"
      title="同意取消申请"
      width="680px"
      :close-on-click-modal="false"
      destroy-on-close
      @closed="approveConfirmVisible = false"
    >
      <div v-if="approveTarget" class="approve-panel">
        <dl class="approve-meta">
          <div class="approve-meta__row">
            <dt>订单号</dt>
            <dd>
              {{ approveTarget.orderId }}
              <button
                v-if="hasDisplayValue(approveTarget.orderId)"
                class="copy-inline-btn"
                type="button"
                title="复制订单号"
                aria-label="复制订单号"
                @click.stop="copyText('订单号', approveTarget.orderId)"
              >
                <el-icon><CopyDocument /></el-icon>
              </button>
            </dd>
          </div>
          <div class="approve-meta__row">
            <dt>申请原因</dt>
            <dd>{{ approveTarget.cancelReason }}</dd>
          </div>
        </dl>

        <section class="approve-sheet">
          <div class="approve-sheet__head">
            <span>本次取消</span>
            <span>{{ approveTarget.items.length || 1 }} 项</span>
          </div>
          <div v-if="approveTarget.items.length" class="approve-sheet__body">
            <div v-for="item in approveTarget.items" :key="item.lineOrderId || item.sku" class="approve-line">
              <div class="approve-line__main">
                <div class="approve-line__code">{{ formatCancelSkuText(item) }}</div>
                <div v-if="item.skuTitle" class="approve-line__title">{{ item.skuTitle }}</div>
              </div>
              <div class="approve-line__pay">
                {{ item.payAmount ? formatOrderPrice(item.payAmount, approveTarget.currency) : '—' }}
              </div>
            </div>
          </div>
          <div v-else class="approve-sheet__body">
            <div class="approve-line">
              <div class="approve-line__code">{{ approveTarget.skuText }}</div>
            </div>
          </div>
          <div class="approve-sheet__foot">
            <div>
              <span>SKU 实付参考</span>
              <strong>{{ formatOrderPrice(approveTarget.skuPayAmount, approveTarget.currency) }}</strong>
            </div>
            <div>
              <span>最多可退</span>
              <strong>{{ formatOrderPrice(approveTarget.remainRefundAmount, approveTarget.currency) }}</strong>
            </div>
          </div>
        </section>

        <div class="approve-refund">
          <div class="approve-refund__label">
            <span>退款金额</span>
            <button
              type="button"
              class="approve-refund__fill"
              :disabled="!approveTarget.remainRefundAmount"
              @click="fillMaxRefund"
            >
              填入最多可退
            </button>
          </div>
          <el-input-number
            v-model="approveRefundAmount"
            :min="approveTarget.remainRefundAmount > 0 ? 0.01 : 0"
            :max="approveTarget.remainRefundAmount > 0 ? approveTarget.remainRefundAmount : 0"
            :precision="2"
            :step="0.01"
            :disabled="!approveTarget.remainRefundAmount"
            controls-position="right"
            placeholder="请填写退款金额"
          />
          <p class="approve-refund__hint">
            {{ approveTarget.remainRefundAmount > 0
              ? '只看这张券实际抵到的订单。三笔一起付、券全在第一笔时，只退第一笔，未过期的券就会退回。没摊到券的订单不用取消。'
              : '没有可退现金。这张券如果只抵在本单上，整单取消通过后未过期的券会退回。' }}
          </p>
        </div>
        <div class="approve-remark">
          <label for="approve-remark">补充说明</label>
          <el-input
            id="approve-remark"
            v-model="approveRemark"
            type="textarea"
            :rows="3"
            maxlength="300"
            show-word-limit
            placeholder="选填，将写入订单日志"
          />
        </div>
      </div>
      <template #footer>
        <el-button @click="approveDialogVisible = false">关闭</el-button>
        <el-button type="success" :disabled="approveSubmitting" @click="openApproveConfirm">
          {{ approveTarget && approveTarget.remainRefundAmount > 0 ? '同意并退款' : '同意取消' }}
        </el-button>
      </template>
    </el-dialog>

    <el-dialog
      v-model="approveConfirmVisible"
      title="确认退款"
      width="440px"
      append-to-body
      :close-on-click-modal="false"
    >
      <div v-if="approveTarget" class="approve-confirm">
        <p>{{ Number(approveRefundAmount ?? 0) > 0 ? '确认后将立即发起退款。券只抵在本单上时，整单取消通过后未过期的券会退回。' : '本单没有现金可退。券只抵在本单上时，整单取消通过后未过期的券会退回。' }}</p>
        <dl>
          <div>
            <dt>订单号</dt>
            <dd>{{ approveTarget.orderId }}</dd>
          </div>
          <div>
            <dt>取消商品</dt>
            <dd>{{ approveTarget.skuText }}</dd>
          </div>
          <div class="is-amount">
            <dt>退款金额</dt>
            <dd>{{ formatOrderPrice(approveRefundAmount, approveTarget.currency) }}</dd>
          </div>
          <div v-if="approveRemark.trim()">
            <dt>补充说明</dt>
            <dd>{{ approveRemark.trim() }}</dd>
          </div>
        </dl>
      </div>
      <template #footer>
        <el-button :disabled="approveSubmitting" @click="approveConfirmVisible = false">返回修改</el-button>
        <el-button type="success" :loading="approveSubmitting" @click="submitApprove">确认退款</el-button>
      </template>
    </el-dialog>
  </AdminPageShell>

  <FileViewer
    v-model="fileViewerVisible"
    :file-array="fileViewerFiles"
    :initial-index="fileViewerIndex"
    @close="fileViewerVisible = false"
  />
</template>

<style scoped lang="scss">
.order-cancellation-page {
  display: flex;
  flex-direction: column;
  gap: 12px;
  height: calc(100vh - 112px);
  min-height: 0;

  > :first-child {
    flex-shrink: 0;
  }
}

.status-tabs {
  margin-bottom: 8px;
}

.search-form {
  padding-top: 6px;
}

.search-actions {
  margin-left: auto;
}

.order-cancellation-page :deep(.cancel-record-card.el-card) {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.order-cancellation-page :deep(.cancel-record-card > .el-card__body) {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.order-cancellation-page :deep(.cancel-record-card .admin-table-card__pager) {
  flex-shrink: 0;
}

.order-cancellation-page :deep(.cancel-record-card .el-table__body-wrapper),
.order-cancellation-page :deep(.cancel-record-card .el-table__fixed-body-wrapper),
.order-cancellation-page :deep(.cancel-record-card .el-table .el-scrollbar__wrap) {
  max-height: none;
}

.cancel-record-table-host {
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

.cancel-record-table {
  :deep(.el-table__cell) {
    padding-top: 6px;
    padding-bottom: 6px;
  }

  :deep(.cell) {
    line-height: 1.4;
  }
}

:global(.el-popper.sku-cell-tooltip) {
  max-width: 360px;
  white-space: pre-line;
}

.status-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-width: 72px;
  height: 24px;
  font-size: 12px;
  font-weight: 600;
  line-height: 1;
  white-space: nowrap;
}


.status-pill--1 {
  color: #c2410c;
}

.status-pill--2 {
  color: #047857;
}

.status-pill--3 {
  color: #be123c;
}

.channel-cell {
  color: #334155;
}

.sku-cell {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  width: 100%;
  min-width: 0;
  cursor: default;
}

.sku-cell__line {
  display: flex;
  align-items: baseline;
  gap: 6px;
  max-width: 100%;
  min-width: 0;
}

.sku-cell__code {
  min-width: 0;
  overflow: hidden;
  color: #0f172a;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sku-cell__qty {
  flex-shrink: 0;
  color: #64748b;
  font-size: 12px;
}

.sku-cell__more {
  color: #64748b;
  font-size: 12px;
}

.reason-cell {
  display: -webkit-box;
  width: 100%;
  overflow: hidden;
  color: #334155;
  text-align: left;
  word-break: break-word;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
}

.muted-dash {
  color: #cbd5e1;
}

.time-cell {
  color: #475569;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.supplement-panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.supplement-hint {
  margin: 0;
  color: var(--el-text-color-secondary);
  line-height: 1.5;
}

.supplement-query {
  display: flex;
  gap: 8px;
}

.supplement-alert {
  margin: 0;
}

.supplement-table {
  width: 100%;
}

.supplement-qty {
  width: 110px;
}

.supplement-sku-title,
.supplement-blocked {
  color: var(--el-text-color-secondary);
  font-size: 12px;
  line-height: 1.4;
}

.supplement-reason {
  margin-bottom: 0;
}

.reject-order-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.reject-order-tag {
  margin-right: 0;
}

.order-id-cell {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.order-id-link {
  color: #0f172a;
  font-weight: 600;
  cursor: pointer;
  word-break: break-all;
}

.order-id-link:hover {
  color: #1d4ed8;
  text-decoration: underline;
}

.copy-inline-btn {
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

.request-detail-panel {
  min-height: 140px;
}

.request-detail-panel.has-history {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 400px;
  column-gap: 24px;
  align-items: start;
}

.detail-kv {
  margin: 0;
}

.detail-kv__row {
  display: grid;
  grid-template-columns: 120px minmax(0, 1fr);
  column-gap: 16px;
  align-items: start;
  padding: 9px 0;
}

.detail-kv__row + .detail-kv__row {
  border-top: 1px solid #f1f5f9;
}

.detail-kv dt,
.detail-kv dd {
  margin: 0;
  font-size: 13px;
  line-height: 1.6;
}

.detail-kv dt {
  color: #64748b;
  text-align: left;
}

.detail-kv dd {
  min-width: 0;
  color: #0f172a;
  word-break: break-word;
}

.detail-kv--compact {
  display: flex;
  flex-direction: column;
}

.detail-kv--compact .detail-kv__row {
  grid-template-columns: 64px minmax(0, 1fr);
  column-gap: 6px;
  padding: 1px 0;
}

.detail-kv--compact .detail-kv__row + .detail-kv__row {
  border-top: none;
}

.detail-kv--compact dt,
.detail-kv--compact dd {
  font-size: 12px;
  line-height: 1.4;
}

.request-detail-skus {
  display: flex;
  flex-direction: column;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  overflow: hidden;
}

.request-detail-skus__head,
.request-detail-sku {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 120px;
  column-gap: 16px;
  align-items: center;
}

.request-detail-skus__head {
  padding: 6px 10px;
  background: #f8fafc;
  color: #64748b;
  font-size: 12px;
  border-bottom: 1px solid #e2e8f0;
}

.request-detail-skus__head span:last-child {
  text-align: right;
}

.request-detail-sku {
  padding: 8px 10px;
  color: #475569;
  font-size: 13px;
  line-height: 1.4;
}

.request-detail-sku + .request-detail-sku {
  border-top: 1px solid #f1f5f9;
}

.request-detail-sku__main {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
  color: #0f172a;
}

.request-detail-sku__main strong {
  font-weight: 600;
}

.request-detail-sku__main span {
  color: #64748b;
  font-size: 12px;
  word-break: break-word;
}

.request-detail-sku__pay {
  text-align: right;
  color: #0f172a;
  font-weight: 600;
  white-space: nowrap;
}

.request-history {
  min-height: 0;
  margin: 0;
  padding-left: 20px;
  border-left: 1px solid #e2e8f0;
  max-height: calc(100vh - 220px);
  overflow-y: auto;
}

.request-history :deep(.el-timeline-item) {
  padding-bottom: 8px;
}

.request-history :deep(.el-timeline-item__wrapper) {
  top: -2px;
  padding-left: 16px;
}

.request-history__title {
  position: sticky;
  top: 0;
  z-index: 1;
  margin: 0 0 8px;
  padding-bottom: 8px;
  background: #fff;
  font-size: 13px;
  font-weight: 600;
  color: #0f172a;
}

.request-history__card {
  padding: 6px 8px;
  border: 1px solid #e2e8f0;
  border-radius: 6px;
  background: #fff;
  color: #475569;
  font-size: 12px;
  line-height: 1.4;
}

.request-history__card.is-current {
  border-color: #93c5fd;
  background: #eff6ff;
}

.request-history__head {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 2px;
}

.request-history__current {
  color: #2563eb;
  font-size: 12px;
}

.request-history__time {
  margin-left: auto;
  color: #94a3b8;
  font-size: 12px;
  white-space: nowrap;
}

.request-history__sku {
  font-weight: 600;
  color: #0f172a;
}

.request-detail-images {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.request-detail-file {
  padding: 0;
  border: none;
  background: transparent;
  cursor: pointer;
  line-height: 0;
}

.request-detail-image {
  width: 68px;
  height: 68px;
  border-radius: 8px;
  border: 1px solid #e5e7eb;
  object-fit: cover;
  display: block;
}

.request-detail-pdf {
  width: 68px;
  height: 68px;
  border-radius: 8px;
  border: 1px solid #e5e7eb;
  background: #f8fafc;
  color: #64748b;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  font-size: 13px;
  line-height: 1.2;
}

.reject-upload-wrap {
  width: 100%;
}

.reject-upload-tip {
  margin-top: 6px;
  color: #94a3b8;
  font-size: 13px;
  line-height: 1.4;
}

.approve-panel {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.approve-meta {
  margin: 0;
}

.approve-meta__row {
  display: grid;
  grid-template-columns: 72px minmax(0, 1fr);
  gap: 12px;
  align-items: start;
  padding: 7px 0;
}

.approve-meta__row + .approve-meta__row {
  border-top: 1px solid #f1f5f9;
}

.approve-meta dt {
  margin: 0;
  color: #64748b;
  font-size: 13px;
  line-height: 1.5;
}

.approve-meta dd {
  margin: 0;
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  color: #0f172a;
  font-size: 14px;
  font-weight: 600;
  line-height: 1.5;
  word-break: break-word;
}

.approve-sheet {
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  overflow: hidden;
}

.approve-sheet__head,
.approve-sheet__foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 14px;
  background: #f8fafc;
}

.approve-sheet__head {
  color: #0f172a;
  font-size: 13px;
  font-weight: 600;
  border-bottom: 1px solid #e2e8f0;
}

.approve-sheet__head span:last-child {
  color: #64748b;
  font-weight: 500;
}

.approve-sheet__body {
  display: flex;
  flex-direction: column;
}

.approve-line {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 10px 14px;
}

.approve-line + .approve-line {
  border-top: 1px solid #f1f5f9;
}

.approve-line__main {
  min-width: 0;
}

.approve-line__code {
  color: #0f172a;
  font-size: 13px;
  font-weight: 600;
  line-height: 1.4;
}

.approve-line__title {
  margin-top: 2px;
  color: #64748b;
  font-size: 12px;
  line-height: 1.4;
  word-break: break-word;
}

.approve-line__pay {
  flex-shrink: 0;
  color: #0f172a;
  font-size: 13px;
  font-weight: 600;
}

.approve-sheet__foot {
  border-top: 1px solid #e2e8f0;
}

.approve-sheet__foot > div {
  display: flex;
  align-items: baseline;
  gap: 8px;
  color: #64748b;
  font-size: 12px;
}

.approve-sheet__foot strong {
  color: #0f172a;
  font-size: 15px;
  font-weight: 700;
}

.approve-refund {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding-top: 2px;
}

.approve-refund__hint {
  flex: 1 0 100%;
  margin: 0;
  color: #64748b;
  font-size: 12px;
  line-height: 1.5;
}

.approve-refund__label {
  display: flex;
  align-items: center;
  gap: 10px;
  color: #0f172a;
  font-size: 13px;
  font-weight: 600;
}

.approve-refund__label > span::before {
  content: '*';
  margin-right: 4px;
  color: #ef4444;
}

.approve-refund__fill {
  border: none;
  background: transparent;
  padding: 0;
  color: #2563eb;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
}

.approve-refund__fill:hover:not(:disabled) {
  color: #1d4ed8;
}

.approve-refund__fill:disabled {
  color: #94a3b8;
  cursor: not-allowed;
}

.approve-refund :deep(.el-input-number) {
  width: 220px;
}

.approve-remark {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.approve-remark label {
  color: #0f172a;
  font-size: 13px;
  font-weight: 600;
}

.approve-confirm p {
  margin: 0 0 12px;
  color: #475569;
  font-size: 13px;
  line-height: 1.5;
}

.approve-confirm dl {
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.approve-confirm dl > div {
  display: grid;
  grid-template-columns: 72px minmax(0, 1fr);
  gap: 12px;
}

.approve-confirm dt {
  margin: 0;
  color: #64748b;
  font-size: 13px;
}

.approve-confirm dd {
  margin: 0;
  color: #0f172a;
  font-size: 13px;
  line-height: 1.5;
  word-break: break-word;
}

.approve-confirm .is-amount dd {
  color: #dc2626;
  font-size: 18px;
  font-weight: 700;
}

.reject-upload-item {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
}

.reject-upload-thumb {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.reject-upload-pdf {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  background: #f8fafc;
  color: #64748b;
  font-size: 13px;
}

.reject-upload-actions {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  background: rgba(15, 23, 42, 0.45);
  opacity: 0;
  transition: opacity 0.2s ease;
  color: #fff;
}

.reject-upload-item:hover .reject-upload-actions {
  opacity: 1;
}

.reject-upload-action {
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

:deep(.el-upload--picture-card) {
  width: 90px;
  height: 90px;
}

:deep(.el-upload-list--picture-card .el-upload-list__item) {
  width: 90px;
  height: 90px;
}
</style>
