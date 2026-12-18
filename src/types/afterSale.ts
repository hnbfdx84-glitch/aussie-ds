import type {PageResult} from '@/types/api'

/**
 * 售后类型：字典 aus_drop_after_sales_type 的数据项值。
 * 1-部分退款 2-全额退款 3-退货退部分款 4-退货退全款 5-重发 6-补发配件
 */
export type AfterSaleTypeCode = 1 | 2 | 3 | 4 | 5 | 6

/** 退款类售后类型：1-4（其中 3-4 为退货类）；重发类：5-6 */
export const AFTER_SALE_REFUND_TYPE_CODES: AfterSaleTypeCode[] = [1, 2, 3, 4]
export const AFTER_SALE_RESEND_TYPE_CODES: AfterSaleTypeCode[] = [5, 6]
/** 退货类售后类型：3-退货退部分款、4-退货退全款，需要记录回寄物流信息 */
export const AFTER_SALE_RETURN_TYPE_CODES: AfterSaleTypeCode[] = [3, 4]

export function isRefundAfterSaleType(code: unknown): boolean {
    return AFTER_SALE_REFUND_TYPE_CODES.includes(Number(code) as AfterSaleTypeCode)
}

export function isResendAfterSaleType(code: unknown): boolean {
    return AFTER_SALE_RESEND_TYPE_CODES.includes(Number(code) as AfterSaleTypeCode)
}

export function isReturnAfterSaleType(code: unknown): boolean {
    return AFTER_SALE_RETURN_TYPE_CODES.includes(Number(code) as AfterSaleTypeCode)
}

export type AfterSaleApprovalAction = 'APPROVE' | 'REJECT'
export type AfterSaleApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED'
export type AfterSaleStatus = 'PENDING' | 'PROCESSING' | 'PROCESSED'
/**
 * 客服回复状态：客服最近一次处理时间（同意 / 拒绝）不早于分销商最近一次提交 / 编辑时间即已回复。
 * 由后端按售后时间线推导，不落库。
 */
export type AfterSaleReplyStatus = 'REPLIED' | 'UNREPLIED'
export type AfterSaleVoucherMediaType = 'IMAGE' | 'VIDEO'

export interface AfterSaleVoucher {
    id?: number | null
    mediaType: AfterSaleVoucherMediaType
    url: string
    originalFilename: string
    fileSize: number
    contentType: string
    /** 凭证位标识：必传示例位（如 TASK_NUMBER），通用凭证为空 */
    slotKey?: string | null
    sortOrder: number
}

/** 分销商申请售后：售后类型 / 申请金额 / 币种由管理后台录入 */
export interface CreateAfterSalePayload {
    orderId: string
    orderItemId: number
    reason: number
    applyRemark?: string
    vouchers: AfterSaleVoucher[]
}

/** 管理后台编辑售后工单 */
export interface UpdateAdminAfterSalePayload {
    afterSaleType: number
    applyAmount?: number
    needsApproval?: boolean
    completed?: boolean
    trackingNumber?: string
    carrierCode?: string
    carrierName?: string
    /** 管理员内部备注，仅管理后台可见；传空字符串表示清空 */
    internalRemark?: string
}

export interface AfterSaleListParams {
    pageNum?: number
    pageSize?: number
    afterSaleNo?: string
    orderNo?: string
    applicantEmail?: string
    afterSaleType?: number
    approvalStatus?: AfterSaleApprovalStatus
    afterSaleStatus?: AfterSaleStatus
    /** 客服回复状态：按时间线里的分销商编辑时间与客服处理时间推导 */
    replyStatus?: AfterSaleReplyStatus
}

export type AfterSalePageResult = PageResult<AfterSaleRecord> & { page?: number }

export interface AfterSaleRecord {
    id: string | number
    afterSaleNo?: string
    orderPkId?: number
    orderNo?: string
    orderItemId?: number
    sku?: string
    skuTitle?: string
    skuImageUrl?: string
    reason?: number | null
    applyAmount?: number | string
    currency?: string
    applyRemark?: string
    afterSaleType?: number | null
    needsApproval?: boolean
    trackingNumber?: string
    carrierCode?: string
    carrierName?: string
    approvalStatus?: AfterSaleApprovalStatus
    afterSaleStatus?: AfterSaleStatus
    approvalRemark?: string
    approverName?: string
    approvalTime?: string
    internalRemark?: string
    /** 分销商最近一次提交 / 编辑时间（时间线推导，不落库） */
    distributorEditTime?: string
    /** 客服最近一次处理时间（同意 / 拒绝，时间线推导，不落库） */
    csReplyTime?: string
    /** 客服回复状态（时间线推导，不落库） */
    replyStatus?: AfterSaleReplyStatus
    /** 最新一条客服备注（客服同意 / 客服拒绝时填写），管理后台列表与详情页展示 */
    remark?: string
    /** 客服备注，按时间倒序；仅详情接口返回 */
    customerRemarks?: AfterSaleRemarkNode[]
    applicantName?: string
    applicantEmail?: string
    createTime?: string
    vouchers?: AfterSaleVoucher[]
    /** 售后工单生命周期时间线，按创建时间倒序；仅详情接口返回 */
    timeline?: AfterSaleTimelineNode[]
    /** 同一订单号存在多条未删除售后工单，列表标红展示 */
    duplicateOrderNo?: boolean
}

/** 售后工单时间线节点（后端 ds_after_sale_timeline 流水）。 */
export interface AfterSaleTimelineNode {
    id?: number | string
    action?: string
    actionLabel?: string
    afterSaleType?: number | null
    reason?: number | null
    applyAmount?: number | string | null
    currency?: string
    applyRemark?: string
    /** 分销商买家ID：分销商提交的节点有值，时间线右侧展示它；管理后台节点为空 */
    buyerId?: string
    trackingNumber?: string
    carrierCode?: string
    carrierName?: string
    /** 审批意见 / 处理说明 / 内部备注 */
    content?: string
    operatorName?: string
    vouchers?: AfterSaleVoucher[]
    createTime?: string
}

/** 管理后台售后详情弹窗的「客服备注」编辑 */
export interface UpdateAfterSaleRemarkPayload {
    remark?: string
}

/**
 * 客服备注来源：CUSTOMER_REMARK-详情弹窗客服备注；
 * CUSTOMER_AGREE / CUSTOMER_REJECT 为历史数据来源（此后只写时间线，不再写入该表）。
 */
export type AfterSaleRemarkSource = 'CUSTOMER_REMARK' | 'CUSTOMER_AGREE' | 'CUSTOMER_REJECT'

/** 售后工单客服备注节点（后端 ds_after_sale_remark），按时间倒序 */
export interface AfterSaleRemarkNode {
    id?: number | string
    source?: AfterSaleRemarkSource | string
    remark?: string
    operatorId?: number | null
    operatorName?: string
    createTime?: string
}

/** 管理后台客服同意 / 客服拒绝：拒绝时备注必填 */
export interface CustomerRemarkAfterSalePayload {
    action: 'AGREE' | 'REJECT'
    remark?: string
}

/** 分销商端「我的售后订单」查询条件：文本字段模糊，类型/原因精准 */
export interface AfterSaleMyListParams {
    pageNum?: number
    pageSize?: number
    afterSaleNo?: string
    orderNo?: string
    sku?: string
    trackingNumber?: string
    afterSaleType?: number
    reason?: number
}

/** 分销商编辑自己的售后工单：仅售后原因、补充说明与凭证可改 */
export interface UpdateMyAfterSalePayload {
    reason: number
    applyRemark?: string
    vouchers: AfterSaleVoucher[]
}

export interface ApproveAfterSalePayload {
    action: AfterSaleApprovalAction;
    remark?: string
}

export interface ProcessAfterSalePayload {
    remark?: string
}
