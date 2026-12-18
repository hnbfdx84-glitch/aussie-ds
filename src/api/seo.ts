import {shallowRef} from 'vue'
import request from '@/utils/request'
import type {ApiResult} from '@/types/api'
import {
  createDefaultSeoSettings,
  normalizeSeoSettings,
  type SeoSettings,
} from '@/types/seo'
import {isApiSuccess} from '@/utils/apiResult'

let cachedSettings: SeoSettings | null = null
let inflight: Promise<SeoSettings> | null = null

/** 响应式缓存：解析侧 computed 可依赖，避免配置晚到导致错解析 */
export const seoSettingsState = shallowRef<SeoSettings | null>(null)

function commitSettings(settings: SeoSettings): SeoSettings {
  cachedSettings = settings
  seoSettingsState.value = settings
  return settings
}

/** 游客端 / 用户端读取公开 SEO 配置 */
export async function fetchSeoSettings(force = false): Promise<SeoSettings> {
  if (!force && cachedSettings) return cachedSettings
  if (!force && inflight) return inflight

  inflight = request
    .get<unknown, ApiResult<SeoSettings>>('/mallapi/seo/config', {silent: true})
    .then((res) => {
      if (isApiSuccess(res.code) && res.data) {
        return commitSettings(normalizeSeoSettings(res.data))
      }
      return commitSettings(createDefaultSeoSettings())
    })
    .catch(() => commitSettings(createDefaultSeoSettings()))
    .finally(() => {
      inflight = null
    })

  return inflight
}

export function getCachedSeoSettings(): SeoSettings {
  return seoSettingsState.value || cachedSettings || createDefaultSeoSettings()
}

export function clearSeoSettingsCache() {
  cachedSettings = null
  seoSettingsState.value = null
}
