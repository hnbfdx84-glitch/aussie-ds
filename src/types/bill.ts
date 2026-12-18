/** 发票类型：入驻支付 / 订单支付 */
export type InvoiceType = 1 | 2 | null

/** 发票状态：支付后开具，默认已支付 */
export type InvoiceStatus = 'PAID' | 'ISSUED' | 'VOID'

export interface InvoiceParty {
  name: string
  /** 公司全称（展示在地址上方） */
  companyName?: string
  addressLines: string[]
  phone?: string
  email?: string
  taxId?: string
  legalName?: string
}

export interface InvoiceLineItem {
  /** 描述 / Type（不再展示 title，保留兼容） */
  title: string
  subtitle?: string
  /** SKU */
  sku?: string
  /** 订单号 */
  orderId?: string
  /** 净额 Net */
  net: number
}

export interface InvoiceSummary {
  id: string
  invoiceNumber: string
  invoiceType: InvoiceType
  status: InvoiceStatus
  currency: string
  pdfUrl?:string
  amount: number
  issueDate: string
  paidTime: string
  paidDate: string
  /** 关联订单号（订单支付） */
  orderId?: string
  /** 摘要文案，列表展示用 */
  description: string
  createTime: string
}

export interface InvoiceDetail extends InvoiceSummary {
  issuer: InvoiceParty
  billTo: InvoiceParty
  items: InvoiceLineItem[]
  /** Net 合计 */
  subtotalNet: number
  /** 备注（可选） */
  remark?: string
  /** 支付渠道参考号 */
  paymentRef?: string
}

export interface InvoiceListQuery {
  type?: InvoiceType | ''
  pageNum?: number
  pageSize?: number
  keyword?: string
  /** 支付/开票开始日期 YYYY-MM-DD 或带时间 */
  startDate?: string
  /** 支付/开票结束日期 */
  endDate?: string
}
