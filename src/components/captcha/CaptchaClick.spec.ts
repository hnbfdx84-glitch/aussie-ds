import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import CryptoJS from 'crypto-js'
import CaptchaClick from './CaptchaClick.vue'
import { checkCaptcha, getCaptcha } from '@/api/captcha'

vi.mock('element-plus', () => ({
  ElMessage: { error: vi.fn(), success: vi.fn() },
}))

vi.mock('@/api/captcha', async () => {
  const actual = await vi.importActual<typeof import('@/api/captcha')>('@/api/captcha')
  return {
    ...actual,
    getCaptcha: vi.fn(),
    checkCaptcha: vi.fn(),
  }
})

const SECRET = '1234567890123456'

function decrypt(cipher: string) {
  const key = CryptoJS.enc.Utf8.parse(SECRET)
  return CryptoJS.AES.decrypt(cipher, key, {
    mode: CryptoJS.mode.ECB,
    padding: CryptoJS.pad.Pkcs7,
  }).toString(CryptoJS.enc.Utf8)
}

function captchaPayload(wordList: string[]) {
  return {
    originalImageBase64: 'abc',
    jigsawImageBase64: '',
    secretKey: SECRET,
    token: 'captcha-token',
    wordList,
  }
}

describe('CaptchaClick', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.clearAllMocks()
  })

  async function mountCaptcha(wordList = ['春', 'https://cdn.example/star.png', '云']) {
    vi.mocked(getCaptcha).mockResolvedValue(captchaPayload(wordList))
    const wrapper = mount(CaptchaClick)
    await flushPromises()
    const image = wrapper.get('img.captcha-click__board')
    Object.defineProperty(image.element, 'naturalWidth', { value: 310 })
    Object.defineProperty(image.element, 'naturalHeight', { value: 155 })
    image.element.getBoundingClientRect = () => ({
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      right: 310,
      bottom: 155,
      width: 310,
      height: 155,
      toJSON() {
        return {}
      },
    })
    return { wrapper, image }
  }

  it('loads a click captcha and only asks the server after every prompt is clicked', async () => {
    vi.useFakeTimers()
    vi.mocked(checkCaptcha).mockResolvedValue({ result: true, resultCaptcha: 'verify-token' })
    const { wrapper, image } = await mountCaptcha()

    expect(getCaptcha).toHaveBeenCalledWith('clickWord', 'admin')
    expect(wrapper.text()).toContain('春')
    expect(wrapper.text()).toContain('云')
    expect(wrapper.get('img.captcha-click__chip-icon').attributes('src')).toBe('https://cdn.example/star.png')

    await image.trigger('click', { clientX: 40, clientY: 28 })
    await image.trigger('click', { clientX: 120, clientY: 70 })
    expect(checkCaptcha).not.toHaveBeenCalled()

    await image.trigger('click', { clientX: 200, clientY: 96 })
    await flushPromises()

    expect(checkCaptcha).toHaveBeenCalledTimes(1)
    const params = vi.mocked(checkCaptcha).mock.calls[0][0]
    expect(params.captchaType).toBe('clickWord')
    expect(params.token).toBe('captcha-token')
    expect(params.clientUid).toBeTruthy()
    expect(params.scope).toBe('admin')
    expect(JSON.parse(decrypt(params.pointJson))).toEqual([
      { x: 40, y: 28 },
      { x: 120, y: 70 },
      { x: 200, y: 96 },
    ])

    expect(wrapper.text()).toContain('验证通过')
    expect(wrapper.emitted('success')).toBeFalsy()
    await vi.advanceTimersByTimeAsync(450)
    expect(wrapper.emitted('success')?.[0]).toEqual(['verify-token'])
  })

  it('asks the parent to fall back when the server returns no click prompts', async () => {
    vi.mocked(getCaptcha).mockResolvedValue(captchaPayload([]))
    const wrapper = mount(CaptchaClick)
    await flushPromises()

    expect(wrapper.emitted('unavailable')).toHaveLength(1)
    expect(wrapper.emitted('success')).toBeFalsy()
  })

  it('does not emit a login token when the server rejects the points', async () => {
    vi.useFakeTimers()
    vi.mocked(checkCaptcha).mockResolvedValue({ result: false, resultCaptcha: '' })
    const { wrapper, image } = await mountCaptcha(['安'])

    await image.trigger('click', { clientX: 16, clientY: 20 })
    await flushPromises()

    expect(wrapper.text()).toContain('验证失败，请重试')
    expect(wrapper.emitted('success')).toBeFalsy()
  })
})
