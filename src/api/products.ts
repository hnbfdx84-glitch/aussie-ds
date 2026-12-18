import request from '@/utils/request'
import type {ProductDetail, ProductListParams, ProductSummary} from '@/types/catalog'
import {filterMockProducts, getMockProductById, getMockProductBySku} from '@/data/mockProducts'
import {enrichProductDetail} from '@/data/productDetailContent'
import {fallbackProductDetail} from '@/utils/missingResource'
import {normalizePageResult} from '@/utils/page'
import {resolveProductStock} from '@/utils/productCard'
import type {ApiResult, PageResult} from '@/types/api'

function normalizeProductListItem(item: ProductSummary): ProductSummary {
    const stock = resolveProductStock(item)
    return {
        ...item,
        id: String(item.id ?? item.sku ?? ''),
        stock: stock ?? item.stock,
    }
}

function normalizeProductList(list: ProductSummary[]): ProductSummary[] {
  return list.map(normalizeProductListItem)
}

export function fetchTopRanking(limit = 5, filter = 'ranking') {
    const url = filter === 'ranking'
        ? `/mallapi/sku/salesRanking?pageNum=1&pageSize=${limit}`
        : `/mallapi/sku/list?pageNum=1&pageSize=${limit}&filter=${filter}&sort=default`
    return request
        .get<unknown, ApiResult<PageResult<ProductSummary>>>(url, {
            params: {limit},
            silent: true,
        })
        .then((res) => {
            const page = normalizePageResult<ProductSummary>(res.data || {})
            return normalizeProductList(page.list)
        })
        .catch(() => {
            const {list} = filterMockProducts({filter: 'ranking', pageSize: limit})
            return normalizeProductList(list)
        })
}

export function recentlyViewedLast5List(params: ProductListParams){
    return request
        .get<unknown, ApiResult<PageResult<ProductSummary[]>>>('/mallapi/recentlyview/last5',{params})
        .then((res) => {
            const page = normalizePageResult<ProductSummary>(res.data || {})
            page.list = normalizeProductList(page.list)
            page.records = page.list
            return page
        })
        .catch(() => ({
            records: [],
            list: [],
            total: 0,
            pageNum: params.pageNum ?? 1,
            pageSize: params.pageSize ?? 5,
        }))

}


export function fetchProducts(params: ProductListParams) {
  const url = params.filter === 'ranking' ? '/mallapi/sku/salesRanking' : '/mallapi/sku/list'
  return request
      .get<unknown, ApiResult<PageResult<ProductSummary[]>>>(url, {
      params,
      silent: true,
    })
      .then((res) => {
        const page = normalizePageResult<ProductSummary>(res.data || {})
        page.list = normalizeProductList(page.list)
        page.records = page.list
        return page
      })
    .catch(() => {
      const { list, total } = filterMockProducts({
        category: params.category,
        filter: params.filter,
        q: params.q,
        skus: params.skus,
        sort: params.sort,
        pageNum: params.pageNum,
        pageSize: params.pageSize,
        inStock: params.inStock,
        bestseller: params.bestseller,
        freeShip: params.freeShip,
        preorder: params.preorder,
        priceMin: params.priceMin,
        priceMax: params.priceMax,
      })

            return {
                records: list,
                list,
                total,
                pageNum: params.pageNum ?? 1,
                pageSize: params.pageSize ?? 12,
            }
        })
}

export function fetchProductById(id: string) {
    return request
        .get<unknown, ProductDetail>(`/mallapi/sku/getSkuDetail/${id}`, {silent: true})
        .then((data) => enrichProductDetail(data))
        .catch((error: unknown) => fallbackProductDetail(error, getMockProductById(id) ?? getMockProductBySku(id), enrichProductDetail))
}

export function fetchProductBySku(sku: string) {
    return request
        .get<unknown, ProductDetail>(`/mallapi/sku/getSkuDetail/${sku}`)
        .then((data:any) => enrichProductDetail(data.data))
        .catch((error: unknown) => fallbackProductDetail(error, getMockProductBySku(sku), enrichProductDetail))
}

export function batchDownloadSkuAssets(skus: string[],fileName:string='') {
    return request.post('/mallapi/sku/batchDownload', { skus }, { responseType: 'blob', raw: true,fileName:fileName })
}

export function calcShippingByErp(data: { logiCode?: string; postCode?: string }, config?: { silent?: boolean }) {
    return request.post('/mallapi/sku/calcShipping', data, config)
}

export interface FreightItem{
    postCode: string
    freight: string
    currency: string
    logisticsFee?: number | null
}


export interface SkuStockItem {
    sku: string
    name: string
    imageUrl: string
    stock?: number
}

const STOCK_QUERY_CONCURRENCY = 8
const STOCK_LIST_PAGE_SIZE = 200
const STOCK_LIST_MAX_PAGES = 50

function toSkuStockItem(raw: Record<string, unknown> | ProductSummary): SkuStockItem {
    const record = raw as Record<string, unknown>
    const stock = resolveProductStock(raw as ProductSummary)
    return {
        sku: String(record.sku ?? record.id ?? ''),
        name: String(record.name ?? record.title ?? record.skuName ?? record.productName ?? ''),
        imageUrl: String(record.imageUrl ?? record.image ?? record.mainImage ?? record.picUrl ?? ''),
        stock,
    }
}

function parseSkuStockList(data: unknown): SkuStockItem[] {
    if (Array.isArray(data)) {
        return data.map((item) => toSkuStockItem((item ?? {}) as Record<string, unknown>))
    }
    if (data && typeof data === 'object') {
        const raw = data as Record<string, unknown>
        const list = raw.list ?? raw.records ?? raw.items
        if (Array.isArray(list)) {
            return list.map((item) => toSkuStockItem((item ?? {}) as Record<string, unknown>))
        }
    }
    return []
}

function unmatchedSkus(skus: string[] | undefined, list: SkuStockItem[]): string[] {
    if (!skus?.length) return []
    const found = new Set(list.map((item) => item.sku.toLowerCase()))
    return skus.filter((sku) => !found.has(sku.toLowerCase()))
}

function sortStockBySkuOrder(list: SkuStockItem[], skus: string[]): SkuStockItem[] {
    const index = new Map(skus.map((sku, i) => [sku.toLowerCase(), i]))
    return [...list].sort(
        (a, b) => (index.get(a.sku.toLowerCase()) ?? 99999) - (index.get(b.sku.toLowerCase()) ?? 99999),
    )
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
    const results: R[] = new Array(items.length)
    let cursor = 0
    async function worker() {
        while (cursor < items.length) {
            const index = cursor++
            results[index] = await fn(items[index]!)
        }
    }
    await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => worker()))
    return results
}

async function fetchSkuStockSilent(sku: string): Promise<SkuStockItem | null> {
    try {
        const data = await request.get<unknown, { data?: ProductDetail } | ProductDetail>(
            `/mallapi/sku/getSkuDetail/${encodeURIComponent(sku)}`,
            { silent: true },
        )
        const product = ((data as { data?: ProductDetail })?.data ?? data) as ProductDetail
        if (product && (product.sku || product.name || product.id)) {
            return toSkuStockItem(enrichProductDetail(product))
        }
    } catch {
        /* mock fallback below */
    }
    const mock = getMockProductBySku(sku) ?? getMockProductById(sku)
    return mock ? toSkuStockItem(productToSummary(mock)) : null
}

function productToSummary(product: ProductDetail): ProductSummary {
    return {
        id: product.id,
        name: product.name,
        imageUrl: product.imageUrl,
        sku: product.sku,
        stock: product.stock,
        stockQuantity: product.stockQuantity,
        totalStock: product.totalStock,
    }
}

async function fetchAllSkuStockPages(): Promise<SkuStockItem[]> {
    const all: SkuStockItem[] = []
    let pageNum = 1
    while (pageNum <= STOCK_LIST_MAX_PAGES) {
        const page = await fetchProducts({ pageNum, pageSize: STOCK_LIST_PAGE_SIZE })
        all.push(...page.list.map((item) => toSkuStockItem(item)))
        if (!page.list.length || all.length >= page.total) break
        pageNum += 1
    }
    return all
}

async function fallbackQuerySkuStock(skus?: string[]): Promise<{ list: SkuStockItem[]; unmatched: string[] }> {
    if (!skus?.length) {
        const list = await fetchAllSkuStockPages()
        return { list, unmatched: [] }
    }

    try {
        const page = await fetchProducts({
            pageNum: 1,
            pageSize: Math.max(skus.length, 50),
            skus: skus.join(','),
        })
        const skuSet = new Set(skus.map((s) => s.toLowerCase()))
        const matched = page.list
            .filter(
                (item) =>
                    skuSet.has((item.sku || '').toLowerCase()) || skuSet.has(String(item.id).toLowerCase()),
            )
            .map((item) => toSkuStockItem(item))
        if (matched.length === skus.length) {
            return { list: sortStockBySkuOrder(matched, skus), unmatched: [] }
        }
        if (matched.length) {
            const missing = unmatchedSkus(skus, matched)
            if (!missing.length) {
                return { list: sortStockBySkuOrder(matched, skus), unmatched: [] }
            }
            const extras = (await mapLimit(missing, STOCK_QUERY_CONCURRENCY, fetchSkuStockSilent)).filter(
                (item): item is SkuStockItem => item != null,
            )
            const list = sortStockBySkuOrder([...matched, ...extras], skus)
            return { list, unmatched: unmatchedSkus(skus, list) }
        }
    } catch {
        /* per-sku fallback */
    }

    const found = (await mapLimit(skus, STOCK_QUERY_CONCURRENCY, fetchSkuStockSilent)).filter(
        (item): item is SkuStockItem => item != null,
    )
    return { list: sortStockBySkuOrder(found, skus), unmatched: unmatchedSkus(skus, found) }
}

export async function querySkuStock(skus?: string[]): Promise<{ list: SkuStockItem[]; unmatched: string[] }> {
    try {
        // const res = await request.post<unknown, ApiResult<unknown>>(
        //     '/mallapi/sku/queryStock',
        //     skus?.length ? { skus } : {},
        //     { silent: true },
        // )
        const list = parseSkuStockList([])
        return {
            list: skus?.length ? sortStockBySkuOrder(list, skus) : list,
            unmatched: unmatchedSkus(skus, list),
        }
    } catch {
        return fallbackQuerySkuStock(skus)
    }
}

export async function exportSkuStock(skus?: string[]): Promise<{ viaApi: boolean; list: SkuStockItem[] }> {
    try {
        await request.post(
            '/mallapi/sku/exportStock',
            skus?.length ? { skus } : {},
            { responseType: 'blob', silent: true, timeout: 180000 },
        )
        return { viaApi: true, list: [] }
    } catch {
        const { list } = await fallbackQuerySkuStock(skus)
        return { viaApi: false, list }
    }
}