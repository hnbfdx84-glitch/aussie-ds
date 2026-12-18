import type { FinanceOverviewStats, FinanceTopMemberRow, FinanceTransactionRow } from '@/admin-console/types/entities'

export const FINANCE_OVERVIEW_STATS: FinanceOverviewStats = {
  totalDealAmount: 1248590,
  refundAmount: 12400,
}

export const FINANCE_TOP_MEMBERS: FinanceTopMemberRow[] = [
  { name: '深圳跨境科技有限公司', amount: 45280 },
  { name: '汉斯贸易有限公司', amount: 38150 },
  { name: '李明国际贸易公司', amount: 32900 },
]

export const FINANCE_TRANSACTIONS: FinanceTransactionRow[] = [
  {
    serialNo: 'TX202605280001',
    type: 'purchase',
    orderNo: 'ORD-20260528-001',
    member: '深圳跨境科技有限公司',
    amount: 1280,
    createdAt: '2026-05-28 10:11',
  },
  {
    serialNo: 'TX202605280002',
    type: 'refund',
    orderNo: 'ORD-20260528-002',
    member: '汉斯贸易有限公司',
    amount: -128,
    createdAt: '2026-05-28 10:16',
  },
]
