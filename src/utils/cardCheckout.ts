export interface CardCheckout {
  channel?: string
  payUrl?: string
  intentId?: string
  clientSecret?: string
  currency?: string
  countryCode?: string
  env?: string
  successPath?: string
}

interface AirwallexPayments {
  redirectToCheckout(options: {
    intent_id?: string
    client_secret?: string
    currency?: string
    country_code?: string
    successUrl?: string
  }): void | Promise<void>
}

interface AirwallexSdk {
  init(options: { env: 'demo' | 'prod'; enabledElements: string[] }): Promise<{ payments: AirwallexPayments }>
}

declare global {
  interface Window {
    AirwallexComponentsSDK?: AirwallexSdk
  }
}

let sdkLoading: Promise<void> | null = null

export function parseCardCheckout(res: unknown): CardCheckout {
  const body = res && typeof res === 'object' ? (res as { data?: unknown }) : null
  const data = body && 'data' in body ? body.data : res
  if (typeof data === 'string') {
    return data ? { payUrl: data, channel: 'STRIPE' } : {}
  }
  if (!data || typeof data !== 'object') {
    return {}
  }
  const record = data as Record<string, unknown>
  return {
    channel: typeof record.channel === 'string' ? record.channel : undefined,
    intentId: typeof record.intentId === 'string' ? record.intentId : undefined,
    clientSecret: typeof record.clientSecret === 'string' ? record.clientSecret : undefined,
    currency: typeof record.currency === 'string' ? record.currency : undefined,
    countryCode: typeof record.countryCode === 'string' ? record.countryCode : undefined,
    env: typeof record.env === 'string' ? record.env : undefined,
    successPath: typeof record.successPath === 'string' ? record.successPath : undefined,
    payUrl: typeof record.payUrl === 'string' ? record.payUrl : typeof record.url === 'string' ? record.url : undefined,
  }
}

export function hasCardCheckout(checkout: CardCheckout) {
  return Boolean(checkout.payUrl || (checkout.intentId && checkout.clientSecret && checkout.successPath))
}

function loadAirwallexSdk() {
  if (window.AirwallexComponentsSDK) {
    return Promise.resolve()
  }
  if (!sdkLoading) {
    sdkLoading = new Promise((resolve, reject) => {
      const script = document.createElement('script')
      script.src = 'https://static.airwallex.com/components/sdk/v1/index.js'
      script.async = true
      script.onload = () => resolve()
      script.onerror = () => {
        sdkLoading = null
        reject(new Error('airwallex sdk'))
      }
      document.head.appendChild(script)
    })
  }
  return sdkLoading
}

export async function startCardCheckout(checkout: CardCheckout) {
  if (checkout.payUrl) {
    window.location.href = checkout.payUrl
    return
  }
  if (!checkout.intentId || !checkout.clientSecret || !checkout.successPath) {
    throw new Error('airwallex checkout missing')
  }
  await loadAirwallexSdk()
  const sdk = window.AirwallexComponentsSDK
  if (!sdk) {
    throw new Error('airwallex sdk')
  }
  const { payments } = await sdk.init({
    env: checkout.env === 'prod' ? 'prod' : 'demo',
    enabledElements: ['payments'],
  })
  const successUrl = new URL(checkout.successPath, window.location.origin).toString()
  const redirect = payments.redirectToCheckout({
    intent_id: checkout.intentId,
    client_secret: checkout.clientSecret,
    currency: checkout.currency,
    country_code: checkout.countryCode,
    successUrl,
  })
  if (redirect && typeof (redirect as Promise<void>).then === 'function') {
    await redirect
  }
}
