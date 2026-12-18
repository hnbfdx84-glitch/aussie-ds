import request from '@/utils/request'
import type {ApiResult, PageResult} from '@/types/api.ts'

export interface AdminRoleQuery {
  pageNum?: number
  pageSize?: number
  roleName?: string
  roleCode?: string
  desc?: string
  enabledFlag?: number
}

export interface AdminRoleForm {
  id?: number
  roleName?: string
  roleCode?: string
  roleType?: number
  desc?: string
  createTime?: string
  updateTime?: string
  createBy?: number
  enabledFlag?: number
}

export interface AdminRoleRecord {
  id: number
  roleName?: string
  roleCode?: string
  roleType?: number
  desc?: string
  createTime?: string
  updateTime?: string
  createBy?: number
  enabledFlag?: number
  userCount?: number
}

export interface RoleAuthorizePayload {
  menuIds?: number[]
  permissionIds?: number[]
}

export interface RoleDeletableCheckResult {
  deletable: boolean
  unfrozenUserCount: number
}

export function listRoles(query: AdminRoleQuery) {
  return request.get<unknown, ApiResult<PageResult<AdminRoleRecord>>>('/adminapi/admin/role/list', {
    params: query,
  }).then((res) => res.data)
}

export function getRole(id: number) {
  return request.get<unknown, AdminRoleRecord>(`/adminapi/admin/role/${id}`)
}

export function createRole(data: AdminRoleForm) {
  return request.post('/adminapi/admin/role', data)
}

export function updateRole(data: AdminRoleForm) {
  return request.put('/adminapi/admin/role', data)
}

export function deleteRole(id: number) {
  return request.delete(`/adminapi/admin/role/${id}`)
}

export function checkRoleDeletable(id: number) {
  return request
      .get<unknown, ApiResult<RoleDeletableCheckResult>>(`/adminapi/admin/role/${id}/deletable-check`)
      .then((res) => res.data)
}

export function getRoleMenus(id: number) {
  return request.get<unknown, ApiResult<number[]>>(`/adminapi/admin/role/${id}/menus`).then((res) => res.data)
}

export function getRolePermissions(id: number) {
  return request.get<unknown, ApiResult<number[]>>(`/adminapi/admin/role/${id}/permissions`).then((res) => res.data)
}

export function authorizeRole(id: number, payload: RoleAuthorizePayload) {
  return request.put(`/adminapi/admin/role/${id}/authorize`, payload)
}
