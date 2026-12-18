import request from '@/utils/request'
import { normalizePageResult } from '@/utils/page'

export type DashboardRange = 'today' | 'yesterday' | '7d' | '30d' | 'month' | 'custom'

export interface DashboardQueryParams {
  range?: DashboardRange
  startDate?: string
  endDate?: string
}

export interface DashboardTrendPoint {
  date: string
  expenditureAmount: number
  orderCount: number
}

export interface DashboardOverview {
  range: DashboardRange | string
  startTime: string
  endTime: string
  expenditureAmount: number
  prevExpenditureAmount: number
  expenditureMomRate: number | null
  paidOrderCount: number
  prevPaidOrderCount: number
  orderCountMomRate: number | null
  avgOrderAmount: number
  pendingPaymentCount: number
  unshippedCount: number
  trend: DashboardTrendPoint[]
}

export interface FinanceSummary {
  range: DashboardRange | string
  startTime: string
  endTime: string
  paidAmount: number
  refundAmount: number
  netAmount: number
  paidCount: number
  refundCount: number
  trend: FinanceTrendPoint[]
}

export interface FinanceTrendPoint {
  date: string
  paidAmount: number
  refundAmount: number
  netAmount: number
  paidCount: number
  refundCount: number
}

export type FinanceTxnType = 'ORDER_PAY' | 'ENTRY_FEE' | 'FULL_REFUND' | 'PARTIAL_REFUND' | 'ALL'
export type FinanceTxnStatus = 'SUCCESS' | 'PENDING' | 'FAILED' | 'CLOSED' | 'UNPAID' | ''

export interface FinanceTransaction {
  id: string
  type: Exclude<FinanceTxnType, 'ALL'>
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

function normalizeOverview(raw: any): DashboardOverview {
  const trend = Array.isArray(raw?.trend)
    ? raw.trend.map((p: any) => ({
        date: String(p?.date ?? ''),
        expenditureAmount: num(p?.expenditureAmount),
        orderCount: num(p?.orderCount),
      }))
    : []
  return {
    range: raw?.range ?? '7d',
    startTime: raw?.startTime ?? '',
    endTime: raw?.endTime ?? '',
    expenditureAmount: num(raw?.expenditureAmount),
    prevExpenditureAmount: num(raw?.prevExpenditureAmount),
    expenditureMomRate:
      raw?.expenditureMomRate === null || raw?.expenditureMomRate === undefined
        ? null
        : num(raw.expenditureMomRate),
    paidOrderCount: num(raw?.paidOrderCount),
    prevPaidOrderCount: num(raw?.prevPaidOrderCount),
    orderCountMomRate:
      raw?.orderCountMomRate === null || raw?.orderCountMomRate === undefined
        ? null
        : num(raw.orderCountMomRate),
    avgOrderAmount: num(raw?.avgOrderAmount),
    pendingPaymentCount: num(raw?.pendingPaymentCount),
    unshippedCount: num(raw?.unshippedCount),
    trend,
  }
}

function normalizeFinanceSummary(raw: any): FinanceSummary {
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

function toRangeParams(params: DashboardQueryParams = {}) {
  const range = params.range ?? '7d'
  return {
    range,
    startDate: range === 'custom' ? params.startDate : undefined,
    endDate: range === 'custom' ? params.endDate : undefined,
  }
}

export function fetchDashboardOverview(params: DashboardQueryParams | DashboardRange = '7d') {
  const query = typeof params === 'string' ? { range: params } : params
  return request
    .get<unknown, any>('/mallapi/dashboard/overview', { params: toRangeParams(query) })
    .then((res: any) => normalizeOverview(res?.data ?? res))
}

export function fetchFinanceSummary(params: DashboardQueryParams | DashboardRange = '7d') {
  const query = typeof params === 'string' ? { range: params } : params
  return request
    .get<unknown, any>('/mallapi/dashboard/finance/summary', { params: toRangeParams(query) })
    .then((res: any) => normalizeFinanceSummary(res?.data ?? res))
}

export function fetchFinanceTransactions(params: {
  range?: DashboardRange
  startDate?: string
  endDate?: string
  type?: FinanceTxnType | ''
  status?: FinanceTxnStatus
  pageNum?: number
  pageSize?: number
} = {}) {
  return request
    .get<unknown, any>('/mallapi/dashboard/finance/transactions', {
      params: {
        ...toRangeParams(params),
        type: params.type || undefined,
        status: params.status || undefined,
        pageNum: params.pageNum ?? 1,
        pageSize: params.pageSize ?? 10,
      },
    })
    .then((res: any) => {
      const page = normalizePageResult<FinanceTransaction>(res?.data ?? res)
      return {
        ...page,
        list: page.list.map((row) => ({
          ...row,
          amount: num(row.amount),
        })),
      }
    })
}

export function exportFinanceTransactions(params: {
  range?: DashboardRange
  startDate?: string
  endDate?: string
  type?: FinanceTxnType | ''
  status?: FinanceTxnStatus
} = {}) {
  return request.get('/mallapi/dashboard/finance/transactions/export', {
    params: {
      ...toRangeParams(params),
      type: params.type || undefined,
      status: params.status || undefined,
    },
    responseType: 'blob',
    timeout: 180000,
  })
}
