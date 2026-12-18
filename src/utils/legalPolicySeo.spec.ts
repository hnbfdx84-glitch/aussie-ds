import {describe, expect, it} from 'vitest'
import {buildPolicySeoPath, findPolicyBySeoKey, policyMatchesSeoKey, resolvePolicySlug} from './legalPolicySeo'

describe('legalPolicySeo', () => {
  it('退货退款与条款条件使用固定的短 slug', () => {
    expect(resolvePolicySlug({id: 17, title: '退货退款与保修政策'})).toBe('return-refund')
    expect(resolvePolicySlug({id: 20, title: 'Return, refund and warranty policy'})).toBe('return-refund')
    expect(resolvePolicySlug({id: 16, title: '条款条件'})).toBe('terms-conditions')
    expect(resolvePolicySlug({id: 21, title: 'Terms and Conditions'})).toBe('terms-conditions')
    expect(resolvePolicySlug({id: 22, title: 'Terms of Service'})).toBe('terms-conditions')
  })

  it('其余条款按英文标题生成 slug，& 与逗号被剔除', () => {
    expect(resolvePolicySlug({id: 12, title: '隐私政策'})).toBe('privacy-policy')
    expect(resolvePolicySlug({id: 23, title: 'Shipping & Delivery'})).toBe('shipping-delivery')
  })

  it('无法转成 ASCII 的标题回退为 policy-{id}', () => {
    expect(resolvePolicySlug({id: 99, title: '未收录的中文标题'})).toBe('policy-99')
    expect(resolvePolicySlug({id: 100, title: ''})).toBe('policy-100')
    expect(resolvePolicySlug({id: 101})).toBe('policy-101')
  })

  it('buildPolicySeoPath 固定 /legal/policy/{slug}', () => {
    expect(buildPolicySeoPath({id: 12, title: 'Privacy Policy'})).toBe('/legal/policy/privacy-policy')
  })

  it('匹配时兼容数字 id、当前 slug、历史标题 slug 与短别名', () => {
    const privacy = {id: 12, title: 'Privacy Policy'}
    expect(policyMatchesSeoKey(privacy, '12')).toBe(true)
    expect(policyMatchesSeoKey(privacy, 'privacy-policy')).toBe(true)
    expect(policyMatchesSeoKey(privacy, 'privacy')).toBe(true)
    expect(policyMatchesSeoKey(privacy, 'terms-conditions')).toBe(false)
    expect(policyMatchesSeoKey(privacy, '')).toBe(false)

    const terms = {id: 16, title: 'Terms and Conditions'}
    expect(policyMatchesSeoKey(terms, 'terms-conditions')).toBe(true)
    expect(policyMatchesSeoKey(terms, 'terms-and-conditions')).toBe(true)

    const returns = {id: 17, title: 'Return, refund and warranty policy'}
    expect(policyMatchesSeoKey(returns, 'return-refund')).toBe(true)
    expect(policyMatchesSeoKey(returns, 'return-refund-and-warranty-policy')).toBe(true)
  })

  it('findPolicyBySeoKey 按 slug 命中对应条款', () => {
    const policies = [
      {id: 12, title: '隐私政策'},
      {id: 16, title: '条款条件'},
      {id: 17, title: '退货退款与保修政策'},
    ]
    expect(findPolicyBySeoKey(policies, 'privacy-policy')?.id).toBe(12)
    expect(findPolicyBySeoKey(policies, 'privacy')?.id).toBe(12)
    expect(findPolicyBySeoKey(policies, 'terms-conditions')?.id).toBe(16)
    expect(findPolicyBySeoKey(policies, 'terms-and-conditions')?.id).toBe(16)
    expect(findPolicyBySeoKey(policies, 'return-refund')?.id).toBe(17)
    expect(findPolicyBySeoKey(policies, 'returns-refunds-and-warranty-policy')?.id).toBe(17)
    expect(findPolicyBySeoKey(policies, 'unknown-policy')).toBeUndefined()
    expect(findPolicyBySeoKey(undefined, 'privacy-policy')).toBeUndefined()
  })
})
