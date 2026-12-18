import request from '@/utils/request'
import type {ApiResult} from '@/types/api'



export interface SkuCategory {
  id?: number | null
  parentId?: number | null
  cateName: string
  sortIndex?: number
  enableFlag: number
  childrenList?: SkuCategory[]
}


export function categoryList(data: {cateName?: string,enableFlag?: any}){
    return request.post<unknown,ApiResult<SkuCategory[]>>('/adminapi/admin/skuCategory/list', data)
}

export function importSkuCsv(data: FormData){
    return request.post<unknown, ApiResult<any>>('/adminapi/admin/sku/importSkuCsv', data, {
        headers: { 'Content-Type': 'multipart/form-data' }
    })}

/**
 * 批量更新：上传「自定义导出」得到的 CSV，后端按 SKU 匹配回写。
 * 校验不通过的记录由后端直接以 CSV 文件流返回，交由请求拦截器触发下载；
 * 全部通过时后端返回 AjaxResult，因此同时声明 responseType: 'blob' + raw。
 */
export function updateSkuByBatch(data: FormData, fileName?: string){
    return request.post('/adminapi/admin/sku/updateByBatch', data, {
        headers: { 'Content-Type': 'multipart/form-data' },
        responseType: 'blob',
        raw: true,
        silent: true,
        fileName,
    })}

/** 批量导入商品图片接口路径（后端按 Excel 内的 SKU 回写主图/副图） */
export const SKU_IMAGE_IMPORT_URL = '/adminapi/admin/sku/importSkuImage'

/** 批量导入商品图片：上传 Excel 文件，由后端按 SKU 匹配并回写图片 */
export function importSkuImageExcel(data: FormData){
    return request.post<unknown, ApiResult<any>>(SKU_IMAGE_IMPORT_URL, data, {
        headers: { 'Content-Type': 'multipart/form-data' }
    })}



export function exportSkuCsv(data: {
    name?: string
    sku?: string
    saleStatus?: number | null
    cateId?: number | null
    ids?: number[]
    /** 自定义导出时勾选的字段（与导入模板列对应），不传则导出全部列 */
    fields?: string[]
}) {
    return request.post('/adminapi/admin/sku/exportSkuCsv', data, {
        responseType: 'blob',
        raw: true,
        silent: true,
    })
}

export function update(data: SkuCategory){
    return request.put<unknown,ApiResult<SkuCategory>>('/adminapi/admin/skuCategory/update', data)
}



export function add(data: SkuCategory){
    return request.post<unknown,ApiResult<SkuCategory>>('/adminapi/admin/skuCategory/add', data)
}

export function deleteCategory(data: SkuCategory){
    return request.post<unknown,ApiResult<SkuCategory>>('/adminapi/admin/skuCategory/deleteCategory', data)
}