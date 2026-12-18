import request from '@/utils/request'
import type {ApiResult, PageResult} from '@/types/api.ts'

export type MarketingPoolPageType = 'all' | 'new' | 'hot' | 'profit' | 'clearance'

export interface MarketingPoolQuery {
    pageNum?: number
    pageSize?: number
    title?: string
    sku?: string
    cateIds?: number[]
    locationType?: number | null
    pageType?: MarketingPoolPageType
}

export interface MarketingPoolRecord {
    id: number
    skuId?: number
    sku?: string
    name?: string
    subTitle?: string
    imageUrl?: string
    retailPrice?: number
    supplyPrice?: number
    stock?: number
    sales?: number
    length?: number
    width?: number
    height?: number
    grossWeight?: number
    skuDesc?: string
    cateId?: number
    cateName?: string
    cateCode?: string
    locationType?: number | null
    sortIndex?: number
    status?: number
    discountRate?: number
    marketingPrice?: number
    startTime?: string
    endTime?: string
    createTime?: string
    updateTime?: string
    profitAmount?: number
    profitRate?: number
}

export interface MarketingAvailableSkuQuery {
    pageNum?: number
    pageSize?: number
    cateId?: number
    title?: string
    sku?: string
    skuCateIds?: number[]
}

export interface MarketingAvailableSkuRecord {
    id: number
    sku?: string
    name?: string
    subTitle?: string
    imageUrl?: string
    retailPrice?: number
    supplyPrice?: number
    stock?: number
    sales?: number
    skuDesc?: string
}

export interface MarketingCategorySkuBatchPayload {
    cateId: number
    skus: string[]
    sortIndex?: number
    status?: number
    discountRate?: number
    marketingPrice?: number
    startTime?: string
    endTime?: string
    remark?: string
}

export function listMarketingPool(query: MarketingPoolQuery) {
    return request.get<unknown, ApiResult<PageResult<MarketingPoolRecord>>>('/adminapi/admin/marketing-category-sku/page', {
        params: query,
    }).then(res => res.data)
}

export function listAvailableMarketingSkus(query: MarketingAvailableSkuQuery) {
    return request.post<unknown, ApiResult<PageResult<MarketingAvailableSkuRecord>>>('/adminapi/admin/marketing-category-sku/available-skus', query)
        .then(res => res.data)
}

export function addMarketingCategorySkus(data: MarketingCategorySkuBatchPayload) {
    return request.post('/adminapi/admin/marketing-category-sku/batch', data)
}

export function deleteMarketingCategorySku(id: number) {
    return request.delete(`/adminapi/admin/marketing-category-sku/${id}`)
}
