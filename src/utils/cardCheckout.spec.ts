import { describe, expect, it } from 'vitest'
import { hasCardCheckout, parseCardCheckout } from './cardCheckout'

describe('parseCardCheckout', () => {
  it('reads a Stripe redirect url', () => {
    expect(parseCardCheckout({ code: 0, data: 'https://checkout.stripe.com/c/pay/cs_test' })).toEqual({
      payUrl: 'https://checkout.stripe.com/c/pay/cs_test',
      channel: 'STRIPE',
    })
  })

  it('reads an Airwallex hosted checkout payload', () => {
    const checkout = parseCardCheckout({
      code: 200,
      data: {
        channel: 'AIRWALLEX',
        intentId: 'int_123',
        clientSecret: 'secret',
        currency: 'AUD',
        countryCode: 'AU',
        env: 'demo',
        successPath: '/orders?pay=success',
      },
    })
    expect(hasCardCheckout(checkout)).toBe(true)
    expect(checkout.intentId).toBe('int_123')
    expect(checkout.env).toBe('demo')
  })

  it('treats an empty payload as already settled', () => {
    expect(hasCardCheckout(parseCardCheckout({ code: 0, data: '' }))).toBe(false)
  })
})
