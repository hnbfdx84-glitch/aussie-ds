import request from '@/utils/request'
import type {CategoryItem, MarketingCategoryItem, ProductListParams, SkuCategoryCount, SkuCategoryItem} from '@/types/catalog'
import type {ApiResult} from '@/types/api'

export function fetchCategories() {
  return request.get<unknown, ApiResult<CategoryItem[]>>('/categories', {silent: true}).then(res => res.data || [])
}


export function getMarketingCategories(locationType = 1) {
  return request
      .get<unknown, ApiResult<MarketingCategoryItem[]>>('/mallapi/marketingCategory/list', {
          params: {pageNum: 1, pageSize: 100, locationType},
          silent: true,
      })
      .then(res => {
          if (!Array.isArray(res.data)) {
              throw new Error('营销分类接口返回格式错误')
          }
          return res.data
      })
}


export function getSkuCategoryTree() {
  return request.get<unknown, ApiResult<SkuCategoryItem[]>>('/mallapi/skuCategory/getSkuCategoryTree', {silent: true})
      .then(res => res.data || [])
}

export function getSeoSkuCategoryTree() {
    return request.get<unknown, ApiResult<SkuCategoryItem[]>>('/mallapi/skuCategory/getSeoSkuCategoryTree', {silent: true})
        .then(res => res.data || [])
}


export function skuCategorySkuCount(param: ProductListParams) {
  return request.post<unknown, ApiResult<SkuCategoryCount>>('/mallapi/sku/skuCategorySkuCount', param)
      .then(res => res.data || {})
}
