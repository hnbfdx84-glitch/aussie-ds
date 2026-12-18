import { displayCurrency } from '@/utils/currencyDisplay'

export function normalizeCurrencyCode(currencyCode?: string) {
  const normalized = currencyCode?.trim().toUpperCase()
  return normalized && /^[A-Z]{3}$/.test(normalized) ? normalized : null
}

export function formatOrderPrice(amount?: number, currencyCode?: string, fallbackCurrency = 'AUD') {
  const value = amount ?? 0
  const code = normalizeCurrencyCode(currencyCode) ?? fallbackCurrency
  if (code === 'AUD') {
    const sign = value < 0 ? '-' : ''
    const formatted = new Intl.NumberFormat('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(Math.abs(value))
    return `${sign}${displayCurrency(code)}${formatted}`
  }
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: code,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value)
  } catch {
    return `${displayCurrency(code)}${value.toFixed(2)}`
  }
}

export function toAmount(value?: number | string | null) {
  const num = Number(value ?? 0)
  return Number.isFinite(num) ? num : 0
}

export function hasPositiveAmount(value?: number | string | null) {
  return toAmount(value) > 0
}

/** 行应付：货款 + 运费 + 税费 + 平台费 - 折扣 */
export function calcItemPayableAmount(item: {
  orderAmount?: number
  subtotal?: number
  salesFreight?: number
  taxFee?: number
  platformFee?: number
  discount?: number
}) {
  const goods = toAmount(item.orderAmount ?? item.subtotal)
  return Number((
    goods
    + toAmount(item.salesFreight)
    + toAmount(item.taxFee)
    + toAmount(item.platformFee)
    - toAmount(item.discount)
  ).toFixed(2))
}
