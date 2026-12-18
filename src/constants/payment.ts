export const SAVED_PAYMENT_METHODS_KEY = 'ds_saved_payment_methods'
export const PAYMENT_PASSWORD_KEY = 'ds_payment_password'

/** 演示环境默认支付密码（首次未设置时使用） */
export const DEMO_PAYMENT_PASSWORD = '123456'

export type PaymentMethodType = 'stripe' | 'paypal' | 'card'

/** 支付回跳后轮询后端状态（等待 Webhook 落库） */
export const PAYMENT_CONFIRM_POLL_INTERVAL_MS = 1500
export const PAYMENT_CONFIRM_MAX_ATTEMPTS = 10

/** 订单支付成功中转页自动返回倒计时（秒） */
export const ORDER_PAYMENT_SUCCESS_COUNTDOWN_SECONDS = 10

export interface SavedPaymentMethod {
  id: string
  type: PaymentMethodType
  label: string
  last4?: string
  cardBrand?: 'visa' | 'mastercard' | 'amex' | 'unknown'
  expiryMonth?: string
  expiryYear?: string
  paypalEmail?: string
  cardholderName?: string
  isDefault: boolean
  createdAt: number
}

export interface PaymentConfirmPayload {
  method: PaymentMethodType
  savedMethodId?: string
  /** 是否新保存的支付方式 */
  savedNewMethod?: boolean
  /** 是否同意服务条款 */
  acceptTerms?: number
  /** 是否接收营销邮件 */
  acceptMarketing?: number
}
