<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { Delete, Document, Plus, ZoomIn } from '@element-plus/icons-vue'
import type { UploadRawFile } from 'element-plus'
import { isApiSuccess } from '@/utils/apiResult'
import { useI18n } from 'vue-i18n'
const props = withDefaults(
  defineProps<{
    modelValue?: string
    label: string
    hint?: string
    accept?: string
    disabled?: boolean
  }>(),
  {
    modelValue: '',
    hint: '',
    accept: '.jpg,.jpeg,.png,.webp,.pdf',
    disabled: false,
  },
)
const { t } = useI18n()
const emit = defineEmits<{
  'update:modelValue': [url: string]
  preview: [url: string]
}>()

const UPLOAD_ACTION = '/ds/mallapi/common/uploadFile/upload'
const uploading = ref(false)
const objectUrl = ref('')
const localPdfFile = ref<File | null>(null)

const displayUrl = computed(() => props.modelValue || objectUrl.value)
const hasFile = computed(() => Boolean(displayUrl.value))
const isPdf = computed(() => {
  if (localPdfFile.value?.type === 'application/pdf') return true
  const name = localPdfFile.value?.name || ''
  if (/\.pdf$/i.test(name)) return true
  const value = displayUrl.value
  return /\.pdf(?:$|[?#])/i.test(value)
})

const resolvedHint = computed(() => props.hint || t('docUpload.defaultHint'))


watch(
  () => props.modelValue,
  (url) => {
    if (url && objectUrl.value) {
      if (objectUrl.value.startsWith('blob:')) URL.revokeObjectURL(objectUrl.value)
      objectUrl.value = ''
    }
  },
)

function beforeUpload(file: UploadRawFile) {
  const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'application/pdf']
  const name = file.name.toLowerCase()
  const typeOk = allowedTypes.includes(file.type) || /\.(jpe?g|png|webp|pdf)$/i.test(name)
  if (!typeOk) {
    ElMessage.error(t('docUpload.invalidType'))
    return false
  }
  if (file.size / 1024 / 1024 >= 10) {
    ElMessage.error(t('docUpload.fileTooLarge'))
    return false
  }
  uploading.value = true
  if (objectUrl.value.startsWith('blob:')) URL.revokeObjectURL(objectUrl.value)
  const pdf = file.type === 'application/pdf' || name.endsWith('.pdf')
  if (pdf) {
    localPdfFile.value = file
    objectUrl.value = file.name
  } else {
    localPdfFile.value = null
    objectUrl.value = URL.createObjectURL(file)
  }
  return true
}

function onSuccess(response: { code?: number; data?: string; message?: string }) {
  uploading.value = false
  if (isApiSuccess(response.code) || response.code === 200) {
    const url = response.data || ''
    if (!url) {
      ElMessage.error(t('docUpload.uploadNoUrl'))
      clearLocalOnly()
      return
    }
    if (objectUrl.value.startsWith('blob:')) URL.revokeObjectURL(objectUrl.value)
    objectUrl.value = ''
    emit('update:modelValue', url)
    ElMessage.success(t('docUpload.uploadSuccess'))
  } else {
    clearLocalOnly()
    ElMessage.error(response.message || t('docUpload.uploadFailed'))
  }
}


function onError() {
  uploading.value = false
  clearLocalOnly()
  ElMessage.error(t('docUpload.uploadFailedRetry'))
}

function onExceed() {
  ElMessage.warning(t('docUpload.singleFileOnly'))
}

function clearLocalOnly() {
  if (objectUrl.value.startsWith('blob:')) URL.revokeObjectURL(objectUrl.value)
  objectUrl.value = ''
  localPdfFile.value = null
}

function clearFile() {
  clearLocalOnly()
  emit('update:modelValue', '')
}

function openPreview() {
  if (!props.modelValue) return
  // 方案1：PDF 新窗口打开；图片交给父组件预览
  if (isPdf.value) {
    window.open(props.modelValue, '_blank', 'noopener,noreferrer')
    return
  }
  emit('preview', props.modelValue)
}
</script>

<template>
  <div class="doc-upload" :class="{ 'is-filled': hasFile, 'is-uploading': uploading }">
    <div class="doc-upload__label">
      {{ label }}
      <span class="required-star">*</span>
    </div>

    <div v-if="hasFile && !uploading" class="doc-upload__box is-preview">
      <img v-if="!isPdf" :src="displayUrl" class="doc-upload__image" :alt="t('docUpload.uploadedFile')" />      <div v-else class="doc-upload__pdf">
        <el-icon :size="40"><Document /></el-icon>
        <span>{{ t('docUpload.pdfUploaded') }}</span>
        <small>{{ t('docUpload.pdfPreviewHint') }}</small>
      </div>
      <div class="doc-upload__actions">
        <button type="button" class="doc-upload__action" :title="t('docUpload.preview')" @click="openPreview">
          <el-icon><ZoomIn /></el-icon>
        </button>
        <button
          v-if="!disabled"
          type="button"
          class="doc-upload__action is-danger"
          :title="t('docUpload.deleteHint')"
          @click="clearFile"
        >
          <el-icon><Delete /></el-icon>
        </button>
      </div>
    </div>

    <el-upload
      v-else
      class="doc-upload__el"
      drag
      :action="UPLOAD_ACTION"
      :show-file-list="false"
      :limit="1"
      :disabled="disabled || uploading"
      :accept="accept"
      :before-upload="beforeUpload"
      :on-success="onSuccess"
      :on-error="onError"
      :on-exceed="onExceed"
    >
      <div class="doc-upload__box is-empty">
        <template v-if="uploading">
          <div class="doc-upload__loading">
            <img v-if="objectUrl && !isPdf" :src="objectUrl" class="doc-upload__image is-blur" alt="" />
            <div class="doc-upload__mask">{{ t('docUpload.uploading') }}</div>
          </div>
        </template>
        <template v-else>
          <el-icon class="doc-upload__plus"><Plus /></el-icon>
          <p class="doc-upload__title">{{ t('docUpload.dragTitle') }}</p>
          <p class="doc-upload__hint">{{ resolvedHint }}</p>
        </template>
      </div>
    </el-upload>
  </div>
</template>

<style scoped lang="scss">
.required-star {
  color: #ef4444;
  margin-left: 2px;
}

.doc-upload {
  width: 100%;

  &__label {
    font-size: 14px;
    font-weight: 550;
    color: #1f2937;
    margin-bottom: 10px;
  }

  &__el {
    width: 100%;

    :deep(.el-upload) {
      width: 100%;
      display: block;
    }

    :deep(.el-upload-dragger) {
      width: 100%;
      height: auto;
      padding: 0;
      border: none;
      border-radius: 12px;
      background: transparent;
    }
  }

  &__box {
    position: relative;
    width: 100%;
    height: 176px;
    border-radius: 14px;
    overflow: hidden;
    border: 1.5px dashed #c5d0e0;
    background: #fff;
    transition: border-color 0.2s, background 0.2s, box-shadow 0.2s;

    &.is-empty:hover {
      border-color: #2563eb;
      background: #f8fbff;
      box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.08);
    }

    &.is-preview {
      border-style: solid;
      border-color: #93c5fd;
      background: #f8fafc;
    }
  }

  &.is-filled &__box.is-preview {
    box-shadow: 0 1px 2px rgba(37, 99, 235, 0.06);
  }

  &__plus {
    font-size: 24px;
    color: #2563eb;
    margin-bottom: 8px;
  }

  &__title {
    margin: 0;
    font-size: 14px;
    font-weight: 600;
    color: #334155;
  }

  &__hint {
    margin: 6px 0 0;
    font-size: 13px;
    color: #94a3b8;
    line-height: 1.45;
  }

  &__box.is-empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 16px;
  }

  &__image {
    width: 100%;
    height: 100%;
    object-fit: contain;
    display: block;
    background: #f1f5f9;

    &.is-blur {
      filter: blur(2px) brightness(0.85);
    }
  }

  &__pdf {
    height: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 6px;
    color: #475569;
    background: linear-gradient(180deg, #f8fafc, #eef2ff);

    span {
      font-size: 14px;
      font-weight: 600;
    }

    small {
      font-size: 13px;
      color: #94a3b8;
    }
  }

  &__loading {
    position: absolute;
    inset: 0;
  }

  &__mask {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    background: rgba(15, 23, 42, 0.5);
    color: #fff;
    font-size: 14px;
    font-weight: 500;
  }

  &__actions {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 12px;
    background: rgba(15, 23, 42, 0.42);
    opacity: 0;
    transition: opacity 0.2s;
  }

  &__box.is-preview:hover &__actions {
    opacity: 1;
  }

  &__action {
    width: 42px;
    height: 42px;
    border: none;
    border-radius: 50%;
    background: rgba(255, 255, 255, 0.96);
    color: #1f2937;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    font-size: 16px;
    transition: transform 0.15s;

    &:hover {
      transform: scale(1.06);
    }

    &.is-danger {
      color: #dc2626;
    }
  }
}

@media (max-width: 768px) {
  .doc-upload__box {
    height: 156px;
  }
}
</style>
