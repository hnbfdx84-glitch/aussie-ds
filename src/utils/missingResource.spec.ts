import {describe, expect, it} from 'vitest'
import {fallbackProductDetail, isMissingResource} from './missingResource'

describe('isMissingResource', () => {
  it('treats a missing record as a broken link', () => {
    expect(isMissingResource(new Error('产品不存在'))).toBe(true)
    expect(isMissingResource({response: {status: 404}})).toBe(true)
    expect(isMissingResource({apiCode: 1001, message: 'sku missing'})).toBe(true)
  })

  it('keeps the page when the request itself fails', () => {
    expect(isMissingResource(new Error('Request failed with status code 502'))).toBe(false)
    expect(isMissingResource({response: {status: 502}, message: 'Bad gateway'})).toBe(false)
    expect(isMissingResource(new Error('timeout of 120000ms exceeded'))).toBe(false)
  })

  it('keeps an API failure instead of rewriting it as a missing product', async () => {
    const failure = Object.assign(new Error('Request failed with status code 502'), {
      response: {status: 502},
    })
    await expect(fallbackProductDetail(failure, null, (item: {sku: string}) => item)).rejects.toBe(failure)
    expect(isMissingResource(failure)).toBe(false)

    const missing = Object.assign(new Error('skuDetail is null'), {apiCode: 1001})
    await expect(fallbackProductDetail(missing, undefined, (item: {sku: string}) => item)).rejects.toBe(missing)
    expect(isMissingResource(missing)).toBe(true)

    await expect(
      fallbackProductDetail(failure, {sku: 'WH-2024-001'}, (item) => ({...item, enriched: true})),
    ).resolves.toEqual({sku: 'WH-2024-001', enriched: true})
  })
})
