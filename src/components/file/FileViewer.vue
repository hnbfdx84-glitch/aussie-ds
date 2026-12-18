
<template>
  <el-dialog
    v-model="dialogVisible"
    :title="currentFile.fileName || t('fileViewer.attachmentPreview')"
    width="60%"
    append-to-body
    destroy-on-close
    :before-close="closeDialog"
    class="file-viewer-dialog"
  >
    <div class="file-viewer-container">
      <div class="navigation-arrows" v-if="fileInfoArray.length > 1">
        <el-button
          @click="prevFile"
          :disabled="currentIndex === 0"
          class="nav-arrow nav-arrow-left"
          circle
        >
          <el-icon><ArrowLeft /></el-icon>
        </el-button>
        <el-button
          @click="nextFile"
          :disabled="currentIndex === fileInfoArray.length - 1"
          class="nav-arrow nav-arrow-right"
          circle
        >
          <el-icon><ArrowRight /></el-icon>
        </el-button>
      </div>

      <div class="file-counter" v-if="fileInfoArray.length > 1">
        {{ currentIndex + 1 }} / {{ fileInfoArray.length }}
      </div>

      <div v-if="isCurrentImage" class="image-container">
        <div
            ref="imageViewport"
            class="image-viewport"
            :class="{'is-dragging': imageDragging}"
            @mousedown="onImageDragStart"
            @wheel.prevent="onImageWheel"
        >
          <img
              :src="currentFile.fileUrl"
              :alt="currentFile.fileName"
              :style="imageStyle"
              class="preview-image"
              draggable="false"
          />
        </div>
        <div class="image-toolbar">
          <el-button
              size="small"
              circle
              :disabled="imageScale <= IMAGE_MIN_SCALE"
              :title="t('fileViewer.zoomOut')"
              @click="zoomImage(-IMAGE_SCALE_STEP)"
          >
            <el-icon>
              <ZoomOut/>
            </el-icon>
          </el-button>
          <span class="image-toolbar__scale">{{ Math.round(imageScale * 100) }}%</span>
          <el-button
              size="small"
              circle
              :disabled="imageScale >= IMAGE_MAX_SCALE"
              :title="t('fileViewer.zoomIn')"
              @click="zoomImage(IMAGE_SCALE_STEP)"
          >
            <el-icon>
              <ZoomIn/>
            </el-icon>
          </el-button>
          <el-button
              size="small"
              circle
              :disabled="imageScale === 1"
              :title="t('fileViewer.resetZoom')"
              @click="resetImageZoom"
          >
            <el-icon>
              <RefreshLeft/>
            </el-icon>
          </el-button>
        </div>
      </div>
      <div v-else-if="isCurrentPdf"  class="pdf-container" >
        <iframe
            v-if="pdfFrameSrc"
            :src="pdfFrameSrc"
            class="preview-pdf"
            frameborder="0"
            :title="currentFile.fileName || t('fileViewer.pdfFile')"
        ></iframe>
        <div v-else class="file-info">
          <el-icon :size="60"><Document /></el-icon>
          <p>{{ currentFile.fileName || t('fileViewer.pdfFile') }}</p>
          <p>{{ t('fileViewer.pdfHint') }}</p>
          <div class="file-info__actions">
            <el-button type="primary" @click="openInNewWindow">{{ t('fileViewer.openNewWindow') }}</el-button>
          </div>
        </div>
      </div>
      <div v-else-if="isCurrentVideo" class="video-container">
        <video :src="currentFile.fileUrl" controls class="preview-video">
          {{ t('fileViewer.videoNotSupported') }}
        </video>
      </div>
      <div v-else-if="isCurrentAudio" class="audio-container">
        <audio :src="currentFile.fileUrl" controls class="preview-audio">
          {{ t('fileViewer.audioNotSupported') }}
        </audio>
      </div>
      <div v-else-if="isCurrentDoc || isCurrentXlsx || isCurrentPpt" class="office-container">
        <iframe
          :src="`https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(currentFile.fileUrl)}`"
          class="preview-office"
          title="Office Preview"
        />
      </div>
      <div v-else class="file-info">
        <el-icon :size="60"><Document /></el-icon>
        <p>{{ currentFile.fileName || t('fileViewer.unknownFile') }}</p>
        <p>{{ t('fileViewer.cannotPreview') }}</p>
        <div class="file-info__actions">
          <el-button type="primary" @click="openInNewWindow">{{ t('fileViewer.openNewWindow') }}</el-button>
          <el-button @click="downloadFile">{{ t('fileViewer.downloadFile') }}</el-button>
        </div>
      </div>
    </div>

    <template #footer>
      <span class="dialog-footer">
        <el-button v-if="isCurrentPdf" type="primary" @click="openInNewWindow">{{ t('fileViewer.openNewWindow') }}</el-button>
        <el-button @click="closeDialog">{{ t('fileViewer.close') }}</el-button>
      </span>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import {computed, onBeforeUnmount, ref, watch} from 'vue'
import {ArrowLeft, ArrowRight, Document, RefreshLeft, ZoomIn, ZoomOut} from '@element-plus/icons-vue'
import {useI18n} from 'vue-i18n'

const { t } = useI18n()
interface FileInfo {
  fileUrl: string
  fileName?: string
  fileType?: 'image' | 'pdf' | 'video' | 'audio' | 'doc' | 'xlsx' | 'ppt'
}

interface Props {
  modelValue: boolean
  fileArray: Array<string | FileInfo>
  initialIndex?: number
}

interface Emits {
  (e: 'update:modelValue', value: boolean): void
  (e: 'close'): void
}

const props = withDefaults(defineProps<Props>(), {
  initialIndex: 0,
})

const emit = defineEmits<Emits>()

const dialogVisible = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value),
})

function getUrlPath(url: string): string {
  try {
    return decodeURIComponent(new URL(url, window.location.origin).pathname.toLowerCase())
  } catch {
    return decodeURIComponent(String(url || '').split('?')[0].split('#')[0].toLowerCase())
  }
}

function matchExt(source: string, extensions: string[]): boolean {
  const text = String(source || '').toLowerCase()
  if (!text) return false
  if (extensions.some((ext) => text.endsWith(ext))) return true
  return extensions.some((ext) => {
    const escaped = ext.replace('.', '\\.')
    return new RegExp(`${escaped}(?:$|[?#])`, 'i').test(text)
  })
}

function hasExtension(url: string, fileName: string | undefined, extensions: string[]): boolean {
  return matchExt(getUrlPath(url), extensions) || matchExt(url, extensions) || matchExt(fileName || '', extensions)
}

const fileInfoArray = computed(() => {
  return props.fileArray.map((item) => {
    if (typeof item === 'string') {
      return {
        fileUrl: item,
        fileName: getFileNameFromUrl(item),
      } as FileInfo
    }
    return {
      ...item,
      fileName: item.fileName || getFileNameFromUrl(item.fileUrl),
    }
  })
})

const currentIndex = ref(props.initialIndex)

watch(
  () => [props.modelValue, props.initialIndex] as const,
  ([visible]) => {
    if (visible) currentIndex.value = props.initialIndex
  },
)

const currentFile = computed(() => {
  return fileInfoArray.value[currentIndex.value] || { fileUrl: '', fileName: '' }
})

const pdfFrameSrc = computed(() => {
  const url = currentFile.value.fileUrl
  if (!url) return ''
  if (url.includes('#')) return url
  return `${url}#view=FitH&toolbar=1`
})

/* 图片缩放：scale=1 表示自适应显示，放大后超出视口的部分通过滚动/拖拽查看 */
const IMAGE_MIN_SCALE = 0.25
const IMAGE_MAX_SCALE = 4
const IMAGE_SCALE_STEP = 0.25
const imageScale = ref(1)
const imageDragging = ref(false)
const imageViewport = ref<HTMLElement | null>(null)
let imageDragOrigin = {x: 0, y: 0, left: 0, top: 0}

/** 用宽高百分比（而非 transform）做缩放，超出视口时才能正常滚动/拖拽 */
const imageStyle = computed(() => ({
  width: `${imageScale.value * 100}%`,
  height: `${imageScale.value * 100}%`,
}))

function zoomImage(delta: number) {
  const next = imageScale.value + delta
  imageScale.value = Math.min(IMAGE_MAX_SCALE, Math.max(IMAGE_MIN_SCALE, Number(next.toFixed(2))))
}

function resetImageZoom() {
  imageScale.value = 1
}

function onImageWheel(event: WheelEvent) {
  zoomImage(event.deltaY < 0 ? IMAGE_SCALE_STEP : -IMAGE_SCALE_STEP)
}

function onImageDragStart(event: MouseEvent) {
  const viewport = imageViewport.value
  if (!viewport || imageScale.value <= 1) return
  event.preventDefault()
  imageDragging.value = true
  imageDragOrigin = {
    x: event.clientX,
    y: event.clientY,
    left: viewport.scrollLeft,
    top: viewport.scrollTop,
  }
  window.addEventListener('mousemove', onImageDragMove)
  window.addEventListener('mouseup', onImageDragEnd)
}

function onImageDragMove(event: MouseEvent) {
  const viewport = imageViewport.value
  if (!imageDragging.value || !viewport) return
  viewport.scrollLeft = imageDragOrigin.left - (event.clientX - imageDragOrigin.x)
  viewport.scrollTop = imageDragOrigin.top - (event.clientY - imageDragOrigin.y)
}

function onImageDragEnd() {
  imageDragging.value = false
  window.removeEventListener('mousemove', onImageDragMove)
  window.removeEventListener('mouseup', onImageDragEnd)
}

// 切换文件或重新打开时回到自适应大小
watch(
    () => [props.modelValue, currentIndex.value] as const,
    () => {
      resetImageZoom()
    },
)

onBeforeUnmount(onImageDragEnd)

const isCurrentImage = computed(() => {
  if (currentFile.value.fileType === 'image') return true
  if (currentFile.value.fileType) return false
  return hasExtension(currentFile.value.fileUrl, currentFile.value.fileName, [
    '.jpg', '.jpeg', '.png', '.webp', '.gif', '.bmp', '.svg',
  ])
})

const isCurrentPdf = computed(() => {
  console.log(currentFile.value.fileType)
  if (currentFile.value.fileType === 'pdf') return true
  if (currentFile.value.fileType) return false
  return hasExtension(currentFile.value.fileUrl, currentFile.value.fileName, ['.pdf'])
})

const isCurrentVideo = computed(() => {
  if (currentFile.value.fileType === 'video') return true
  if (currentFile.value.fileType) return false
  return hasExtension(currentFile.value.fileUrl, currentFile.value.fileName, [
    '.mp4', '.avi', '.mov', '.wmv', '.flv', '.webm',
  ])
})

const isCurrentAudio = computed(() => {
  if (currentFile.value.fileType === 'audio') return true
  if (currentFile.value.fileType) return false
  return hasExtension(currentFile.value.fileUrl, currentFile.value.fileName, [
    '.mp3', '.wav', '.ogg', '.flac', '.aac',
  ])
})

const isCurrentDoc = computed(() => {
  if (currentFile.value.fileType === 'doc') return true
  if (currentFile.value.fileType) return false
  return hasExtension(currentFile.value.fileUrl, currentFile.value.fileName, ['.doc', '.docx'])
})

const isCurrentXlsx = computed(() => {
  if (currentFile.value.fileType === 'xlsx') return true
  if (currentFile.value.fileType) return false
  return hasExtension(currentFile.value.fileUrl, currentFile.value.fileName, ['.xls', '.xlsx'])
})

const isCurrentPpt = computed(() => {
  if (currentFile.value.fileType === 'ppt') return true
  if (currentFile.value.fileType) return false
  return hasExtension(currentFile.value.fileUrl, currentFile.value.fileName, ['.ppt', '.pptx'])
})

function getFileNameFromUrl(url: string): string {
  const path = getUrlPath(url)
  const segments = path.split('/')
  return segments[segments.length - 1] || t('fileViewer.unknownFile')
}

const closeDialog = () => {
  emit('update:modelValue', false)
  emit('close')
}

const openInNewWindow = () => {
  if (!currentFile.value.fileUrl) return
  window.open(currentFile.value.fileUrl, '_blank', 'noopener,noreferrer')
}

const downloadFile = () => {
  const link = document.createElement('a')
  link.href = currentFile.value.fileUrl
  link.download = currentFile.value.fileName || getFileNameFromUrl(currentFile.value.fileUrl)
  link.target = '_blank'
  link.rel = 'noopener noreferrer'
  link.click()
}

const prevFile = () => {
  if (currentIndex.value > 0) currentIndex.value--
}

const nextFile = () => {
  if (currentIndex.value < fileInfoArray.value.length - 1) currentIndex.value++
}
</script>

<style scoped lang="scss">
.file-viewer-dialog {
  :deep(.el-dialog) {
    max-width: 96vw;
    margin: 20px auto;
  }

  :deep(.el-dialog__body) {
    padding: 20px;
  }
}

.file-viewer-container {
  position: relative;
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 60vh;
}

.navigation-arrows {
  position: absolute;
  top: 50%;
  left: 0;
  right: 0;
  transform: translateY(-50%);
  display: flex;
  justify-content: space-between;
  padding: 0 10px;
  z-index: 10;
  pointer-events: none;

  .nav-arrow {
    pointer-events: auto;
  }
}

.file-counter {
  position: absolute;
  top: 10px;
  right: 10px;
  background: rgba(0, 0, 0, 0.6);
  color: white;
  padding: 4px 12px;
  border-radius: 12px;
  font-size: 13px;
  z-index: 10;
}

.image-container {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  width: 100%;
}

.image-viewport {
  display: flex;
  width: 100%;
  height: 60vh;
  overflow: auto;
  border-radius: 8px;
  background: var(--el-fill-color-lighter, #f5f7fa);
  cursor: grab;

  &.is-dragging {
    cursor: grabbing;
  }

  .preview-image {
    flex: none;
    margin: auto;
    object-fit: contain;
    user-select: none;
  }
}

.image-toolbar {
  display: flex;
  align-items: center;
  gap: 8px;

  &__scale {
    min-width: 48px;
    text-align: center;
    font-size: 13px;
    color: var(--el-text-color-regular);
  }
}

.video-container {
  width: 100%;
  text-align: center;

  .preview-video {
    max-width: 100%;
    max-height: 60vh;
    border-radius: 8px;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
  }
}

.audio-container {
  width: 100%;
  text-align: center;
  padding: 20px;

  .preview-audio {
    width: 100%;
    max-width: 600px;
  }
}

.office-container {
  width: 100%;
  text-align: center;

  .preview-office {
    width: 100%;
    height: 60vh;
    border: none;
    border-radius: 8px;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
  }
}

.pdf-container {
  width: 100%;
  text-align: center;

  .preview-pdf {
    width: 100%;
    height: 82vh;
    border: none;
    border-radius: 8px;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
    background: #fff;
  }
}

.file-info {
  text-align: center;
  padding: 40px 20px;

  p {
    margin: 10px 0;
  }

  .el-icon {
    color: #909399;
    margin-bottom: 20px;
  }

  &__actions {
    display: flex;
    justify-content: center;
    gap: 8px;
    margin-top: 12px;
  }
}

.dialog-footer {
  text-align: right;
}
</style>
