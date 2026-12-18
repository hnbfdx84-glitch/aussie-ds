import { describe, expect, it } from 'vitest'
import { quoteSkuFreight, resolveAuFreightZone } from './auFreightZone'

describe('resolveAuFreightZone', () => {
  it('maps capital-city metro postcodes', () => {
    expect(resolveAuFreightZone('2000')).toBe('NSW_M')
    expect(resolveAuFreightZone('2600')).toBe('ACT')
    expect(resolveAuFreightZone('3000')).toBe('VIC_M')
    expect(resolveAuFreightZone('4000')).toBe('QLD_M')
    expect(resolveAuFreightZone('5000')).toBe('SA_M')
    expect(resolveAuFreightZone('6000')).toBe('WA_M')
    expect(resolveAuFreightZone('7000')).toBe('TAS_M')
    expect(resolveAuFreightZone('0800')).toBe('NT_M')
  })

  it('maps regional postcodes', () => {
    expect(resolveAuFreightZone('2500')).toBe('NSW_R')
    expect(resolveAuFreightZone('3550')).toBe('VIC_R')
    expect(resolveAuFreightZone('4217')).toBe('QLD_R')
    expect(resolveAuFreightZone('0870')).toBe('NT_R')
  })

  it('maps known remote postcodes first', () => {
    expect(resolveAuFreightZone('4871')).toBe('REMOTE')
    expect(resolveAuFreightZone('6725')).toBe('REMOTE')
    expect(resolveAuFreightZone('2898')).toBe('REMOTE')
  })

  it('rejects incomplete or non-AU values', () => {
    expect(resolveAuFreightZone('200')).toBeNull()
    expect(resolveAuFreightZone('abcd')).toBeNull()
    expect(resolveAuFreightZone('0001')).toBeNull()
  })
})

describe('quoteSkuFreight', () => {
  it('reads the matching zone amount from sku freight fields', () => {
    const quote = quoteSkuFreight({ nswM: 8.5, vicM: 12 }, '2000')
    expect(quote).toEqual({ zone: 'NSW_M', zoneField: 'nswM', amount: 8.5 })
  })

  it('returns amount null when the zone has no rate', () => {
    const quote = quoteSkuFreight({ vicM: 12 }, '2000')
    expect(quote).toEqual({ zone: 'NSW_M', zoneField: 'nswM', amount: null })
  })
})
