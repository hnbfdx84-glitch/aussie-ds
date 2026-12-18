import type { ApiResult } from '@/types/api'

export function isApiSuccess(code?: number | null) {
  return code === 0 || code === 200
}

export function assertApiSuccess<T>(result: ApiResult<T>, fallbackMessage = '请求失败') {
  if (!isApiSuccess(result.code)) {
    throw new Error(result.message || fallbackMessage)
  }
  return result
}
