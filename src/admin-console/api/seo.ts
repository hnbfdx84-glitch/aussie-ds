import request from '@/utils/request'
import type {ApiResult} from '@/types/api'
import {
  listSystemConfigs,
  createSystemConfig,
  updateSystemConfig,
  type AdminSystemConfigRecord,
} from '@/admin-console/api/systemConfig'
import {
  createDefaultSeoSettings,
  normalizeSeoSettings,
  SEO_SYSTEM_CONFIG_KEY,
  type SeoSettings,
} from '@/types/seo'
import {normalizePageResult} from '@/utils/page'
import {isApiSuccess} from '@/utils/apiResult'

function parseConfigValue(valueName?: string): SeoSettings | null {
  if (!valueName?.trim()) return null
  try {
    return normalizeSeoSettings(JSON.parse(valueName))
  } catch {
    return null
  }
}

async function findSeoSystemConfig(): Promise<AdminSystemConfigRecord | null> {
  const result = await listSystemConfigs({
    keyName: SEO_SYSTEM_CONFIG_KEY,
    pageNum: 1,
    pageSize: 20,
  })
  const page = normalizePageResult<AdminSystemConfigRecord>(result)
  const exact = page.list.find((item) => item.keyName === SEO_SYSTEM_CONFIG_KEY)
  return exact || null
}

/** 读取管理端 SEO 配置（优先专用接口，回退系统配置表） */
export async function getAdminSeoSettings(localeCodes?: string[]): Promise<{
  settings: SeoSettings
  configId?: number
}> {
  try {
    const res = await request.get<unknown, ApiResult<SeoSettings>>('/adminapi/admin/seo/config', {
      silent: true,
    })
    if (isApiSuccess(res.code) && res.data) {
      return {settings: normalizeSeoSettings(res.data, localeCodes)}
    }
  } catch {
    // fall through to system-config
  }

  const record = await findSeoSystemConfig()
  if (record) {
    return {
      settings: parseConfigValue(record.valueName) || createDefaultSeoSettings(localeCodes),
      configId: record.id,
    }
  }
  return {settings: createDefaultSeoSettings(localeCodes)}
}

/** 保存管理端 SEO 配置 */
export async function saveAdminSeoSettings(settings: SeoSettings, configId?: number) {
  const payload = normalizeSeoSettings(settings)
  const valueName = JSON.stringify(payload)

  try {
    const res = await request.put<unknown, ApiResult<unknown>>('/adminapi/admin/seo/config', payload, {
      silent: true,
    })
    if (isApiSuccess(res.code)) {
      return payload
    }
  } catch {
    // fall through to system-config persistence
  }

  if (configId) {
    await updateSystemConfig({
      id: configId,
      keyName: SEO_SYSTEM_CONFIG_KEY,
      valueName,
      remark: '站点 SEO 多语言配置（Google 等主流搜索引擎）',
      status: 1,
    })
    return payload
  }

  const existing = await findSeoSystemConfig()
  if (existing) {
    await updateSystemConfig({
      id: existing.id,
      keyName: SEO_SYSTEM_CONFIG_KEY,
      valueName,
      remark: existing.remark || '站点 SEO 多语言配置（Google 等主流搜索引擎）',
      status: 1,
    })
    return payload
  }

  await createSystemConfig({
    keyName: SEO_SYSTEM_CONFIG_KEY,
    valueName,
    remark: '站点 SEO 多语言配置（Google 等主流搜索引擎）',
    status: 1,
  })
  return payload
}

export type {SeoSettings}
