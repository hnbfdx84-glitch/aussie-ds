export type OrderStatus =
  | 'PENDING'
  | 'UNSHIPPED'
  | 'SHIPPED'
  | 'CANCELLED'

export type PayStatus =
  | 'UNPAID'
  | 'SUCCESS'
  | 'FAILED'
  | 'CLOSED'

export type RefundStatus =
  | 'NONE'
  | 'PARTIAL'
  | 'FULL'

export interface CartItem {
  /** 购物车行唯一标识（同商品不同规格区分） */
  id:number|null
  lineId?: string
  productId: string
  name: string
  sku?: string
  mId?: string
  imageUrl: string
  supplyPrice?: number
  price: number|null
  retailPrice?: number
  selected?: 0|1
  quantity?: number
  qty: number
  stock?: number
  stockQuantity?: number
  totalStock?: number
  saleStatus?: number
  /** 已选规格文案，如「黑色 · 30×25×20cm · ABS」 */
  variantSpecs?: string
  logiCode?: string
  /** 商品币种 ISO 码，如 AUD、USD */
  currency?: string
}

export interface Fulfillment {
  lineOrderId: string
  packageId?: string
  trackId?: string
  carrierCode?: string
  carrierName?: string
  shippingService?: string
  trackingNumber?: string
  trackingUrl?: string
  track718LastStatus?: string
  track718LastStatusCode?: number | null
  track718EstimatedDelivery?: string
  track718FirstOnlineTime?: string
  track718DeliveredTime?: string
  createTime?: string
  updateTime?: string
}

export interface LogisticsPair {
  carrierCode: string
  trackingNumber: string
  trackingUrl?: string
  track718LastStatus?: string
  track718LastStatusCode?: number | null
}

export interface Track718Event {
  signFlag?: number | null
  trackDesc?: string
  trackingNo?: string
  opTime?: number | string | null
  createTime?: string | null
  orderItemId?: string | null
  id?: number | string | null
  shipStatus?: string
  shipStatusCode?: number | null
  logiCode?: string
  logiName?: string
}

export interface OrderItem {
    id?: number
  productId?: string
  name?: string
  orderId?: string
  lineOrderId: string
  lineItemId?: string
  sku?: string
  skuTitle?: string
  imageUrl?: string
  skuImageUrl?: string
  quantity: number
  price?: number
  salePrice?: number
  discount?: number
  taxFee?: number
  platformFee?: number
  salesFreight?: number
  logiCode?: string
  orderAmount?: number
  payAmount?: number
  refundAmount?: number
  currency?: string
  shippingStatus?: boolean | number | string | null
  cancelFlag?: boolean | number | string | null
  cancelledQty?: number | null
  fulfillments?: Fulfillment[]
  shipping?: {
    shippingStatus?: boolean | number | string | null
    trackingNo?: string
    carrierName?: string
    shippingService?: string
    status?: string
    lastEvent?: string
  }
  unitPrice?: number
  subtotal?: number
}

export interface CreateOrderItemPayload {
  productId: string
  orderId?: string
  sku?: string
  skuTitle?: string
  quantity: number
  price?: number
  salePrice?: number
  discount?: number
  taxFee?: number
  platformFee?: number
  salesFreight?: number
  orderAmount?: number
  currency?: string
}

export interface PayLog {
  payId: number
  paySn?: string
  payName?: string
  orderType?: number
  orderId?: number | null
  orderSn?: string
  orderAmount?: number
  payAmount?: number
  payStatus?: number
  payCode?: string
  transactionId?: string
  notifyData?: string
  tokenCode?: string
  createTime?: string
}

export interface PayRefundLog {
  refundId: number
  orderId?: string
  payId?: number
  payCode?: string
  payAmount?: number
  refundSn?: string
  refundAmount?: number
  status?: number
  notifyTime?: string | null
  payDesc?: string
  opId?: number
  createTime?: string
}

export interface ShippingAddress {
  firstName?: string
  lastName?: string
  fullName?: string
  name?: string
  phone?: string
  email?: string
  country?: string
  countryCode?: string
  province?: string
  provinceCode?: string
  city?: string
  cityCode?: string
  street1?: string
  street2?: string
  company?: string
  zipcode?: string
  houseNumber?: string
}

export interface OrderCancellationInfo {
  requester?: string
  cancelReason?: string
  requestTime?: string
}

export interface Order {
  id: number | string
  orderId?: string
  platformOrderId?: string
  salesChannel?: string
  distributorName?: string
  status: OrderStatus | string
  payStatus: PayStatus | string
  refundStatus?: RefundStatus | string | null
  items: OrderItem[]
  freight?: number
  totalAmount: number
  totalPayAmount?: number
  couponDeduct?: number
  totalPayRefundAmount?: number
  totalDiscount?: number
  totalTax?: number
  totalPlatformFee?: number
  totalSalesFreight?: number
  currency: string
  shippingAddress?: ShippingAddress
  buyerMessage?: string
  deliveryType?: 0 | 1 | number
  presale?: 0 | 1 | number
  plan_ship_date?: string
  last_deliver_time?: string
  third_buyer_id?: string
  planShipDate?: string
  lastDeliverTime?: string
  thirdBuyerId?: string
  createdAt?: string
  updateTime?: string
  createTime?: string
  /** 待支付截止时间（毫秒时间戳）。未启用倒计时则为空 */
  payExpireAt?: number | null
  updatedAt?: string
  payTime?: string
  trackingNo?: string
  payLog?: PayLog
  payRefundLog?: PayRefundLog
  /** 待发货取消申请（存在则表示已发起、待审核） */
  cancellation?: OrderCancellationInfo | null
  isCancelRequest?: boolean
  /** 待发货且没有待审核取消申请时为 true */
  cancelButtonFlag?: boolean
}

export interface CreateOrderPayload {
  items: CreateOrderItemPayload[]
  shippingAddress: ShippingAddress
  buyerMessage?: string
  deliveryType?: 0 | 1
  presale?: 0 | 1
  plan_ship_date?: string
  last_deliver_time?: string
  third_buyer_id?: string
  planShipDate?: string
  lastDeliverTime?: string
  thirdBuyerId?: string
}

export interface UpdateOrderPayload {
  shippingAddress: ShippingAddress
  buyerMessage?: string
  deliveryType?: 0 | 1
  presale?: 0 | 1
  planShipDate?: string
  lastDeliverTime?: string
  thirdBuyerId?: string
}

export interface OrderListParams {
  page?: number
  pageNum?: number
  pageSize?: number
  status?: OrderStatus | ''
  statusCodes?: number[]
  orderId?: string
  platformOrderId?: string
  buyerName?: string
  zipcode?: string
  sku?: string
  salesChannel?: string
  userId?: number
  userIds?: number[]
  phone?: string
  ids?: Array<number | string>
  orderStartTime?: string
  orderEndTime?: string
}

/** 订单操作日志 */
export type OrderLogVisibility = 'PUBLIC' | 'INTERNAL'
export type OrderLogOperatorType = 'BUYER' | 'ADMIN' | 'SYSTEM' | 'GATEWAY'

export interface OrderLog {
  id: number
  orderId: string
  action: string
  actionLabel?: string
  fromStatus?: number | null
  toStatus?: number | null
  fromStatusLabel?: string | null
  toStatusLabel?: string | null
  visibility?: OrderLogVisibility | string
  operatorType?: OrderLogOperatorType | string
  operatorId?: number | null
  operatorName?: string | null
  content?: string
  extraJson?: string | null
  createTime?: string
}
