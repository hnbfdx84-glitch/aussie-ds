// F:\remote_pj\dropship_web\src\api\captcha.ts
import CryptoJS from 'crypto-js'
import request from '@/utils/request'

/** 与用户端滑块相同的 AJ-Captcha 服务，管理后台点选使用文字/图案点选类型 */
export const CLICK_CAPTCHA_TYPE = 'clickWord'

/** 管理后台登录走 /adminapi，分销商端走 /mallapi */
export type CaptchaScope = 'mall' | 'admin'

const CAPTCHA_PATH: Record<CaptchaScope, string> = {
  mall: '/mallapi/captcha',
  admin: '/adminapi/captcha',
}

/** 后端 R 结构为 code/msg/data，失败时 data 为空 */
interface CaptchaResponse<T> {
  code?: number
  msg?: string
  message?: string
  data: T | null
}

export interface CaptchaPoint {
  x: number
  y: number
}

export interface CaptchaGetResult {
  originalImageBase64: string
  jigsawImageBase64: string
  secretKey: string
  token: string
  /** 点选验证要按顺序点击的文字或图案 */
  wordList?: string[] | string
}

export interface CaptchaCheckResult {
  result: boolean
  resultCaptcha: string
}

export function getCaptcha(captchaType = 'blockPuzzle', scope: CaptchaScope = 'mall') {
  return request.post<unknown, CaptchaResponse<CaptchaGetResult>>(`${CAPTCHA_PATH[scope]}/get`, {
    captchaType,
    clientUid: getCaptchaClientUid(),
  }).then((res) => {
    if (!res?.data) {
      throw new Error(res?.msg || res?.message || '获取验证码失败')
    }
    return res.data
  })
}

export function checkCaptcha(params: {
  captchaType?: string
  pointJson: string
  token: string
  clientUid: string
  scope?: CaptchaScope
}) {
  const { scope = 'mall', captchaType = 'blockPuzzle', ...rest } = params
  return request.post<unknown, CaptchaResponse<CaptchaCheckResult>>(`${CAPTCHA_PATH[scope]}/check`, {
    captchaType,
    ...rest,
  }).then((res) => {
    const d = (res?.data ?? {}) as Record<string, unknown>
    const captchaVerification = (d.captchaVerification ?? d.resultCaptcha ?? '') as string
    // 如果 captchaVerification 为空，使用 token 作为验证凭证
    const verifyToken = captchaVerification || (d.token as string) || ''
    return {
      result: Boolean(d.result),
      resultCaptcha: verifyToken,
    } as CaptchaCheckResult
  })
}

export function getCaptchaClientUid(): string {
  let uid = localStorage.getItem('AJ_CAPTCHA_UID')
  if (!uid) {
    uid = 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0
      const v = c === 'x' ? r : (r & 0x3) | 0x8
      return v.toString(16)
    })
    localStorage.setItem('AJ_CAPTCHA_UID', uid)
  }
  return uid
}

/** 与滑块校验相同：AES/ECB/PKCS7 加密点击坐标后再交给 /captcha/check */
export function encryptCaptchaPointJson(pointJson: string, secretKey: string): string {
  const key = CryptoJS.enc.Utf8.parse(secretKey)
  return CryptoJS.AES.encrypt(pointJson, key, {
    mode: CryptoJS.mode.ECB,
    padding: CryptoJS.pad.Pkcs7,
  }).toString()
}

export function toCaptchaImagePoint(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
  naturalWidth: number,
  naturalHeight: number,
): CaptchaPoint | null {
  if (!rect.width || !rect.height || !naturalWidth || !naturalHeight) return null
  return {
    x: Math.round(((clientX - rect.left) / rect.width) * naturalWidth),
    y: Math.round(((clientY - rect.top) / rect.height) * naturalHeight),
  }
}

export function isCaptchaPromptImage(word: string) {
  return word.startsWith('data:image') || /^https?:\/\//i.test(word)
}

export function readCaptchaWords(wordList: unknown): string[] {
  if (Array.isArray(wordList)) {
    return wordList.map((item) => String(item).trim()).filter(Boolean)
  }
  if (typeof wordList !== 'string') return []
  const text = wordList.trim()
  if (!text) return []
  if (/[,，]/.test(text)) {
    return text.split(/[,，]/).map((item) => item.trim()).filter(Boolean)
  }
  if (/^[\u4e00-\u9fff]+$/.test(text) && text.length > 1) return [...text]
  return [text]
}
