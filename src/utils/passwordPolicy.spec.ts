import { beforeEach, describe, expect, it } from 'vitest'
import {
  PASSWORD_HISTORY_LIMIT,
  checkPasswordPolicy,
  generateCompliantPassword,
  ratePasswordStrength,
  rememberPassword,
} from './passwordPolicy'

const VALID = 'Kx9#mQp2'

describe('checkPasswordPolicy', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('要求 8 到 20 位，且同时包含大小写、数字和特殊字符', () => {
    expect(checkPasswordPolicy('')).toBe('required')
    expect(checkPasswordPolicy('Kx9#mQ')).toBe('length')
    expect(checkPasswordPolicy(`${VALID}zzzzzzzzzzzzz`)).toBe('length')
    expect(checkPasswordPolicy('kx9#mqp2')).toBe('complexity')
    expect(checkPasswordPolicy('KX9#MQP2')).toBe('complexity')
    expect(checkPasswordPolicy('Kx#mQpzz')).toBe('complexity')
    expect(checkPasswordPolicy('Kx9mQp2z')).toBe('complexity')
    expect(checkPasswordPolicy(VALID)).toBeNull()
    expect(checkPasswordPolicy(`${VALID}zzzzzzzzzzzz`)).toBeNull()
  })

  it('拒绝包含用户名、手机号或邮箱的密码', () => {
    expect(checkPasswordPolicy('Alice9#m', { username: 'alice' })).toBe('identity')
    expect(checkPasswordPolicy('Kx9#13800138000', { mobile: '+86 13800138000' })).toBe('identity')
    expect(checkPasswordPolicy('Kx9#alice', { email: 'alice@shop.com' })).toBe('identity')
    expect(checkPasswordPolicy('Alice9#shop.com', { email: 'alice@shop.com' })).toBe('identity')
    expect(checkPasswordPolicy(VALID, { username: 'ab', mobile: '123', email: 'a@b.c' })).toBeNull()
  })

  it('拒绝常见弱密码并给出弱密码结论', () => {
    expect(checkPasswordPolicy('Password1!')).toBe('weak')
    expect(checkPasswordPolicy('Admin@123')).toBe('weak')
    expect(checkPasswordPolicy('Qwerty1!')).toBe('weak')
  })

  it('拒绝与当前密码或本机历史密码相同的新密码', () => {
    expect(checkPasswordPolicy(VALID, { previousPasswords: [VALID], email: 'a@shop.com' })).toBe('history')
    rememberPassword(VALID, { email: 'a@shop.com', username: 'alice' })
    expect(checkPasswordPolicy('Tx4#bNq8', { email: 'a@shop.com' })).toBeNull()
    expect(checkPasswordPolicy(VALID, { username: 'Alice' })).toBe('history')
    expect(checkPasswordPolicy(VALID, { email: 'other@shop.com' })).toBeNull()
  })

  it('历史记录超过上限后不再拦截最早的一条', () => {
    const passwords: string[] = []
    while (passwords.length < PASSWORD_HISTORY_LIMIT + 1) {
      const password = generateCompliantPassword(12, { email: 'a@shop.com' })
      if (!passwords.includes(password)) passwords.push(password)
    }
    for (const password of passwords) rememberPassword(password, { email: 'a@shop.com' })
    expect(checkPasswordPolicy(passwords[0], { email: 'a@shop.com' })).toBeNull()
    expect(checkPasswordPolicy(passwords[passwords.length - 1], { email: 'a@shop.com' })).toBe('history')
  })
})

describe('ratePasswordStrength', () => {
  it('按是否达标和长度分为弱、强、极佳', () => {
    expect(ratePasswordStrength('')).toBeNull()
    expect(ratePasswordStrength('kx9#mqp2')).toBe('weak')
    expect(ratePasswordStrength('Password1!')).toBe('weak')
    expect(ratePasswordStrength(VALID)).toBe('strong')
    expect(ratePasswordStrength(`${VALID}zzzz`)).toBe('excellent')
  })
})

describe('generateCompliantPassword', () => {
  it('生成的初始密码满足策略', () => {
    for (let index = 0; index < 20; index += 1) {
      const password = generateCompliantPassword(12, { username: 'alice', email: 'alice@shop.com', mobile: '13800138000' })
      expect(password.length).toBeGreaterThanOrEqual(8)
      expect(password.length).toBeLessThanOrEqual(20)
      expect(checkPasswordPolicy(password, { username: 'alice', email: 'alice@shop.com', mobile: '13800138000' })).toBeNull()
    }
  })
})
