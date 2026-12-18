import request from '@/utils/request'
import type {ApiResult} from '@/types/api'

export interface PrivacyPolicy {
    id: number
    title: string
    version?: string
    sort?: number
    content?: string
}

/** 获取前台可见的法律条款标题列表。 */
export function fetchPublishedPrivacyPolicies() {
    return request
        .get<unknown, ApiResult<PrivacyPolicy[]>>('/mallapi/privacy/list', {silent: true})
        .then((res) => res.data)
}

/** 获取指定法律条款的正文详情。 */
export function fetchPrivacyPolicy(id: number) {
    return request
        .get<unknown, ApiResult<PrivacyPolicy>>(`/mallapi/privacy/${id}`, {silent: true})
        .then((res) => res.data)
}
