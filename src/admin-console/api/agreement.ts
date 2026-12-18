import request from '@/utils/request'
import type {ApiResult, PageResult} from '@/types/api'

export interface AgreementQuery {
    pageNum?: number
    pageSize?: number
    title?: string
    categoryId?: number
    status?: string
}

export interface AgreementRecord {
    id: number
    title: string
    categoryId: number
    categoryName?: string
    categoryCode?: string
    version: string
    content: string
    status: string
    createTime: string
    updateTime: string
    createBy: number
    updateBy: number
}

export function listAgreements(query: AgreementQuery) {
    return request.get<unknown, ApiResult<PageResult<AgreementRecord>>>('/adminapi/admin/agreement/list', {
        params: query,
    }).then((res) => res.data)
}

export function getAgreement(id: number) {
    return request.get<unknown, AgreementRecord>(`/adminapi/admin/agreement/${id}`)
}

export function addAgreement(data: Partial<AgreementRecord>) {
    return request.post('/adminapi/admin/agreement', data)
}

export function updateAgreement(data: Partial<AgreementRecord>) {
    return request.put('/adminapi/admin/agreement', data)
}

export function publishAgreement(id: number) {
    return request.put(`/adminapi/admin/agreement/${id}/publish`)
}

export function archiveAgreement(id: number) {
    return request.put(`/adminapi/admin/agreement/${id}/archive`)
}

export function deleteAgreement(id: number) {
    return request.delete(`/adminapi/admin/agreement/${id}`)
}
