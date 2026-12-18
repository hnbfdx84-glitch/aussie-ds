import { FREIGHT_ZONE_FIELDS } from '@/admin-console/api/product'
import { resolveAuFreightZone, type AuFreightZoneCode } from '@/utils/auFreightZone'

export interface PostcodeZoneRow {
  zone: AuFreightZoneCode
  postcode: string
}

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`
  }
  return value
}

/** 按运费分区规则展开全部可识别的 4 位澳洲邮编，同一分区排在一起。 */
export function listAuPostcodeZones(): PostcodeZoneRow[] {
  const zoneOrder = new Map(FREIGHT_ZONE_FIELDS.map((field, index) => [field.key, index]))
  const rows: PostcodeZoneRow[] = []
  for (let code = 0; code <= 9999; code++) {
    const postcode = String(code).padStart(4, '0')
    const zone = resolveAuFreightZone(postcode)
    if (zone) rows.push({ zone, postcode })
  }
  rows.sort(
    (a, b) =>
      (zoneOrder.get(a.zone) ?? 0) - (zoneOrder.get(b.zone) ?? 0) ||
      a.postcode.localeCompare(b.postcode),
  )
  return rows
}

export function buildPostcodeZoneCsv(rows: PostcodeZoneRow[], headers: [string, string]): string {
  const lines = rows.map((row) => {
    // Excel 会把 0800 读成数字 800，用公式保住 4 位文本。
    const postcodeCell = `="${row.postcode}"`
    return [row.zone, postcodeCell].map(escapeCsvCell).join(',')
  })
  return '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...lines].join('\n')
}
