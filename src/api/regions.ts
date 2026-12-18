import request from '@/utils/request'
import type {FrontendPageResult} from '@/utils/page'
import {normalizePageResult} from '@/utils/page'

export interface RegionProvince {
    id: number
    provinceCode: string
    provinceName: string
}

export interface RegionCity {
    id: number
    provinceCode: string
    cityCode: string
    cityName: string
}

interface RegionQueryParams {
    countryCode?: string
    provinceCode?: string
    keyword?: string
    pageNum?: number
    pageSize?: number
}

async function fetchAllPages<T>(
    path: string,
    params: Omit<RegionQueryParams, 'pageNum' | 'pageSize'>,
): Promise<T[]> {
    const pageSize = 500
    let pageNum = 1
    let total = 0
    const list: T[] = []

    do {
        const res = await request.get<unknown, any>(path, {
            params: {...params, pageNum, pageSize},
        })
        // 从 body.data 中获取实际的分页数据
        const data = res.data || res
        const page = normalizePageResult<T>(data)
        list.push(...page.list)
        total = page.total
        pageNum += 1
    } while (list.length < total)

    return list
}

export function fetchAllProvinces(countryCode = 'AU') {
    return fetchAllPages<RegionProvince>('/mallapi/region/province/list', {
        countryCode,
    })
}

export function fetchCitiesPage(params: RegionQueryParams) {
    return request
        .get<unknown, any>('/mallapi/region/city/list', {
            params,
        })
        .then((res) => {
            // 从 body.data 中获取实际的分页数据
            const data = res.data || res
            return normalizePageResult<RegionCity>(data) as FrontendPageResult<RegionCity>
        })
}

