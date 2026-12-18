import request from '@/utils/request'
import { normalizePageResult } from '@/utils/page'

export type AdminFinanceRange = 'today' | 'yesterday' | '7d' | '30d' | 'month' | 'custom'

export type AdminFinanceTxnType =
  | 'ORDER_PAY'
  | 'ENTRY_FEE'
  | 'FULL_REFUND'
  | 'PARTIAL_REFUND'
  | 'ALL'
  | ''

export interface AdminFinanceQuery {
  range?: AdminFinanceRange
  startDate?: string
  endDate?: string
  type?: AdminFinanceTxnType
  status?: string
  orderId?: string
  serialNo?: string
  userId?: number
  ids?: string[]
  pageNum?: number
  pageSize?: number
}

export interface AdminFinanceSummary {
  range: string
  startTime: string
  endTime: string
  paidAmount: number
  refundAmount: number
  netAmount: number
  paidCount: number
  refundCount: number
  trend: AdminFinanceTrendPoint[]
}

export interface AdminFinanceTrendPoint {
  date: string
  paidAmount: number
  refundAmount: number
  netAmount: number
  paidCount: number
  refundCount: number
}

export interface AdminFinanceDistributorStat {
  userId: number
  distributorName: string
  buyerId: string
  paidAmount: number
  refundAmount: number
  netAmount: number
  paidCount: number
  refundCount: number
}

export interface AdminFinanceTransaction {
  id: string
  type: Exclude<AdminFinanceTxnType, 'ALL' | ''>
  direction: 'OUT' | 'IN'
  amount: number
  status: string
  orderId?: string
  stripeRef?: string
  remark?: string
  createTime: string
}

function num(v: unknown, fallback = 0): number {
  const n = Number(v)
  return Number.isFinite(n) ? n : fallback
}

function toParams(query: AdminFinanceQuery = {}) {
  const range = query.range ?? '7d'
  return {
    range,
    startDate: range === 'custom' ? query.startDate : undefined,
    endDate: range === 'custom' ? query.endDate : undefined,
    type: query.type || undefined,
    status: query.status || undefined,
    orderId: query.orderId || undefined,
    serialNo: query.serialNo || undefined,
    userId: query.userId || undefined,
    ids: query.ids,
    pageNum: query.pageNum,
    pageSize: query.pageSize,
  }
}

function normalizeSummary(raw: any): AdminFinanceSummary {
  const trend = Array.isArray(raw?.trend)
    ? raw.trend.map((p: any) => ({
        date: String(p?.date ?? ''),
        paidAmount: num(p?.paidAmount),
        refundAmount: num(p?.refundAmount),
        netAmount: num(p?.netAmount),
        paidCount: num(p?.paidCount),
        refundCount: num(p?.refundCount),
      }))
    : []
  return {
    range: raw?.range ?? '7d',
    startTime: raw?.startTime ?? '',
    endTime: raw?.endTime ?? '',
    paidAmount: num(raw?.paidAmount),
    refundAmount: num(raw?.refundAmount),
    netAmount: num(raw?.netAmount),
    paidCount: num(raw?.paidCount),
    refundCount: num(raw?.refundCount),
    trend,
  }
}

function normalizeDistributor(d: any): AdminFinanceDistributorStat {
  return {
    userId: num(d?.userId),
    distributorName: String(d?.distributorName ?? '-'),
    buyerId: String(d?.buyerId ?? '').trim(),
    paidAmount: num(d?.paidAmount),
    refundAmount: num(d?.refundAmount),
    netAmount: num(d?.netAmount),
    paidCount: num(d?.paidCount),
    refundCount: num(d?.refundCount),
  }
}

export function fetchAdminFinanceSummary(query: AdminFinanceQuery = {}) {
  return request
    .get<unknown, any>('/adminapi/admin/finance/summary', { params: toParams(query) })
    .then((res: any) => normalizeSummary(res?.data ?? res))
}

export function fetchAdminFinanceDistributors(query: AdminFinanceQuery = {}) {
  return request
    .get<unknown, any>('/adminapi/admin/finance/payment-ranking', { params: toParams(query) })
    .then((res: any) => {
      const list = res?.data ?? res
      return Array.isArray(list) ? list.map(normalizeDistributor) : []
    })
}

export function fetchAdminFinanceDistributorOptions(keyword = '') {
  return request
    .get<unknown, any>('/adminapi/admin/finance/distributor/list', {
      params: { keyword: keyword || undefined },
    })
    .then((res: any) => {
      const list = res?.data ?? res
      return Array.isArray(list) ? list.map(normalizeDistributor) : []
    })
}

export function fetchAdminFinanceTransactions(query: AdminFinanceQuery = {}) {
  return request
    .get<unknown, any>('/adminapi/admin/finance/transactions', { params: toParams(query) })
    .then((res: any) => {
      const page = normalizePageResult<AdminFinanceTransaction>(res?.data ?? res)
      return {
        ...page,
        list: page.list.map((row) => ({
          ...row,
          amount: num(row.amount),
        })),
      }
    })
}

export function exportAdminFinanceTransactions(query: AdminFinanceQuery = {}) {
  const { pageNum, pageSize, ...rest } = toParams(query)
  return request.get('/adminapi/admin/finance/transactions/export', {
    params: rest,
    responseType: 'blob',
    timeout: 180000,
  })
}

/** @deprecated 兼容旧 mock 调用 */
// export async function fetchFinanceOverviewStats() {
//   const summary = await fetchAdminFinanceSummary({ range: '7d' })
//   return {
//     totalDealAmount: summary.paidAmount,
//     refundAmount: summary.refundAmount,
//   }
// }

/** @deprecated 兼容旧 mock 调用 */
export async function fetchFinanceTopMembers() {
  return [] as { name: string; amount: number }[]
}

/** @deprecated 兼容旧 mock 调用 */
export async function fetchFinanceTransactions() {
  const page = await fetchAdminFinanceTransactions({ range: '30d', pageNum: 1, pageSize: 100 })
  return page.list
}
