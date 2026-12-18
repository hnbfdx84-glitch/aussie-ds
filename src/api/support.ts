import request from '@/utils/request'
import type { PageResult} from '@/types/api.ts'
import {normalizePageResult} from '@/utils/page.ts'
export interface SupportTicketPayload {
  name: string
  email: string
  company: string
  description: string
}


export interface SupportTicket {
  id: string
  ticketNo: string
  name: string
  email: string
  company: string
  description: string
  status: 1 | 2 | 3
  assignedTo?: string
  internalNote?: string
  createdAt: string
  updatedAt: string
  lastReplyAt?: string
}

export function submitSupportTicket(data: SupportTicketPayload){
  return request.post('/mallapi/support/ticket/create', data)
}


/** 工单列表查询条件（姓名 / 邮箱 / 公司 / 提交时间范围 + 分页） */
export interface SupportTicketQueryParams {
  pageNum?: number
  pageSize?: number
  name?: string
  email?: string
  company?: string
  status?: string
  dateRange?: string[]
}

export function getSupportTickets(params: SupportTicketQueryParams): Promise<PageResult<SupportTicket>> {
  return request
      .post<unknown, PageResult<SupportTicket>>('/adminapi/support/ticket/list', params)
      .then((res) => res)

}


export function updateSupportTickets(params: SupportTicket){
  return request
      .post('/adminapi/support/ticket/update', params)
      .then((res) => res)

}

/** 分销商工单类型：售后工单 / 业务咨询 */
export type DistributorTicketType = 'AFTER_SALE' | 'BUSINESS'

export type DistributorTicketStatus = 1 | 2 | 3

export interface DistributorTicketReply {
  id?: string | number
  content: string
  senderType?: 'ADMIN' | 'DISTRIBUTOR' | string
  senderName?: string
  createdAt?: string
}

export interface DistributorTicket {
  id: string | number
  ticketNo: string
  type: DistributorTicketType | string | number
  typeName?: string
  userId?: number
  buyerId?: string
  name: string
  email: string
  company: string
  orderNo?: string
  title?: string
  description: string
  status: DistributorTicketStatus
  statusName?: string
  handler?: string
  assignedTo?: string
  internalNote?: string
  createdAt: string
  updatedAt?: string
  lastReplyAt?: string
  replies?: DistributorTicketReply[]
}

export interface DistributorTicketQueryParams {
  pageNum?: number
  pageSize?: number
  type?: DistributorTicketType | string | null
  status?: DistributorTicketStatus | string | number | null
  ticketNo?: string
  name?: string
  email?: string
  company?: string
  orderNo?: string
  dateRange?: string[]
}

export interface DistributorTicketStats {
  pending?: number
  processing?: number
  closed?: number
  afterSale?: number
  business?: number
  total?: number
}

export interface DistributorTicketReplyPayload {
  id: string | number
  content: string
  status?: DistributorTicketStatus
  internalNote?: string
}

export function getDistributorTickets(
  params: DistributorTicketQueryParams,
): Promise<PageResult<DistributorTicket>> {
  return request
    .post<unknown, unknown>('/adminapi/support/distributor-ticket/list', params)
    .then((res) => {
      const page = normalizePageResult<DistributorTicket>(res)
      return { ...page, records: page.records, list: page.list }
    })
}

export function getDistributorTicketDetail(id: string | number) {
  return request.get<unknown, DistributorTicket>(`/adminapi/support/distributor-ticket/${id}`)
}

export function getDistributorTicketStats() {
  return request.get<unknown, DistributorTicketStats>('/adminapi/support/distributor-ticket/stats', {
    silent: true,
  })
}

export function updateDistributorTicket(params: Partial<DistributorTicket> & { id: string | number }) {
  return request.post('/adminapi/support/distributor-ticket/update', params)
}

export function replyDistributorTicket(params: DistributorTicketReplyPayload) {
  return request.post('/adminapi/support/distributor-ticket/reply', params)
}

/** 工单邮件回复场景：客户支持 / 分销商 */
export type TicketEmailScene = 'CUSTOMER_SUPPORT' | 'DISTRIBUTOR'

export interface TicketEmailTemplate {
  id: string | number
  name: string
  subject: string
  content: string
  category?: string
  scene?: TicketEmailScene | 'ALL' | string
  builtin?: boolean
}

export interface TicketEmailContext {
  id: string | number
  ticketNo: string
  name: string
  email: string
  company?: string
  description: string
  title?: string
  orderNo?: string
  typeName?: string
  type?: string
}

export interface TicketProblemCategory {
  value: string
  label: string
  builtin?: boolean
  sort?: number
}

export interface TicketEmailReplyPayload {
  id: string | number
  ticketNo?: string
  scene: TicketEmailScene
  to: string
  subject: string
  content: string
  templateId?: string | number
  markProcessing?: boolean
}

function unwrapApiData<T>(res: unknown): T {
  if (res && typeof res === 'object' && 'data' in res) {
    const data = (res as { data: T }).data
    if (data !== undefined) return data
  }
  return res as T
}

function unwrapList<T>(res: unknown): T[] {
  const data = unwrapApiData<unknown>(res)
  if (Array.isArray(data)) return data as T[]
  if (data && typeof data === 'object') {
    const page = data as {
      records?: T[]
      list?: T[]
      rows?: T[]
      items?: T[]
      data?: unknown
    }
    if (Array.isArray(page.records)) return page.records
    if (Array.isArray(page.list)) return page.list
    if (Array.isArray(page.rows)) return page.rows
    if (Array.isArray(page.items)) return page.items
    if (Array.isArray(page.data)) return page.data as T[]
  }
  return []
}

export function listTicketEmailTemplates(scene?: TicketEmailScene) {
  return request
    .post<unknown, unknown>(
      '/adminapi/support/email-template/list',
      scene ? { scene } : {},
      { silent: true },
    )
    .then((res) => unwrapList<TicketEmailTemplate>(res))
}

export function saveTicketEmailTemplate(
  params: Partial<TicketEmailTemplate> & { name: string; subject: string; content: string },
) {
  return request
    .post<unknown, unknown>('/adminapi/support/email-template/save', params, { silent: true })
    .then((res) => unwrapApiData<TicketEmailTemplate>(res))
}

export function deleteTicketEmailTemplate(id: string | number) {
  return request.delete(`/adminapi/support/email-template/${id}`, { silent: true })
}

export function sendSupportTicketEmail(params: TicketEmailReplyPayload) {const path = '/adminapi/support/ticket/replyEmail'
  return request.post(path, params)
}

export function listTicketProblemCategories() {
  return request
    .post<unknown, unknown>('/adminapi/support/problem-category/list', {}, { silent: true })
    .then((res) => unwrapList<TicketProblemCategory>(res))
}

export function saveTicketProblemCategory(
  params: Partial<TicketProblemCategory> & { label: string },
) {
  return request
    .post<unknown, unknown>('/adminapi/support/problem-category/save', params, { silent: true })
    .then((res) => unwrapApiData<TicketProblemCategory>(res))
}

export function deleteTicketProblemCategory(value: string) {
  return request.delete(`/adminapi/support/problem-category/${encodeURIComponent(value)}`, {
    silent: true,
  })
}