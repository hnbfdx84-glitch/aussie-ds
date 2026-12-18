const AUD_ALIASES = new Set(['AUD', 'AU$', 'A$', 'AUD$', 'AU'])

/** 与后端 CountryCurrencyEnum.symbolOf 对齐的金额前符号。 */
const SYMBOLS: Record<string, string> = {
  USD: '$',
  GBP: '£',
  EUR: '€',
  CNY: '¥',
  RMB: '¥',
  JPY: '¥',
  HKD: 'HK$',
  NZD: 'NZ$',
  SGD: 'S$',
  CAD: 'C$',
}

/**
 * 价格前的币种符号。
 * 澳元统一为 AU$，美元 / 英镑 / 欧元等换成本符号。空值回退 AU$。
 */
export function displayCurrency(code?: string | null, fallback = 'AU$'): string {
  const raw = code?.trim()
  if (!raw) return fallback
  const compact = raw.toUpperCase().replace(/\s+/g, '')
  if (AUD_ALIASES.has(compact)) return 'AU$'
  return SYMBOLS[compact] ?? raw
}
