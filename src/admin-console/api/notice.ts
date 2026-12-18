import request from '@/utils/request'
import type {ApiResult, PageResult} from '@/types/api'

export type NoticeScope = 'all' | 'distributor' | 'selected'

export interface NoticeQuery {
    pageNum?: number
    pageSize?: number
    title?: string
    publishStatus?: string
    scope?: NoticeScope | ''
}

export interface DistributorRecord {
    userId: number
    username: string
    nickname: string
    mobile: string
    role: string
}

export interface NoticeRecord {
    id: number
    title: string
    scope: string
    content: string
    publishStatus: string
    pinned: boolean
    publishedAt: string
    createTime: string
    updateTime: string
    targetUserIds?: number[]
    targetUserCount?: number
}

export function listNotices(query: NoticeQuery) {
    return request.get<unknown, ApiResult<PageResult<NoticeRecord>>>('/adminapi/admin/notice/list', {
        params: query,
    }).then((res) => res.data)
}

export function getNotice(id: number) {
    return request.get<unknown, ApiResult<NoticeRecord>>(`/adminapi/admin/notice/${id}`)
        .then((res) => res.data)
}

export function listNoticeTargetUsers(id: number) {
    return request.get<unknown, ApiResult<DistributorRecord[]>>(
        `/adminapi/admin/notice/${id}/target-users`,
    ).then((res) => res.data)
}

export function addNotice(data: Partial<NoticeRecord>) {
    return request.post('/adminapi/admin/notice', data)
}

export function updateNotice(data: Partial<NoticeRecord>) {
    return request.put('/adminapi/admin/notice', data)
}

export function publishNotice(id: number) {
    return request.put(`/adminapi/admin/notice/${id}/publish`)
}

export function toggleNoticePin(id: number) {
    return request.put(`/adminapi/admin/notice/${id}/pin`)
}

export function deleteNotice(id: number) {
    return request.delete(`/adminapi/admin/notice/${id}`)
}

export function listDistributors(params: {
    pageNum?: number
    pageSize?: number
    keyword?: string
}) {
    return request.get<unknown, ApiResult<PageResult<DistributorRecord>>>(
        '/adminapi/admin/notice/distributors',
        {params},
    ).then((res) => res.data)
}
