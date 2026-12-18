/** 接口明确表示资源不存在。网络故障和 5xx 不算错误链接。 */
export function isMissingResource(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const record = error as {response?: {status?: number}; apiCode?: number; message?: string}
  const status = record.response?.status
  if (status === 404) return true
  if (status != null && status >= 500) return false
  if (record.apiCode === 404 || record.apiCode === 1001) return true
  const message = String(record.message || '')
  if (/status code 5\d\d|network error|timeout/i.test(message)) return false
  return /不存在|not found|code=404|code=1001/i.test(message)
}

/** 本地没有示例商品时保留接口原错误。5xx 和超时不能改写成「产品不存在」。 */
export function fallbackProductDetail<T>(
  error: unknown,
  product: T | null | undefined,
  enrich: (item: T) => T,
): Promise<T> {
  if (product != null) return Promise.resolve(enrich(product))
  return Promise.reject(error)
}
