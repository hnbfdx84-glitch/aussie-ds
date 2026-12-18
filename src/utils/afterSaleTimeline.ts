import type {AfterSaleTimelineNode} from '@/types/afterSale'
import {isRefundAfterSaleType} from '@/types/afterSale'

/** 时间线节点的一行展示内容 */
export interface AfterSaleTimelineRow {
    key: string
    label: string
    value: string
    /** 金额行：按金额样式强调展示 */
    amount?: boolean
}

/** 行文案：管理后台为中文硬编码，分销商端走 i18n，因此由调用方传入 */
export interface AfterSaleTimelineTexts {
    type: string
    amount: string
    reason: string
    applyRemark: string
    tracking: string
    carrier: string
    /** 客服同意 / 客服拒绝时填写的备注 */
    remark: string
    /** 审批意见 */
    approvalComment: string
    /** 操作说明 */
    content: string
}

/** 取值回调：类型 / 原因名称与金额格式化由调用方决定 */
export interface AfterSaleTimelineResolvers {
    type: (code: number | null | undefined) => string
    reason: (code: number | null | undefined) => string
    amount: (value: number, currency: string) => string
}

/** 时间线节点的操作类型，与后端 OrderOperationActionEnum.code 一致 */
const ACTION_CREATE = 'AFTER_SALE_CREATE'
const ACTION_RESUBMIT = 'AFTER_SALE_RESUBMIT'
const ACTION_EDIT = 'AFTER_SALE_EDIT'
const AFTER_SALE_SYS_EDIT = 'AFTER_SALE_SYS_EDIT'
const ACTION_APPROVE = 'AFTER_SALE_APPROVE'
const ACTION_REJECT = 'AFTER_SALE_REJECT'
const ACTION_CUSTOMER_AGREE = 'AFTER_SALE_CUSTOMER_AGREE'
const ACTION_CUSTOMER_REJECT = 'AFTER_SALE_CUSTOMER_REJECT'
const ACTION_PROCESS = 'AFTER_SALE_PROCESS'

/**
 * 时间线节点展示内容，按操作类型决定：
 *   申请 / 重新提交：分销商的申请记录，展示类型 / 退款金额 / 原因 / 补充说明；
 *   编辑：展示售后类型变更，有退款展示退款金额，有 tracking num + 物流商展示物流，两者都有则都展示；
 *   客服同意 / 拒绝：展示填写的备注；
 *   审批通过 / 拒绝：展示审批意见；
 *   处理完成：展示物流与处理说明；
 *   历史 / 未知节点：有值即展示。
 */
export function buildTimelineRows(
    node: AfterSaleTimelineNode | null | undefined,
    texts: AfterSaleTimelineTexts,
    pick: AfterSaleTimelineResolvers,
): AfterSaleTimelineRow[] {
    if (!node) return []
    const action = String(node.action || '')
    const currency = String(node.currency || '')
    const amountValue = Number(node.applyAmount ?? 0)
    const typeText = node.afterSaleType ? pick.type(node.afterSaleType) : ''
    // 有退款才展示退款金额
    const amountText = isRefundAfterSaleType(node.afterSaleType) && amountValue > 0
        ? pick.amount(amountValue, currency)
        : ''
    const reasonText = node.reason ? pick.reason(node.reason) : ''
    const trackingText = String(node.trackingNumber || '')
    const carrierText = String(node.carrierName || node.carrierCode || '')
    const applyRemarkText = String(node.applyRemark || '')
    const contentText = String(node.content || '')

    const rows: AfterSaleTimelineRow[] = []
    const push = (key: keyof AfterSaleTimelineTexts, value: string, amount = false) => {
        if (value) rows.push({key, label: texts[key], value, amount})
    }

    if (action === ACTION_CREATE || action === ACTION_RESUBMIT || action === ACTION_EDIT) {
        push('type', typeText)
        push('amount', amountText, true)
        push('reason', reasonText)
        push('applyRemark', applyRemarkText)
        push('content', contentText)
        return rows
    }
    if (action === AFTER_SALE_SYS_EDIT) {
        push('type', typeText)
        push('amount', amountText, true)
        push('tracking', trackingText)
        push('carrier', carrierText)
        return rows
    }
    if (action === ACTION_CUSTOMER_AGREE || action === ACTION_CUSTOMER_REJECT) {
        push('remark', contentText)
        return rows
    }
    if (action === ACTION_APPROVE || action === ACTION_REJECT) {
        push('type', typeText)
        push('amount', amountText, true)
        push('approvalComment', contentText)
        return rows
    }
    if (action === ACTION_PROCESS) {
        push('tracking', trackingText)
        push('carrier', carrierText)
        push('content', contentText)
        return rows
    }
    push('type', typeText)
    push('amount', amountText, true)
    push('reason', reasonText)
    push('applyRemark', applyRemarkText)
    push('tracking', trackingText)
    push('carrier', carrierText)
    push('content', contentText)
    return rows
}
