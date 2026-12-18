import request from '@/utils/request'
import type {ApiResult, PageResult} from '@/types/api.ts'

export interface OperationLogQuery {
    pageNum?: number
    pageSize?: number
    username?: string
    content?: string
    startTime?: string
    endTime?: string
}

export interface OperationLogRecord {
    id: number
    userId?: number | null
    username?: string | null
    content?: string | null
    requestIp?: string | null
    requestParams?: string | null
    status?: 'SUCCESS' | 'FAIL' | string
    errorMessage?: string | null
    createTime?: string | null
}

export function listOperationLogs(query: OperationLogQuery) {
    return request.get<unknown, ApiResult<PageResult<OperationLogRecord>>>('/adminapi/admin/operation-log/list', {
        params: query,
    }).then(res => res.data)
}