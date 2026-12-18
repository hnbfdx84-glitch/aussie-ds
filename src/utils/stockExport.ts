export interface SkuStockItem {
  sku: string
  name: string
  imageUrl: string
  stock?: number
}

function escapeCsvCell(value: string | number | undefined | null): string {
  const s = value == null ? '' : String(value)
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`
  }
  return s
}

export function parseSkuInput(raw: string): string[] {
  const parts = raw
    .split(/[\n\r,;，、\t ]+/)
    .map((s) => s.trim())
    .filter(Boolean)
  return [...new Set(parts)]
}

export function buildStockCsv(
  list: SkuStockItem[],
  headers: [string, string, string, string],
): string {
  const rows = list.map((item) =>
    [item.sku, item.name, item.imageUrl, item.stock ?? '']
      .map(escapeCsvCell)
      .join(','),
  )
  return '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...rows].join('\n')
}

export function downloadStockCsv(csv: string, filename: string) {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = filename
  a.click()
  URL.revokeObjectURL(a.href)
}
