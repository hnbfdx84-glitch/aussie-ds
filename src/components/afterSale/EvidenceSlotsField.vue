<template>
  <div v-if="slots.length" class="evidence-slots">
    <div class="evidence-slots__header">
      <span class="evidence-slots__title">{{ t('afterSale.evidenceExamples') }}</span>
      <span class="evidence-slots__hint">{{ t('afterSale.evidenceExamplesHint') }}</span>
    </div>
    <div class="evidence-slots__list">
      <div v-for="slot in slots" :key="slot.key" class="evidence-slot">
        <div class="evidence-slot__head">
          <span class="evidence-slot__name">{{ slot.name }}</span>
          <el-tag size="small" type="danger" effect="plain">{{ t('afterSale.evidenceSlotRequired') }}</el-tag>
        </div>
        <div class="evidence-slot__body">
          <button
              v-if="slot.example"
              type="button"
              class="evidence-slot__example"
              @click="openExamplePreview(slot.key)"
          >
            <video
                v-if="slot.example.isVideo"
                :src="`${slot.example.url}#t=0.1`"
                preload="metadata"
                muted
                playsinline
                class="evidence-slot__media"
            ></video>
            <img v-else :src="slot.example.url" :alt="slot.name" class="evidence-slot__media"/>
            <span class="evidence-slot__example-label">{{ t('afterSale.evidenceSlotExample') }}</span>
          </button>
          <div v-else class="evidence-slot__example-empty">{{ t('afterSale.evidenceExamplesEmpty') }}</div>
          <!-- 该凭证位已上传 1 张图片后隐藏图片添加入口，删除后重新显示 -->
          <div class="evidence-slot__upload" :class="{'evidence-slot__upload--filled': isSlotFilled(slot)}">
            <el-upload
                action="#"
                v-model:file-list="fileLists[slot.key]"
                :http-request="(options: any) => uploadSlotFile(slot, options)"
                :on-remove="() => removeSlotFile(slot)"
                :on-preview="() => previewSlotFile(slot)"
                :limit="1"
                accept="image/jpeg,image/png,image/webp"
                list-type="picture-card"
            >
              <el-icon>
                <Plus/>
              </el-icon>
            </el-upload>
          </div>
        </div>
      </div>
    </div>
  </div>

  <FileViewer v-model="previewVisible" :file-array="previewFiles" :initial-index="previewIndex"/>
</template>

<script setup lang="ts">
import {computed, reactive, ref, watch} from 'vue'
import {useI18n} from 'vue-i18n'
import {Plus} from '@element-plus/icons-vue'
import {uploadAfterSaleEvidence} from '@/api/afterSale'
import FileViewer from '@/components/file/FileViewer.vue'
import type {EvidenceExample} from '@/utils/afterSaleEvidence'
import {compressAfterSaleImage, evidenceSlotKey, evidenceSlotsForReason, findEvidenceExample,} from '@/utils/afterSaleEvidence'
import type {AfterSaleVoucher} from '@/types/afterSale'

/** FileViewer 支持的文件类型，凭证只有图片和视频两种 */
type PreviewFile = { fileUrl: string; fileName: string; fileType: 'image' | 'video' }

/** 凭证位视图：名称 + 标识 + 同名示例 + 已上传凭证 */
interface EvidenceSlotView {
  name: string
  key: string
  example: EvidenceExample | null
  voucher: AfterSaleVoucher | null
}

const props = defineProps<{
  /** 当前售后原因；决定展示哪些必传凭证位 */
  reason: number | null
  /** 字典 aus_drop_after_sale_example_imgs 解析出的凭证示例 */
  examples: EvidenceExample[]
  /** 已上传的凭证位凭证：slotKey -> 凭证 */
  vouchers: Record<string, AfterSaleVoucher>
}>()

const emit = defineEmits<{
  (e: 'update:vouchers', value: Record<string, AfterSaleVoucher>): void
  (e: 'upload-start'): void
  (e: 'upload-settle', failed: boolean): void
}>()

const {t} = useI18n()

/** el-upload 的 file-list 由每个凭证位各自维护 */
const fileLists = reactive<Record<string, any[]>>({})
const previewVisible = ref(false)
const previewFiles = ref<PreviewFile[]>([])
const previewIndex = ref(0)

const slots = computed<EvidenceSlotView[]>(() => evidenceSlotsForReason(props.reason).map((name) => {
  const key = evidenceSlotKey(name)
  return {
    name,
    key,
    example: findEvidenceExample(props.examples, name),
    voucher: props.vouchers[key] || null,
  }
}))

/** 凭证位与已上传凭证的签名；变化时同步 el-upload 的 file-list */
const slotSignature = computed(() => slots.value.map((slot) => `${slot.key}:${slot.voucher?.url || ''}`).join('|'))

// 售后原因变化时清理旧凭证位的上传列表；已有凭证（编辑 / 重新提交回填）回填到对应凭证位
watch(slotSignature, () => {
  const keys = new Set(slots.value.map((slot) => slot.key))
  for (const key of Object.keys(fileLists)) {
    if (!keys.has(key)) delete fileLists[key]
  }
  for (const slot of slots.value) {
    if (slot.voucher && !fileLists[slot.key]?.length) {
      fileLists[slot.key] = [{
        name: slot.voucher.originalFilename || slot.voucher.url,
        url: slot.voucher.url,
        status: 'success',
        response: slot.voucher,
      }]
    }
  }
}, {immediate: true})

/**
 * 凭证位是否已上传图片（含上传中）：上传成功后隐藏该凭证位的图片添加入口，删除后重新显示。
 * 上传失败时 el-upload 会自行把失败文件移出 file-list，入口随之恢复。
 */
function isSlotFilled(slot: EvidenceSlotView) {
  return !!slot.voucher || !!fileLists[slot.key]?.length
}

/**
 * 凭证位上传：返回 Promise 时 el-upload 会自行调用 onSuccess/onError，
 * 返回凭证对象即由 el-upload 写入 file.response，删除 / 预览时才能拿到 OSS 地址。
 */
async function uploadSlotFile(slot: EvidenceSlotView, options: any) {
  emit('upload-start')
  try {
    const uploadFile = await compressAfterSaleImage(options.file as File)
    const voucher = await uploadAfterSaleEvidence(uploadFile)
    const saved = {...voucher, slotKey: slot.key}
    emit('update:vouchers', {...props.vouchers, [slot.key]: saved})
    emit('upload-settle', false)
    return saved
  } catch (error) {
    emit('upload-settle', true)
    throw error
  }
}

function removeSlotFile(slot: EvidenceSlotView) {
  const next = {...props.vouchers}
  delete next[slot.key]
  emit('update:vouchers', next)
  fileLists[slot.key] = []
}

/** 打开大图预览：在当前售后原因的示例中左右切换，并由 FileViewer 提供缩放。 */
function openExamplePreview(slotKey: string) {
  const matched = slots.value.filter((slot) => slot.example)
  if (!matched.length) return
  previewFiles.value = matched.map((slot) => ({
    fileUrl: slot.example!.url,
    fileName: slot.name,
    fileType: slot.example!.isVideo ? 'video' : 'image',
  }))
  previewIndex.value = Math.max(0, matched.findIndex((slot) => slot.key === slotKey))
  previewVisible.value = true
}

/** 打开大图预览：查看该凭证位已上传的图片。 */
function previewSlotFile(slot: EvidenceSlotView) {
  const voucher = props.vouchers[slot.key]
  if (!voucher?.url) return
  previewFiles.value = [{fileUrl: voucher.url, fileName: voucher.originalFilename || slot.name, fileType: 'image'}]
  previewIndex.value = 0
  previewVisible.value = true
}
</script>

<style scoped>
.evidence-slots {
  padding: 10px 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;
  background: var(--el-fill-color-lighter);
}

.evidence-slots__header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
}

.evidence-slots__title {
  font-size: 13px;
  font-weight: 500;
  color: var(--el-text-color-primary);
}

.evidence-slots__hint {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.evidence-slots__list {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
}

.evidence-slot {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.evidence-slot__head {
  display: flex;
  align-items: center;
  gap: 6px;
}

.evidence-slot__name {
  font-size: 13px;
  font-weight: 500;
  color: var(--el-text-color-primary);
}

.evidence-slot__body {
  display: flex;
  align-items: center;
  gap: 12px;
}

.evidence-slot__example {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  width: 84px;
  padding: 0;
  border: none;
  background: none;
  cursor: pointer;
}

.evidence-slot__media {
  display: block;
  width: 72px;
  height: 72px;
  object-fit: cover;
  border: 1px solid var(--el-border-color);
  border-radius: 4px;
  background: var(--el-fill-color-blank);
  transition: border-color 0.2s;
}

.evidence-slot__example:hover .evidence-slot__media {
  border-color: var(--el-color-primary);
}

.evidence-slot__example-label,
.evidence-slot__example-empty {
  max-width: 84px;
  overflow: hidden;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.evidence-slot__example-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 72px;
  height: 72px;
  border: 1px dashed var(--el-border-color);
  border-radius: 4px;
  text-align: center;
  white-space: normal;
}

/* 该凭证位已上传 1 张图片：隐藏图片添加入口（.el-upload--picture-card 即 el-upload 的添加按钮），删除后重新显示 */
.evidence-slot__upload--filled :deep(.el-upload--picture-card) {
  display: none;
}
</style>
