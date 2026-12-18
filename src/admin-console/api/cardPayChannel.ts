import request from '@/utils/request'
import type { ApiResult } from '@/types/api'
import { isApiSuccess } from '@/utils/apiResult'

export interface CardPayChannelSetting {
  channel: 'AIRWALLEX' | 'STRIPE'
  airwallexReady: boolean
  stripeReady: boolean
}

export async function getCardPayChannel(): Promise<CardPayChannelSetting> {
  const res = await request.get<unknown, ApiResult<CardPayChannelSetting>>('/adminapi/admin/payment/card-channel', {
    silent: true,
  })
  if (!isApiSuccess(res.code) || !res.data) {
    throw new Error(res.message || '读取支付渠道失败')
  }
  return res.data
}

export async function saveCardPayChannel(channel: CardPayChannelSetting['channel']): Promise<CardPayChannelSetting> {
  const res = await request.put<unknown, ApiResult<CardPayChannelSetting>>(
    '/adminapi/admin/payment/card-channel',
    { channel },
    { silent: true },
  )
  if (!isApiSuccess(res.code) || !res.data) {
    throw new Error(res.message || '保存支付渠道失败')
  }
  return res.data
}
