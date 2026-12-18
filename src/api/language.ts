import request from '@/utils/request'
import type {PageResult} from "@/types/api.ts";


export interface LanguageItem {
    id?: number,
    name?: string,
    code?: string,
    isDefault?: number,
    sortIndex?: number,
    enabled?: number|null,
    updateTime?: string,
    operator?: string,
    pageNum?:number,
    switchDefualt?:number,
    pageSize?:number
}


export function getLanList(params: LanguageItem): Promise<PageResult<LanguageItem>> {
    return request
        .post<unknown, PageResult<LanguageItem>>('/adminapi/admin/lang/list', params)
        .then((res) => res)
}


export function updateLanguageItem(params: LanguageItem){
    return request
        .post('/adminapi/admin/lang/update', params)
        .then((res) => res)

}


export function addLanguageItem(params: LanguageItem){
    return request
        .post('/adminapi/admin/lang/add', params)
        .then((res) => res)
}

export function delLanguageItem(params: LanguageItem){
    return request
        .post('/adminapi/admin/lang/del', params)
        .then((res) => res)
}

export function getDefaultLanguage(): Promise<{ code: string }> {
    return request
        .get('/adminapi/admin/lang/default')
        .then((res: any) => res.data ?? res)
}