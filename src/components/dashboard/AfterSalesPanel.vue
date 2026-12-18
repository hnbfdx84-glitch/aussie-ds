<script setup lang="ts">
import {computed, onMounted, ref, watch} from 'vue'
import {useI18n} from 'vue-i18n'
import {ElMessage} from 'element-plus'
import {Clock, Collection, Plus, VideoCamera, WarningFilled} from '@element-plus/icons-vue'
import FileViewer from '@/components/file/FileViewer.vue'
import EvidenceSlotsField from '@/components/afterSale/EvidenceSlotsField.vue'
import {
  fetchAfterSaleEvidenceExamples,
  fetchAfterSaleReasons,
  fetchAfterSaleTypes,
  fetchMyAfterSales,
  fetchMyAfterSaleTimeline,
  updateMyAfterSale,
  uploadAfterSaleEvidence,
} from '@/api/afterSale'
import type {EvidenceExample} from '@/utils/afterSaleEvidence'
import {
  compressAfterSaleImage,
  evidenceExampleDisplayName,
  evidenceSlotKey,
  evidenceSlotsForReason,
  isVideoUrl,
} from '@/utils/afterSaleEvidence'
import {formatOrderPrice, toAmount} from '@/utils/orderPrice'
import {type AfterSaleTimelineRow, buildTimelineRows} from '@/utils/afterSaleTimeline'
import type {AfterSaleRecord, AfterSaleTimelineNode, AfterSaleVoucher} from '@/types/afterSale'

/** FileViewer 支持的文件类型，售后凭证只有图片和视频两种 */
type PreviewFile = { fileUrl: string; fileName: string; fileType: 'image' | 'video' }

/** 操作日志节点：与后端 AfterSaleTimelineVO 一一对应，展示前先翻译类型 / 原因 / 凭证 */
interface TimelineNodeView {
  key: string
  timestamp: string
  actionLabel: string
  /** 右上角操作人：分销商提交的节点展示买家ID，管理后台节点展示操作人账号 */
  operator: string
  rows: AfterSaleTimelineRow[]
  vouchers: PreviewFile[]
}

const {t} = useI18n()

const emit = defineEmits<{
  (e: 'view-order', orderNo: string): void
}>()

/** 跳转订单模块并按订单号筛选：交给 Dashboard 复用订单列表既有的筛选逻辑 */
function viewOrder(orderNo?: string) {
  const keyword = String(orderNo || '').trim()
  if (!keyword) return
  emit('view-order', keyword)
}

const loading = ref(false)
const list = ref<AfterSaleRecord[]>([])
const total = ref(0)
const page = ref(1)
const pageSize = ref(10)

/** 文本条件走后端模糊匹配，售后类型 / 售后原因走精准匹配 */
const filters = ref<{
  afterSaleNo: string
  orderNo: string
  sku: string
  trackingNumber: string
  afterSaleType: number | null
  reason: number | null
}>({
  afterSaleNo: '',
  orderNo: '',
  sku: '',
  trackingNumber: '',
  afterSaleType: null,
  reason: null,
})

const typeOptions = ref<{ key: string; value: string }[]>([])
const reasonOptions = ref<{ key: string; value: string }[]>([])

const previewVisible = ref(false)
const previewFiles = ref<PreviewFile[]>([])
const previewIndex = ref(0)

const editVisible = ref(false)
const editSubmitting = ref(false)
/** 正在编辑的工单主键；null 表示未进入编辑 */
const editingId = ref<string | number | null>(null)
const editForm = ref<{ reason: number | null; applyRemark: string }>({reason: null, applyRemark: ''})
const editVouchers = ref<AfterSaleVoucher[]>([])
/** 必传凭证位已上传的凭证：slotKey -> 凭证 */
const editSlotVouchers = ref<Record<string, AfterSaleVoucher>>({})
/** 每次打开编辑弹窗自增，用作凭证位组件的 key，保证重新打开时不残留上一次的上传列表 */
const editOpenToken = ref(0)
const editFileList = ref<any[]>([])
/** 凭证示例（字典 aus_drop_after_sale_example_imgs）；仅售后原因对应的必传凭证位会展示对应示例 */
const evidenceExamples = ref<EvidenceExample[]>([])
/** 仍在执行 http-request 上传的凭证数量；>0 时禁止保存 */
const uploadingCount = ref(0)
/** 失败的上传次数：>0 时禁止保存，避免把少了凭证的修改发出去 */
const failedUploadCount = ref(0)

/** 操作日志弹窗状态 */
const logVisible = ref(false)
const logLoading = ref(false)
const logNodes = ref<TimelineNodeView[]>([])
/** 当前查看操作日志的工单；null 表示未打开 */
const logTicket = ref<AfterSaleRecord | null>(null)

const logTitle = computed(() =>
    logTicket.value?.afterSaleNo
        ? `${t('afterSale.panelLogTitle')} · ${logTicket.value.afterSaleNo}`
        : t('afterSale.panelLogTitle'))

const typeFilterOptions = computed(() =>
    typeOptions.value
        .map((option) => ({label: option.value, value: Number(option.key)}))
        .filter((option) => Number.isFinite(option.value)))

const reasonFilterOptions = computed(() =>
    reasonOptions.value
        .map((option) => ({label: option.value, value: Number(option.key)}))
        .filter((option) => Number.isFinite(option.value)))

/** 编辑弹窗中当前售后原因对应的必传凭证位 */
const editRequiredSlots = computed(() => evidenceSlotsForReason(editForm.value.reason))
const editHasRequiredSlots = computed(() => editRequiredSlots.value.length > 0)

/** 校验必传凭证位是否都已上传；返回第一个缺失的凭证位名称 */
function firstMissingEditSlot() {
  return editRequiredSlots.value.find((name) => !editSlotVouchers.value[evidenceSlotKey(name)]) || ''
}

function onSlotUploadStart() {
  uploadingCount.value += 1
}

function onSlotUploadSettle(failed: boolean) {
  uploadingCount.value = Math.max(0, uploadingCount.value - 1)
  if (failed) failedUploadCount.value += 1
  else failedUploadCount.value = 0
}

function typeLabel(code: unknown) {
  if (code === null || code === undefined || code === '') return '—'
  const matched = typeFilterOptions.value.find((option) => option.value === Number(code))
  return matched?.label || String(code)
}

function reasonLabel(code: unknown) {
  if (code === null || code === undefined || code === '') return '—'
  const matched = reasonFilterOptions.value.find((option) => option.value === Number(code))
  return matched?.label || String(code)
}

function approvalLabel(status: unknown) {
  const value = String(status || '').toUpperCase()
  if (value === 'APPROVED') return t('afterSale.approvalApproved')
  if (value === 'REJECTED') return t('afterSale.approvalRejected')
  return t('afterSale.approvalPending')
}

function approvalTagType(status: unknown) {
  const value = String(status || '').toUpperCase()
  if (value === 'APPROVED') return 'success'
  if (value === 'REJECTED') return 'danger'
  return 'warning'
}

function afterSaleStatusLabel(status: unknown) {
  const value = String(status || '').toUpperCase()
  if (value === 'PROCESSED') return t('afterSale.afterSaleStatusProcessed')
  if (value === 'PROCESSING') return t('afterSale.afterSaleStatusProcessing')
  return t('afterSale.afterSaleStatusPending')
}

function afterSaleStatusTagType(status: unknown) {
  const value = String(status || '').toUpperCase()
  if (value === 'PROCESSED') return 'success'
  if (value === 'PROCESSING') return 'primary'
  return 'info'
}

/** 审核通过、已完成的售后订单不支持编辑 */
function canEdit(row: AfterSaleRecord) {
  return String(row.approvalStatus || '').toUpperCase() !== 'APPROVED'
      && String(row.afterSaleStatus || '').toUpperCase() !== 'PROCESSED'
}

function formatAmount(row: AfterSaleRecord) {
  return formatOrderPrice(toAmount(row.applyAmount), row.currency || 'AUD')
}

function voucherFiles(vouchers: AfterSaleVoucher[] | undefined): PreviewFile[] {
  return (vouchers || [])
      .map((voucher) => ({
        fileUrl: String(voucher?.url || ''),
        fileName: String(voucher?.originalFilename || ''),
        fileType: (voucher?.mediaType === 'VIDEO' ? 'video' : 'image') as PreviewFile['fileType'],
      }))
      .filter((file) => !!file.fileUrl)
}

function voucherNames(vouchers: AfterSaleVoucher[] | undefined) {
  return (vouchers || []).map((voucher) => voucher.originalFilename || voucher.url).filter(Boolean)
}

/** 打开大图预览：在一组凭证中左右切换，并由 FileViewer 提供缩放。 */
function openPreviewFiles(files: PreviewFile[], index = 0) {
  if (!files.length) return
  previewFiles.value = files
  previewIndex.value = index
  previewVisible.value = true
}

/** 打开大图预览：在同一工单的凭证之间左右切换。 */
function openPreview(vouchers: AfterSaleVoucher[] | undefined, index = 0) {
  openPreviewFiles(voucherFiles(vouchers), index)
}

function toTimelineNodeView(node: AfterSaleTimelineNode, index: number, fallbackCurrency: string): TimelineNodeView {
  return {
    key: String(node.id ?? index),
    timestamp: node.createTime || '',
    actionLabel: node.actionLabel || '',
    // 分销商提交的节点（含买家ID）展示买家ID，管理后台节点展示操作人账号
    operator: node.buyerId || node.operatorName || '',
    rows: buildTimelineRows(node, {
      type: t('afterSale.afterSaleType'),
      amount: t('afterSale.panelRefundAmount'),
      reason: t('afterSale.afterSaleReason'),
      applyRemark: t('afterSale.panelApplyRemark'),
      tracking: t('afterSale.trackingNum'),
      carrier: t('afterSale.carrier'),
      remark: t('afterSale.panelCustomerRemark'),
      approvalComment: t('afterSale.panelApprovalComment'),
      content: t('afterSale.panelOperationNote'),
    }, {
      type: typeLabel,
      reason: reasonLabel,
      amount: (value, currency) => formatOrderPrice(value, currency || fallbackCurrency || 'AUD'),
    }),
    vouchers: voucherFiles(node.vouchers),
  }
}

/** 展示与管理后台售后详情一致的工单生命周期时间线。 */
async function openLog(row: AfterSaleRecord) {
  logTicket.value = row
  logNodes.value = []
  logVisible.value = true
  logLoading.value = true
  try {
    const nodes = await fetchMyAfterSaleTimeline(row.id)
    logNodes.value = (nodes || []).map((node, index) => toTimelineNodeView(node, index, row.currency || ''))
  } catch {
    logNodes.value = []
    ElMessage.error(t('afterSale.panelLogLoadFailed'))
  } finally {
    logLoading.value = false
  }
}

async function loadOptions() {
  const [types, reasons] = await Promise.all([
    fetchAfterSaleTypes().catch(() => []),
    fetchAfterSaleReasons().catch(() => []),
  ])
  typeOptions.value = types || []
  reasonOptions.value = reasons || []
  void loadEvidenceExamples()
}

/** 凭证示例来自字典配置，取不到时静默降级为不展示示例（不阻塞编辑流程）。 */
async function loadEvidenceExamples() {
  if (evidenceExamples.value.length) return
  try {
    const options = await fetchAfterSaleEvidenceExamples() || []
    evidenceExamples.value = options
        .filter((option) => !!option?.key)
        .map((option) => ({
          url: option.key,
          name: evidenceExampleDisplayName(option.value, option.key),
          isVideo: isVideoUrl(option.key),
        }))
  } catch {
    evidenceExamples.value = []
  }
}

async function loadList() {
  loading.value = true
  try {
    const result = await fetchMyAfterSales({
      afterSaleNo: filters.value.afterSaleNo.trim() || undefined,
      orderNo: filters.value.orderNo.trim() || undefined,
      sku: filters.value.sku.trim() || undefined,
      trackingNumber: filters.value.trackingNumber.trim() || undefined,
      afterSaleType: filters.value.afterSaleType ?? undefined,
      reason: filters.value.reason ?? undefined,
      pageNum: page.value,
      pageSize: pageSize.value,
    })
    list.value = result.records
    total.value = result.total
  } catch {
    list.value = []
    total.value = 0
    ElMessage.error(t('afterSale.panelLoadFailed'))
  } finally {
    loading.value = false
  }
}

function onSearch() {
  page.value = 1
  void loadList()
}

function onReset() {
  filters.value = {
    afterSaleNo: '',
    orderNo: '',
    sku: '',
    trackingNumber: '',
    afterSaleType: null,
    reason: null,
  }
  pageSize.value = 10
  page.value = 1
  void loadList()
}

function openEdit(row: AfterSaleRecord) {
  if (!canEdit(row)) {
    ElMessage.warning(t('afterSale.panelEditLocked'))
    return
  }
  editingId.value = row.id
  editOpenToken.value += 1
  editForm.value = {
    reason: row.reason == null ? null : Number(row.reason),
    applyRemark: row.applyRemark || '',
  }
  const existing = (row.vouchers || []).map((voucher, sortOrder) => ({...voucher, sortOrder} as AfterSaleVoucher))
  // 必传凭证位凭证与通用凭证分开回填，凭证位才能显示为已上传
  const restoredSlots: Record<string, AfterSaleVoucher> = {}
  const generalVouchers: AfterSaleVoucher[] = []
  for (const voucher of existing) {
    if (voucher.slotKey) restoredSlots[voucher.slotKey] = voucher
    else generalVouchers.push(voucher)
  }
  editSlotVouchers.value = restoredSlots
  editVouchers.value = generalVouchers.map((voucher, sortOrder) => ({...voucher, sortOrder}))
  editFileList.value = generalVouchers.map((voucher) => ({
    name: voucher.originalFilename || voucher.url,
    url: voucher.url,
    status: 'success',
    response: voucher,
  }))
  uploadingCount.value = 0
  failedUploadCount.value = 0
  editVisible.value = true
}

/**
 * el-upload 的自定义上传实现。
 * 返回 Promise 时 el-upload 会自行调用 onSuccess/onError，因此这里不手动调用 onSuccess：
 * 返回凭证对象即由 el-upload 写入 file.response，删除/预览时才能拿到 OSS 地址。
 */
async function uploadEditEvidence(options: any) {
  uploadingCount.value += 1
  try {
    const uploadFile = await compressAfterSaleImage(options.file as File)
    const voucher = await uploadAfterSaleEvidence(uploadFile)
    const saved = {...voucher, sortOrder: editVouchers.value.length}
    editVouchers.value.push(saved)
    failedUploadCount.value = 0
    return saved
  } catch (error) {
    failedUploadCount.value += 1
    throw error
  } finally {
    uploadingCount.value = Math.max(0, uploadingCount.value - 1)
  }
}

function removeEditEvidence(file: any) {
  const url = file.response?.url || file.url
  editVouchers.value = editVouchers.value
      .filter((voucher) => voucher.url !== url)
      .map((voucher, sortOrder) => ({...voucher, sortOrder}))
}

function previewEditEvidence(file: any) {
  const url = file.response?.url || file.url
  if (!url) return
  const files = editFileList.value
      .map((entry) => ({
        fileUrl: String(entry.response?.url || entry.url || ''),
        fileName: String(entry.response?.originalFilename || entry.name || ''),
        fileType: (entry.response?.mediaType === 'VIDEO' ? 'video' : 'image') as PreviewFile['fileType'],
      }))
      .filter((item) => !!item.fileUrl)
  const index = files.findIndex((item) => item.fileUrl === url)
  previewFiles.value = files
  previewIndex.value = index < 0 ? 0 : index
  previewVisible.value = true
}

async function submitEdit() {
  if (editingId.value === null) return
  if (editForm.value.reason === null || editForm.value.reason === undefined) {
    ElMessage.warning(t('afterSale.reasonRequired'))
    return
  }
  if (uploadingCount.value > 0) {
    ElMessage.warning(t('afterSale.uploadInProgress'))
    return
  }
  if (failedUploadCount.value > 0) {
    ElMessage.warning(t('afterSale.evidenceUploadFailed'))
    return
  }
  const missingSlot = firstMissingEditSlot()
  if (missingSlot) {
    ElMessage.warning(t('afterSale.evidenceSlotRequiredHint', {name: missingSlot}))
    return
  }
  // 必传凭证位排在前面，通用凭证随后
  const slotList = editRequiredSlots.value
      .map((name) => editSlotVouchers.value[evidenceSlotKey(name)])
      .filter((voucher): voucher is AfterSaleVoucher => !!voucher)
  const submitVouchers = [...slotList, ...editVouchers.value].map((voucher, sortOrder) => ({...voucher, sortOrder}))
  editSubmitting.value = true
  try {
    await updateMyAfterSale(editingId.value, {
      reason: editForm.value.reason,
      applyRemark: editForm.value.applyRemark.trim() || undefined,
      vouchers: submitVouchers,
    })
    editVisible.value = false
    ElMessage.success(t('afterSale.panelSaveSuccess'))
    void loadList()
  } catch {
    ElMessage.error(t('afterSale.panelSaveFailed'))
  } finally {
    editSubmitting.value = false
  }
}

watch(page, () => {
  void loadList()
})

watch(pageSize, () => {
  if (page.value !== 1) {
    page.value = 1
    return
  }
  void loadList()
})

onMounted(async () => {
  // 先加载字典，保证首屏的售后类型 / 售后原因名称可正确展示
  await loadOptions()
  void loadList()
})
</script>

<template>
  <div class="panel-card after-sale-panel">
    <div class="after-sale-panel__head">
      <div class="after-sale-panel__filters">
        <!-- 两行布局：第一行筛选条件，第二行搜索/重置（与第一行左侧对齐），保证两个按钮始终同一行 -->
        <div class="after-sale-panel__filter-row">
          <el-input
              v-model="filters.afterSaleNo"
              clearable
              :placeholder="t('afterSale.panelAfterSaleNoPlaceholder')"
              style="width: 180px"
              @keyup.enter="onSearch"
              @clear="onSearch"
          />
          <el-input
              v-model="filters.orderNo"
              clearable
              :placeholder="t('afterSale.panelOrderNoPlaceholder')"
              style="width: 180px"
              @keyup.enter="onSearch"
              @clear="onSearch"
          />
          <el-input
              v-model="filters.sku"
              clearable
              :placeholder="t('afterSale.panelSkuPlaceholder')"
              style="width: 160px"
              @keyup.enter="onSearch"
              @clear="onSearch"
          />
          <el-input
              v-model="filters.trackingNumber"
              clearable
              :placeholder="t('afterSale.panelTrackingPlaceholder')"
              style="width: 180px"
              @keyup.enter="onSearch"
              @clear="onSearch"
          />
          <el-select v-model="filters.afterSaleType" clearable :placeholder="t('afterSale.panelTypePlaceholder')"
                     style="width: 160px">
            <el-option
                v-for="option in typeFilterOptions"
                :key="option.value"
                :label="option.label"
                :value="option.value"
            />
          </el-select>
          <el-select v-model="filters.reason" clearable :placeholder="t('afterSale.panelReasonPlaceholder')"
                     style="width: 160px">
            <el-option
                v-for="option in reasonFilterOptions"
                :key="option.value"
                :label="option.label"
                :value="option.value"
            />
          </el-select>
        </div>
        <div class="after-sale-panel__filter-row">
          <el-button type="primary" @click="onSearch">{{ t('afterSale.panelSearch') }}</el-button>
          <el-button @click="onReset">{{ t('afterSale.panelReset') }}</el-button>
        </div>
      </div>
    </div>

    <div v-loading="loading" class="after-sale-list">
      <article v-for="row in list" :key="String(row.id)" class="after-sale-item">
        <div class="after-sale-item__main">
          <div class="after-sale-item__top">
            <div class="after-sale-item__tags">
              <el-tag size="small" effect="plain">{{ typeLabel(row.afterSaleType) }}</el-tag>
<!--              <el-tag size="small" :type="approvalTagType(row.approvalStatus)">-->
<!--                {{ approvalLabel(row.approvalStatus) }}-->
<!--              </el-tag>-->
              <el-tag size="small" :type="afterSaleStatusTagType(row.afterSaleStatus)">
                {{ afterSaleStatusLabel(row.afterSaleStatus) }}
              </el-tag>
            </div>
            <strong class="after-sale-item__amount">{{ formatAmount(row) }}</strong>
          </div>

          <div class="after-sale-item__title">
            <span class="mono">{{ row.afterSaleNo || '—' }}</span>
          </div>

          <div class="after-sale-item__fields">
            <span class="after-sale-item__field">
              <i>{{ t('afterSale.orderNo') }}</i>
              <button
                  v-if="row.orderNo"
                  type="button"
                  class="after-sale-item__link mono"
                  :title="t('afterSale.panelViewOrder')"
                  @click="viewOrder(row.orderNo)"
              >
                {{ row.orderNo }}
              </button>
              <b v-else>{{ t('afterSale.panelNoVoucher') }}</b>
            </span>
            <span class="after-sale-item__field">
              <i>{{ t('afterSale.sku') }}</i>
              <b class="mono">{{ row.sku || '—' }}</b>
            </span>
            <span class="after-sale-item__field">
              <i>{{ t('afterSale.afterSaleReason') }}</i>
              <b>{{ reasonLabel(row.reason) }}</b>
            </span>
            <span class="after-sale-item__field">
              <i>{{ t('afterSale.trackingNum') }}</i>
              <b class="mono">{{ row.trackingNumber || '—' }}</b>
            </span>
            <span class="after-sale-item__field">
              <i>{{ t('afterSale.carrier') }}</i>
              <b>{{ row.carrierName || row.carrierCode || '—' }}</b>
            </span>
            <span class="after-sale-item__field">
              <i>{{ t('afterSale.supplement') }}</i>
              <b>{{ row.applyRemark || '—' }}</b>
            </span>
          </div>

          <div class="after-sale-item__evidence">
            <div class="after-sale-item__evidence-names">
              <i>{{ t('afterSale.evidence') }}</i>
              <span v-if="voucherNames(row.vouchers).length">
                {{ voucherNames(row.vouchers).join('、') }}
              </span>
              <span v-else>{{ t('afterSale.panelNoVoucher') }}</span>
            </div>
            <div v-if="voucherFiles(row.vouchers).length" class="after-sale-item__vouchers">
              <button
                  v-for="(file, index) in voucherFiles(row.vouchers)"
                  :key="file.fileUrl"
                  type="button"
                  class="after-sale-item__voucher"
                  @click="openPreview(row.vouchers, index)"
              >
                <video
                    v-if="file.fileType === 'video'"
                    :src="`${file.fileUrl}#t=0.1`"
                    preload="metadata"
                    muted
                    playsinline
                    class="after-sale-item__voucher-media"
                ></video>
                <img v-else :src="file.fileUrl" :alt="file.fileName" class="after-sale-item__voucher-media"/>
              </button>
            </div>
          </div>
        </div>

        <div class="after-sale-item__actions">
          <el-button
              type="primary"
              size="small"
              :disabled="!canEdit(row)"
              :title="canEdit(row) ? '' : t('afterSale.panelEditLocked')"
              @click="openEdit(row)"
          >
            {{ t('afterSale.panelEdit') }}
          </el-button>
          <el-button size="small" @click="openLog(row)">
            {{ t('afterSale.panelLog') }}
          </el-button>
        </div>
      </article>

      <div v-if="!loading && !list.length" class="after-sale-empty">
        <el-icon :size="36">
          <Collection/>
        </el-icon>
        <p>{{ t('afterSale.panelEmpty') }}</p>
      </div>
    </div>

    <div v-if="total > 0" class="dashboard-orders-pager">
      <span class="dashboard-orders-pager__total">{{ t('afterSale.panelTotalQty', {total}) }}</span>
      <el-pagination
          v-model:current-page="page"
          v-model:page-size="pageSize"
          :page-sizes="[10, 30, 50, 100]"
          layout="sizes, prev, pager, next"
          :total="total"
          background
      />
    </div>

    <el-dialog v-model="editVisible" :title="t('afterSale.panelEditTitle')" width="70%"
               :close-on-click-modal="false" append-to-body>
      <el-form>
        <el-row :gutter="20">
          <el-col :span="12">
            <el-form-item :label="t('afterSale.orderNo')">
              <span>{{ list.find((row) => row.id === editingId)?.orderNo || '—' }}</span>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item :label="t('afterSale.sku')">
              <span>{{ list.find((row) => row.id === editingId)?.sku || '—' }}</span>
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item :label="t('afterSale.afterSaleReason')" required>
          <el-select v-model="editForm.reason" style="width: 100%"
                     :placeholder="t('afterSale.reasonPlaceholder')">
            <el-option
                v-for="option in reasonFilterOptions"
                :key="option.value"
                :label="option.label"
                :value="option.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item :label="t('afterSale.supplement')">
          <el-input v-model="editForm.applyRemark" type="textarea" :rows="3" maxlength="2000" show-word-limit
                    :placeholder="t('afterSale.supplementPlaceholder')"/>
        </el-form-item>
        <el-form-item :label="t('afterSale.evidence')" :required="editHasRequiredSlots">
          <div class="edit-evidence">
            <div class="edit-evidence__tip">{{ t('afterSale.panelEditTip') }}</div>
            <!-- 必传凭证位：按售后原因展示对应示例，每个凭证位各上传 1 张图片 -->
            <EvidenceSlotsField
                :key="editOpenToken"
                :reason="editForm.reason"
                :examples="evidenceExamples"
                :vouchers="editSlotVouchers"
                @update:vouchers="editSlotVouchers = $event"
                @upload-start="onSlotUploadStart"
                @upload-settle="onSlotUploadSettle"
            />
            <div v-if="editHasRequiredSlots" class="edit-evidence__requirement">
              <el-icon>
                <WarningFilled/>
              </el-icon>
              <span>{{ t('afterSale.evidenceSlotHint') }}</span>
            </div>
            <!-- 通用凭证：所有售后原因都可上传图片 / 视频，最多 10 个 -->
            <div class="edit-evidence__title">{{ t('afterSale.evidenceGeneral') }}</div>
            <el-upload
                action="#"
                v-model:file-list="editFileList"
                :http-request="uploadEditEvidence"
                :on-remove="removeEditEvidence"
                :on-preview="previewEditEvidence"
                :limit="10"
                multiple
                accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
                list-type="picture-card"
            >
              <el-icon>
                <Plus/>
              </el-icon>
              <template #tip>
                <div class="el-upload__tip">{{ t('afterSale.evidenceTip') }}</div>
              </template>
            </el-upload>
          </div>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="editVisible = false">{{ t('common.cancel') }}</el-button>
        <el-button type="primary" :loading="editSubmitting"
                   :disabled="editSubmitting || uploadingCount > 0" @click="submitEdit">
          {{ t('common.confirm') }}
        </el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="logVisible" :title="logTitle" width="70%" append-to-body>
      <div v-loading="logLoading" class="after-sale-log">
        <el-timeline v-if="logNodes.length">
          <el-timeline-item
              v-for="node in logNodes"
              :key="node.key"
              :timestamp="node.timestamp"
              placement="top"
              type="primary"
          >
            <div class="log-card">
              <div class="log-card__head">
                <span class="log-card__action">{{ node.actionLabel }}</span>
                <span v-if="node.operator && false" class="log-card__operator">{{ node.operator }}</span>
              </div>
              <div v-for="row in node.rows" :key="row.key" class="log-card__row">
                <span class="log-card__label">{{ row.label }}</span>
                <span class="log-card__value" :class="{ 'log-card__value--amount': row.amount }">
                  {{ row.value }}
                </span>
              </div>
              <div v-if="node.vouchers.length" class="log-card__row">
                <span class="log-card__label">{{ t('afterSale.panelEvidence') }}</span>
                <div class="log-vouchers">
                  <button
                      v-for="(voucher, index) in node.vouchers"
                      :key="`${node.key}-${voucher.fileUrl}`"
                      type="button"
                      class="log-voucher"
                      @click="openPreviewFiles(node.vouchers, Number(index))"
                  >
                    <img v-if="voucher.fileType === 'image'" :src="voucher.fileUrl" :alt="voucher.fileName"
                         class="log-voucher__media"/>
                    <span v-else class="log-voucher__media log-voucher__video">
                      <el-icon>
                        <VideoCamera/>
                      </el-icon>
                    </span>
                    <span class="log-voucher__name">{{ voucher.fileName || t('afterSale.panelNoVoucher') }}</span>
                  </button>
                </div>
              </div>
            </div>
          </el-timeline-item>
        </el-timeline>
        <div v-else-if="!logLoading" class="after-sale-log__empty">
          <el-icon :size="36">
            <Clock/>
          </el-icon>
          <p>{{ t('afterSale.panelLogEmpty') }}</p>
        </div>
      </div>
      <template #footer>
        <el-button @click="logVisible = false">{{ t('afterSale.panelClose') }}</el-button>
      </template>
    </el-dialog>

    <FileViewer v-model="previewVisible" :file-array="previewFiles" :initial-index="previewIndex"/>
  </div>
</template>

<style scoped lang="scss">
.after-sale-panel {
  &__head {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 12px 16px;
    margin-bottom: 20px;
    flex-wrap: wrap;

    h2 {
      margin: 0;
      font-size: 18px;
      font-weight: 700;
      color: #111827;
    }
  }

  /* 搜索条件分两行左对齐展示，搜索/重置按钮与第一行条件左侧对齐 */
  &__filters {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 8px;
  }

  &__filter-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-start;
    gap: 8px;

    :deep(.el-button + .el-button) {
      margin-left: 0;
    }
  }
}

.after-sale-list {
  min-height: 160px;
}

.after-sale-item {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  padding: 16px;
  border: 1px solid #eef2f7;
  border-radius: 10px;
  margin-bottom: 10px;
  background: #fff;
  transition: border-color 0.15s, box-shadow 0.15s;

  &:hover {
    border-color: #dbe4f0;
    box-shadow: 0 1px 4px rgba(15, 23, 42, 0.04);
  }

  &__main {
    min-width: 0;
    flex: 1;
  }

  &__top {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    margin-bottom: 8px;
  }

  &__tags {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
  }

  &__amount {
    font-size: 16px;
    color: #111827;
    white-space: nowrap;
  }

  &__title {
    font-size: 14px;
    font-weight: 600;
    color: #1f2937;
    margin-bottom: 8px;
  }

  &__fields {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 20px;
    margin-bottom: 8px;
  }

  &__field {
    display: inline-flex;
    align-items: baseline;
    gap: 6px;
    max-width: 100%;
    font-size: 13px;
    color: #1f2937;

    i {
      font-style: normal;
      color: #9ca3af;
      white-space: nowrap;
    }

    b {
      font-weight: 500;
      word-break: break-all;
    }
  }

  /* 订单号可点击：跳转订单模块并按该订单号筛选 */
  &__link {
    padding: 0;
    border: none;
    background: none;
    font-size: 13px;
    font-weight: 500;
    color: var(--el-color-primary);
    cursor: pointer;
    word-break: break-all;

    &:hover {
      text-decoration: underline;
    }
  }

  &__evidence {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  &__evidence-names {
    font-size: 13px;
    color: #1f2937;
    word-break: break-all;

    i {
      font-style: normal;
      color: #9ca3af;
      margin-right: 6px;
    }
  }

  &__vouchers {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  &__voucher {
    padding: 0;
    border: 1px solid #e5e7eb;
    border-radius: 6px;
    background: none;
    cursor: pointer;
    overflow: hidden;
    line-height: 0;

    &:hover {
      border-color: var(--el-color-primary);
    }
  }

  &__voucher-media {
    display: block;
    width: 64px;
    height: 64px;
    object-fit: cover;
    background: var(--el-fill-color-lighter);
  }

  &__actions {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    flex-shrink: 0;
    align-self: center;

    :deep(.el-button) {
      margin: 0;
    }
  }
}

.mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}

.after-sale-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 48px 16px;
  color: #9ca3af;

  p {
    margin: 0;
    font-size: 14px;
  }
}

.dashboard-orders-pager {
  display: flex;
  justify-content: flex-end;
  align-items: center;
  margin-top: 16px;
  gap: 12px;
  flex-wrap: wrap;

  &__total {
    font-size: 14px;
    color: #64748b;
  }
}

/* 操作日志弹窗：与管理后台售后详情的时间线保持一致的样式 */
.after-sale-log {
  max-height: 62vh;
  overflow: auto;
  padding-right: 4px;

  &__empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding: 48px 16px;
    color: #9ca3af;

    p {
      margin: 0;
      font-size: 14px;
    }
  }
}

.log-card {
  padding: 12px 14px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
  background-color: var(--el-fill-color-light);

  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 6px;
  }

  &__action {
    color: var(--el-text-color-primary);
    font-size: 14px;
    font-weight: 600;
  }

  &__operator {
    color: var(--el-text-color-secondary);
    font-size: 12px;
  }

  &__row {
    display: flex;
    gap: 12px;
    line-height: 1.8;
  }

  &__label {
    flex: 0 0 200px;
    color: var(--el-text-color-secondary);
    font-size: 13px;
  }

  &__value {
    flex: 1;
    min-width: 0;
    color: var(--el-text-color-primary);
    font-size: 13px;
    /* 保留备注 / 审批意见 / 处理说明中录入的换行与缩进 */
    white-space: pre-wrap;
    word-break: break-word;

    &--amount {
      color: var(--el-color-danger);
      font-weight: 700;
    }
  }
}

.log-vouchers {
  display: flex;
  flex: 1;
  flex-wrap: wrap;
  gap: 12px;
  min-width: 0;
}

.log-voucher {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  width: 84px;
  padding: 0;
  border: none;
  background: none;
  cursor: pointer;

  &__media {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 72px;
    height: 72px;
    object-fit: cover;
    border: 1px solid var(--el-border-color);
    border-radius: 6px;
    background: var(--el-fill-color-blank);
    transition: border-color 0.2s;
  }

  &__video {
    color: var(--el-text-color-secondary);
  }

  &__name {
    max-width: 84px;
    overflow: hidden;
    font-size: 12px;
    color: var(--el-text-color-regular);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &:hover .log-voucher__media {
    border-color: var(--el-color-primary);
  }
}

.edit-evidence {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;

  &__tip {
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  &__title {
    font-size: 13px;
    font-weight: 500;
    color: var(--el-text-color-primary);
  }

  &__requirement {
    display: flex;
    align-items: flex-start;
    gap: 6px;
    font-size: 12px;
    line-height: 1.5;
    color: var(--el-color-warning);
  }
}

@media (max-width: 720px) {
  .after-sale-item {
    flex-direction: column;

    &__actions {
      width: 100%;
      flex-direction: row;
      justify-content: flex-end;
    }
  }
}
</style>
