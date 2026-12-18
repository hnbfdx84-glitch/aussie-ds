import request from '@/utils/request'
import type { ApiResult } from '@/types/api'
import { isApiSuccess } from '@/utils/apiResult'
import { DISTRIBUTOR_ENTRY_FEE_AUD } from '@/constants/onboarding'

let cached: number | null = null
let inflight: Promise<number> | null = null

/** 读取可配置入驻费；接口不可用或未配置时回落到 19.9 */
export function fetchJoinFee(force = false): Promise<number> {
  if (!force && cached != null) return Promise.resolve(cached)
  if (!force && inflight) return inflight

  inflight = request
    .get<unknown, ApiResult<number>>('/mallapi/user/joinFee', { silent: true })
    .then((res) => {
      const amount = Number(res?.data)
      if (isApiSuccess(res?.code) && Number.isFinite(amount) && amount > 0) {
        cached = amount
        return amount
      }
      return DISTRIBUTOR_ENTRY_FEE_AUD
    })
    .catch(() => DISTRIBUTOR_ENTRY_FEE_AUD)
    .finally(() => {
      inflight = null
    })

  return inflight
}
