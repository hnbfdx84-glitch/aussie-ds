import request from '@/utils/request'
import {normalizePageResult} from '@/utils/page'
import type {
    AfterSaleListParams,
    AfterSaleMyListParams,
    AfterSalePageResult,
    AfterSaleRecord,
    AfterSaleTimelineNode,
    AfterSaleVoucher,
    ApproveAfterSalePayload,
    CreateAfterSalePayload,
    CustomerRemarkAfterSalePayload,
    ProcessAfterSalePayload,
    UpdateAdminAfterSalePayload,
    UpdateAfterSaleRemarkPayload,
    UpdateMyAfterSalePayload,
} from '@/types/afterSale'

function unwrap<T>(response: unknown): T {
    const candidate = response as { data?: T }
    return candidate && Object.prototype.hasOwnProperty.call(candidate, 'data')
        ? candidate.data as T
        : response as T
}

export function createAfterSale(payload: CreateAfterSalePayload) {
    return request.post<unknown, unknown>('/mallapi/after-sale', payload).then(unwrap<AfterSaleRecord>)
}

/** 在被驳回的工单上修改后重新提交。 */
export function resubmitAfterSale(id: string | number, payload: CreateAfterSalePayload) {
    return request.put<unknown, unknown>(`/mallapi/after-sale/${id}/resubmit`, payload).then(unwrap<AfterSaleRecord>)
}

/** 查询指定子订单（ds_order_item 主键）进行中的售后；售后互斥按子订单判定 */
export function fetchActiveAfterSale(orderItemId: string | number) {
    return request.get<unknown, unknown>(`/mallapi/after-sale/order-item/${encodeURIComponent(String(orderItemId))}/active`).then(unwrap<AfterSaleRecord | null>)
}

/** 售后原因下拉选项（字典 aus_drop_after_sales_reason）。 */
export function fetchAfterSaleReasons() {
    return request.get<unknown, unknown>('/mallapi/after-sale/reasons').then(unwrap<{ key: string; value: string }[]>)
}

/** 售后凭证示例（字典 aus_drop_after_sale_example_imgs），key=资源地址，value=资源名称。 */
export function fetchAfterSaleEvidenceExamples() {
    return request.get<unknown, unknown>('/mallapi/after-sale/evidence-examples').then(unwrap<{ key: string; value: string }[]>)
}

/** 售后类型下拉选项（字典 aus_drop_after_sales_type）。 */
export function fetchAfterSaleTypes() {
    return request.get<unknown, unknown>('/mallapi/after-sale/types').then(unwrap<{ key: string; value: string }[]>)
}

/** 分销商端「我的售后订单」分页查询。 */
export function fetchMyAfterSales(params: AfterSaleMyListParams = {}) {
    return request.get<unknown, unknown>('/mallapi/after-sale/list', {params}).then((response) => {
        const page = normalizePageResult<AfterSaleRecord>(unwrap(response))
        return {...page, records: page.records, list: page.list} as AfterSalePageResult
    })
}

/** 分销商编辑自己的售后工单：仅售后原因、补充说明与凭证可改。 */
export function updateMyAfterSale(id: string | number, payload: UpdateMyAfterSalePayload) {
    return request.put<unknown, unknown>(`/mallapi/after-sale/${id}`, payload).then(unwrap<AfterSaleRecord>)
}

/** 分销商端售后工单操作日志（生命周期时间线），与管理后台售后详情时间线一致。 */
export function fetchMyAfterSaleTimeline(id: string | number) {
    return request.get<unknown, unknown>(`/mallapi/after-sale/${id}/timeline`).then(unwrap<AfterSaleTimelineNode[]>)
}

export function uploadAfterSaleEvidence(file: File) {
    const formData = new FormData()
    formData.append('file', file)
    return request
        .post<unknown, unknown>('/mallapi/after-sale/upload', formData, {headers: {'Content-Type': 'multipart/form-data'}})
        .then(unwrap<AfterSaleVoucher>)
}

export function fetchAdminAfterSales(params: AfterSaleListParams = {}) {
    return request.get<unknown, unknown>('/adminapi/after-sale/list', {params}).then((response) => {
        const page = normalizePageResult<AfterSaleRecord>(unwrap(response))
        return {...page, records: page.records, list: page.list} as AfterSalePageResult
    })
}

export function fetchAdminAfterSaleDetail(id: string | number) {
    return request.get<unknown, unknown>(`/adminapi/after-sale/${id}`).then(unwrap<AfterSaleRecord>)
}

/** 管理后台编辑售后类型 / 申请金额 / 物流信息 / 审批标记。 */
export function updateAdminAfterSale(id: string | number, payload: UpdateAdminAfterSalePayload) {
    return request.put<unknown, unknown>(`/adminapi/after-sale/${id}`, payload).then(unwrap<AfterSaleRecord>)
}

/** 管理后台售后详情弹窗的「客服备注」编辑：内容有变化时才追加，详情只展示最新一条。 */
export function updateAdminAfterSaleRemark(id: string | number, payload: UpdateAfterSaleRemarkPayload) {
    return request.put<unknown, unknown>(`/adminapi/after-sale/${id}/remark`, payload).then(unwrap<AfterSaleRecord>)
}

/** 管理后台客服同意 / 客服拒绝：备注写入售后时间线，拒绝时同步给分销商发送站内信。 */
export function submitAdminAfterSaleCustomerRemark(id: string | number, payload: CustomerRemarkAfterSalePayload) {
    return request.post<unknown, unknown>(`/adminapi/after-sale/${id}/customer-remark`, payload).then(unwrap<AfterSaleRecord>)
}

export function approveAdminAfterSale(id: string | number, payload: ApproveAfterSalePayload) {
    return request.post<unknown, unknown>(`/adminapi/after-sale/${id}/approval`, payload).then(unwrap<AfterSaleRecord>)
}

/** 保留的后端处理接口（列表已不再提供入口，审批通过时由后端自动完成）。 */
export function processAdminAfterSale(id: string | number, payload: ProcessAfterSalePayload = {}) {
    return request.post<unknown, unknown>(`/adminapi/after-sale/${id}/process`, payload).then(unwrap<AfterSaleRecord>)
}
