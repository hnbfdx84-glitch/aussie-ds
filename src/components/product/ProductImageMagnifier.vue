<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { Close, FullScreen } from '@element-plus/icons-vue'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

const props = withDefaults(
  defineProps<{
    src: string
    title?: string
    previewList?: string[]
    initialIndex?: number
    /** 放大倍数。透镜区域 = 右侧预览窗 / 倍数 */
    zoomScale?: number
  }>(),
  {
    title: '',
    previewList: () => [],
    initialIndex: 0,
    zoomScale: 2,
  },
)

const emit = defineEmits<{
  select: [url: string, index: number]
}>()

interface DisplayRect {
  left: number
  top: number
  width: number
  height: number
}

interface LensBox {
  left: number
  top: number
  width: number
  height: number
}

interface CoverMetrics {
  renderedW: number
  renderedH: number
  offsetX: number
  offsetY: number
}

const ZOOM_GAP = 12
const MIN_ZOOM_PANE = 280

const stageRef = ref<HTMLElement | null>(null)
const imageRef = ref<HTMLImageElement | null>(null)
const stageHeight = ref(500)
const zoomPaneWidth = ref(560)
const hovering = ref(false)
const viewerOpen = ref(false)
const activeViewerIndex = ref(0)
const LIGHTBOX_ZOOM_SCALE = 2.2

const imageZoomed = ref(false)
const lightboxStageRef = ref<HTMLElement | null>(null)
const lightboxImageRef = ref<HTMLImageElement | null>(null)
const panTranslate = ref({ x: 0, y: 0 })
const displayRect = ref<DisplayRect | null>(null)
const lensBox = ref<LensBox | null>(null)

let resizeObserver: ResizeObserver | undefined

const canZoom = computed(() => zoomPaneWidth.value >= MIN_ZOOM_PANE && !!displayRect.value)

const viewerList = computed(() => {
  const list = (props.previewList ?? []).filter((url) => !!url)
  return list.length ? list : props.src ? [props.src] : []
})

const viewerIndex = computed(() => {
  const list = viewerList.value
  if (!list.length) return 0
  const bySrc = list.indexOf(props.src)
  if (bySrc >= 0) return bySrc
  return Math.min(Math.max(props.initialIndex, 0), list.length - 1)
})

const viewerImage = computed(() => viewerList.value[activeViewerIndex.value] ?? props.src)

const imageZoomStyle = computed(() => {
  if (!imageZoomed.value) return {}
  return {
    transformOrigin: '0 0',
    transform: `translate(${panTranslate.value.x}px, ${panTranslate.value.y}px) scale(${LIGHTBOX_ZOOM_SCALE})`,
  }
})

const rootStyle = computed(() => ({
  '--zoom-pane-width': `${zoomPaneWidth.value}px`,
  '--zoom-pane-height': `${stageHeight.value}px`,
}))

const showZoom = computed(() => hovering.value && canZoom.value && !!lensBox.value)

const lensStyle = computed(() => {
  const box = lensBox.value
  if (!box) return { display: 'none' }
  return {
    width: `${box.width}px`,
    height: `${box.height}px`,
    left: `${box.left}px`,
    top: `${box.top}px`,
  }
})

/** 按 object-fit: cover 的实际裁切，让右侧预览与透镜区域对齐 */
const zoomStyle = computed(() => {
  const rect = displayRect.value
  const box = lensBox.value
  const img = imageRef.value
  if (!rect || !box || !img) return {}

  const cover = coverMetrics(img, rect.width, rect.height)
  const scale = props.zoomScale
  const lensLeft = box.left - rect.left
  const lensTop = box.top - rect.top
  const posX = -(lensLeft - cover.offsetX) * scale
  const posY = -(lensTop - cover.offsetY) * scale

  return {
    backgroundImage: `url("${props.src.replace(/"/g, '%22')}")`,
    backgroundRepeat: 'no-repeat',
    backgroundSize: `${cover.renderedW * scale}px ${cover.renderedH * scale}px`,
    backgroundPosition: `${posX}px ${posY}px`,
  }
})

function coverMetrics(img: HTMLImageElement, boxW: number, boxH: number): CoverMetrics {
  const nw = img.naturalWidth
  const nh = img.naturalHeight
  if (!nw || !nh || !boxW || !boxH) {
    return { renderedW: boxW, renderedH: boxH, offsetX: 0, offsetY: 0 }
  }
  const scale = Math.max(boxW / nw, boxH / nh)
  const renderedW = nw * scale
  const renderedH = nh * scale
  return {
    renderedW,
    renderedH,
    offsetX: (boxW - renderedW) / 2,
    offsetY: (boxH - renderedH) / 2,
  }
}

function measure() {
  const stage = stageRef.value
  const img = imageRef.value
  if (!stage || !img || !img.complete) {
    displayRect.value = null
    return
  }

  const stageRect = stage.getBoundingClientRect()
  const imgRect = img.getBoundingClientRect()
  if (imgRect.width <= 0 || imgRect.height <= 0) {
    displayRect.value = null
    return
  }

  stageHeight.value = stageRect.height

  const main = stage.closest('.product-detail__main')
  const mainRight = main ? main.getBoundingClientRect().right : window.innerWidth
  const limitRight = Math.min(mainRight, window.innerWidth - 16)
  zoomPaneWidth.value = Math.floor(limitRight - imgRect.right - ZOOM_GAP)

  displayRect.value = {
    left: imgRect.left - stageRect.left,
    top: imgRect.top - stageRect.top,
    width: imgRect.width,
    height: imgRect.height,
  }
}

function placeLens(event: MouseEvent) {
  const stage = stageRef.value
  const rect = displayRect.value
  if (!stage || !rect || zoomPaneWidth.value < MIN_ZOOM_PANE) {
    hovering.value = false
    lensBox.value = null
    return
  }

  const bounds = stage.getBoundingClientRect()
  const localX = event.clientX - bounds.left - rect.left
  const localY = event.clientY - bounds.top - rect.top
  if (localX < 0 || localY < 0 || localX > rect.width || localY > rect.height) {
    hovering.value = false
    lensBox.value = null
    return
  }

  const lensW = Math.min(rect.width, zoomPaneWidth.value / props.zoomScale)
  const lensH = Math.min(rect.height, stageHeight.value / props.zoomScale)
  const centerX = Math.min(rect.width - lensW / 2, Math.max(lensW / 2, localX))
  const centerY = Math.min(rect.height - lensH / 2, Math.max(lensH / 2, localY))

  hovering.value = true
  lensBox.value = {
    left: rect.left + centerX - lensW / 2,
    top: rect.top + centerY - lensH / 2,
    width: lensW,
    height: lensH,
  }
}

function onEnter(event: MouseEvent) {
  measure()
  placeLens(event)
}

function onLeave() {
  hovering.value = false
  lensBox.value = null
}

function onImageLoad() {
  measure()
}

function resetImageZoom() {
  imageZoomed.value = false
  panTranslate.value = { x: 0, y: 0 }
}

/** 光标在预览区域中的位置，对应放大图上的同一比例点 */
function updatePan(event: MouseEvent) {
  const stage = lightboxStageRef.value
  const img = lightboxImageRef.value
  if (!stage || !img) return

  const rect = stage.getBoundingClientRect()
  if (rect.width <= 0 || rect.height <= 0) return
  const ratioX = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width))
  const ratioY = Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height))

  const stageW = stage.clientWidth
  const stageH = stage.clientHeight
  const imageW = img.offsetWidth * LIGHTBOX_ZOOM_SCALE
  const imageH = img.offsetHeight * LIGHTBOX_ZOOM_SCALE
  const overflowX = imageW - stageW
  const overflowY = imageH - stageH
  const desiredLeft = overflowX > 0 ? -ratioX * overflowX : (stageW - imageW) / 2
  const desiredTop = overflowY > 0 ? -ratioY * overflowY : (stageH - imageH) / 2

  panTranslate.value = {
    x: desiredLeft - img.offsetLeft,
    y: desiredTop - img.offsetTop,
  }
}

function openViewer() {
  if (!viewerList.value.length) return
  hovering.value = false
  lensBox.value = null
  activeViewerIndex.value = viewerIndex.value
  resetImageZoom()
  viewerOpen.value = true
}

function closeViewer() {
  viewerOpen.value = false
  resetImageZoom()
}

function selectViewerImage(index: number) {
  const url = viewerList.value[index]
  if (!url) return
  resetImageZoom()
  activeViewerIndex.value = index
  emit('select', url, index)
}

function toggleImageZoom(event: MouseEvent) {
  if (imageZoomed.value) {
    resetImageZoom()
    return
  }
  imageZoomed.value = true
  updatePan(event)
}

function onLightboxMove(event: MouseEvent) {
  if (!imageZoomed.value) return
  updatePan(event)
}

function onViewerKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') closeViewer()
}

function bindResizeObserver() {
  resizeObserver?.disconnect()
  const stage = stageRef.value
  if (!stage) return
  resizeObserver = new ResizeObserver(() => {
    measure()
  })
  resizeObserver.observe(stage)
  const main = stage.closest('.product-detail__main')
  if (main) resizeObserver.observe(main)
}

onMounted(() => {
  bindResizeObserver()
  measure()
})

onUnmounted(() => {
  resizeObserver?.disconnect()
  document.body.style.overflow = ''
  window.removeEventListener('keydown', onViewerKeydown)
})

watch(
  () => props.src,
  () => {
    hovering.value = false
    lensBox.value = null
    if (!viewerOpen.value) return
    const index = viewerList.value.indexOf(props.src)
    if (index >= 0) activeViewerIndex.value = index
  },
)

watch(viewerOpen, (open) => {
  document.body.style.overflow = open ? 'hidden' : ''
  if (open) window.addEventListener('keydown', onViewerKeydown)
  else window.removeEventListener('keydown', onViewerKeydown)
})
</script>

<template>
  <div class="image-magnifier" :style="rootStyle">
    <div
      ref="stageRef"
      class="image-magnifier__stage"
      @mouseenter="onEnter"
      @mousemove="placeLens"
      @mouseleave="onLeave"
    >
      <img
        ref="imageRef"
        :src="src"
        alt=""
        class="image-magnifier__img"
        draggable="false"
        @load="onImageLoad"
      />
      <div
        v-show="showZoom"
        class="image-magnifier__lens"
        :style="lensStyle"
        aria-hidden="true"
      />
      <button
        type="button"
        class="image-magnifier__expand"
        :aria-label="t('products.viewFullImage')"
        @mouseenter="onLeave"
        @mousemove.stop
        @click.stop="openViewer"
      >
        <el-icon><FullScreen /></el-icon>
      </button>
    </div>
    <button type="button" class="image-magnifier__fullview" @click="openViewer">
      {{ t('products.clickFullView') }}
    </button>
    <div
      v-show="showZoom"
      class="image-magnifier__zoom"
      :style="zoomStyle"
      aria-hidden="true"
    />
    <Teleport to="body">
      <div
        v-if="viewerOpen"
        class="image-lightbox"
        role="dialog"
        aria-modal="true"
        :aria-label="title || t('products.viewFullImage')"
        @click.self="closeViewer"
      >
        <div class="image-lightbox__panel">
          <div
            ref="lightboxStageRef"
            class="image-lightbox__stage"
            :class="{ 'is-zoomed': imageZoomed }"
            @mousemove="onLightboxMove"
          >
            <img
              ref="lightboxImageRef"
              class="image-lightbox__image"
              :class="{ 'is-zoomed': imageZoomed }"
              :style="imageZoomStyle"
              :src="viewerImage"
              :alt="title"
              draggable="false"
              :aria-label="imageZoomed ? t('products.zoomOutImage') : t('products.zoomInImage')"
              @click="toggleImageZoom"
            />
          </div>
          <aside class="image-lightbox__side">
            <h2 v-if="title" class="image-lightbox__title">{{ title }}</h2>
            <div class="image-lightbox__thumbs">
              <button
                v-for="(url, index) in viewerList"
                :key="`${url}-${index}`"
                type="button"
                class="image-lightbox__thumb"
                :class="{ 'is-active': index === activeViewerIndex }"
                @click="selectViewerImage(index)"
              >
                <img :src="url" alt="" />
              </button>
            </div>
          </aside>
          <button
            type="button"
            class="image-lightbox__close"
            :aria-label="t('products.closeFullView')"
            @click="closeViewer"
          >
            <el-icon><Close /></el-icon>
          </button>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style scoped lang="scss">
.image-magnifier {
  position: relative;
  width: 100%;

  &__stage {
    position: relative;
    width: 100%;
    height: var(--gallery-image-size, 500px);
    background: #fff;
    overflow: hidden;
    cursor: crosshair;
  }

  &__img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: center;
    display: block;
    user-select: none;
    pointer-events: none;
  }

  &__lens {
    position: absolute;
    pointer-events: none;
    z-index: 2;
    background-color: rgba(90, 160, 220, 0.2);
    background-image: radial-gradient(circle, rgba(0, 113, 194, 0.9) 1px, transparent 1.15px);
    background-size: 4px 4px;
  }

  &__zoom {
    position: absolute;
    top: 0;
    left: calc(100% + 12px);
    width: var(--zoom-pane-width, 560px);
    height: var(--zoom-pane-height, var(--gallery-image-size, 500px));
    background-color: #fff;
    overflow: hidden;
    z-index: 5;
    pointer-events: none;
    box-shadow: 2px 3px 6px #6b7280;
  }

  &__expand {
    position: absolute;
    top: 8px;
    right: 8px;
    z-index: 4;
    width: 32px;
    height: 32px;
    padding: 0;
    border: 1px solid rgba(15, 23, 42, 0.08);
    border-radius: 2px;
    background: rgba(255, 255, 255, 0.92);
    color: #333;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 16px;

    &:hover {
      background: #fff;
      color: #111;
    }
  }

  &__fullview {
    display: block;
    width: 100%;
    margin: 10px 0 0;
    padding: 0;
    border: 0;
    background: transparent;
    color: #007185;
    font-size: 13px;
    line-height: 1.4;
    text-align: center;
    cursor: pointer;

    &:hover {
      color: #c45500;
      text-decoration: underline;
    }
  }
}

@media (max-width: 768px) {
  .image-magnifier {
    &__stage {
      height: auto;
      aspect-ratio: 1 / 1;
      cursor: default;
    }

    &__zoom,
    &__lens {
      display: none !important;
    }
  }
}

.image-lightbox {
  position: fixed;
  inset: 0;
  z-index: 4000;
  display: flex;
  align-items: stretch;
  box-sizing: border-box;
  padding: 48px 56px 56px;
  background: rgba(15, 17, 17, 0.45);

  &__panel {
    position: relative;
    flex: 1;
    min-width: 0;
    min-height: 0;
    display: flex;
    align-items: stretch;
    gap: 28px;
    padding: 28px 28px 32px 36px;
    background: #fff;
    overflow: hidden;
  }

  &__stage {
    position: relative;
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;

    &.is-zoomed {
      cursor: zoom-out;
    }
  }

  &__image {
    max-width: 100%;
    max-height: 100%;
    object-fit: contain;
    display: block;
    cursor: zoom-in;
    user-select: none;

    &.is-zoomed {
      cursor: zoom-out;
    }
  }

  &__side {
    width: 300px;
    flex-shrink: 0;
    overflow: auto;
    padding-top: 4px;
  }

  &__title {
    margin: 0 28px 16px 0;
    font-size: 16px;
    font-weight: 700;
    line-height: 1.45;
    color: #0f1111;
    display: -webkit-box;
    -webkit-line-clamp: 6;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  &__thumbs {
    display: grid;
    grid-template-columns: repeat(4, 64px);
    gap: 8px;
  }

  &__thumb {
    width: 64px;
    height: 64px;
    padding: 3px;
    border: 1px solid #d5d9d9;
    background: #fff;
    cursor: pointer;

    img {
      width: 100%;
      height: 100%;
      object-fit: contain;
      display: block;
    }

    &:hover,
    &.is-active {
      border-color: #007185;
      box-shadow: inset 0 0 0 1px #007185;
    }
  }

  &__close {
    position: absolute;
    top: 12px;
    right: 16px;
    width: 36px;
    height: 36px;
    padding: 0;
    border: 0;
    background: transparent;
    color: #0f1111;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 22px;

    &:hover {
      color: #c45500;
    }
  }
}

@media (max-width: 768px) {
  .image-lightbox {
    padding: 16px;

    &__panel {
      flex-direction: column;
      gap: 16px;
      padding: 40px 16px 20px;
      overflow: auto;
    }

    &__stage {
      flex: none;
      height: 46vh;
    }

    &__side {
      width: 100%;
    }

    &__title {
      margin-right: 0;
    }
  }
}
</style>
