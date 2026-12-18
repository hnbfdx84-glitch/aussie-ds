import request from '@/utils/request'
import type {ApiResult, PageResult} from '@/types/api'
import {normalizePageResult} from '@/utils/page'

export interface MallNotice {
  id: number
  title: string
  content?: string
  /** 1-后台发布 2-业务自动通知 */
  source?: number
  pinned?: boolean
  readStatus?: boolean
  publishedAt?: string
  attachments?: string[]
}

export function fetchMyNotices(pageNum = 1, pageSize = 10) {
  return request
    .get<unknown, ApiResult<PageResult<MallNotice>>>('/mallapi/notice/list', {
      params: {pageNum, pageSize},
      silent: true,
    })
    .then((res) => normalizePageResult<MallNotice>(res.data))
}

export function fetchNoticeUnreadCount() {
  return request
    .get<unknown, ApiResult<{unreadCount: number}>>('/mallapi/notice/unread-count', {silent: true})
    .then((res) => Number(res.data?.unreadCount ?? 0))
}

export function markNoticeRead(id: number) {
  return request.put<unknown, ApiResult<void>>(`/mallapi/notice/${id}/read`)
}

export function markAllNoticesRead() {
  return request.put<unknown, ApiResult<void>>('/mallapi/notice/read-all')
}
