import request from '@/utils/request'
import type {ApiResult, PageResult} from '@/types/api.ts'
import type {AdminMenuNode, AdminPermissionNode} from '@/admin-console/api/auth'

export interface AdminMenuQuery {
  pageNum?: number
  pageSize?: number
  name?: string
  path?: string
  component?: string
  type?: string
  visible?: boolean
  visibleOnly?: boolean
}

export interface AdminMenuForm {
  id?: number
  parentId?: number | null
  name?: string
  apppath?: string
  path?: string
  component?: string
  icon?: string
  appicon?: string
  sort?: number
  visible?: boolean
  redirect?: string
  runui?: boolean
  runapp?: boolean
  type?: string
}

export interface AdminPermissionForm {
  id?: number
  menuId?: number
  name?: string
  urlPerm?: string
  btnPerm?: string
}

export function fetchMenuTree(query?: AdminMenuQuery) {
  return request.get<unknown, ApiResult<AdminMenuNode[]>>('/adminapi/admin/menu/tree', {
    params: query,
  }).then((res) => res.data)
}

export function listMenus(query: AdminMenuQuery) {
  return request.get<unknown, ApiResult<PageResult<AdminMenuNode>>>('/adminapi/admin/menu/list', {
    params: query,
  }).then((res) => res.data)
}

export function getMenu(id: number) {
  return request.get<unknown, AdminMenuNode>(`/adminapi/admin/menu/${id}`)
}

export function listMenuPermissions(menuId: number) {
  return request.get<unknown, AdminPermissionNode[]>(`/adminapi/admin/menu/${menuId}/permissions`)
}

export function createMenu(data: AdminMenuForm) {
  return request.post('/adminapi/admin/menu', data)
}

export function updateMenu(data: AdminMenuForm) {
  return request.put('/adminapi/admin/menu', data)
}

export function deleteMenu(id: number) {
  return request.delete(`/adminapi/admin/menu/${id}`)
}
