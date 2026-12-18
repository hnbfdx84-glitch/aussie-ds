<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { Camera, CircleCheck, RefreshRight, WarningFilled } from '@element-plus/icons-vue'
import request from '@/utils/request'
import { isApiSuccess } from '@/utils/apiResult'
import type { ApiResult } from '@/types/api'
import { useI18n } from 'vue-i18n'
const props = defineProps<{
  modelValue?: string
}>()
const { t } = useI18n()
const emit = defineEmits<{
  'update:modelValue': [url: string]
  success: [url: string]
  clear: []
}>()

type VerifyPhase =
  | 'idle'
  | 'requesting'
  | 'guiding'
  | 'capturing'
  | 'uploading'
  | 'success'
  | 'failed'

/** 活体挑战动作（每次验证随机组合，保证用户间流程不同） */
type ChallengeKey =
  | 'face'
  | 'blink'
  | 'blink_double'
  | 'turn_left'
  | 'turn_right'
  | 'turn_both'
  | 'nod'
  | 'shake'
  | 'hold'

interface GuideStep {
  key: ChallengeKey
  text: string
  shortLabel: string
  needHits: number
  timeoutMs: number
}

const FACE_STEP = computed<GuideStep>(() => ({
  key: 'face',
  text: t('faceVerify.faceStepText'),
  shortLabel: t('faceVerify.faceStepLabel'),
  needHits: 16,
  timeoutMs: 20000,
}))

const HOLD_STEP = computed<GuideStep>(() => ({
  key: 'hold',
  text: t('faceVerify.holdStepText'),
  shortLabel: t('faceVerify.holdStepLabel'),
  needHits: 12,
  timeoutMs: 12000,
}))


/** 可随机抽取的中间动作库（每次抽取 2～3 个，顺序打乱） */
const CHALLENGE_POOL = computed<GuideStep[]>(() => [
  { key: 'blink', text: t('faceVerify.blinkText'), shortLabel: t('faceVerify.blinkLabel'), needHits: 1, timeoutMs: 16000 },
  { key: 'blink_double', text: t('faceVerify.blinkDoubleText'), shortLabel: t('faceVerify.blinkDoubleLabel'), needHits: 2, timeoutMs: 20000 },
  { key: 'turn_left', text: t('faceVerify.turnLeftText'), shortLabel: t('faceVerify.turnLeftLabel'), needHits: 1, timeoutMs: 18000 },
  { key: 'turn_right', text: t('faceVerify.turnRightText'), shortLabel: t('faceVerify.turnRightLabel'), needHits: 1, timeoutMs: 18000 },
  { key: 'turn_both', text: t('faceVerify.turnBothText'), shortLabel: t('faceVerify.turnBothLabel'), needHits: 1, timeoutMs: 22000 },
  { key: 'nod', text: t('faceVerify.nodText'), shortLabel: t('faceVerify.nodLabel'), needHits: 1, timeoutMs: 18000 },
  { key: 'shake', text: t('faceVerify.shakeText'), shortLabel: t('faceVerify.shakeLabel'), needHits: 1, timeoutMs: 18000 },
])

const MIN_BRIGHTNESS = 48
const MAX_BRIGHTNESS = 210
const MIN_FACE_RATIO = 0.07
const MAX_FACE_RATIO = 0.55
const ANALYSIS_INTERVAL_MS = 110
const OVERALL_TIMEOUT_MS = 100000

const phase = ref<VerifyPhase>('idle')
const guideIndex = ref(0)
const progress = ref(0)
const previewUrl = ref(props.modelValue || '')
const errorMsg = ref('')
const hintMsg = ref('')
const stepHits = ref(0)
/** 本次会话专属挑战序列（每次开始验证重新随机） */
const challengePlan = ref<GuideStep[]>(buildChallengePlan())
/** 挑战口令，便于区分不同用户/会话 */
const challengeCode = ref('')

const videoRef = ref<HTMLVideoElement | null>(null)
const canvasRef = ref<HTMLCanvasElement | null>(null)
const analysisCanvasRef = ref<HTMLCanvasElement | null>(null)

let mediaStream: MediaStream | null = null
let analysisTimer: ReturnType<typeof setInterval> | null = null
let stepDeadline = 0
let overallDeadline = 0
let faceDetector: { detect: (source: CanvasImageSource) => Promise<Array<{ boundingBox: DOMRectReadOnly }>> } | null =
  null

let prevGray: Float32Array | null = null
let prevEyeBright = 0
let blinkArmed = false
let blinkCount = 0
let faceCenterXs: number[] = []
let faceCenterYs: number[] = []
let consecutiveFaceOk = 0
let lastFrameMotion = 0
let baselineX = 0.5
let baselineY = 0.5
let sawLeft = false
let sawRight = false
let sawUp = false
let sawDown = false

function shuffleInPlace<T>(list: T[]) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[list[i], list[j]] = [list[j], list[i]]
  }
  return list
}

function pickRandomChallenges(): GuideStep[] {
  const pool = [...CHALLENGE_POOL.value]
  shuffleInPlace(pool)
  // 每次随机抽取 2 或 3 个不同动作，保证流程差异
  const count = Math.random() < 0.45 ? 2 : 3
  return pool.slice(0, count).map((item) => ({ ...item }))
}

function buildChallengePlan(): GuideStep[] {
  return [{ ...FACE_STEP.value }, ...pickRandomChallenges(), { ...HOLD_STEP.value }]
}

function createChallengeCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let code = ''
  const bytes = new Uint8Array(6)
  crypto.getRandomValues(bytes)
  for (let i = 0; i < bytes.length; i++) {
    code += alphabet[bytes[i] % alphabet.length]
  }
  return code
}

const isLive = computed(() =>
  ['requesting', 'guiding', 'capturing', 'uploading'].includes(phase.value),
)

const currentStep = computed(() => challengePlan.value[guideIndex.value])

const statusText = computed(() => {
  if (phase.value === 'requesting') return t('faceVerify.statusRequesting')
  if (phase.value === 'guiding') return hintMsg.value || currentStep.value?.text || ''
  if (phase.value === 'capturing') return t('faceVerify.statusCapturing')
  if (phase.value === 'uploading') return t('faceVerify.statusUploading')
  if (phase.value === 'success') return t('faceVerify.statusSuccess')
  if (phase.value === 'failed') return errorMsg.value || t('faceVerify.statusFailed')
  return t('faceVerify.statusIdle')
})

watch(
  () => props.modelValue,
  (url) => {
    if (url) {
      previewUrl.value = url
      phase.value = 'success'
    } else if (phase.value === 'success') {
      previewUrl.value = ''
      phase.value = 'idle'
    }
  },
)

function clearTimers() {
  if (analysisTimer) {
    clearInterval(analysisTimer)
    analysisTimer = null
  }
}

function stopCamera() {
  clearTimers()
  if (mediaStream) {
    mediaStream.getTracks().forEach((track) => track.stop())
    mediaStream = null
  }
  if (videoRef.value) {
    videoRef.value.srcObject = null
  }
  prevGray = null
  faceCenterXs = []
  faceCenterYs = []
  consecutiveFaceOk = 0
  blinkArmed = false
  blinkCount = 0
  prevEyeBright = 0
  lastFrameMotion = 0
  baselineX = 0.5
  baselineY = 0.5
  sawLeft = false
  sawRight = false
  sawUp = false
  sawDown = false
}

function initFaceDetector() {
  faceDetector = null
  const FaceDetectorCtor = (
    window as unknown as {
      FaceDetector?: new (options?: { fastMode?: boolean; maxDetectedFaces?: number }) => {
        detect: (source: CanvasImageSource) => Promise<Array<{ boundingBox: DOMRectReadOnly }>>
      }
    }
  ).FaceDetector
  if (FaceDetectorCtor) {
    try {
      faceDetector = new FaceDetectorCtor({ fastMode: true, maxDetectedFaces: 1 })
    } catch {
      faceDetector = null
    }
  }
}

function sampleFrame(): ImageData | null {
  const video = videoRef.value
  const canvas = analysisCanvasRef.value
  if (!video || !canvas || video.readyState < 2) return null
  const w = 160
  const h = 160
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  ctx.drawImage(video, 0, 0, w, h)
  return ctx.getImageData(0, 0, w, h)
}

function isSkinTone(r: number, g: number, b: number) {
  return (
    r > 80 &&
    g > 35 &&
    b > 15 &&
    r > g &&
    r > b &&
    Math.abs(r - g) > 12 &&
    r - Math.min(g, b) > 12
  )
}

function analyzeImageData(data: ImageData) {
  const { width, height, data: px } = data
  let sum = 0
  let count = 0
  let skin = 0
  let eyeSum = 0
  let eyeCount = 0
  const gray = new Float32Array(width * height)
  const cx = width / 2
  const cy = height / 2
  const radius = Math.min(width, height) * 0.42

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dx = x - cx
      const dy = y - cy
      if (dx * dx + dy * dy > radius * radius) continue
      const i = (y * width + x) * 4
      const r = px[i]
      const g = px[i + 1]
      const b = px[i + 2]
      const lum = 0.299 * r + 0.587 * g + 0.114 * b
      gray[y * width + x] = lum
      sum += lum
      count++
      if (isSkinTone(r, g, b)) skin++
      // 眼部区域：圆框上半偏中
      if (y > height * 0.28 && y < height * 0.48 && x > width * 0.28 && x < width * 0.72) {
        eyeSum += lum
        eyeCount++
      }
    }
  }

  const brightness = count ? sum / count : 0
  const skinRatio = count ? skin / count : 0
  const eyeBright = eyeCount ? eyeSum / eyeCount : brightness

  let motion = 0
  if (prevGray && prevGray.length === gray.length) {
    let diff = 0
    let n = 0
    for (let i = 0; i < gray.length; i++) {
      if (gray[i] === 0 && prevGray[i] === 0) continue
      diff += Math.abs(gray[i] - prevGray[i])
      n++
    }
    motion = n ? diff / n : 0
  }
  prevGray = gray
  lastFrameMotion = motion

  return { brightness, skinRatio, eyeBright, motion, width, height }
}

async function detectFaceBox(source: CanvasImageSource, frameW: number, frameH: number) {
  if (!faceDetector) return null
  try {
    const faces = await faceDetector.detect(source)
    if (!faces.length) return null
    const box = faces[0].boundingBox
    const area = (box.width * box.height) / (frameW * frameH)
    const centerX = (box.x + box.width / 2) / frameW
    const centerY = (box.y + box.height / 2) / frameH
    return { area, centerX, centerY, box }
  } catch {
    return null
  }
}

async function evaluateFrame(): Promise<{
  okFace: boolean
  brightnessOk: boolean
  blinkHit: boolean
  turnLeftHit: boolean
  turnRightHit: boolean
  turnBothHit: boolean
  nodHit: boolean
  shakeHit: boolean
  hint: string
}> {
  const empty = {
    okFace: false,
    brightnessOk: false,
    blinkHit: false,
    turnLeftHit: false,
    turnRightHit: false,
    turnBothHit: false,
    nodHit: false,
    shakeHit: false,
    hint:  t('faceVerify.waiting'),
  }
  const image = sampleFrame()
  const canvas = analysisCanvasRef.value
  if (!image || !canvas) return empty

  const stats = analyzeImageData(image)
  const brightnessOk = stats.brightness >= MIN_BRIGHTNESS && stats.brightness <= MAX_BRIGHTNESS

  const faceBox = await detectFaceBox(canvas, image.width, image.height)
  let okFace = false
  let centerX = 0.5
  let centerY = 0.5

  if (faceBox) {
    okFace =
      faceBox.area >= MIN_FACE_RATIO &&
      faceBox.area <= MAX_FACE_RATIO &&
      faceBox.centerX > 0.32 &&
      faceBox.centerX < 0.68 &&
      faceBox.centerY > 0.28 &&
      faceBox.centerY < 0.72
    centerX = faceBox.centerX
    centerY = faceBox.centerY
  } else {
    okFace = stats.skinRatio >= 0.1 && stats.skinRatio <= 0.72 && brightnessOk
  }

  if (!brightnessOk) {
    return {
      ...empty,
      hint: stats.brightness < MIN_BRIGHTNESS ? t('faceVerify.tooDark') : t('faceVerify.tooBright'),    }
  }

  if (!okFace) {
    consecutiveFaceOk = 0
    return {
      ...empty,
      brightnessOk: true,
      hint: faceDetector ? t('faceVerify.noFaceDetected') : t('faceVerify.positionFace'),    }
  }

  consecutiveFaceOk++
  if (consecutiveFaceOk === 8) {
    baselineX = centerX
    baselineY = centerY
  }

  faceCenterXs.push(centerX)
  faceCenterYs.push(centerY)
  if (faceCenterXs.length > 28) faceCenterXs.shift()
  if (faceCenterYs.length > 28) faceCenterYs.shift()

  // 眨眼检测
  let blinkHit = false
  if (prevEyeBright > 0) {
    const drop = prevEyeBright - stats.eyeBright
    if (drop > 8) blinkArmed = true
    if (blinkArmed && stats.eyeBright - prevEyeBright > 6) {
      blinkHit = true
      blinkArmed = false
    }
  }
  if (!blinkHit && stats.motion > 14 && consecutiveFaceOk > 3) {
    blinkHit = stats.eyeBright < prevEyeBright - 4
  }
  prevEyeBright = stats.eyeBright

  // 镜像画面：用户向右转头 -> 框内中心偏左（centerX 变小）
  const deltaX = centerX - baselineX
  const deltaY = centerY - baselineY
  if (deltaX < -0.055) sawLeft = true
  if (deltaX > 0.055) sawRight = true
  if (deltaY < -0.045) sawUp = true
  if (deltaY > 0.045) sawDown = true

  const minX = faceCenterXs.length ? Math.min(...faceCenterXs) : centerX
  const maxX = faceCenterXs.length ? Math.max(...faceCenterXs) : centerX
  const minY = faceCenterYs.length ? Math.min(...faceCenterYs) : centerY
  const maxY = faceCenterYs.length ? Math.max(...faceCenterYs) : centerY
  const spanX = maxX - minX
  const spanY = maxY - minY

  const turnLeftHit = sawLeft && Math.abs(deltaX) < 0.04
  const turnRightHit = sawRight && Math.abs(deltaX) < 0.04
  const turnBothHit = sawLeft && sawRight && spanX >= 0.1
  const nodHit = ((sawUp && sawDown) || spanY >= 0.08) && Math.abs(deltaY) < 0.05
  const shakeHit = spanX >= 0.1 && stats.motion > 8

  return {
    okFace: true,
    brightnessOk: true,
    blinkHit,
    turnLeftHit,
    turnRightHit,
    turnBothHit,
    nodHit,
    shakeHit,
    hint: '',
  }
}

function updateProgress() {
  const total = challengePlan.value.length
  const step = currentStep.value
  if (!step) {
    progress.value = 100
    return
  }
  const stepRatio = Math.min(1, stepHits.value / step.needHits)
  progress.value = Math.round(((guideIndex.value + stepRatio) / total) * 100)
}

function resetStepSignals() {
  blinkArmed = false
  blinkCount = 0
  faceCenterXs = []
  faceCenterYs = []
  consecutiveFaceOk = 0
  sawLeft = false
  sawRight = false
  sawUp = false
  sawDown = false
}

async function onAnalysisTick() {
  if (phase.value !== 'guiding') return
  const now = Date.now()
  if (now > overallDeadline) {
    failVerify(t('faceVerify.timeout'))
    return
  }
  if (now > stepDeadline) {
    failVerify(t('faceVerify.stepTimeout', { step: currentStep.value?.text || '' }))
    return
  }

  const step = currentStep.value
  if (!step) return

  const result = await evaluateFrame()
  if (result.hint) hintMsg.value = result.hint
  else hintMsg.value = step.text

  if (step.key === 'face') {
    if (result.okFace && result.brightnessOk) stepHits.value += 1
    else stepHits.value = Math.max(0, stepHits.value - 1)
  } else if (step.key === 'blink' || step.key === 'blink_double') {
    if (!result.okFace) {
      hintMsg.value = t('faceVerify.keepFaceInFrame')
    } else if (result.blinkHit) {
      blinkCount += 1
      stepHits.value = blinkCount
      if (step.key === 'blink_double' && blinkCount < 2) {
        hintMsg.value = t('faceVerify.blinkDetected', { count: blinkCount })
      }
    }
  } else if (step.key === 'turn_left') {
    if (!result.okFace) hintMsg.value = t('faceVerify.keepFaceVisible')
    else if (result.turnLeftHit) stepHits.value += 1
    else if (sawLeft) hintMsg.value = t('faceVerify.turnBackLeft')
  } else if (step.key === 'turn_right') {
    if (!result.okFace) hintMsg.value = t('faceVerify.keepFaceVisible')
    else if (result.turnRightHit) stepHits.value += 1
    else if (sawRight) hintMsg.value = t('faceVerify.turnBackRight')
  } else if (step.key === 'turn_both') {
    if (!result.okFace) hintMsg.value = t('faceVerify.keepFaceVisible')
    else if (result.turnBothHit) stepHits.value += 1
    else if (sawLeft && !sawRight) hintMsg.value = t('faceVerify.turnOtherSide')
    else if (sawRight && !sawLeft) hintMsg.value = t('faceVerify.turnOtherSide')
  } else if (step.key === 'nod') {
    if (!result.okFace) hintMsg.value = t('faceVerify.keepFaceVisibleNod')
    else if (result.nodHit) stepHits.value += 1
  } else if (step.key === 'shake') {
    if (!result.okFace) hintMsg.value = t('faceVerify.keepFaceVisibleShake')
    else if (result.shakeHit) stepHits.value += 1
  } else if (step.key === 'hold') {
    if (result.okFace && result.brightnessOk && lastFrameMotion < 18) {
      stepHits.value += 1
    } else {
      stepHits.value = Math.max(0, stepHits.value - 2)
      if (lastFrameMotion >= 18) hintMsg.value = t('faceVerify.keepStill')
    }
  }

  updateProgress()

  if (stepHits.value >= step.needHits) {
    advanceStep()
  }
}


function advanceStep() {
  guideIndex.value += 1
  stepHits.value = 0
  resetStepSignals()

  if (guideIndex.value >= challengePlan.value.length) {
    clearTimers()
    progress.value = 100
    void captureAndUpload()
    return
  }

  const next = challengePlan.value[guideIndex.value]
  stepDeadline = Date.now() + next.timeoutMs
  hintMsg.value = next.text
  updateProgress()
}

function failVerify(message: string) {
  stopCamera()
  phase.value = 'failed'
  errorMsg.value = message
  ElMessage.error(message)
}

async function startVerify() {
  errorMsg.value = ''
  hintMsg.value = ''
  previewUrl.value = ''
  progress.value = 0
  guideIndex.value = 0
  stepHits.value = 0
  resetStepSignals()
  // 每次开始验证：重新随机专属动作组合，确保不同用户/会话流程不同
  challengePlan.value = buildChallengePlan()
  challengeCode.value = createChallengeCode()
  phase.value = 'requesting'
  initFaceDetector()

  try {
    if (!window.isSecureContext && location.hostname !== 'localhost') {
      throw new Error(t('faceVerify.httpsRequired'))
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error(t('faceVerify.browserNotSupport'))
    }
    mediaStream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: { ideal: 'user' },
        width: { ideal: 720 },
        height: { ideal: 720 },
        frameRate: { ideal: 24, max: 30 },
      },
    })
    await nextTick()
    const video = videoRef.value
    if (!video) throw new Error('摄像头预览初始化失败')
    video.srcObject = mediaStream
    await video.play()

    await new Promise((r) => setTimeout(r, 350))
    const warm = sampleFrame()
    if (!warm) throw new Error(t('faceVerify.cameraOccupied'))

    phase.value = 'guiding'
    overallDeadline = Date.now() + OVERALL_TIMEOUT_MS
    stepDeadline = Date.now() + challengePlan.value[0].timeoutMs
    hintMsg.value = challengePlan.value[0].text
    analysisTimer = setInterval(() => {
      void onAnalysisTick()
    }, ANALYSIS_INTERVAL_MS)
  } catch (error) {
    stopCamera()
    phase.value = 'failed'
    const msg =
        error instanceof DOMException && error.name === 'NotAllowedError'
            ? t('faceVerify.cameraPermissionDenied')
            : error instanceof Error
                ? error.message
                : t('faceVerify.cameraOpenFailed')
    errorMsg.value = msg
    ElMessage.error(msg)
  }
}

async function finalQualityCheck(ctx: CanvasRenderingContext2D, size: number): Promise<string | null> {
  const image = ctx.getImageData(0, 0, size, size)
  let sum = 0
  let skin = 0
  const total = size * size
  for (let i = 0; i < image.data.length; i += 4) {
    const r = image.data[i]
    const g = image.data[i + 1]
    const b = image.data[i + 2]
    sum += 0.299 * r + 0.587 * g + 0.114 * b
    if (isSkinTone(r, g, b)) skin++
  }
  const brightness = sum / total
  const skinRatio = skin / total
  if (brightness < MIN_BRIGHTNESS || brightness > MAX_BRIGHTNESS) {
    return t('faceVerify.lightInvalid')
  }
  if (skinRatio < 0.05) {
    return t('faceVerify.noValidFace')
  }

  if (faceDetector) {
    const faces = await faceDetector.detect(canvasRef.value as HTMLCanvasElement)
    if (!faces.length) return t('faceVerify.noFaceFinal')
    const box = faces[0].boundingBox
    const area = (box.width * box.height) / (size * size)
    if (area < MIN_FACE_RATIO) return t('faceVerify.faceTooSmall')
    if (area > MAX_FACE_RATIO) return t('faceVerify.faceTooLarge')
  }
  return null
}

async function captureAndUpload() {
  phase.value = 'capturing'
  const video = videoRef.value
  const canvas = canvasRef.value
  if (!video || !canvas) {
    failVerify(t('faceVerify.captureFailed'))
    return
  }

  const size = Math.min(video.videoWidth || 640, video.videoHeight || 640, 720)
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    failVerify('采集失败，请重试')
    return
  }

  const sx = Math.max(0, ((video.videoWidth || size) - size) / 2)
  const sy = Math.max(0, ((video.videoHeight || size) - size) / 2)
  ctx.save()
  ctx.translate(size, 0)
  ctx.scale(-1, 1)
  ctx.drawImage(video, sx, sy, size, size, 0, 0, size, size)
  ctx.restore()

  const qualityError = await finalQualityCheck(ctx, size)
  if (qualityError) {
    failVerify(qualityError)
    return
  }

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.92)
  })
  stopCamera()

  if (!blob || blob.size < 12 * 1024) {
    failVerify(t('faceVerify.imageQualityLow'))
    return
  }

  phase.value = 'uploading'
  try {
    const file = new File([blob], `biometric_${Date.now()}.jpg`, { type: 'image/jpeg' })
    const formData = new FormData()
    formData.append('file', file)
    const res = await request.post<unknown, ApiResult<string>>(
      '/mallapi/common/uploadFile/upload',
      formData,
      { headers: { 'Content-Type': 'multipart/form-data' } },
    )
    const url = typeof res.data === 'string' ? res.data : ''
    if (!isApiSuccess(res.code) || !url) {
      throw new Error(res.message || t('faceVerify.uploadFailed'))
    }
    previewUrl.value = url
    phase.value = 'success'
    emit('update:modelValue', url)
    emit('success', url)
    ElMessage.success(t('faceVerify.statusSuccess'))
  } catch (error) {
    phase.value = 'failed'
    errorMsg.value = error instanceof Error ? error.message : t('faceVerify.uploadFailed')
    ElMessage.error(errorMsg.value)
  }
}

function resetVerify() {
  stopCamera()
  previewUrl.value = ''
  progress.value = 0
  guideIndex.value = 0
  stepHits.value = 0
  errorMsg.value = ''
  hintMsg.value = ''
  challengeCode.value = ''
  challengePlan.value = buildChallengePlan()
  phase.value = 'idle'
  emit('update:modelValue', '')
  emit('clear')
}

function retryVerify() {
  resetVerify()
  void startVerify()
}

onBeforeUnmount(() => {
  stopCamera()
})
</script>

<template>
  <div class="face-verify" :class="[`is-${phase}`]">
    <div class="face-verify__card">
      <div class="face-verify__camera-wrap">
        <div class="face-verify__ring" :style="{ '--progress': `${progress}%` }">
          <div class="face-verify__oval">
            <video
              v-show="isLive"
              ref="videoRef"
              class="face-verify__video"
              playsinline
              muted
              autoplay
            />
            <img
              v-if="phase === 'success' && previewUrl"
              :src="previewUrl"
              :alt="t('faceVerify.bioPhotoAlt')"
              class="face-verify__preview"
            />
            <div v-if="phase === 'idle' || phase === 'failed'" class="face-verify__placeholder">
              <div class="face-verify__cam-icon">
                <el-icon :size="34"><Camera /></el-icon>
              </div>
              <span>{{ phase === 'failed' ? t('faceVerify.verifying') : t('faceVerify.startHint') }}</span>            </div>
            <div v-if="phase === 'guiding'" class="face-verify__scan" />
            <div v-if="phase === 'success'" class="face-verify__badge">
              <el-icon :size="26"><CircleCheck /></el-icon>
            </div>
            <div v-if="phase === 'failed'" class="face-verify__badge is-fail">
              <el-icon :size="26"><WarningFilled /></el-icon>
            </div>
          </div>
        </div>
      </div>

      <div class="face-verify__body">
        <div v-if="challengeCode && phase !== 'idle'" class="face-verify__code">
          {{ t('faceVerify.challengeCode') }}<strong>{{ challengeCode }}</strong>
        </div>

        <div class="face-verify__stepper">
          <div
            v-for="(step, index) in challengePlan"
            :key="`${challengeCode || 'plan'}-${step.key}-${index}`"
            class="face-verify__step"
            :class="{
              'is-done': guideIndex > index || phase === 'success',
              'is-active': phase === 'guiding' && guideIndex === index,
            }"
          >
            <span class="face-verify__dot">{{ index + 1 }}</span>
            <span class="face-verify__step-label">{{ step.shortLabel }}</span>
          </div>
        </div>

        <p class="face-verify__status">{{ statusText }}</p>

        <div
          v-if="phase === 'guiding' || phase === 'capturing' || phase === 'uploading'"
          class="face-verify__progress"
        >
          <el-progress :percentage="progress" :stroke-width="7" :show-text="false" />
          <span>{{ progress }}%</span>
        </div>


        <div class="face-verify__actions">
          <el-button
            v-if="phase === 'idle' || phase === 'failed'"
            type="primary"
            size="large"
            class="face-verify__start"
            @click="startVerify"
          >
            {{ phase === 'failed' ? t('faceVerify.retryVerify') : t('faceVerify.startVerify') }}
          </el-button>
          <template v-else-if="phase === 'success'">
            <el-button type="success" plain class="face-verify__start" @click="retryVerify">
              <el-icon class="el-icon--left"><RefreshRight /></el-icon>
              {{ t('faceVerify.retryVerify') }}
            </el-button>
          </template>
          <el-button
            v-else-if="isLive"
            class="face-verify__cancel"
            @click="resetVerify"
          >
            {{ t('faceVerify.cancelVerify') }}
          </el-button>
        </div>
      </div>
    </div>

    <canvas ref="canvasRef" class="face-verify__canvas" />
    <canvas ref="analysisCanvasRef" class="face-verify__canvas" />
  </div>
</template>

<style scoped lang="scss">
.face-verify {
  padding: 0;

  &__card {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 16px;
    padding: 8px 4px 4px;
    border-radius: 0;
    background: transparent;
    border: none;
  }

  &__camera-wrap {
    display: flex;
    justify-content: center;
  }

  &__ring {
    --progress: 0%;
    width: 220px;
    height: 220px;
    border-radius: 50%;
    padding: 6px;
    background: conic-gradient(from -90deg, #2563eb var(--progress), #e2e8f0 0);
    transition: background 0.2s ease;
  }

  &.is-success &__ring {
    background: conic-gradient(from -90deg, #22c55e 100%, #e2e8f0 0);
  }

  &.is-failed &__ring {
    background: conic-gradient(from -90deg, #ef4444 100%, #e2e8f0 0);
  }

  &__oval {
    position: relative;
    width: 100%;
    height: 100%;
    border-radius: 50%;
    overflow: hidden;
    background: #0f172a;
    box-shadow: inset 0 0 0 2px rgba(255, 255, 255, 0.28);
  }

  &__video,
  &__preview {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  &__video {
    transform: scaleX(-1);
  }

  &__placeholder {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 10px;
    color: #94a3b8;
    background: radial-gradient(circle at 50% 42%, #1e293b 0%, #0f172a 72%);
    font-size: 13px;
  }

  &__cam-icon {
    width: 58px;
    height: 58px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    background: rgba(148, 163, 184, 0.12);
    color: #cbd5e1;
  }

  &__scan {
    position: absolute;
    left: 10%;
    right: 10%;
    height: 2px;
    background: linear-gradient(90deg, transparent, #60a5fa, transparent);
    box-shadow: 0 0 10px #3b82f6;
    animation: face-scan 2s ease-in-out infinite;
  }

  &__badge {
    position: absolute;
    right: 14px;
    bottom: 14px;
    width: 38px;
    height: 38px;
    border-radius: 50%;
    background: #22c55e;
    color: #fff;
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow: 0 4px 12px rgba(34, 197, 94, 0.35);

    &.is-fail {
      background: #ef4444;
      box-shadow: 0 4px 12px rgba(239, 68, 68, 0.3);
    }
  }

  &__body {
    width: 100%;
    max-width: 460px;
    text-align: center;
  }

  &__code {
    margin: 0 0 12px;
    font-size: 13px;
    color: #64748b;

    strong {
      letter-spacing: 0.08em;
      color: #1d4ed8;
      font-weight: 700;
    }
  }

  &__stepper {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(52px, 1fr));
    gap: 8px;
    margin-bottom: 14px;
  }

  &__step {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    opacity: 0.45;
    transition: opacity 0.2s;

    &.is-active,
    &.is-done {
      opacity: 1;
    }
  }

  &__dot {
    width: 26px;
    height: 26px;
    border-radius: 50%;
    border: 1.5px solid #cbd5e1;
    color: #64748b;
    font-size: 13px;
    font-weight: 700;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: #fff;
  }

  &__step.is-active &__dot {
    border-color: #2563eb;
    background: #2563eb;
    color: #fff;
  }

  &__step.is-done &__dot {
    border-color: #16a34a;
    background: #16a34a;
    color: #fff;
  }

  &__step-label {
    font-size: 13px;
    color: #64748b;
    font-weight: 500;
  }

  &__step.is-active &__step-label {
    color: #1d4ed8;
    font-weight: 650;
  }

  &__step.is-done &__step-label {
    color: #15803d;
  }

  &__status {
    margin: 0 0 12px;
    font-size: 14px;
    font-weight: 550;
    color: #1e293b;
    line-height: 1.5;
  }

  &__progress {
    display: flex;
    align-items: center;
    gap: 10px;
    margin: 0 auto 14px;
    max-width: 320px;

    .el-progress {
      flex: 1;
    }

    span {
      font-size: 13px;
      color: #2563eb;
      font-weight: 700;
      min-width: 34px;
      text-align: right;
    }
  }


  &__actions {
    display: flex;
    justify-content: center;
  }

  &__start {
    min-width: 180px;
    height: 42px;
    border-radius: 21px;
    font-size: 14px;
  }

  &__cancel {
    min-width: 120px;
    border-radius: 20px;
  }

  &__canvas {
    display: none;
  }
}

@keyframes face-scan {
  0% { top: 18%; opacity: 0.2; }
  50% { opacity: 1; }
  100% { top: 78%; opacity: 0.2; }
}

@media (max-width: 768px) {
  .face-verify {
    &__card { padding: 16px 12px; }
    &__ring { width: 196px; height: 196px; }
    &__start { width: 100%; }
  }
}
</style>
