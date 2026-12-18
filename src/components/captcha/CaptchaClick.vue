<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import {
  CLICK_CAPTCHA_TYPE,
  checkCaptcha,
  encryptCaptchaPointJson,
  getCaptcha,
  getCaptchaClientUid,
  isCaptchaPromptImage,
  readCaptchaWords,
  toCaptchaImagePoint,
  type CaptchaGetResult,
  type CaptchaPoint,
} from '@/api/captcha'

const emit = defineEmits<{
  success: [captchaToken: string]
  /** 服务端未返回点选提示词（如未开启 clickWord），由父组件降级为滑块验证 */
  unavailable: []
}>()

const loading = ref(true)
const checking = ref(false)
const captchaData = ref<CaptchaGetResult | null>(null)
const words = ref<string[]>([])
const marks = ref<CaptchaPoint[]>([])
const points = ref<CaptchaPoint[]>([])
const result = ref<'success' | 'fail' | null>(null)

let resetTimer: ReturnType<typeof setTimeout> | null = null
let alive = true

function clearResetTimer() {
  if (resetTimer) {
    clearTimeout(resetTimer)
    resetTimer = null
  }
}

function formatImage(base64: string) {
  if (!base64) return ''
  if (base64.startsWith('data:')) return base64
  return `data:image/png;base64,${base64}`
}

function resetSelection() {
  marks.value = []
  points.value = []
  result.value = null
}

async function initCaptcha() {
  clearResetTimer()
  loading.value = true
  checking.value = false
  captchaData.value = null
  words.value = []
  resetSelection()
  try {
    const data = await getCaptcha(CLICK_CAPTCHA_TYPE, 'admin')
    if (!alive) return
    if (!data?.originalImageBase64 || !data.secretKey || !data.token) {
      ElMessage.error('获取验证码失败，请重试')
      return
    }
    const nextWords = readCaptchaWords(data.wordList)
    if (nextWords.length === 0) {
      // 服务端未返回提示词，说明点选类型未生效，交给父组件降级为滑块
      emit('unavailable')
      return
    }
    captchaData.value = data
    words.value = nextWords
  } catch {
    if (alive) ElMessage.error('获取验证码失败，请重试')
  } finally {
    if (alive) loading.value = false
  }
}

function refresh() {
  if (result.value === 'success' || checking.value) return
  void initCaptcha()
}

function showFail() {
  result.value = 'fail'
  clearResetTimer()
  resetTimer = setTimeout(() => {
    void initCaptcha()
  }, 700)
}

async function submitPoints() {
  const current = captchaData.value
  if (!current || checking.value) return
  checking.value = true
  try {
    const checked = await checkCaptcha({
      captchaType: CLICK_CAPTCHA_TYPE,
      pointJson: encryptCaptchaPointJson(JSON.stringify(points.value), current.secretKey),
      token: current.token,
      clientUid: getCaptchaClientUid(),
      scope: 'admin',
    })
    if (!alive) return
    if (checked.result && checked.resultCaptcha) {
      result.value = 'success'
      clearResetTimer()
      resetTimer = setTimeout(() => {
        emit('success', checked.resultCaptcha)
      }, 420)
      return
    }
    showFail()
  } catch {
    if (alive) showFail()
  } finally {
    if (alive) checking.value = false
  }
}

function onImageClick(event: MouseEvent) {
  const image = event.currentTarget
  if (!(image instanceof HTMLImageElement) || result.value || checking.value) return
  if (points.value.length >= words.value.length) return
  const rect = image.getBoundingClientRect()
  const point = toCaptchaImagePoint(event.clientX, event.clientY, rect, image.naturalWidth, image.naturalHeight)
  if (!point) return
  points.value.push(point)
  marks.value.push({
    x: ((event.clientX - rect.left) / rect.width) * 100,
    y: ((event.clientY - rect.top) / rect.height) * 100,
  })
  if (points.value.length === words.value.length) void submitPoints()
}

onMounted(() => {
  void initCaptcha()
})

onUnmounted(() => {
  alive = false
  clearResetTimer()
})
</script>

<template>
  <div class="captcha-click">
    <p class="captcha-click__lead">请按顺序点击图中对应的文字与图案</p>
    <div v-if="words.length" class="captcha-click__prompt" aria-label="需要依次点选的内容">
      <template v-for="(word, index) in words" :key="`${word}-${index}`">
        <span v-if="index > 0" class="captcha-click__arrow" aria-hidden="true">→</span>
        <span class="captcha-click__chip">
          <img v-if="isCaptchaPromptImage(word)" class="captcha-click__chip-icon" :src="word" alt="" />
          <span v-else class="captcha-click__char">{{ word }}</span>
        </span>
      </template>
    </div>

    <div v-if="loading" class="captcha-click__loading">加载中...</div>
    <div v-else-if="captchaData" class="captcha-click__stage" data-testid="captcha-stage">
      <img
        class="captcha-click__board"
        :src="formatImage(captchaData.originalImageBase64)"
        alt="验证图片"
        draggable="false"
        @click="onImageClick"
      />
      <span
        v-for="(mark, index) in marks"
        :key="index"
        class="captcha-click__mark"
        :style="{ left: `${mark.x}%`, top: `${mark.y}%` }"
      >
        {{ index + 1 }}
      </span>
      <div
        v-if="result"
        class="captcha-click__result"
        :class="result === 'success' ? 'is-success' : 'is-fail'"
      >
        {{ result === 'success' ? '验证通过' : '验证失败，请重试' }}
      </div>
    </div>

    <div class="captcha-click__actions">
      <button type="button" class="captcha-click__refresh" @click="refresh">换一张</button>
    </div>
  </div>
</template>

<style scoped lang="scss">
.captcha-click {
  color: #0f172a;

  &__lead {
    margin: 0 0 12px;
    font-size: 13px;
    line-height: 1.5;
    color: #475569;
  }

  &__prompt {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    margin-bottom: 12px;
  }

  &__arrow {
    color: #94a3b8;
    font-size: 14px;
  }

  &__chip {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 40px;
    height: 40px;
    padding: 0 8px;
    border-radius: 10px;
    background: #f8fafc;
    border: 1px solid #e2e8f0;
  }

  &__char {
    font-size: 20px;
    font-weight: 700;
    line-height: 1;
    color: #1e293b;
  }

  &__chip-icon {
    width: 28px;
    height: 28px;
    object-fit: contain;
    display: block;
  }

  &__loading {
    padding: 36px 0;
    text-align: center;
    color: #64748b;
    font-size: 13px;
  }

  &__stage {
    position: relative;
    border-radius: 12px;
    overflow: hidden;
    border: 1px solid #e2e8f0;
    cursor: crosshair;
    user-select: none;
  }

  &__board {
    display: block;
    width: 100%;
    height: auto;
    -webkit-user-drag: none;
  }

  &__mark {
    position: absolute;
    width: 22px;
    height: 22px;
    margin: -11px 0 0 -11px;
    border-radius: 50%;
    background: #4f39f6;
    color: #fff;
    font-size: 12px;
    font-weight: 700;
    line-height: 22px;
    text-align: center;
    box-shadow: 0 2px 6px rgba(79, 57, 246, 0.45);
    pointer-events: none;
  }

  &__result {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    padding: 8px 10px;
    text-align: center;
    color: #fff;
    font-size: 13px;
    font-weight: 600;

    &.is-success {
      background: rgba(22, 163, 74, 0.92);
    }

    &.is-fail {
      background: rgba(220, 38, 38, 0.92);
    }
  }

  &__actions {
    display: flex;
    justify-content: flex-end;
    margin-top: 10px;
  }

  &__refresh {
    border: 0;
    background: transparent;
    color: #4f39f6;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    padding: 0;

    &:hover {
      color: #6d28d9;
    }
  }
}
</style>
