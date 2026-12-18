import request from '@/utils/request'
import type {ApiResult, PageResult} from "@/types/api.ts";
import type {CartItem} from "@/types/order.ts";
import {normalizePageResult} from '@/utils/page'


export function loadCartApi() {
    return request.get<unknown, ApiResult<unknown> | PageResult<CartItem>>('/mallapi/shopCart/list')
        .then((res: unknown) => {
            const raw = (res ?? {}) as Record<string, unknown>
            const page = normalizePageResult<CartItem>(raw.data ?? raw)
            if (page.list.length) return page.list
            if (Array.isArray(raw.records)) return raw.records as CartItem[]
            if (Array.isArray(raw.data)) return raw.data as CartItem[]
            if (Array.isArray(res)) return res as CartItem[]
            return []
        })
}


export function persistCartApi(param: CartItem[]) {
    return request.post<unknown,ApiResult>('/mallapi/shopCart/persistCart', param)
        .then(res => res.data || {})
}

export function removeCartApi(id:number) {
    return request.post<unknown,ApiResult>('/mallapi/shopCart/removeCart',{id})
        .then(res => res)
}


export function clearCartApi(){
    return request.post<unknown,ApiResult>('/mallapi/shopCart/clearCart')
        .then(res => res)
}
