<!-- F:\remote_pj\dropship_web\src\components\CaptchaSlider.vue -->
<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { encryptCaptchaPointJson, getCaptcha, checkCaptcha, type CaptchaGetResult, type CaptchaScope } from '@/api/captcha'
import { ElMessage } from 'element-plus'
import { useI18n } from 'vue-i18n'
const { t } = useI18n()

// 管理后台登录时传入 admin，走 /adminapi/captcha；分销商端默认走 /mallapi/captcha
const props = withDefaults(defineProps<{ scope?: CaptchaScope }>(), { scope: 'mall' })



const emit = defineEmits<{
  success: [captchaToken: string]
  fail: []
  close: []
}>()

const loading = ref(true)
const captchaData = ref<CaptchaGetResult | null>(null)

const sliderLeft = ref(0)
const isDragging = ref(false)
const startX = ref(0)
const showResult = ref<'success' | 'fail' | null>(null)

const sliderTrackWidth = 310
const sliderSize = 44

async function initCaptcha() {
  loading.value = true
  showResult.value = null
  sliderLeft.value = 0
  try {
    const data = await getCaptcha('blockPuzzle', props.scope)
    captchaData.value = data
  } catch {
    ElMessage.error(t('captcha.fetchFailed'))
    emit('fail')
  } finally {
    loading.value = false
  }
}

function formatImage(base64: string): string {
  if (!base64) return ''
  if (base64.startsWith('data:')) return base64
  return 'data:image/png;base64,' + base64
}

function onDragStart(e: MouseEvent | TouchEvent) {
  if (showResult.value === 'success') return
  isDragging.value = true
  startX.value = 'touches' in e ? e.touches[0].clientX : e.clientX
  showResult.value = null
}

function onDragMove(e: MouseEvent | TouchEvent) {
  if (!isDragging.value) return
  const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX
  const moveX = clientX - startX.value
  const maxLeft = sliderTrackWidth - sliderSize
  sliderLeft.value = Math.max(0, Math.min(moveX, maxLeft))
}

async function onDragEnd() {
  if (!isDragging.value) return
  isDragging.value = false

  if (!captchaData.value || sliderLeft.value <= 0) return

  const pointJson = JSON.stringify({ x: sliderLeft.value, y: 5 })
  const encryptedPointJson = encryptCaptchaPointJson(pointJson, captchaData.value.secretKey)

  try {
    const result = await checkCaptcha({
      pointJson: encryptedPointJson,
      token: captchaData.value.token,
      clientUid: localStorage.getItem('AJ_CAPTCHA_UID') || '',
      scope: props.scope,
    })

    if (result.result) {
      showResult.value = 'success'
      emit('success', result.resultCaptcha)
    } else {
      showResult.value = 'fail'
      setTimeout(() => {
        sliderLeft.value = 0
        showResult.value = null
        void initCaptcha()
      }, 800)
    }
  } catch {
    showResult.value = 'fail'
    setTimeout(() => {
      sliderLeft.value = 0
      showResult.value = null
      void initCaptcha()
    }, 800)
  }
}

function onRefresh() {
  void initCaptcha()
}

onMounted(() => {
  void initCaptcha()
  document.addEventListener('mousemove', onDragMove as EventListener)
  document.addEventListener('mouseup', onDragEnd)
  document.addEventListener('touchmove', onDragMove as EventListener)
  document.addEventListener('touchend', onDragEnd)
})

onUnmounted(() => {
  document.removeEventListener('mousemove', onDragMove as EventListener)
  document.removeEventListener('mouseup', onDragEnd)
  document.removeEventListener('touchmove', onDragMove as EventListener)
  document.removeEventListener('touchend', onDragEnd)
})
</script>

<template>
  <div class="captcha-slider">
    <div v-if="loading" class="captcha-slider__loading">
      <el-icon class="is-loading" :size="24"><i-ep-loading /></el-icon>
      <span>{{ t('captcha.loading') }}</span>
    </div>

    <template v-else-if="captchaData">
      <div class="captcha-slider__image">
        <img :src="formatImage(captchaData.originalImageBase64)" :alt="t('captcha.bgAlt')" />
        <img
            :src="formatImage(captchaData.jigsawImageBase64)"
            :alt="t('captcha.puzzleAlt')"
            class="captcha-slider__jigsaw"
            :style="{ left: sliderLeft + 'px' }"
        />
        <div
            v-if="showResult === 'success'"
            class="captcha-slider__result captcha-slider__result--success"
        >
          {{ t('captcha.success') }}
        </div>
        <div
            v-if="showResult === 'fail'"
            class="captcha-slider__result captcha-slider__result--fail"
        >
          {{ t('captcha.fail') }}
        </div>
      </div>

      <div class="captcha-slider__track">
        <div
            class="captcha-slider__handle"
            :class="{
            'is-dragging': isDragging,
            'is-success': showResult === 'success',
            'is-fail': showResult === 'fail',
          }"
            :style="{ left: sliderLeft + 'px' }"
            @mousedown.prevent="onDragStart"
            @touchstart.prevent="onDragStart"
        >
          <span v-if="showResult === 'success'">✓</span>
          <span v-else-if="showResult === 'fail'">✗</span>
          <span v-else>»</span>
        </div>
        <div v-if="!isDragging && !showResult" class="captcha-slider__tip">
          {{ t('captcha.dragTip') }}
        </div>
      </div>

      <div class="captcha-slider__actions">
        <button type="button" class="captcha-slider__refresh" @click="onRefresh">
          {{ t('captcha.refresh') }}
        </button>
        <button type="button" class="captcha-slider__close" @click="emit('close')">
          {{ t('captcha.close') }}
        </button>
      </div>
    </template>
  </div>
</template>

<style scoped lang="scss">
$primary: #2563eb;
$success: #22c55e;
$danger: #ef4444;

.captcha-slider {
  width: 310px;
  margin: 0 auto;

  &__loading {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    padding: 40px 0;
    color: #999;
    font-size: 14px;
  }

  &__image {
    position: relative;
    width: 310px;
    height: 155px;
    border-radius: 4px;
    overflow: hidden;

    img {
      width: 100%;
      height: 100%;
      display: block;
      user-select: none;
      -webkit-user-drag: none;
    }

    .captcha-slider__jigsaw {
      position: absolute;
      top: 0;
      left: 0;
      width: auto;
    }
  }

  &__result {
    position: absolute;
    bottom: 0;
    left: 0;
    right: 0;
    padding: 6px;
    text-align: center;
    font-size: 13px;
    color: #fff;

    &--success {
      background: rgba(34, 197, 94, 0.8);
    }

    &--fail {
      background: rgba(239, 68, 68, 0.8);
    }
  }

  &__track {
    position: relative;
    height: 44px;
    margin-top: 10px;
    background: #e8e8e8;
    border-radius: 22px;
  }

  &__tip {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 13px;
    color: #999;
    pointer-events: none;
  }

  &__handle {
    position: absolute;
    top: 0;
    width: 44px;
    height: 44px;
    border-radius: 50%;
    background: $primary;
    color: #fff;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 18px;
    font-weight: bold;
    cursor: grab;
    user-select: none;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.2);
    transition: background 0.3s;
    z-index: 1;

    &.is-dragging {
      cursor: grabbing;
    }

    &.is-success {
      background: $success;
    }

    &.is-fail {
      background: $danger;
    }
  }

  &__actions {
    display: flex;
    justify-content: center;
    gap: 16px;
    margin-top: 10px;
  }

  &__refresh,
  &__close {
    background: none;
    border: none;
    color: $primary;
    font-size: 13px;
    cursor: pointer;

    &:hover {
      text-decoration: underline;
    }
  }
}
</style>
