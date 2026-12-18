import request from '@/utils/request'
import type {UserInfo} from '@/api/auth'
import type {ApiResult} from "@/types/api.ts";

export interface LoginPayload {
  /** 账号或邮箱 */
  email: string
  password: string
  /** 点选验证码校验通过后返回的凭证，与商城登录 verifyToken 一致 */
  verifyToken?: string
}

export interface LoginResult {
  token: string
  tokenId?: string
  user?: UserInfo
}

export interface AdminPermissionNode {
  id?: number
  name?: string
  menuId?: number
  urlPerm?: string
  btnPerm?: string
}

export interface AdminMenuNode {
  id?: number
  name?: string
  parentId?: number
  apppath?: string
  path?: string
  component?: string
  componentKey?: string
  icon?: string
  appicon?: string
  sort?: number
  visible?: boolean
  redirect?: string
  type?: string
  children?: AdminMenuNode[]
  permissions?: AdminPermissionNode[]
}

export interface AdminMeResult extends UserInfo {
  adminFlag?: number
  roleIds?: number[]
  roleNames?: string[]
  menus?: AdminMenuNode[]
  permissions?: string[]
}

export function fetchMe() {
  return request.get<unknown, AdminMeResult>('/adminapi/admin/me')
}

/** 登录：账号或邮箱映射为后端 username 字段 */
/** 优先 REST 登录（绕过 signin Filter 链）；失败时回退 signin */
export async function login(data: LoginPayload) {
  const body = {
    username: data.email,
    password: data.password,
    loginType: 'password',
    verifyToken: data.verifyToken,
  }
  try {
    const res = await request.post<unknown, ApiResult<LoginResult>>('/adminapi/login/signin', body, {silent: true})
    return {token: res.data.token, tokenId: res.data.tokenId, user: res.data.user}
  } catch {
    const res = await request.post<unknown, ApiResult<LoginResult>>('/adminapi/login/signin', body)
    return {token: res.data.token, tokenId: res.data.tokenId, user: res.data.user}
  }
}

export function logout() {
  return request.post('/adminapi/admin/logout', undefined, { silent: true })
}
