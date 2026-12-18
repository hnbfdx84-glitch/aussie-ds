<template>
  <el-dialog v-model="dialogVisible" :title="dialogTitle" width="900px" :close-on-click-modal="false">
    <el-form>
      <el-row :gutter="20">
        <el-col :span="12">
          <el-form-item :label="t('afterSale.orderNo')">
            <span>{{ currentOrder ? getOrderNo(currentOrder) : '—' }}</span>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item :label="t('afterSale.sku')" required>
            <el-input :model-value="selectedSkuText" disabled :placeholder="t('afterSale.skuPlaceholder')"/>
          </el-form-item>
        </el-col>
      </el-row>

      <el-form-item :label="t('afterSale.afterSaleReason')" required>
        <el-select v-model="form.reason" style="width: 100%" :placeholder="t('afterSale.reasonPlaceholder')">
          <el-option
              v-for="option in reasonOptions"
              :key="option.key"
              :label="option.value"
              :value="Number(option.key)"
          />
        </el-select>
      </el-form-item>
      <el-form-item :label="t('afterSale.supplement')" required>
        <el-input v-model="form.applyRemark" type="textarea" :rows="3" maxlength="2000" show-word-limit
                  :placeholder="t('afterSale.supplementPlaceholder')"/>
      </el-form-item>
      <el-form-item :label="t('afterSale.evidence')" :required="hasRequiredSlots">
        <div class="evidence-field">
          <!-- 必传凭证位：按售后原因展示对应示例，每个凭证位各上传 1 张图片 -->
          <EvidenceSlotsField
              :key="openToken"
              :reason="form.reason"
              :examples="evidenceExamples"
              :vouchers="slotVouchers"
              @update:vouchers="slotVouchers = $event"
              @upload-start="onSlotUploadStart"
              @upload-settle="onSlotUploadSettle"
          />
          <div v-if="hasRequiredSlots" class="evidence-requirement">
            <el-icon>
              <WarningFilled/>
            </el-icon>
            <span>{{ t('afterSale.evidenceSlotHint') }}</span>
          </div>
          <!-- 通用凭证：所有售后原因都可上传图片 / 视频，最多 10 个 -->
          <div class="evidence-generic">
            <span class="evidence-generic__title">{{ t('afterSale.evidenceGeneral') }}</span>
            <el-upload
                action="#"
                v-model:file-list="fileList"
                :http-request="uploadAfterSaleFile"
                :on-remove="removeAfterSaleEvidence"
                :on-preview="previewAfterSaleEvidence"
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
        </div>
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="dialogVisible = false">{{ t('common.cancel') }}</el-button>
      <el-button type="primary" :loading="submitting" :disabled="submitting || uploadingCount > 0" @click="submitAfterSale">
        {{ submitButtonText }}
      </el-button>
    </template>
  </el-dialog>

  <FileViewer v-model="previewVisible" :file-array="previewFiles" :initial-index="previewIndex"/>
</template>

<script setup lang="ts">
import {computed, reactive, ref} from 'vue'
import {useI18n} from 'vue-i18n'
import {ElMessage} from 'element-plus'
import {Plus, WarningFilled} from '@element-plus/icons-vue'
import {
  createAfterSale,
  fetchActiveAfterSale,
  fetchAfterSaleEvidenceExamples,
  fetchAfterSaleReasons,
  resubmitAfterSale,
  uploadAfterSaleEvidence
} from '@/api/afterSale'
import {fetchOrderById} from '@/api/orders'
import FileViewer from '@/components/file/FileViewer.vue'
import EvidenceSlotsField from '@/components/afterSale/EvidenceSlotsField.vue'
import type {EvidenceExample} from '@/utils/afterSaleEvidence'
import {
  compressAfterSaleImage,
  evidenceExampleDisplayName,
  evidenceSlotKey,
  evidenceSlotsForReason,
  isVideoUrl,
} from '@/utils/afterSaleEvidence'
import type {AfterSaleVoucher} from '@/types/afterSale'
import type {Order} from '@/types/order'

type OrderItem = Order['items'][number]
/** FileViewer 支持的文件类型，凭证只有图片和视频两种 */
type PreviewFile = { fileUrl: string; fileName: string; fileType: 'image' | 'video' }

export interface AfterSaleApplyDialogExpose {
  open: (order: Order, item?: OrderItem) => Promise<void>
}

const {t} = useI18n()

const dialogVisible = ref(false)
const submitting = ref(false)
const currentOrder = ref<Order | null>(null)
const selectedItemId = ref<number | null>(null)
/** 重新提交模式下的原工单主键；null 表示新建模式 */
const editingTicketId = ref<number | null>(null)
const vouchers = ref<AfterSaleVoucher[]>([])
/** 必传凭证位已上传的凭证：slotKey -> 凭证 */
const slotVouchers = ref<Record<string, AfterSaleVoucher>>({})
/** 每次打开弹窗自增，用作凭证位组件的 key，保证重新打开时不残留上一次的上传列表 */
const openToken = ref(0)
const fileList = ref<any[]>([])
/** 大图预览（示例或已上传凭证），复用 FileViewer 的缩放与左右切换 */
const previewVisible = ref(false)
const previewFiles = ref<PreviewFile[]>([])
const previewIndex = ref(0)
const reasonOptions = ref<{ key: string; value: string }[]>([])
/** 凭证示例（字典 aus_drop_after_sale_example_imgs）；仅售后原因对应的必传凭证位会展示对应示例 */
const evidenceExamples = ref<EvidenceExample[]>([])
/** 仍在执行 http-request 上传的凭证数量；>0 时禁止提交（否则会漏掉尚未返回的凭证） */
const uploadingCount = ref(0)
/** 失败的上传次数：>0 时禁止提交，避免把少了凭证的申请发出去 */
const failedUploadCount = ref(0)
const form = reactive<{
  reason: number | null
  applyRemark: string
}>({
  reason: null,
  applyRemark: '',
})

const isResubmitMode = computed(() => editingTicketId.value !== null)
const dialogTitle = computed(() => (isResubmitMode.value ? t('afterSale.resubmitTitle') : t('afterSale.title')))
const submitButtonText = computed(() => (isResubmitMode.value ? t('afterSale.resubmit') : t('afterSale.submit')))

/** 当前售后原因对应的必传凭证位名称 */
const requiredSlots = computed(() => evidenceSlotsForReason(form.reason))
const hasRequiredSlots = computed(() => requiredSlots.value.length > 0)

/** 校验必传凭证位是否都已上传；返回第一个缺失的凭证位名称 */
function firstMissingSlot() {
  return requiredSlots.value.find((name) => !slotVouchers.value[evidenceSlotKey(name)]) || ''
}

function onSlotUploadStart() {
  uploadingCount.value += 1
}

function onSlotUploadSettle(failed: boolean) {
  uploadingCount.value = Math.max(0, uploadingCount.value - 1)
  if (failed) failedUploadCount.value += 1
  else failedUploadCount.value = 0
}

function getOrderNo(order: Order) {
  return order.orderId || '—'
}

function getBusinessOrderId(order: Order | null | undefined) {
  return String(order?.orderId || '').trim()
}

function getOrderItemPrimaryKey(item: OrderItem) {
  const id = Number((item as OrderItem & { id?: unknown }).id)
  return Number.isSafeInteger(id) && id > 0 ? id : null
}

function selectableAfterSaleItems(order: Order) {
  return order.items.filter((item) => getOrderItemPrimaryKey(item) !== null)
}

/** 当前选中的子订单；申请售后固定针对点击的那条子订单。 */
const selectedItem = computed<OrderItem | null>(() => {
  const order = currentOrder.value
  if (!order || selectedItemId.value === null) return null
  return selectableAfterSaleItems(order).find((item) => getOrderItemPrimaryKey(item) === selectedItemId.value) || null
})

const selectedSkuText = computed(() => selectedItem.value?.sku || '—')

async function loadReasonOptions() {
  if (reasonOptions.value.length) return
  try {
    reasonOptions.value = await fetchAfterSaleReasons() || []
  } catch {
    reasonOptions.value = []
  }
}

/** 凭证示例来自字典配置，取不到时静默降级为不展示示例（不阻塞申请流程）。 */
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

async function loadOrder(order: Order, item?: OrderItem) {
  const businessOrderId = getBusinessOrderId(order)
  if (!businessOrderId) {
    ElMessage.error(t('afterSale.invalidOrderPk'))
    return false
  }

  currentOrder.value = null
  selectedItemId.value = null
  editingTicketId.value = null
  dialogVisible.value = false
  vouchers.value = []
  slotVouchers.value = {}
  openToken.value += 1
  fileList.value = []
  uploadingCount.value = 0
  failedUploadCount.value = 0
  previewVisible.value = false
  previewFiles.value = []
  previewIndex.value = 0
  form.reason = null
  form.applyRemark = ''

  try {
    const [freshOrder] = await Promise.all([
      fetchOrderById(businessOrderId),
      loadReasonOptions(),
      loadEvidenceExamples(),
    ])
    const selectableItems = selectableAfterSaleItems(freshOrder)
    if (!selectableItems.length) {
      ElMessage.error(t('afterSale.noSelectableItem'))
      return false
    }
    // 优先使用点击的子订单，回退到原工单子订单，再回退到第一条
    const resolveItemId = (...candidates: unknown[]) => {
      for (const candidate of candidates) {
        const id = Number(candidate)
        if (Number.isSafeInteger(id) && id > 0
            && selectableItems.some((it) => getOrderItemPrimaryKey(it) === id)) {
          return id
        }
      }
      return getOrderItemPrimaryKey(selectableItems[0])
    }
    const targetItemId = resolveItemId(item ? getOrderItemPrimaryKey(item) : null)
    // 售后互斥按子订单判定：只查当前这条子订单是否已有未完结工单
    const activeTicket = targetItemId === null ? null : await fetchActiveAfterSale(targetItemId)
    if (activeTicket) {
      // 仅被驳回的工单可重新编辑提交；其它进行中状态仍拦截
      if (activeTicket.approvalStatus !== 'REJECTED') {
        ElMessage.warning(t('afterSale.alreadyExists'))
        return false
      }
      // 回填原工单内容进入重新编辑模式
      editingTicketId.value = Number(activeTicket.id)
      currentOrder.value = freshOrder
      selectedItemId.value = targetItemId
      form.reason = activeTicket.reason == null ? null : Number(activeTicket.reason)
      form.applyRemark = activeTicket.applyRemark || ''
      const existingVouchers = (activeTicket.vouchers || []).map((v) => ({
        mediaType: v.mediaType,
        url: v.url,
        originalFilename: v.originalFilename,
        fileSize: Number(v.fileSize) || 0,
        contentType: v.contentType || '',
        slotKey: v.slotKey || null,
        sortOrder: Number(v.sortOrder) || 0,
      } as AfterSaleVoucher))
      // 必传凭证位凭证与通用凭证分开回填，凭证位才能显示为已上传
      const restoredSlots: Record<string, AfterSaleVoucher> = {}
      const generalVouchers: AfterSaleVoucher[] = []
      for (const voucher of existingVouchers) {
        if (voucher.slotKey) restoredSlots[voucher.slotKey] = voucher
        else generalVouchers.push(voucher)
      }
      slotVouchers.value = restoredSlots
      vouchers.value = generalVouchers.map((v, sortOrder) => ({...v, sortOrder}))
      fileList.value = generalVouchers.map((v) => ({
        name: v.originalFilename || v.url,
        url: v.url,
        status: 'success',
        response: v,
      }))
      dialogVisible.value = true
      return true
    }
    currentOrder.value = freshOrder
    selectedItemId.value = targetItemId
    vouchers.value = []
    fileList.value = []
    dialogVisible.value = true
    return true
  } catch {
    ElMessage.error(t('afterSale.checkFailed'))
    return false
  }
}

/**
 * el-upload 的自定义上传实现。
 * 返回 Promise 时 el-upload 会自行 `request.then(options.onSuccess, options.onError)`（见 upload-content 的 doUpload），
 * 因此这里**不能**再手动调用 onSuccess：`handleSuccess` 会把 `file.response` 覆盖成 Promise 的解析值（undefined），
 * 导致删除/预览时拿不到 OSS 地址。返回凭证对象即由 el-upload 写入 file.response，抛错则走 onError。
 */
async function uploadAfterSaleFile(options: any) {
  uploadingCount.value += 1
  try {
    const uploadFile = await compressAfterSaleImage(options.file as File)
    const voucher = await uploadAfterSaleEvidence(uploadFile)
    const saved = {...voucher, sortOrder: vouchers.value.length}
    vouchers.value.push(saved)
    // 上传成功即视为这一轮凭证已补齐，清掉之前的失败标记
    failedUploadCount.value = 0
    return saved
  } catch (error) {
    failedUploadCount.value += 1
    throw error
  } finally {
    uploadingCount.value = Math.max(0, uploadingCount.value - 1)
  }
}

function removeAfterSaleEvidence(file: any) {
  const url = file.response?.url || file.url
  vouchers.value = vouchers.value
      .filter((voucher) => voucher.url !== url)
      .map((voucher, sortOrder) => ({...voucher, sortOrder}))
}

/** 打开大图预览：在当前已上传凭证中左右切换。 */
function previewAfterSaleEvidence(file: any) {
  const url = file.response?.url || file.url
  if (!url) return
  const files = fileList.value
      .map((entry) => {
        const response = entry.response
        const isVideo = response?.mediaType === 'VIDEO' || entry.raw?.type?.startsWith('video/')
        return {
          fileUrl: String(response?.url || entry.url || ''),
          fileName: String(response?.originalFilename || entry.name || ''),
          fileType: isVideo ? 'video' : 'image',
        } as PreviewFile
      })
      .filter((item) => !!item.fileUrl)
  const index = files.findIndex((item) => item.fileUrl === url)
  previewFiles.value = files
  previewIndex.value = index < 0 ? 0 : index
  previewVisible.value = true
}

async function submitAfterSale() {
  const orderId = getBusinessOrderId(currentOrder.value)
  const orderItemId = selectedItemId.value
  if (!orderId || !orderItemId) {
    ElMessage.warning(t('afterSale.noOrderItem'))
    return
  }
  if (form.reason === null || form.reason === undefined) {
    ElMessage.warning(t('afterSale.reasonRequired'))
    return
  }
  if (!form.applyRemark) {
    ElMessage.warning(t('afterSale.applyRemarkRequired'))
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
  const missingSlot = firstMissingSlot()
  if (missingSlot) {
    ElMessage.warning(t('afterSale.evidenceSlotRequiredHint', {name: missingSlot}))
    return
  }
  // 必传凭证位排在前面，通用凭证随后
  const slotList = requiredSlots.value
      .map((name) => slotVouchers.value[evidenceSlotKey(name)])
      .filter((voucher): voucher is AfterSaleVoucher => !!voucher)
  const submitVouchers = [...slotList, ...vouchers.value].map((voucher, sortOrder) => ({...voucher, sortOrder}))
  submitting.value = true
  try {
    const payload = {
      orderId,
      orderItemId,
      reason: form.reason,
      applyRemark: form.applyRemark.trim() || undefined,
      vouchers: submitVouchers,
    }
    if (editingTicketId.value !== null) {
      await resubmitAfterSale(editingTicketId.value, payload)
    } else {
      await createAfterSale(payload)
    }
    dialogVisible.value = false
    ElMessage.success(editingTicketId.value !== null ? t('afterSale.resubmitSuccess') : t('afterSale.submitSuccess'))
  } finally {
    submitting.value = false
  }
}

async function open(order: Order, item?: OrderItem) {
  await loadOrder(order, item)
}

defineExpose<AfterSaleApplyDialogExpose>({open})
</script>

<style scoped>
.evidence-field {
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: 100%;
}

.evidence-generic {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.evidence-generic__title {
  font-size: 13px;
  font-weight: 500;
  color: var(--el-text-color-primary);
}

.evidence-requirement {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-color-warning);
}
</style>


