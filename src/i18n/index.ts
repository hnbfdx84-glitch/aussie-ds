import {createI18n} from 'vue-i18n'
import type {Locale} from './types'
import zhCN from './locales/zh-CN'
import enUS from './locales/en-US'
import {isAdminPath, isZhPublicPath, notePublicPath} from '@/utils/hreflang'

const LOCALE_STORAGE_KEY = 'APP_LOCALE'
const messages = {
  'zh-CN': zhCN,
  'en-US': enUS,
} as const

export function getSavedLocale(): Locale | null {
  const saved = localStorage.getItem(LOCALE_STORAGE_KEY)
  if (saved === 'zh-CN' || saved === 'en-US') {
    return saved
  }
  return null
}


const i18n = createI18n({
  legacy: false,
  locale: getSavedLocale() ?? 'en-US',
  fallbackLocale: 'en-US',
  messages,
})

/**
 * 其他窗口改了 APP_LOCALE 时，只有管理端跟着切换。
 * 游客端和用户端的语言由 URL（/zh 与无前缀）决定。若前台也跟着改并刷新，
 * 两个语言不同的窗口会互相把 localStorage 写回去，页面会一直重新加载。
 */
export function localeFromOtherWindow(pathname: string, incoming: string | null, current: Locale): Locale | null {
  if (!isAdminPath(pathname)) return null
  if (incoming !== 'zh-CN' && incoming !== 'en-US') return null
  if (incoming === current) return null
  return incoming
}

export async function initLocale() {
  notePublicPath(location.pathname)
  if (!isAdminPath(location.pathname)) {
    const pathLocale: Locale = isZhPublicPath(location.pathname) ? 'zh-CN' : 'en-US'
    i18n.global.locale.value = pathLocale
    document.documentElement.lang = pathLocale === 'zh-CN' ? 'zh-CN' : 'en-AU'
    return
  }
  if (getSavedLocale()) return
  try {
    const { getDefaultLanguage } = await import('@/api/language')
    const code = await getDefaultLanguage()
    if (code && (code === 'zh-CN' || code === 'en-US')) {
      setLocale(code)
    }else {
      // 返回值为空，默认 en-US
      setLocale("en-US")
    }
  } catch {
    // 请求失败，默认 en-US
    setLocale("en-US")
  }
}

export function setLocale(locale: Locale) {
  i18n.global.locale.value = locale
  localStorage.setItem(LOCALE_STORAGE_KEY, locale)
  location.reload()
}

window.addEventListener('storage', (e) => {
  if (e.key !== LOCALE_STORAGE_KEY) return
  const next = localeFromOtherWindow(location.pathname, e.newValue, i18n.global.locale.value as Locale)
  if (!next) return
  i18n.global.locale.value = next
  location.reload()
})


export function getLocale(): Locale {
  return i18n.global.locale.value as Locale
}

function lookupMessage(locale: Locale, key: string): unknown {
  return key.split('.').reduce<unknown>((acc, part) => {
    if (acc && typeof acc === 'object' && part in (acc as object)) {
      return (acc as Record<string, unknown>)[part]
    }
    return undefined
  }, messages[locale])
}

/** 按指定语言取文案，不跟随当前全局 locale。管理端请固定传 zh-CN。 */
export function tInLocale(key: string, locale: Locale, named?: Record<string, unknown>) {
  const msg = lookupMessage(locale, key)
  if (typeof msg !== 'string') return key
  if (!named) return msg
  return msg.replace(/\{(\w+)\}/g, (_, name: string) => (
    named[name] == null ? `{${name}}` : String(named[name])
  ))
}

export default i18n
