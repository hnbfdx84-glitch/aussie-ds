import { afterEach, describe, expect, it } from 'vitest'
import { getLocale, initLocale, localeFromOtherWindow } from '@/i18n'

const STORAGE_KEY = 'APP_LOCALE'

afterEach(() => {
  localStorage.removeItem(STORAGE_KEY)
  window.history.pushState({}, '', '/')
})

describe('localeFromOtherWindow', () => {
  it('keeps guest and user pages on their own language', () => {
    expect(localeFromOtherWindow('/zh', 'en-US', 'zh-CN')).toBeNull()
    expect(localeFromOtherWindow('/zh/dashboard', 'en-US', 'zh-CN')).toBeNull()
    expect(localeFromOtherWindow('/orders', 'zh-CN', 'en-US')).toBeNull()
    expect(localeFromOtherWindow('/login', 'zh-CN', 'en-US')).toBeNull()
  })

  it('still follows another admin window', () => {
    expect(localeFromOtherWindow('/admin/orders', 'en-US', 'zh-CN')).toBe('en-US')
    expect(localeFromOtherWindow('/admin/orders', 'zh-CN', 'zh-CN')).toBeNull()
    expect(localeFromOtherWindow('/admin/orders', 'fr-FR', 'zh-CN')).toBeNull()
  })
})

describe('initLocale', () => {
  it('does not publish the path locale into shared storage', async () => {
    localStorage.setItem(STORAGE_KEY, 'zh-CN')
    window.history.pushState({}, '', '/orders')

    await initLocale()

    expect(getLocale()).toBe('en-US')
    expect(document.documentElement.lang).toBe('en-AU')
    expect(localStorage.getItem(STORAGE_KEY)).toBe('zh-CN')

    window.history.pushState({}, '', '/zh/dashboard')
    await initLocale()

    expect(getLocale()).toBe('zh-CN')
    expect(document.documentElement.lang).toBe('zh-CN')
    expect(localStorage.getItem(STORAGE_KEY)).toBe('zh-CN')
  })

  it('does not reload when another window changes language', async () => {
    window.history.pushState({}, '', '/zh/cart')
    await initLocale()

    expect(() => {
      window.dispatchEvent(new StorageEvent('storage', {
        key: STORAGE_KEY,
        newValue: 'en-US',
        oldValue: 'zh-CN',
      }))
    }).not.toThrow()
    expect(getLocale()).toBe('zh-CN')
  })
})
