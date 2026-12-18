import {describe, expect, it} from 'vitest'
import {type AfterSaleTimelineTexts, buildTimelineRows} from './afterSaleTimeline'

const TEXTS: AfterSaleTimelineTexts = {
    type: '售后类型',
    amount: '退款金额',
    reason: '售后原因',
    applyRemark: '售后详情',
    tracking: 'Tracking Num',
    carrier: '物流商',
    remark: '备注',
    approvalComment: '审批意见',
    content: '操作说明',
}

const pick = {
    type: (code: number | null | undefined) => `类型${code}`,
    reason: (code: number | null | undefined) => `原因${code}`,
    amount: (value: number, currency: string) => `${currency} ${value}`,
}

/** 只保留行 key，便于断言某类节点展示了哪些内容 */
function keys(node: unknown) {
    return buildTimelineRows(node as never, TEXTS, pick).map((row) => row.key)
}

describe('buildTimelineRows', () => {
    it('keeps the distributor application record rows as-is', () => {
        expect(keys({
            action: 'AFTER_SALE_CREATE',
            afterSaleType: 2,
            reason: 3,
            applyAmount: 50,
            currency: 'AUD',
            applyRemark: '补充说明',
        })).toEqual(['type', 'amount', 'reason', 'applyRemark'])
    })

    it('shows the remark filled in when the customer service agrees or rejects', () => {
        expect(buildTimelineRows({
            action: 'AFTER_SALE_CUSTOMER_REJECT',
            content: '已超过售后期限',
        } as never, TEXTS, pick)).toEqual([{key: 'remark', label: '备注', value: '已超过售后期限', amount: false}])
        expect(keys({action: 'AFTER_SALE_CUSTOMER_AGREE', content: '已协商一致'})).toEqual(['remark'])
    })

    it('shows the after-sale type with the refund amount and the carrier taken from the edit snapshot', () => {
        expect(keys({
            action: 'AFTER_SALE_EDIT',
            afterSaleType: 4,
            applyAmount: 88,
            currency: 'AUD',
            trackingNumber: 'SF123',
            carrierCode: 'SF',
            carrierName: '顺丰',
        })).toEqual(['type', 'amount', 'tracking', 'carrier'])

        // 退款金额为 0 的编辑节点不展示退款金额
        expect(keys({action: 'AFTER_SALE_EDIT', afterSaleType: 1, applyAmount: 0})).toEqual(['type'])
        // 重发类没有退款金额，只展示物流
        expect(keys({
            action: 'AFTER_SALE_EDIT',
            afterSaleType: 5,
            applyAmount: 0,
            trackingNumber: 'SF123',
            carrierName: '顺丰',
        })).toEqual(['type', 'tracking', 'carrier'])
    })

    it('shows the approval comment on the approval node', () => {
        expect(keys({
            action: 'AFTER_SALE_APPROVE',
            afterSaleType: 1,
            applyAmount: 20,
            currency: 'AUD',
            content: '同意退款',
        })).toEqual(['type', 'amount', 'approvalComment'])
    })

    it('falls back to every non-empty field for historical nodes without an action', () => {
        expect(keys({
            afterSaleType: 3,
            applyAmount: 10,
            currency: 'AUD',
            reason: 2,
            applyRemark: '补充',
            trackingNumber: 'SF123',
            carrierName: '顺丰',
            content: '说明',
        })).toEqual(['type', 'amount', 'reason', 'applyRemark', 'tracking', 'carrier', 'content'])
    })

    it('returns nothing for an empty node', () => {
        expect(keys(null)).toEqual([])
    })
})
