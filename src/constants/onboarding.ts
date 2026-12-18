export const ONBOARDING_STATUS_KEY = 'ds_onboarding_status'
export const REGSTER_USER_KEY = 'regster_user_key'
export const MARKETING_OPT_IN_KEY = 'ds_marketing_opt_in'

/** 入驻费默认值（澳元）。系统配置 DS_JOIN_FEE 缺失时与后端一致 */
export const DISTRIBUTOR_ENTRY_FEE_AUD = 19.9

/** 邮箱验证码有效期（分钟），与后端 EmailTmpConstants.VERIFICATION_CODE_TIME_OUT 一致 */
export const EMAIL_CODE_VALID_MINUTES = 10

/** 入驻进度页轮询审核状态间隔（毫秒） */
export const ONBOARDING_STATUS_POLL_INTERVAL_MS = 30000

export type OnboardingStatus = 'pending_review' | 'unpaid' | 'approved' | 'rejected'

/**
 * 入驻审核状态（接口 auditStatus / infoAuditStatus 同源）
 * 1 驳回 → 2 审批中 → 3 通过待付 → 4 已开通
 */
export const MERCHANT_AUDIT_STATUS = {
  REJECTED: 1,
  REVIEWING: 2,
  APPROVED_UNPAID: 3,
  APPROVED: 4,
} as const

/** 入驻审核状态文案（走 i18n，勿写死中文） */
export const QUALIFICATION_AUDIT_I18N_KEY: Record<number, string> = {
  [MERCHANT_AUDIT_STATUS.REJECTED]: 'registerStatus.statusRejected',
  [MERCHANT_AUDIT_STATUS.REVIEWING]: 'registerStatus.statusReviewing',
  [MERCHANT_AUDIT_STATUS.APPROVED_UNPAID]: 'registerStatus.statusApproved',
  [MERCHANT_AUDIT_STATUS.APPROVED]: 'registerStatus.qualificationSuccess',
}

export function qualificationAuditI18nKey(status?: number | null) {
  if (status == null) return undefined
  return QUALIFICATION_AUDIT_I18N_KEY[status]
}

export interface StoredRegisterUser {
  userId?: string
  email?: string
  /** 入驻凭证（查进度 / 支付 / 驳回改资料），不是登录 token */
  onboardingToken?: string
  captcha?: string
  captchaSentAt?: number
  infoAuditStatus?: number
  auditStatus?: number
  auditStatusName?: string
  /** 驳回原因（优先） */
  auditRejectRemark?: string
  /** 审核备注（驳回原因备用） */
  remark?: string
}

/** 从本地缓存解析当前入驻状态；缺省按审批中处理 */
export function resolveMerchantAuditStatus(user: StoredRegisterUser): number {
  const raw = user.auditStatus ?? user.infoAuditStatus
  if (raw == null || raw === 0) return MERCHANT_AUDIT_STATUS.REVIEWING
  return raw
}

/** 驳回原因：优先 auditRejectRemark，其次 remark */
export function resolveRejectReason(user: Pick<StoredRegisterUser, 'auditRejectRemark' | 'remark'>): string {
  return user.auditRejectRemark?.trim() || user.remark?.trim() || ''
}

export function readStoredRegisterUser(): StoredRegisterUser {
  const raw = localStorage.getItem(REGSTER_USER_KEY)
  if (!raw) return {}
  try {
    return JSON.parse(raw) as StoredRegisterUser
  } catch {
    return {}
  }
}

export function writeStoredRegisterUser(data: StoredRegisterUser) {
  localStorage.setItem(REGSTER_USER_KEY, JSON.stringify(data))
  notifyOnboardingChanged()
}

/** 清掉本机入驻身份，供「换一个邮箱」或退出登录使用 */
export function clearOnboardingUser() {
  localStorage.removeItem(REGSTER_USER_KEY)
  localStorage.removeItem(ONBOARDING_STATUS_KEY)
  notifyOnboardingChanged()
}

const ONBOARDING_CHANGED_EVENT = 'ds-onboarding-changed'

function notifyOnboardingChanged() {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(ONBOARDING_CHANGED_EVENT))
}

export function onOnboardingSessionChange(handler: () => void) {
  if (typeof window === 'undefined') return () => {}
  window.addEventListener(ONBOARDING_CHANGED_EVENT, handler)
  return () => window.removeEventListener(ONBOARDING_CHANGED_EVENT, handler)
}

/** 合并写入入驻身份；邮箱/凭证为空时保留已有值 */
export function persistOnboardingUser(patch: Partial<StoredRegisterUser>): StoredRegisterUser {
  const current = readStoredRegisterUser()
  const email = (patch.email ?? current.email)?.trim()
  const onboardingToken = (patch.onboardingToken ?? current.onboardingToken)?.trim()
  const next: StoredRegisterUser = {
    ...current,
    ...patch,
    ...(email ? { email } : {}),
    ...(onboardingToken ? { onboardingToken } : {}),
  }
  writeStoredRegisterUser(next)
  return next
}

function readQueryValue(query: Record<string, unknown>, key: string): string {
  const raw = query[key]
  const value = Array.isArray(raw) ? raw[0] : raw
  return typeof value === 'string' ? value.trim() : ''
}

export function readQueryEmail(query: { email?: unknown }): string {
  return readQueryValue(query as Record<string, unknown>, 'email')
}

export function readQueryToken(query: { token?: unknown }): string {
  return readQueryValue(query as Record<string, unknown>, 'token')
}

export function onboardingRouteQuery(token?: string): { token: string } | undefined {
  const value = token?.trim()
  return value ? { token: value } : undefined
}

export function isMerchantApproved(auditStatus?: number | null) {
  return auditStatus === MERCHANT_AUDIT_STATUS.APPROVED
}

/** 与后端 ResultCode.EMAIL_ALREADY_ONBOARDED 一致，勿翻译 */
export const EMAIL_ALREADY_ONBOARDED_CODE = 1006
export const EMAIL_ALREADY_ONBOARDED_MESSAGE = 'EMAIL_ALREADY_ONBOARDED'

/** 后端「邮箱已入驻」：优先错误码，兼容旧文案和错误翻译 */
export function isAlreadyOnboardedMessage(raw?: string, apiCode?: number) {
  if (apiCode === EMAIL_ALREADY_ONBOARDED_CODE) return true
  const text = (raw || '').trim()
  if (!text) return false
  if (text === EMAIL_ALREADY_ONBOARDED_MESSAGE || text.includes('EMAIL_ALREADY_ONBOARDED')) return true
  if (text.includes('已经入驻') || text.includes('已入驻')) return true
  if (/already onboard/i.test(text)) return true
  if (/mailbox has been settled/i.test(text)) return true
  if (/do not repeat the operation/i.test(text)) return true
  return false
}

/** 已驳回回注册页改资料；其余未开通状态进进度页 */
export function onboardingRouteName(auditStatus?: number | null): 'Register' | 'RegisterStatus' {
  return auditStatus === MERCHANT_AUDIT_STATUS.REJECTED ? 'Register' : 'RegisterStatus'
}

export function incompleteOnboardingLocation(
  auditStatus?: number | null,
  token?: string,
): { name: 'Register' | 'RegisterStatus'; query?: { token: string } } {
  return {
    name: onboardingRouteName(auditStatus),
    query: onboardingRouteQuery(token),
  }
}

/** 按本机入驻缓存生成进度页地址 */
export function currentOnboardingLocation() {
  const stored = readStoredRegisterUser()
  return incompleteOnboardingLocation(
    stored.auditStatus ?? stored.infoAuditStatus,
    stored.onboardingToken,
  )
}

/** 未开通账号允许停留的页面（不含 Login；驳回时 Register 由路由单独放行） */
export const ONBOARDING_PUBLIC_ROUTE_NAMES = new Set([
  'RegisterStatus',
  'RegisterPaymentSuccess',
  'RegisterPaymentFail',
  'ForgotPassword',
  'HelpCenter',
  'HelpCategory',
  'HelpArticleDetail',
  'LegalPolicy',
  'Pricing',
  'About',
])

export function isEmailCaptchaValid(captchaSentAt?: number) {
  if (!captchaSentAt) return false
  return Date.now() - captchaSentAt < EMAIL_CODE_VALID_MINUTES * 60 * 1000
}
