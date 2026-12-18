import request from '@/utils/request'
import type {ApiResult, PageResult} from '@/types/api.ts'

export interface AdminSystemConfigQuery {
    pageNum?: number
    pageSize?: number
    keyName?: string
    status?: 0 | 1
}

export interface AdminSystemConfigForm {
    id?: number
    keyName: string
    valueName: string
    remark?: string
    status: 0 | 1
}

export interface AdminSystemConfigRecord extends AdminSystemConfigForm {
    id: number
}

export function listSystemConfigs(query: AdminSystemConfigQuery) {
    return request.get<unknown, ApiResult<PageResult<AdminSystemConfigRecord>>>('/adminapi/admin/system-config/list', {
        params: query,
    }).then(res => res.data)
}

export function getSystemConfig(id: number) {
    return request.get<unknown, ApiResult<AdminSystemConfigRecord>>(`/adminapi/admin/system-config/${id}`).then(res => res.data)
}

export function createSystemConfig(data: AdminSystemConfigForm) {
    return request.post('/adminapi/admin/system-config', data)
}

export function updateSystemConfig(data: AdminSystemConfigForm) {
    return request.put('/adminapi/admin/system-config', data)
}

export function updateSystemConfigStatus(id: number, status: 0 | 1) {
    return request.put(`/adminapi/admin/system-config/${id}/status`, {status})
}

export function deleteSystemConfig(id: number) {
    return request.delete(`/adminapi/admin/system-config/${id}`)
}
