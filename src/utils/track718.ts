import type { Fulfillment, LogisticsPair } from '@/types/order'
import { getLocale } from '@/i18n'
import type { Locale } from '@/i18n/types'

export type Track718Locale = Locale

export type ShipStatusKey =
  | 'INTRANSIT'
  | 'NOTONLINE'
  | 'FIRSTONLINE'
  | 'ONBOARD'
  | 'ARRIVESDESTINATION'
  | 'UNDELIVERED'
  | 'PICKUP'
  | 'ONDELIVERY'
  | 'DELIVERED'
  | 'ALERT'
  | 'TRANSITTOOLONG'
  | 'RETURNED'

export type Track718StatusTone = 'success' | 'warning' | 'danger' | 'info' | 'primary'

/** 状态 12：ONBOARD / HASTRANSIT 为同一状态，统一落到 ONBOARD */
const SHIP_STATUS_BY_CODE: Record<number, ShipStatusKey> = {
  8: 'INTRANSIT',
  10: 'NOTONLINE',
  11: 'FIRSTONLINE',
  12: 'ONBOARD',
  13: 'ARRIVESDESTINATION',
  20: 'UNDELIVERED',
  30: 'PICKUP',
  31: 'ONDELIVERY',
  40: 'DELIVERED',
  50: 'ALERT',
  51: 'TRANSITTOOLONG',
  65: 'RETURNED',
}

const SHIP_STATUS_LABELS: Record<Track718Locale, Record<ShipStatusKey, string>> = {
  'zh-CN': {
    INTRANSIT: '运输途中',
    NOTONLINE: '暂未上线',
    FIRSTONLINE: '已上网',
    ONBOARD: '已交航',
    ARRIVESDESTINATION: '到达目的国',
    UNDELIVERED: '投递失败',
    PICKUP: '到达待取',
    ONDELIVERY: '派送途中',
    DELIVERED: '签收成功',
    ALERT: '可能异常',
    TRANSITTOOLONG: '运输过久',
    RETURNED: '包裹退回',
  },
  'en-US': {
    INTRANSIT: 'In transit',
    NOTONLINE: 'Not online yet',
    FIRSTONLINE: 'Online',
    ONBOARD: 'On board',
    ARRIVESDESTINATION: 'Arrived destination',
    UNDELIVERED: 'Delivery failed',
    PICKUP: 'Awaiting pickup',
    ONDELIVERY: 'Out for delivery',
    DELIVERED: 'Delivered',
    ALERT: 'Possible abnormality',
    TRANSITTOOLONG: 'In transit too long',
    RETURNED: 'Returned',
  },
}

const SHIP_STATUS_TONE: Record<ShipStatusKey, Track718StatusTone> = {
  INTRANSIT: 'primary',
  NOTONLINE: 'info',
  FIRSTONLINE: 'primary',
  ONBOARD: 'primary',
  ARRIVESDESTINATION: 'primary',
  UNDELIVERED: 'danger',
  PICKUP: 'warning',
  ONDELIVERY: 'primary',
  DELIVERED: 'success',
  ALERT: 'danger',
  TRANSITTOOLONG: 'warning',
  RETURNED: 'warning',
}

const SHIP_STATUS_ALIAS: Record<string, ShipStatusKey> = {
  HASTRANSIT: 'ONBOARD',
  ONBOARD: 'ONBOARD',
}

Object.values(SHIP_STATUS_BY_CODE).forEach((key) => {
  SHIP_STATUS_ALIAS[key] = key
  SHIP_STATUS_ALIAS[key.replace(/_/g, '')] = key
})

Object.entries(SHIP_STATUS_LABELS).forEach(([, labels]) => {
  Object.entries(labels).forEach(([key, label]) => {
    SHIP_STATUS_ALIAS[label] = key as ShipStatusKey
  })
})

function normalizeStatusKey(text: string) {
  return text.trim().toUpperCase().replace(/[\s_-]+/g, '')
}

export function resolveShipStatusKey(
  code?: number | null,
  statusValue?: string | null,
): ShipStatusKey | null {
  if (code != null && SHIP_STATUS_BY_CODE[code]) {
    return SHIP_STATUS_BY_CODE[code]
  }
  const statusText = statusValue?.trim() || ''
  if (!statusText) return null
  return SHIP_STATUS_ALIAS[statusText]
    || SHIP_STATUS_ALIAS[statusText.toUpperCase()]
    || SHIP_STATUS_ALIAS[normalizeStatusKey(statusText)]
    || null
}

function resolveTrack718Locale(locale?: string): Track718Locale {
  if (locale === 'zh-CN' || locale === 'en-US') return locale
  const current = getLocale()
  return current === 'en-US' ? 'en-US' : 'zh-CN'
}

export function getTrack718StatusText(
  code?: number | null,
  lastStatus?: string | null,
  locale?: string,
): string {
  const key = resolveShipStatusKey(code, lastStatus)
  if (key) {
    const labels = SHIP_STATUS_LABELS[resolveTrack718Locale(locale)] || SHIP_STATUS_LABELS['zh-CN']
    return labels[key]
  }
  return lastStatus?.trim() || ''
}

export function getTrack718StatusTone(
  code?: number | null,
  lastStatus?: string | null,
): Track718StatusTone {
  const key = resolveShipStatusKey(code, lastStatus)
  if (key) return SHIP_STATUS_TONE[key]
  return 'info'
}

export function formatTrack718Time(value?: string | number | null) {
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'number') {
    const ms = value < 1e12 ? value * 1000 : value
    const date = new Date(ms)
    if (Number.isNaN(date.getTime())) return String(value)
    return formatDateTime(date)
  }
  const text = String(value).trim()
  if (/^\d+$/.test(text)) {
    return formatTrack718Time(Number(text))
  }
  const date = new Date(text.replace('T', ' '))
  if (Number.isNaN(date.getTime())) return text
  return formatDateTime(date)
}

function formatDateTime(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  const seconds = String(date.getSeconds()).padStart(2, '0')
  return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`
}

function logisticsPairKey(pair: Pick<LogisticsPair, 'carrierCode' | 'trackingNumber'>) {
  return `${pair.carrierCode}__${pair.trackingNumber}`
}

export function buildItemLogisticsPairs(item: {
  fulfillments?: Fulfillment[]
  shipping?: {
    trackingNo?: string
    carrierName?: string
    [key: string]: unknown
  }
}): LogisticsPair[] {
  const fulfillmentPairs: LogisticsPair[] = (item.fulfillments || [])
    .map((fulfillment) => ({
      carrierCode: fulfillment.carrierCode?.trim() || '',
      trackingNumber: fulfillment.trackingNumber?.trim() || '',
      trackingUrl: fulfillment.trackingUrl?.trim() || '',
      track718LastStatus: fulfillment.track718LastStatus?.trim() || '',
      track718LastStatusCode: fulfillment.track718LastStatusCode ?? null,
    }))
    .filter((pair) => pair.carrierCode || pair.trackingNumber)

  const shippingRecord = item.shipping as Record<string, unknown> | undefined
  const shippingPair: LogisticsPair = {
    carrierCode: (typeof shippingRecord?.carrierCode === 'string' ? shippingRecord.carrierCode : '').trim(),
    trackingNumber: (
      (typeof shippingRecord?.trackingNumber === 'string' ? shippingRecord.trackingNumber : '')
      || item.shipping?.trackingNo
      || ''
    ).trim(),
    trackingUrl: (typeof shippingRecord?.trackingUrl === 'string' ? shippingRecord.trackingUrl : '').trim(),
  }

  const allPairs = shippingPair.carrierCode || shippingPair.trackingNumber
    ? [...fulfillmentPairs, shippingPair]
    : fulfillmentPairs

  const uniquePairMap = new Map<string, LogisticsPair>()
  allPairs.forEach((pair) => {
    const key = logisticsPairKey(pair)
    const existing = uniquePairMap.get(key)
    if (!existing) {
      uniquePairMap.set(key, pair)
      return
    }
    uniquePairMap.set(key, {
      ...pair,
      ...existing,
      trackingUrl: existing.trackingUrl || pair.trackingUrl,
      track718LastStatus: existing.track718LastStatus || pair.track718LastStatus,
      track718LastStatusCode: existing.track718LastStatusCode ?? pair.track718LastStatusCode,
    })
  })
  return Array.from(uniquePairMap.values())
}
