import request from '@/utils/request'
import type {ApiResult, PageResult} from '@/types/api.ts'

export interface AdminMarketingCategoryQuery {
  pageNum?: number
  pageSize?: number
  cateName?: string
  cateCode?: string
  badge?: string
  badgeType?: string
  locationType?: number | null
  enableFlag?: number | null
}

export interface AdminMarketingCategoryForm {
  id?: number
  cateName?: string
  cateCode?: string
  sortIndex?: number | null
  icon?: string
  badge?: string
  badgeType?: string
  locationType?: number | null
  enableFlag?: number | null
  translations: Record<string, string>
  createTime?: string
  updateTime?: string
  createBy?: number
  updateBy?: number
  delFlag?: number
}

export interface AdminMarketingCategoryRecord {
  id: number
  cateName?: string
  cateCode?: string
  sortIndex?: number | null
  icon?: string
  badge?: string
  badgeType?: string
  locationType?: number | null
  enableFlag?: number | null
  translations?: Record<string, string>
  createTime?: string
  updateTime?: string
  createBy?: number
  updateBy?: number
  delFlag?: number
}

export interface AdminMarketingCategoryOption {
  id: number
  cateName?: string
  cateCode?: string
  sortIndex?: number | null
  icon?: string
  locationType?: number | null
  enableFlag?: number | null
}

export function listMarketingCategories(query: AdminMarketingCategoryQuery) {
  return request.get<unknown, ApiResult<PageResult<AdminMarketingCategoryRecord>>>('/adminapi/admin/marketingCategory/list', {
    params: query,
  }).then(res => res.data)
}

export function listMarketingCategoryOptions(query?: { locationType?: number; enableFlag?: number }) {
  return request.get<unknown, ApiResult<AdminMarketingCategoryOption[]>>('/adminapi/admin/marketingCategory/options', {
    params: query,
  }).then(res => res.data)
}

export function getMarketingCategory(id: number) {
  return request.get<unknown, ApiResult<AdminMarketingCategoryRecord>>(`/adminapi/admin/marketingCategory/${id}`).then(res => res.data)
}

export function createMarketingCategory(data: AdminMarketingCategoryForm) {
  return request.post('/adminapi/admin/marketingCategory', data)
}

export function updateMarketingCategory(data: AdminMarketingCategoryForm) {
  return request.put('/adminapi/admin/marketingCategory', data)
}

export function deleteMarketingCategory(id: number) {
  return request.delete(`/adminapi/admin/marketingCategory/${id}`)
}
