import request from '@/utils/request'
import type { PageResult } from '@/types/api.ts'
import type { AdminPermissionNode } from '@/admin-console/api/auth'

export interface AdminPermissionQuery {
  pageNum?: number
  pageSize?: number
  name?: string
  menuId?: number
  urlPerm?: string
  btnPerm?: string
}

export interface AdminPermissionForm {
  id?: number
  menuId?: number
  name?: string
  urlPerm?: string
  btnPerm?: string
}

export function listPermissions(query: AdminPermissionQuery) {
  return request.post<unknown, PageResult<AdminPermissionNode>>('/adminapi/admin/permission/list', query)
}

export function getPermission(id: number) {
  return request.get<unknown, AdminPermissionNode>(`/adminapi/admin/permission/${id}`)
}

export function createPermission(data: AdminPermissionForm) {
  return request.post('/adminapi/admin/permission', data)
}

export function updatePermission(data: AdminPermissionForm) {
  return request.put('/adminapi/admin/permission', data)
}

export function deletePermission(id: number) {
  return request.delete(`/adminapi/admin/permission/${id}`)
}
