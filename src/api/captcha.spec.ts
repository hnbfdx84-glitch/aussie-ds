import CryptoJS from 'crypto-js'
import { describe, expect, it } from 'vitest'
import {
  encryptCaptchaPointJson,
  isCaptchaPromptImage,
  readCaptchaWords,
  toCaptchaImagePoint,
} from '@/api/captcha'

const SECRET = '1234567890123456'

function decrypt(cipher: string) {
  const key = CryptoJS.enc.Utf8.parse(SECRET)
  return CryptoJS.AES.decrypt(cipher, key, {
    mode: CryptoJS.mode.ECB,
    padding: CryptoJS.pad.Pkcs7,
  }).toString(CryptoJS.enc.Utf8)
}

describe('captcha point payload', () => {
  it('encrypts click points with the same AES mode as the slider captcha', () => {
    const plain = JSON.stringify([{ x: 40, y: 28 }, { x: 120, y: 90 }])
    const cipher = encryptCaptchaPointJson(plain, SECRET)
    expect(cipher).not.toBe(plain)
    expect(decrypt(cipher)).toBe(plain)
  })

  it('maps a click on the scaled image back to the original pixels', () => {
    expect(toCaptchaImagePoint(80, 40, { left: 0, top: 0, width: 620, height: 310 }, 310, 155)).toEqual({
      x: 40,
      y: 20,
    })
    expect(toCaptchaImagePoint(10, 10, { left: 0, top: 0, width: 0, height: 155 }, 310, 155)).toBeNull()
  })

  it('reads ordered text and icon prompts from the captcha payload', () => {
    expect(readCaptchaWords(['春', '花', 'https://cdn.example/star.png'])).toEqual([
      '春',
      '花',
      'https://cdn.example/star.png',
    ])
    expect(readCaptchaWords('春,花，云')).toEqual(['春', '花', '云'])
    expect(readCaptchaWords('春花')).toEqual(['春', '花'])
    expect(isCaptchaPromptImage('https://cdn.example/star.png')).toBe(true)
    expect(isCaptchaPromptImage('春')).toBe(false)
  })
})
