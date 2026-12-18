export interface TodoStats {
  pendingPayment: number
  pendingShipment: number
  pendingAfterSale: number
  pendingCancellation?: number
  pendingDistributorAudit?: number
}

export interface RealtimeStats {
  paidAmount: number
  visitors: number
  paidBuyers: number
  views: number
  paidOrders: number
}

export interface ProductRow {
  id: string
  title: string
  sku: string
  category: string
  price: number
  stock: number
  saleStatus: 'on' | 'off'
  sort: number
}

export interface OrderRow {
  id: string
  orderNo: string
  productTitle: string
  amount: number
  memberName: string
  consignee: string
  phone: string
  address: string
  carrier: string
  trackingNo: string
  latestTrack: string
  status: 'unpaid' | 'to_ship' | 'shipped' | 'cancelled' | 'completed'
  createdAt: string
}

export interface FinanceOverviewStats {
  totalDealAmount: number
  refundAmount: number
  netAmount?: number
  paidCount?: number
  refundCount?: number
}

export interface FinanceTopMemberRow {
  name: string
  amount: number
}

export interface FinanceTransactionRow {
  id?: string
  serialNo?: string
  type: string
  orderNo?: string
  orderId?: string
  member?: string
  amount: number
  direction?: 'OUT' | 'IN'
  status?: string
  stripeRef?: string
  remark?: string
  createdAt?: string
  createTime?: string
}
