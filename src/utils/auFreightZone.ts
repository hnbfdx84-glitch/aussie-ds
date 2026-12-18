import {
  FREIGHT_ZONE_FIELDS,
  pickFreightZones,
  type FreightZoneKey,
  type SkuFreightZones,
} from '@/admin-console/api/product'

/** 与后台分区运费字段 key 对齐：ACT / NSW_M / NSW_R / … / REMOTE */
export type AuFreightZoneCode = (typeof FREIGHT_ZONE_FIELDS)[number]['key']

export interface SkuFreightQuote {
  zone: AuFreightZoneCode
  zoneField: FreightZoneKey
  amount: number | null
}

type PostcodeRange = readonly [number, number]

function inAny(code: number, ranges: readonly PostcodeRange[]): boolean {
  return ranges.some(([from, to]) => code >= from && code <= to)
}

/** 偏远地区（岛屿、远北 WA、昆北、南澳内陆等），优先于州内市区/区域 */
const REMOTE_RANGES: readonly PostcodeRange[] = [
  [2898, 2899],
  [4472, 4499],
  [4824, 4830],
  [4871, 4895],
  [5720, 5734],
  [6700, 6799],
  [7151, 7151],
]

const ACT_RANGES: readonly PostcodeRange[] = [
  [200, 299],
  [2600, 2618],
  [2900, 2920],
]

const NSW_METRO: readonly PostcodeRange[] = [
  [1000, 1920],
  [2000, 2249],
  [2555, 2574],
  [2740, 2786],
]

const NSW_ALL: readonly PostcodeRange[] = [
  [1000, 2599],
  [2619, 2899],
  [2921, 2999],
]

const VIC_METRO: readonly PostcodeRange[] = [
  [3000, 3207],
  [3335, 3341],
  [3427, 3443],
  [3750, 3811],
  [3910, 3920],
  [3926, 3944],
  [3975, 3978],
  [3980, 3980],
  [8000, 8999],
]

const VIC_ALL: readonly PostcodeRange[] = [
  [3000, 3999],
  [8000, 8999],
]

const QLD_METRO: readonly PostcodeRange[] = [
  [4000, 4207],
  [4300, 4305],
  [4500, 4549],
  [9000, 9999],
]

const QLD_ALL: readonly PostcodeRange[] = [
  [4000, 4999],
  [9000, 9999],
]

const SA_METRO: readonly PostcodeRange[] = [
  [5000, 5199],
  [5800, 5999],
]

const SA_ALL: readonly PostcodeRange[] = [[5000, 5999]]

const WA_METRO: readonly PostcodeRange[] = [
  [6000, 6214],
  [6800, 6999],
]

const WA_ALL: readonly PostcodeRange[] = [[6000, 6999]]

const TAS_METRO: readonly PostcodeRange[] = [
  [7000, 7019],
  [7050, 7054],
]

const TAS_ALL: readonly PostcodeRange[] = [[7000, 7999]]

const NT_METRO: readonly PostcodeRange[] = [
  [800, 822],
  [828, 838],
]

const NT_ALL: readonly PostcodeRange[] = [[800, 899]]

function metroOrRegional(
  code: number,
  metro: readonly PostcodeRange[],
  all: readonly PostcodeRange[],
  metroZone: AuFreightZoneCode,
  regionalZone: AuFreightZoneCode,
): AuFreightZoneCode | null {
  if (!inAny(code, all)) return null
  return inAny(code, metro) ? metroZone : regionalZone
}

/** 将 4 位澳洲邮编解析为分区运费代码；非法或非澳邮编返回 null */
export function resolveAuFreightZone(postcode: string): AuFreightZoneCode | null {
  const normalized = String(postcode ?? '').trim()
  if (!/^\d{4}$/.test(normalized)) return null
  const code = Number.parseInt(normalized, 10)

  if (inAny(code, REMOTE_RANGES)) return 'REMOTE'
  if (inAny(code, ACT_RANGES)) return 'ACT'

  return (
    metroOrRegional(code, NSW_METRO, NSW_ALL, 'NSW_M', 'NSW_R') ??
    metroOrRegional(code, VIC_METRO, VIC_ALL, 'VIC_M', 'VIC_R') ??
    metroOrRegional(code, QLD_METRO, QLD_ALL, 'QLD_M', 'QLD_R') ??
    metroOrRegional(code, SA_METRO, SA_ALL, 'SA_M', 'SA_R') ??
    metroOrRegional(code, WA_METRO, WA_ALL, 'WA_M', 'WA_R') ??
    metroOrRegional(code, TAS_METRO, TAS_ALL, 'TAS_M', 'TAS_R') ??
    metroOrRegional(code, NT_METRO, NT_ALL, 'NT_M', 'NT_R')
  )
}

export function quoteSkuFreight(
  source: SkuFreightZones | Record<string, unknown> | null | undefined,
  postcode: string,
): SkuFreightQuote | null {
  const zone = resolveAuFreightZone(postcode)
  if (!zone) return null
  const field = FREIGHT_ZONE_FIELDS.find((item) => item.key === zone)
  if (!field) return null
  const zones = pickFreightZones(source)
  const amount = zones[field.value]
  return {
    zone,
    zoneField: field.value,
    amount: amount == null ? null : amount,
  }
}
