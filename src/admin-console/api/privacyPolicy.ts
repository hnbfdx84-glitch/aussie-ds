import request from '@/utils/request'
import type {ApiResult, PageResult} from '@/types/api'

export interface PrivacyPolicyQuery {
    pageNum?: number
    pageSize?: number
    title?: string
    status?: string
}

export interface PrivacyPolicyRecord {
    id: number
    title: string
    version: string
    sort: number
    content: string
    status: string
    createTime: string
    updateTime: string
    createBy: number
    updateBy: number
}

export function listPrivacyPolicies(query: PrivacyPolicyQuery) {
    return request.get<unknown, ApiResult<PageResult<PrivacyPolicyRecord>>>('/adminapi/admin/privacy/list', {
        params: query,
    }).then((res) => res.data)
}

export function getPrivacyPolicy(id: number) {
    return request.get<unknown, PrivacyPolicyRecord>(`/adminapi/admin/privacy/${id}`)
}

export function addPrivacyPolicy(data: Partial<PrivacyPolicyRecord>) {
    return request.post('/adminapi/admin/privacy', data)
}

export function updatePrivacyPolicy(data: Partial<PrivacyPolicyRecord>) {
    return request.put('/adminapi/admin/privacy', data)
}

export function publishPrivacyPolicy(id: number) {
    return request.put(`/adminapi/admin/privacy/${id}/publish`)
}

export function archivePrivacyPolicy(id: number) {
    return request.put(`/adminapi/admin/privacy/${id}/archive`)
}

export function deletePrivacyPolicy(id: number) {
    return request.delete(`/adminapi/admin/privacy/${id}`)
}
