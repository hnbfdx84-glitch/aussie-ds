import { describe, expect, it } from 'vitest'
import { isReturnsPolicyTitle, resolvePolicyDisplayTitle } from './policyTitle'

describe('resolvePolicyDisplayTitle', () => {
  it('shows English titles when the locale is not Chinese', () => {
    expect(resolvePolicyDisplayTitle('隐私政策', 'en-US')).toBe('Privacy Policy')
    expect(resolvePolicyDisplayTitle('退货退款与保修政策', 'en-US')).toBe('Returns, Refunds and Warranty Policy')
  })

  it('keeps the stored title for Chinese', () => {
    expect(resolvePolicyDisplayTitle('隐私政策', 'zh-CN')).toBe('隐私政策')
  })

  it('prefers an English heading inside the policy html', () => {
    expect(resolvePolicyDisplayTitle('隐私政策', 'en-US', '<h1>Privacy Notice</h1><p>正文</p>')).toBe('Privacy Notice')
  })
})

describe('isReturnsPolicyTitle', () => {
  it('matches the Chinese and English returns policy titles', () => {
    expect(isReturnsPolicyTitle('退货退款与保修政策')).toBe(true)
    expect(isReturnsPolicyTitle('Returns, Refunds and Warranty Policy')).toBe(true)
    expect(isReturnsPolicyTitle('隐私政策')).toBe(false)
  })
})
