import request from '@/utils/request'

function dataOf<T>(res: any): T {
  return (res?.data ?? res) as T
}

export interface WalletSummary {
  site: string
  currency: string
  balance: number
  frozenAmount: number
  available: number
  consumed?: number
  recharged?: number
  withdrawn?: number
  couponAvailable?: number
}

export interface WalletCoupon {
  id: number
  couponNo?: string
  faceValue: number
  useThreshold: number
  expireTime?: string
  usedTime?: string
  usable?: boolean
  status?: string
  currency?: string
  grantSource?: string
}

export interface PayQuote {
  currency: string
  payable: number
  available: number
  coupons: WalletCoupon[]
  couponDeduct: number
  balancePay: number
  balanceEnough: boolean
  balanceAfter: number
}

export function fetchWalletSummary(site = 'AU') {
  return request.get<unknown, any>('/mallapi/wallet/summary', { params: { site } }).then((res) => dataOf<WalletSummary>(res))
}

export function fetchWalletLedgers(site = 'AU', pageNum = 1, pageSize = 10) {
  return request.get<unknown, any>('/mallapi/wallet/ledgers', { params: { site, pageNum, pageSize } }).then((res) => dataOf<any>(res))
}

export function fetchMyCoupons(status = 'AVAILABLE', pageNum = 1, pageSize = 8) {
  return request.get<unknown, any>('/mallapi/wallet/coupons', { params: { status, pageNum, pageSize } }).then((res) => dataOf<any>(res))
}

export function submitRecharge(body: Record<string, unknown>) {
  return request.post('/mallapi/wallet/recharge', body)
}

export function fetchMyRecharges(pageNum = 1, pageSize = 10) {
  return request.get<unknown, any>('/mallapi/wallet/recharge', { params: { pageNum, pageSize } }).then((res) => dataOf<any>(res))
}

export interface PayoutAccount {
  ready: boolean
  payeeName?: string
  bankName?: string
  payeeAccount?: string
  bankBranch?: string
  bankBsb?: string
  bankSwift?: string
}

export function fetchPayoutAccount() {
  return request.get<unknown, any>('/mallapi/wallet/payout-account').then((res) => dataOf<PayoutAccount>(res))
}

export function submitWithdraw(body: Record<string, unknown>) {
  return request.post('/mallapi/wallet/withdraw', body)
}

export function fetchMyWithdraws(pageNum = 1, pageSize = 10) {
  return request.get<unknown, any>('/mallapi/wallet/withdraw', { params: { pageNum, pageSize } }).then((res) => dataOf<any>(res))
}

export function quoteBalancePay(ids: number[], couponId?: number) {
  return request.post<unknown, any>('/mallapi/wallet/pay-quote', { ids, couponId: couponId ?? null }).then((res) => dataOf<PayQuote>(res))
}

export function payByBalance(ids: number[], couponId?: number) {
  return request.post<unknown, any>('/mallapi/wallet/pay', { ids, couponId: couponId ?? null }).then((res) => dataOf<any>(res))
}
