import { describe, expect, it } from 'vitest'
import { resolveAuFreightZone } from './auFreightZone'
import { buildPostcodeZoneCsv, listAuPostcodeZones } from './postcodeExport'

describe('listAuPostcodeZones', () => {
  const rows = listAuPostcodeZones()

  it('maps known postcodes to the same zone used by freight quoting', () => {
    expect(rows.find((row) => row.postcode === '2000')).toMatchObject({ zone: 'NSW_M' })
    expect(rows.find((row) => row.postcode === '0800')).toMatchObject({ zone: 'NT_M' })
    expect(rows.find((row) => row.postcode === '4871')).toMatchObject({ zone: 'REMOTE' })
    expect(rows.find((row) => row.postcode === '0001')).toBeUndefined()
  })

  it('keeps every exported postcode consistent with zone resolution', () => {
    expect(rows.length).toBeGreaterThan(0)
    for (const row of rows) {
      expect(resolveAuFreightZone(row.postcode)).toBe(row.zone)
    }
  })

  it('groups rows by zone', () => {
    const zones = rows.map((row) => row.zone)
    const unique = [...new Set(zones)]
    expect(zones).toEqual(unique.flatMap((zone) => zones.filter((item) => item === zone)))
  })
})

describe('buildPostcodeZoneCsv', () => {
  it('writes zone and postcode columns and preserves leading zeros', () => {
    const csv = buildPostcodeZoneCsv(
      [{ zone: 'NT_M', postcode: '0800' }],
      ['分区', '邮编'],
    )
    expect(csv.startsWith('\uFEFF分区,邮编\n')).toBe(true)
    expect(csv).toContain('"=""0800"""')
  })
})
