import request from '@/utils/request'
import type {ApiResult, PageResult} from '@/types/api.ts'

export interface TranslateQuery {
  pageNum?: number
  pageSize?: number
  lanKey?: string
  lanCode?: string
  translateValue?: string
  businessNo?: string
}

export interface TranslateForm {
  id?: number
  lanKey?: string
  lanCode?: string
  translateValue?: string,
  srcValue?: string,
  createName?: string | null,
  createTime?: string | null,
  businessNo?: string | null,
  pageNum?: number,
  pageSize?: number
  autoFlag?: number
}

export interface TranslateRecord extends TranslateForm {
  id: number
}

export function listTranslates(query: TranslateQuery) {
  return request.post<unknown, ApiResult<PageResult<TranslateRecord>>>('/adminapi/admin/translate/list', query)
}

export function createTranslate(data: TranslateForm) {
  return request.post<unknown, ApiResult<TranslateRecord>>('/adminapi/admin/translate/add', data)
}

export function updateTranslate(data: TranslateForm) {
  return request.post<unknown, ApiResult<TranslateRecord>>('/adminapi/admin/translate/update', data)
}

export function deleteTranslate(id: number) {
  return request.post<unknown, ApiResult<unknown>>('/adminapi/admin/translate/delete', {id})
}

export function importTranslates(data: FormData) {
  return request.post<unknown, ApiResult<unknown>>('/adminapi/admin/translate/import', data, {
    headers: {'Content-Type': 'multipart/form-data'},
  })
}

export function exportTranslates(query: TranslateQuery & {ids?: number[]}) {
  return request.post('/adminapi/admin/translate/export', query, {
    responseType: 'blob',
    raw: true,
    silent: true,
  })
}
