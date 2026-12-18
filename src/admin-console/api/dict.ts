import request from '@/utils/request'
import type {ApiResult, PageResult} from '@/types/api'

export type DictStatus = 0 | 1

export interface DictTypeQuery {
    pageNum?: number
    pageSize?: number
    /** 按字典名称或字典编码模糊匹配 */
    keyword?: string
    status?: DictStatus
}

export interface DictTypeForm {
    id?: number
    dictName: string
    dictCode: string
    remark?: string
    status: DictStatus
}

export interface DictTypeRecord extends DictTypeForm {
    id: number
    createTime?: string | null
    updateTime?: string | null
}

export interface DictItemQuery {
    dictTypeId: number
    pageNum?: number
    pageSize?: number
    /** 按数据项名称或数据项值模糊匹配 */
    keyword?: string
    status?: DictStatus
}

export interface DictItemForm {
    id?: number
    dictTypeId: number
    itemName: string
    itemValue: string
    sortOrder: number
    remark?: string
    status: DictStatus
}

export interface DictItemRecord extends DictItemForm {
    id: number
    createTime?: string | null
    updateTime?: string | null
}

export interface DictItemOption {
    /** 数据项值 */
    key: string
    /** 数据项名称 */
    value: string
}

const TYPE_BASE = '/adminapi/admin/dict/type'
const ITEM_BASE = '/adminapi/admin/dict/item'

export function listDictTypes(query: DictTypeQuery) {
    return request.get<unknown, ApiResult<PageResult<DictTypeRecord>>>(`${TYPE_BASE}/list`, {
        params: query,
    }).then((res) => res.data)
}

export function listEnabledDictTypes() {
    return request.get<unknown, ApiResult<DictTypeRecord[]>>(`${TYPE_BASE}/options`).then((res) => res.data)
}

export function getDictType(id: number) {
    return request.get<unknown, ApiResult<DictTypeRecord>>(`${TYPE_BASE}/${id}`).then((res) => res.data)
}

export function createDictType(data: DictTypeForm) {
    return request.post(TYPE_BASE, data)
}

export function updateDictType(data: DictTypeForm) {
    return request.put(TYPE_BASE, data)
}

export function deleteDictType(id: number) {
    return request.delete(`${TYPE_BASE}/${id}`)
}

/** 批量删除字典类型，后端会在同一事务内级联删除对应数据项 */
export function deleteDictTypes(ids: number[]) {
    return request.delete(`${TYPE_BASE}/batch`, {data: {ids}})
}

export function listDictItems(query: DictItemQuery) {
    return request.get<unknown, ApiResult<PageResult<DictItemRecord>>>(`${ITEM_BASE}/list`, {
        params: query,
    }).then((res) => res.data)
}

/** 按字典编码查询启用状态的数据项，返回 [{key: 数据项值, value: 数据项名称}] */
export function listDictItemOptions(dictCode: string) {
    return request.get<unknown, ApiResult<DictItemOption[]>>(`${ITEM_BASE}/by-code`, {
        params: {dictCode},
    }).then((res) => res.data)
}

export function getDictItem(id: number) {
    return request.get<unknown, ApiResult<DictItemRecord>>(`${ITEM_BASE}/${id}`).then((res) => res.data)
}

export function createDictItem(data: DictItemForm) {
    return request.post(ITEM_BASE, data)
}

export function updateDictItem(data: DictItemForm) {
    return request.put(ITEM_BASE, data)
}

export function deleteDictItem(id: number) {
    return request.delete(`${ITEM_BASE}/${id}`)
}

export function deleteDictItems(ids: number[]) {
    return request.delete(`${ITEM_BASE}/batch`, {data: {ids}})
}
