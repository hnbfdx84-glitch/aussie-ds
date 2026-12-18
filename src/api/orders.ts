import request from '@/utils/request'
import type {CreateOrderPayload, Order, OrderListParams, OrderLog, PayStatus, RefundStatus, Track718Event, UpdateOrderPayload,} from '@/types/order'
import {normalizePageResult} from '@/utils/page'
import {normalizeOrderStatus} from '@/utils/orderStatus'
import { getLocale } from '@/i18n'
import { parseCardCheckout, type CardCheckout } from '@/utils/cardCheckout'

export interface OrderStatusSummary {
    ALL: number
    PENDING: number
    UNSHIPPED: number
    SHIPPED: number
    CANCELLED: number
}

function normalizeOrder(order: Order): Order {
    return {
        ...order,
        status: normalizeOrderStatus(order.status),
        payStatus: normalizePayStatus(order.payStatus),
        refundStatus: normalizeRefundStatus(order.refundStatus),
    }
}

function normalizePayStatus(status: unknown): PayStatus {
    if (typeof status === 'string') {
        const upper = status.trim().toUpperCase()
        if (['UNPAID', 'SUCCESS', 'FAILED', 'CLOSED'].includes(upper)) {
            return upper as PayStatus
        }
    }
    if (status === 1) return 'SUCCESS'
    if (status === 2) return 'FAILED'
    if (status === 3) return 'CLOSED'
    return 'UNPAID'
}

function normalizeRefundStatus(status: unknown): RefundStatus {
    if (typeof status === 'string') {
        const upper = status.trim().toUpperCase()
        if (['NONE', 'PARTIAL', 'FULL'].includes(upper)) {
            return upper as RefundStatus
        }
    }
    if (status === 1) return 'PARTIAL'
    if (status === 2) return 'FULL'
    return 'NONE'
}

export function fetchAdminOrders(params: OrderListParams = {}) {
    const {page, ...rest} = params
    const requestParams = {
        ...rest,
        pageNum: rest.pageNum ?? page,
    }
    return request.get<unknown, unknown>('/adminapi/order/list', {
        params: requestParams,
    }).then((res: any) => {
        const data = res?.data || res
        const pageResult = normalizePageResult<Order>(data)
        return {
            ...pageResult,
            list: pageResult.list.map(normalizeOrder),
        }
    })
}

export function fetchOrders(params: OrderListParams = {}) {
    const {page, ...rest} = params
    const requestParams = {
        ...rest,
        pageNum: rest.pageNum ?? page,
    }
    return request.get<unknown, unknown>('/mallapi/order/list', {
        params: requestParams,
    }).then((res: any) => {
            const data = res?.data || res
            const pageResult = normalizePageResult<Order>(data)
            return {
                ...pageResult,
                list: pageResult.list.map(normalizeOrder),
            }
        })
}

function normalizeStatusSummary(summary: any): OrderStatusSummary {
    return {
        ALL: Number(summary?.ALL ?? 0),
        PENDING: Number(summary?.PENDING ?? 0),
        UNSHIPPED: Number(summary?.UNSHIPPED ?? 0),
        SHIPPED: Number(summary?.SHIPPED ?? 0),
        CANCELLED: Number(summary?.CANCELLED ?? 0),
    }
}

export function fetchAdminOrderStatusSummary(params: OrderListParams = {}) {
    return request.get<unknown, unknown>('/adminapi/order/status-summary', {
        params,
    }).then((res: any) => normalizeStatusSummary(res?.data || res))
}

export function fetchOrderStatusSummary(params: OrderListParams = {}) {
    return request.get<unknown, unknown>('/mallapi/order/status-summary', {
        params,
    }).then((res: any) => normalizeStatusSummary(res?.data || res))
}

function toExportOrderParams(params: OrderListParams = {}) {
    const { page, pageNum, pageSize, ...rest } = params
    return rest
}

export function exportAdminOrders(params: OrderListParams = {}) {
    return request.get('/adminapi/order/export', {
        params: toExportOrderParams(params),
        responseType: 'blob',
        timeout: 180000,
    })
}

export function exportMallOrders(params: OrderListParams = {}) {
    return request.get('/mallapi/order/export', {
        params: toExportOrderParams(params),
        responseType: 'blob',
        timeout: 180000,
    })
}

export function fetchOrderById(orderId: string) {
    return request
        .get<unknown, any>(`/mallapi/order/${orderId}`)
        .then((res: any) => {
            // 从 body.data 中获取订单数据
            const order = res?.data || res
            return normalizeOrder(order)
        })
}

export function fetchAdminOrderById(orderId: string) {
    return request
        .get<unknown, any>(`/adminapi/order/${orderId}`)
        .then((res: any) => {
            const order = res?.data || res
            return normalizeOrder(order)
        })
}

export interface OrderImportErrorItem {
    rowNumber?: number
    platformOrderId?: string
    sku?: string
    reason?: string
    type?: 'FAIL' | 'SKIP' | string
}

export interface OrderImportResult {
    platform?: string
    totalRows: number
    orderCount: number
    successCount: number
    skipCount: number
    failCount: number
    errors: OrderImportErrorItem[]
}

export function importMallOrders(data: FormData) {
    return request.post<unknown, { data?: OrderImportResult } | OrderImportResult>('/mallapi/order/import', data, {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 180000,
    }).then((res: any) => {
        const data = (res?.data || res) as OrderImportResult
        return {
            platform: data?.platform,
            totalRows: Number(data?.totalRows ?? 0),
            orderCount: Number(data?.orderCount ?? 0),
            successCount: Number(data?.successCount ?? 0),
            skipCount: Number(data?.skipCount ?? 0),
            failCount: Number(data?.failCount ?? 0),
            errors: Array.isArray(data?.errors) ? data.errors : [],
        }
    })
}

export function importAdminOrders(data: FormData) {
    return request.post<unknown, { data?: OrderImportResult } | OrderImportResult>('/adminapi/order/import', data, {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 180000,
    }).then((res: any) => {
        const data = (res?.data || res) as OrderImportResult
        return {
            platform: data?.platform,
            totalRows: Number(data?.totalRows ?? 0),
            orderCount: Number(data?.orderCount ?? 0),
            successCount: Number(data?.successCount ?? 0),
            skipCount: Number(data?.skipCount ?? 0),
            failCount: Number(data?.failCount ?? 0),
            errors: Array.isArray(data?.errors) ? data.errors : [],
        }
    })
}

export function createOrder(payload: CreateOrderPayload) {
    return request
        .post<unknown, any>('/mallapi/order/createOrder', payload)
        .then((res: any) => {
            // 从 body.data 中获取订单数据
            const order = res?.data || res
            return normalizeOrder(order)
        })
}

/** 已取消订单重新发起，返回新的待付款订单 */
export function recreateCancelledOrder(orderId: string) {
    return request
        .post<unknown, any>(`/mallapi/order/recreate/${encodeURIComponent(orderId)}`)
        .then((res: any) => {
            const order = res?.data || res
            return normalizeOrder(order)
        })
}

/** 管理端：已取消订单重新发起 */
export function recreateAdminCancelledOrder(orderId: string) {
    return request
        .post<unknown, any>(`/adminapi/order/recreate/${encodeURIComponent(orderId)}`)
        .then((res: any) => {
            const order = res?.data || res
            return normalizeOrder(order)
        })
}

export function updatePendingOrder(orderId: string, payload: UpdateOrderPayload) {
    return request
        .post<unknown, any>(`/mallapi/order/update/${encodeURIComponent(orderId)}`, payload)
        .then((res: any) => {
            const order = res?.data || res
            return normalizeOrder(order)
        })
}

export function updateAdminPendingOrder(orderId: string, payload: UpdateOrderPayload) {
    return request
        .post<unknown, any>(`/adminapi/order/update/${encodeURIComponent(orderId)}`, payload)
        .then((res: any) => {
            const order = res?.data || res
            return normalizeOrder(order)
        })
}

export function cancelOrder(id: string) {
    return request
        .post<unknown, any>(`/mallapi/order/${id}/cancel`)
        .then((res: any) => {
            // 从 body.data 中获取订单数据
            const order = res?.data || res
            return normalizeOrder(order)
        })
}

function parsePayResult(res: unknown): CardCheckout {
    return parseCardCheckout(res)
}

/** 创建卡支付。已配置 Airwallex 时返回托管页参数，否则返回 Stripe URL。 */
export function payOrder(orderId: string) {
    return request
        .post<unknown, any>(`/mallapi/order/pay/${orderId}`)
        .then((res: unknown) => parsePayResult(res))
}

/** 批量支付：合并创建一笔卡支付 */
export function payMallOrders(ids: number[]) {
    return request
        .post<unknown, any>('/mallapi/order/batchPay', { ids })
        .then((res: unknown) => parsePayResult(res))
}

export interface PaySessionStatus {
    sessionId?: string
    orderIds?: string[]
    totalCount?: number
    paidCount?: number
    allPaid?: boolean
}

/** 按 Checkout Session 轮询本批订单是否已全部到账 */
export function fetchPaySession(sessionId: string) {
    return request
        .get<unknown, any>('/mallapi/order/pay-session', { params: { sessionId } })
        .then((res: any) => {
            const data = res?.data ?? res
            return data as PaySessionStatus
        })
}

export function syncAdminShipmentStatus() {
    return request.post<unknown, { updated: number }>('/adminapi/order/sync-shipment')
}

export function interceptAdminOrder(id: string) {
    return request.post<unknown, void>(`/adminapi/order/${id}/intercept`)
}

/** 管理端按 Stripe Session 补单（Webhook 丢失时兜底）；可传 Dashboard 的 pi_xxx */
export function reconcileAdminOrderPayment(
    orderId: string,
    options?: { sessionId?: string; paymentIntentId?: string },
) {
    return request.post<unknown, unknown>(`/adminapi/order/${orderId}/reconcile-payment`, {
        sessionId: options?.sessionId || undefined,
        paymentIntentId: options?.paymentIntentId || undefined,
    })
}

export interface ConfirmAdminShipmentItem {
    lineOrderId: string
    carrierCode: string
    carrierName: string
    shippingService?: string
    trackingNumber: string
    trackingUrl?: string
    shipDate: string
}

export interface ConfirmAdminShipmentPayload {
    orderId: string
    items: ConfirmAdminShipmentItem[]
}

/** 管理端标发：回传跟踪号并确认发货 */
export function confirmAdminShipment(payload: ConfirmAdminShipmentPayload) {
    return request.post<unknown, unknown>('/adminapi/order/confirmShipment', payload)
}

export interface DeleteAdminOrdersPayload {
    ids: number[]
    reason?: string
    remark?: string
    cancelReason?: string
}

export function invalidateAdminOrders(payload: DeleteAdminOrdersPayload) {
    return request.post<unknown, { invalidated: number }>('/adminapi/order/cancelOrder', payload)
}

export function deleteAdminOrders(payload: DeleteAdminOrdersPayload) {
    return request.post<unknown, { deleted: number }>('/adminapi/order/delete', payload)
}

export function invalidateMallOrders(payload: DeleteAdminOrdersPayload) {
    return request.post<unknown, { invalidated: number }>('/mallapi/order/cancelOrder', payload)
}

export function deleteMallOrders(payload: DeleteAdminOrdersPayload) {
    return request.post<unknown, { deleted: number }>('/mallapi/order/delete', payload)
}

export interface AdminOrderCancellationItem {
    lineOrderId?: string
    sku?: string
    skuTitle?: string
    quantity?: number
    payAmount?: number | string
}

export interface AdminOrderCancellationRecord {
    id?: number | string
    cancellationId?: number | string
    orderPkId?: number | string
    orderId?: string
    orderNo?: string
    orderSn?: string
    auditStatus?: number | string
    salesChannel?: string
    refundAmount?: number
    remainRefundAmount?: number
    currency?: string
    skuText?: string
    skuPayAmount?: number
    items?: AdminOrderCancellationItem[]
    history?: AdminOrderCancellationRecord[]
    applyReason?: string
    rejectReason?: string
    rejectImageUrls?: string | string[] | null
    applyTime?: string
    createTime?: string
    auditTime?: string
    updateTime?: string
    applicantName?: string
    auditorName?: string
    remark?: string
    [key: string]: unknown
}

export interface AdminOrderCancellationListParams {
    pageNum?: number
    pageSize?: number
    orderId?: string
    auditStatusList?: number[]
    salesChannel?: string
    userId?: number
    applyStartTime?: string
    applyEndTime?: string
}

export interface AdminOrderCancellationAuditPayload {
    ids: Array<number | string>
    auditStatus: 2 | 3
    rejectReason?: string
    rejectImageUrls?: string[]
    rejectRemark?: string
    refundAmount?: number
}

export function fetchAdminOrderCancellationList(params: AdminOrderCancellationListParams = {}) {
    return request.post<unknown, unknown>('/adminapi/order/cancellation/list', params).then((res: any) => {
        const data = res?.data || res
        return normalizePageResult<AdminOrderCancellationRecord>(data)
    })
}

export function fetchAdminOrderCancellationDetail(id: string | number) {
    return request.get<unknown, unknown>(`/adminapi/order/cancellation/${id}`).then((res: any) => {
        const data = res?.data ?? res
        if (!data || (typeof data === 'object' && data.id == null && data.orderId == null)) {
            throw new Error('申请记录不存在')
        }
        return data
    })
}

export function auditAdminOrderCancellation(payload: AdminOrderCancellationAuditPayload) {
    return request.post<unknown, { success?: boolean }>('/adminapi/order/cancellation/auditCancelRequest', payload)
}

export interface AdminCancelSupplementLine {
    lineOrderId?: string
    sku?: string
    skuTitle?: string
    quantity?: number
    cancelledQty?: number
    pendingQty?: number
    remainingQty?: number
    selectable?: boolean
    blockedReason?: string
}

export interface AdminCancelSupplementPreview {
    orderId?: string
    salesChannel?: string
    status?: number
    statusText?: string
    eligible?: boolean
    message?: string
    items?: AdminCancelSupplementLine[]
}

export interface AdminSupplementCancelPayload {
    orderId: string
    cancelReason: string
    items: Array<{
        lineOrderId?: string
        sku: string
        quantity: number
    }>
}

export function previewAdminCancelSupplement(orderId: string) {
    return request
        .get<unknown, unknown>('/adminapi/order/cancellation/supplement/preview', {
            params: { orderId },
        })
        .then((res: any) => (res?.data ?? res) as AdminCancelSupplementPreview)
}

export function supplementAdminCancelRequest(payload: AdminSupplementCancelPayload) {
    return request.post<unknown, unknown>('/adminapi/order/cancellation/supplement', payload)
}

/** 管理端订单操作日志（含 INTERNAL） */
export function fetchAdminOrderLogs(orderId: string) {
    return request
        .get<unknown, unknown>(`/adminapi/order/log/${orderId}`, {
            headers: { 'Cache-Control': 'no-cache' },
        })
        .then((res: any) => {
            const data = res?.data ?? res
            return (Array.isArray(data) ? data : []) as OrderLog[]
        })
}

/** 前台订单操作日志（仅 PUBLIC） */
export function fetchOrderLogs(orderId: string) {
    return request
        .get<unknown, unknown>(`/mallapi/order/log/${orderId}`, {
            params: { locale: getLocale() },
            headers: { 'Cache-Control': 'no-cache' },
        })
        .then((res: any) => {
            const data = res?.data ?? res
            return (Array.isArray(data) ? data : []) as OrderLog[]
        })
}

function normalizeTrack718Events(res: any): Track718Event[] {
    const data = res?.data ?? res
    return Array.isArray(data) ? data : []
}

/** 前台：查询 Track718 物流轨迹节点 */
export function fetchMallTrack718List(orderId: string, trackingNumber: string) {
    return request
        .post<unknown, unknown>('/mallapi/order/track718List', { orderId, trackingNumber })
        .then(normalizeTrack718Events)
}

/** 管理端：查询 Track718 物流轨迹节点 */
export function fetchAdminTrack718List(orderId: string, trackingNumber: string) {
    return request
        .post<unknown, unknown>('/adminapi/order/track718List', { orderId, trackingNumber })
        .then(normalizeTrack718Events)
}
