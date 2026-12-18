import request from '@/utils/request'
import { normalizePageResult } from '@/utils/page'
import type { ApiResult, PageResult } from '@/types/api'
import type {
  InvoiceDetail,
  InvoiceLineItem,
  InvoiceListQuery,
  InvoiceSummary,
  InvoiceType,
} from '@/types/bill'
import { INVOICE_ISSUER } from '@/constants/invoice'
import { DISTRIBUTOR_ENTRY_FEE_AUD } from '@/constants/onboarding'

function num(v: unknown, fallback = 0): number {
  const n = Number(v)
  return Number.isFinite(n) ? n : fallback
}

function normalizeSummary(raw: any): InvoiceSummary {
  return {
    id: String(raw?.id ?? ''),
    invoiceNumber: String(raw?.invoiceNumber ?? raw?.invoiceNo ?? ''),
    invoiceType: raw?.invoiceType  as InvoiceType,
    status: (raw?.status ?? 'PAID') as InvoiceSummary['status'],
    currency: String(raw?.currency ?? 'AUD').toUpperCase(),
    amount: num(raw?.amount),
    issueDate: String(raw?.issueDate ?? raw?.paidDate ?? raw?.createTime ?? ''),
    paidDate: String(raw?.paidDate ?? raw?.issueDate ?? raw?.createTime ?? ''),
    paidTime: String(raw?.paidDate ?? raw?.issueDate ?? raw?.createTime ?? ''),
    orderId: raw?.orderId ? String(raw.orderId) : undefined,
    description: String(raw?.description ?? ''),
    pdfUrl: String(raw?.pdfUrl ?? ''),
    createTime: String(raw?.createTime ?? raw?.issueDate ?? ''),
  }
}

function normalizeParty(raw: any) {
  const lines = Array.isArray(raw?.addressLines)
    ? raw.addressLines.map((l: unknown) => String(l)).filter(Boolean)
    : [raw?.address, raw?.companyAddr, raw?.city, raw?.province, raw?.country]
        .map((l) => (l == null ? '' : String(l).trim()))
        .filter(Boolean)

  return {
    name: String(raw?.name ?? raw?.companyName ?? raw?.legalPerson ?? ''),
    companyName: raw?.companyName
      ? String(raw.companyName)
      : raw?.legalName
        ? String(raw.legalName)
        : undefined,
    addressLines: lines,
    phone: raw?.phone || raw?.mobile ? String(raw.phone ?? raw.mobile) : undefined,
    email: raw?.email ? String(raw.email) : undefined,
    taxId: raw?.taxId || raw?.abnCode ? String(raw.taxId ?? raw.abnCode) : undefined,
    legalName: raw?.legalName ? String(raw.legalName) : undefined,
  }
}

function normalizeLineItem(it: any): InvoiceLineItem {
  const unitPriceRaw = it?.unitPrice ?? it?.price ?? it?.salePrice
  const quantityRaw = it?.quantity ?? it?.qty
  const freight = num(it?.freight ?? it?.shippingFee ?? it?.salesFreight)
  const unitPrice = unitPriceRaw == null || unitPriceRaw === '' ? undefined : num(unitPriceRaw)
  const quantity = quantityRaw == null || quantityRaw === '' ? undefined : num(quantityRaw)
  const goods =
    unitPrice != null && quantity != null ? Number((unitPrice * quantity).toFixed(2)) : undefined
  const net = num(
    it?.net ?? it?.total ?? it?.amount ?? (goods != null ? goods + freight : undefined) ?? unitPrice,
  )

  return {
    title: String(it?.title ?? it?.description ?? ''),
    subtitle: it?.subtitle ? String(it.subtitle) : undefined,
    sku: it?.sku ? String(it.sku) : undefined,
    orderId: it?.orderId ? String(it.orderId) : undefined,
    unitPrice,
    quantity,
    freight,
    net,
  }
}

function normalizeDetail(raw: any): InvoiceDetail {
  const summary = normalizeSummary(raw)
  const items: InvoiceLineItem[] = Array.isArray(raw?.items) ? raw.items.map(normalizeLineItem) : []
  const subtotalNet = num(
    raw?.subtotalNet ?? raw?.subtotal,
    items.reduce((s, it) => s + it.net, 0),
  )

  return {
    ...summary,
    amount: num(raw?.amount, subtotalNet),
    issuer: normalizeParty(raw?.issuer ?? INVOICE_ISSUER),
    billTo: normalizeParty(raw?.billTo ?? {}),
    items,
    subtotalNet: Number(subtotalNet.toFixed(2)),
    remark: raw?.remark ? String(raw.remark) : undefined,
    paymentRef: raw?.paymentRef || raw?.stripeRef ? String(raw.paymentRef ?? raw.stripeRef) : undefined,
  }
}

/** 前端演示数据：后端未就绪时兜底，便于联调 UI */
function buildMockInvoices(): InvoiceDetail[] {
  const issuer = {
    name: INVOICE_ISSUER.name,
    companyName: INVOICE_ISSUER.companyName,
    addressLines: [...INVOICE_ISSUER.addressLines],
    email: INVOICE_ISSUER.email,
    legalName: INVOICE_ISSUER.legalName,
    taxId: INVOICE_ISSUER.taxId,
  }

  const billTo = {
    name: '示例分销商',
    addressLines: ['Sydney NSW 2000', 'Australia'],
    email: 'distributor@example.com',
    phone: '+61 400 000 000',
  }

  const joinFee = DISTRIBUTOR_ENTRY_FEE_AUD
  const entryItems: InvoiceLineItem[] = [
    {
      title: 'Onboarding Fee',
      unitPrice: joinFee,
      quantity: 1,
      freight: 0,
      net: joinFee,
    },
  ]

  const orderItems: InvoiceLineItem[] = [
    {
      title: 'Wireless Earbuds Pro',
      sku: 'WEB-PRO-BK',
      orderId: 'DS202609010004',
      unitPrice: 49.9,
      quantity: 2,
      freight: 28.7,
      net: 128.5,
    },
  ]
  const orderNet = Number(orderItems.reduce((s, it) => s + it.net, 0).toFixed(2))

  return [
    {
      id: 'inv-entry-001',
      invoiceNumber: 'ADS-INV-0001',
      type: 'ENTRY_FEE',
      status: 'PAID',
      currency: 'AUD',
      amount: joinFee,
      issueDate: '2026-08-26',
      paidDate: '2026-08-26',
      description: '分销商入驻费',
      createTime: '2026-08-26 10:20:00',
      issuer,
      billTo,
      items: entryItems,
      subtotalNet: joinFee,
      paymentRef: 'pi_mock_entry_001',
    },
    {
      id: 'inv-order-001',
      invoiceNumber: 'ADS-INV-0002',
      type: 'ORDER_PAY',
      status: 'PAID',
      currency: 'AUD',
      amount: orderNet,
      issueDate: '2026-09-01',
      paidDate: '2026-09-01',
      orderId: 'DS202609010004',
      description: '订单支付 DS202609010004',
      createTime: '2026-09-01 14:08:00',
      issuer,
      billTo,
      items: orderItems,
      subtotalNet: orderNet,
      paymentRef: 'pi_mock_order_001',
    },
  ]
}

const mockInvoices = buildMockInvoices()

function dayKey(value?: string) {
  if (!value) return ''
  return value.trim().slice(0, 10)
}

function filterMockList(query: InvoiceListQuery = {}): PageResult<InvoiceSummary> {
  let list = mockInvoices.map((inv) => ({
    id: inv.id,
    invoiceNumber: inv.invoiceNumber,
    type: inv.type,
    status: inv.status,
    currency: inv.currency,
    amount: inv.amount,
    issueDate: inv.issueDate,
    paidDate: inv.paidDate,
    orderId: inv.orderId,
    description: inv.description,
    createTime: inv.createTime,
  }))

  if (query.type) {
    list = list.filter((row) => row.type === query.type)
  }
  if (query.keyword?.trim()) {
    const kw = query.keyword.trim().toLowerCase()
    list = list.filter(
      (row) =>
        row.invoiceNumber.toLowerCase().includes(kw) ||
        row.description.toLowerCase().includes(kw) ||
        (row.orderId && row.orderId.toLowerCase().includes(kw)),
    )
  }

  const start = dayKey(query.startDate)
  const end = dayKey(query.endDate)
  if (start) {
    list = list.filter((row) => dayKey(row.paidDate || row.issueDate || row.createTime) >= start)
  }
  if (end) {
    list = list.filter((row) => dayKey(row.paidDate || row.issueDate || row.createTime) <= end)
  }

  const pageNum = query.pageNum ?? 1
  const pageSize = query.pageSize ?? 10
  const offset = (pageNum - 1) * pageSize
  const slice = list.slice(offset, offset + pageSize)
  return {
    records: slice,
    list: slice,
    total: list.length,
    pageNum,
    pageSize,
  }
}

function applyInvoicePagination(
  rows: InvoiceSummary[],
  query: InvoiceListQuery,
  reportedTotal?: number,
): PageResult<InvoiceSummary> {
  const pageNum = query.pageNum ?? 1
  const pageSize = query.pageSize ?? 10
  let total = Number(reportedTotal)
  if (!Number.isFinite(total) || total < 0) total = 0

  // 后端未分页、一次返回全量时，前端按页切片，保证翻页生效
  if (rows.length > pageSize) {
    total = Math.max(total, rows.length)
    const offset = (pageNum - 1) * pageSize
    const slice = rows.slice(offset, offset + pageSize)
    return { records: slice, list: slice, total, pageNum, pageSize }
  }

  if (total <= 0) total = rows.length
  return { records: rows, list: rows, total, pageNum, pageSize }
}

export function fetchInvoices(query: InvoiceListQuery = {}) {
  const pageNum = query.pageNum ?? 1
  const pageSize = query.pageSize ?? 10
  return request
    .get<unknown, ApiResult<PageResult<any>>>('/mallapi/invoice/list', {
      params: {
        type: query.type || undefined,
        keyword: query.keyword || undefined,
        startDate: query.startDate || undefined,
        endDate: query.endDate || undefined,
        pageNum,
        pageSize,
        page: pageNum,
        current: pageNum,
        size: pageSize,
      },
      silent: true,
    })
    .then((res) => {
      const raw = res?.data ?? res
      if (Array.isArray(raw)) {
        return applyInvoicePagination(raw.map(normalizeSummary), query, raw.length)
      }
      const page = normalizePageResult<any>(raw)
      const totalFromRaw = Number(
        (raw as Record<string, unknown>)?.total ??
          (raw as Record<string, unknown>)?.totalCount ??
          (raw as Record<string, unknown>)?.count ??
          page.total,
      )
      return applyInvoicePagination(
        page.list.map(normalizeSummary),
        query,
        Number.isFinite(totalFromRaw) ? totalFromRaw : page.total,
      )
    })
    .catch(() => filterMockList(query))
}

export function fetchInvoiceDetail(id: string) {
  return request
    .get<unknown, ApiResult<any>>(`/mallapi/invoice/${encodeURIComponent(id)}`, { silent: true })
    .then((res) => normalizeDetail(res?.data ?? res))
    .catch(() => {
      const found = mockInvoices.find((inv) => inv.id === id || inv.invoiceNumber === id)
      if (!found) throw new Error('Invoice not found')
      return structuredClone(found)
    })
}

/** 下载 PDF：后端返回 blob；失败时前端仅提示，由页面走打印兜底 */
export function downloadInvoicePdf(id: string, fileName?: string) {
  return request.get(`/mallapi/invoice/${encodeURIComponent(id)}/pdf`, {
    responseType: 'blob',
    timeout: 120000,
    silent: true,
    fileName: fileName || undefined,
  })
}
