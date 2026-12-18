import request from '@/utils/request'
import type {ApiResult, PageResult} from '@/types/api'

export type ContentType = 'article' | 'agreement' | 'notice' | 'privacy'
export type ContentCategoryStatus = 0 | 1

export interface ContentCategoryQuery {
    pageNum?: number
    pageSize?: number
    contentType?: ContentType
    /** 按分类名称、子分类名称或编码模糊匹配。 */
    name?: string
    status?: ContentCategoryStatus
}

export interface ContentCategoryRecord {
    id: number
    contentType: ContentType
    code: string
    name: string
    subCategoryName: string
    icon: string
    iconColor: string
    description?: string
    status: ContentCategoryStatus
    sortOrder: number
    createTime?: string
    updateTime?: string
}

export interface ContentCategoryForm {
    id?: number
    contentType: ContentType
    code: string
    name: string
    subCategoryName: string
    icon: string
    iconColor: string
    description?: string
    status: ContentCategoryStatus
    sortOrder: number
}

export type ContentCategoryOption = Pick<ContentCategoryRecord, 'id' | 'code' | 'name' | 'subCategoryName' | 'icon' | 'iconColor' | 'sortOrder'>

export function listContentCategories(query: ContentCategoryQuery) {
    return request.get<unknown, ApiResult<PageResult<ContentCategoryRecord>>>('/adminapi/admin/content-category/list', {
        params: query,
    }).then((res) => res.data)
}

export function getContentCategory(id: number) {
    return request.get<unknown, ApiResult<ContentCategoryRecord>>(`/adminapi/admin/content-category/${id}`)
        .then((res) => res.data)
}

export function listContentCategoryOptions(params: Pick<ContentCategoryQuery, 'contentType'>) {
    return request.get<unknown, ApiResult<ContentCategoryOption[]>>('/adminapi/admin/content-category/options', {
        params,
    }).then((res) => res.data)
}

export function createContentCategory(data: ContentCategoryForm) {
    return request.post('/adminapi/admin/content-category', data)
}

export function updateContentCategory(data: ContentCategoryForm) {
    return request.put('/adminapi/admin/content-category', data)
}

export function deleteContentCategory(id: number) {
    return request.delete(`/adminapi/admin/content-category/${id}`)
}
