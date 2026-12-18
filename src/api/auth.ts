import request from '@/utils/request'
import type {ApiResult} from "@/types/api.ts";
import type {RegisterUserItem} from "@/types/user.ts";
import { assertApiSuccess } from '@/utils/apiResult'
export interface UserInfo {
  id: number
  userId: number
  buyerId?: string
  email?: string
  username?: string
  nickname?: string
  auditStatus?: number
  onboardingToken?: string
}

export interface LoginPayload {
  /** 账号或邮箱 */
  email: string
  password: string
  verifyToken?: string
}

export interface LoginResult {
  token?: string | null
  user?: UserInfo
  tokenId?: string
  /** 密码正确但尚未开通：不签发商城登录 token，只带入驻凭证 */
  onboardingRequired?: boolean
  auditStatus?: number
  onboardingToken?: string
}

export interface RegisterPayload {
  username: string
  email: string
  mobile: string
  password: string
  /** 入驻区域：由注册国家/地区推导 CN / OVERSEAS */
  merchantRegion?: string
  companyName?: string
  legalPerson?: string
  /** 证件号码 */
  legalIdNumber?: string
  /** 税号类型：营业执照 / ABN / ACN */
  taxIdType?: string
  abnCode?: string
  gstCode?: string
  companyAddr?: string
  city?: string
  province?: string
  captcha?: string
  postcode?: string
  /** 注册国家/地区 */
  country?: string
  auditStatus: number
  acceptMarketing?: number
  /** 是否同意入驻协议（条款、隐私、费用与取消政策） */
  acceptTerms?: number
  acceptTemps?: number
  businessLicenseUrl?: string
  idCardFrontUrl?: string
  idCardBackUrl?: string
  /** 身份证 / 护照 / 驾驶证 */
  idDocType?: string
  addressProofUrl?: string
  biometricUrl?: string
  bankAccountName?: string
  bankName?: string
  bankBranch?: string
  bankBsb?: string
  bankSwift?: string
  bankAccountNumber?: string
  onboardingToken?: string
  companyWebsite?: string
}




export function fetchMe() {
  return request.get<unknown, UserInfo>('/mallapi/user/me', { silent: true })
}

/** 登录：账号或邮箱映射为后端 username 字段 */
export function login(data: LoginPayload) {
  return request.post<unknown, ApiResult<LoginResult>>('/mallapi/user/login/signin', {
    username: data.email,
    password: data.password,
    loginType: 'password',
    verifyToken: data.verifyToken,
  }).then((res) => {
    const data = res.data || {}
    const auditStatus = data.auditStatus ?? data.user?.auditStatus
    return {
      token: data.token,
      user: data.user
        ? { ...data.user, auditStatus: data.user.auditStatus ?? auditStatus }
        : data.user,
      tokenId: data.tokenId,
      onboardingRequired: Boolean(data.onboardingRequired),
      auditStatus,
      onboardingToken: data.onboardingToken,
    }
  })
}

export function logout() {
  return request.post('/mallapi/user/logout', undefined, { silent: true })
}

export function register(data: RegisterPayload) {
  return request.post<unknown, ApiResult<RegisterUserItem>>(
    '/adminapi/admin/merchantInfo/register',
    data,
    { silent: true },
  )
}

export function sendEmail(email: string) {
  const trimmed = email.trim()
  if (!trimmed) {
    return Promise.reject(new Error(''))
  }
  return request
    .post<unknown, ApiResult>('/adminapi/admin/merchantInfo/sendEmail', { email: trimmed }, { silent: true })
    .then((res) => assertApiSuccess(res, ''))
}

export function sendEmailRestPasswordEmail(email: string) {
  const trimmed = email.trim()
  if (!trimmed) {
    return Promise.reject(new Error(''))
  }
  return request
      .post<unknown, ApiResult>('/adminapi/admin/merchantInfo/sendEmailRestPasswordEmail', { email: trimmed })
      .then((res) => assertApiSuccess(res, ''))
}

export function applyJoinPayment(data: { onboardingToken: string }) {
  return request
      .post<unknown, ApiResult>('/adminapi/admin/merchantInfo/applyJoinPayment', data)
      .then((res) => assertApiSuccess(res, '付款失败，请联系管理员 ！'))
}

export function validateEmailCode(data:{email:string,code:string}){
  return request.post<unknown,ApiResult<RegisterUserItem>>(
    '/adminapi/admin/merchantInfo/validateEmailCode',
    data,
    { silent: true },
  )
}

export function toRestPassword(data:{email:string,code:string,password: string}){
  return request.post<unknown,ApiResult<RegisterUserItem>>(
      '/adminapi/admin/merchantInfo/toRestPassword',
      data,
      { silent: true },
  )
}


export function changePassword(data: { currentPassword: string; newPassword: string }) {
  return request.put<unknown, ApiResult>('/mallapi/user/password', data)
}

/** 已登录分销商查看自己的入驻资料 */
export function fetchMyMerchantInfo() {
  return request.get<unknown, ApiResult<RegisterUserItem>>('/mallapi/user/merchantInfo')
}

/** 凭入驻 token 查询审核进度与资料，不再接受裸邮箱 */
export function fetchOnboardingStatus(onboardingToken: string) {
  return request.post<unknown, ApiResult<RegisterUserItem>>(
    '/adminapi/admin/merchantInfo/validateEmail',
    { onboardingToken },
    { silent: true },
  )
}

/**
 * 校验当前登录用户是否为分销商（GET /mallapi/user/adminFlag）。
 * 返回 success 表示是分销商、可下单；请求失败或返回非 success 一律视为不可下单。
 */
export async function checkIsDistributor(): Promise<boolean> {
  try {
    const res = await request.get<unknown, ApiResult<unknown>>('/mallapi/user/adminFlag', { silent: true })
    return res?.code === 200 && res?.success
  } catch {
    return false
  }
}