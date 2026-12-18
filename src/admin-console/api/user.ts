import request from '@/utils/request'
import type {ApiResult, PageResult} from '@/types/api.ts'
import type {RegisterUserItem} from "@/types/user.ts";

export interface UserDTO {
  email?: string
  username?: string
  mobile?: string
  csManagerId?: number | null
  roleId?: number
  userType?: number
  /** 排除的用户类型：会员列表用于剔除管理员账号 */
  excludeUserType?: number
  pageNum?: number
  pageSize?: number
}

/** 与后端 UserType.ADMIN 一致 */
export const ADMIN_USER_TYPE = 2

/** 列表查询条件：用户类型由 listSystemUsers / listMembers 决定，页面不可覆盖 */
export type UserListQuery = Omit<UserDTO, 'userType' | 'excludeUserType'>

export interface User {
  userId?: number
  username?: string
  email?: string
  mobile?: string
  nickname?: string
  regTime?: number
  userType?: number
  aduitStatusName?: string
  adminFlag?: number
  adminFlagName?: string
  frozenFlag?: number
  frozenFlagName?: string
  roleId?: number
  roleIds?: number[]
  roleName?: string
  /** 客户经理用户 ID */
  csManagerId?: number | null
  /** 客户经理展示名 */
  csManagerName?: string | null
}

export interface CsManagerOption {
  userId: number
  username?: string
  nickname?: string
  email?: string
  roleCode?: string
  /** 1 为超级管理员 */
  adminFlag?: number
}

export interface UserRoleOption {
  id: number
  roleName?: string
}

export interface AdminUserCreateForm {
  username: string
  email: string
  mobile: string
  nickname: string
  roleId?: number | null
  roleIds?: number[] | []
  initPassword: string
}

export interface AdminUserUpdateForm {
  userId: number
  username: string
  email: string
  mobile: string
  nickname: string
  frozenFlag: number
  roleId?: number | null
  csManagerId?: number | null
}

export interface AdminUserResetPasswordForm {
  userId: number
  newPassword: string
}

export interface AdminUserRoleForm {
  userId: number
  roleId: number
}

export interface DistributorAuditQuery {
  auditStatus?: number|null
  companyName?: string
  email?: string
  mobile?: string
  pageNum?: number
  pageSize?: number
}

/** 权限管理 - 系统用户：只查管理员账号 */
export function listSystemUsers(query: UserListQuery) {
  return request
      .post<unknown, ApiResult<PageResult<User>>>('/adminapi/admin/list', {...query, userType: ADMIN_USER_TYPE})
      .then((res) => res.data)
}

/** 会员管理：只查非管理员账号（分销商 / 供应商） */
export function listMembers(query: UserListQuery) {
  return request
      .post<unknown, ApiResult<PageResult<User>>>('/adminapi/admin/list', {...query, excludeUserType: ADMIN_USER_TYPE})
      .then((res) => res.data)
}

export function createManageUser(data: AdminUserCreateForm) {
  return request.post('/adminapi/admin', data)
}

export function updateManageUser(data: AdminUserUpdateForm) {
  return request.put('/adminapi/admin', data)
}

export function resetManageUserPassword(data: AdminUserResetPasswordForm) {
  return request.put('/adminapi/admin/password', data)
}

export function assignManageUserRole(data: AdminUserRoleForm) {
  return request.put('/adminapi/admin/member-role', data)
}

/** 按角色编码查后台用户。可传一个或多个角色，只返回用户编号、用户名、邮箱和角色编码。 */
export function listCsManagerOptions(roleCode: string | string[]) {
  const codes = (Array.isArray(roleCode) ? roleCode : [roleCode]).filter((code) => !!code)
  const query = codes.map((code) => `roleCode=${encodeURIComponent(code)}`).join('&')
  return request
    .get<unknown, ApiResult<CsManagerOption[]>>(`/adminapi/admin/selectUserByRoleCode?${query}`, {
      silent: true,
    })
    .then((res) => res.data ?? [])
}

/** 按角色查后台用户，并带上 adminFlag=1 的超级管理员。 */
export function listUserIncludeAdmin(roleCode: string | string[]) {
  const codes = (Array.isArray(roleCode) ? roleCode : [roleCode]).filter((code) => !!code)
  const query = codes.map((code) => `roleCode=${encodeURIComponent(code)}`).join('&')
  return request
    .get<unknown, ApiResult<CsManagerOption[]>>(`/adminapi/admin/selectUserIncludeAdmin?${query}`, {
      silent: true,
    })
    .then((res) => res.data ?? [])
}

export function userRoleOptions() {
  return request
      .get<unknown, ApiResult<UserRoleOption[]>>('/adminapi/admin/role/getUserRole', {
        silent: true,
      })
      .then((res) => res.data ?? [])
}


export function distributorAudit(data: DistributorAuditQuery) {
  return request
    .post<unknown, ApiResult<PageResult<RegisterUserItem>>>('/adminapi/admin/merchantInfo/list', data)
    .then((res) => res.data)
}

export interface DoAuditPayload {
  id: number | null
  action: number | null
  remark?: string
  interRemark?: string
  rejectNode?: number | null
}

export function doAudit(data: DoAuditPayload) {
  return request.put('/adminapi/admin/merchantInfo/doAudit', data)
}