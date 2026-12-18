import request from '@/utils/request'
import type {ApiResult, PageResult} from '@/types/api'

/** 澳洲分区运费字段（金额，单位与商品价格一致） */
export const FREIGHT_ZONE_FIELDS = [
    { key: 'ACT', value: 'act' },
    { key: 'NSW_M', value: 'nswM' },
    { key: 'NSW_R', value: 'nswR' },
    { key: 'NT_M', value: 'ntM' },
    { key: 'NT_R', value: 'ntR' },
    { key: 'QLD_M', value: 'qldM' },
    { key: 'QLD_R', value: 'qldR' },
    { key: 'REMOTE', value: 'remote' },
    { key: 'SA_M', value: 'saM' },
    { key: 'SA_R', value: 'saR' },
    { key: 'TAS_M', value: 'tasM' },
    { key: 'TAS_R', value: 'tasR' },
    { key: 'VIC_M', value: 'vicM' },
    { key: 'VIC_R', value: 'vicR' },
    { key: 'WA_M', value: 'waM' },
    { key: 'WA_R', value: 'waR' },
] as const


export type FreightZoneField = typeof FREIGHT_ZONE_FIELDS[number]
export type FreightZoneKey = FreightZoneField['value']
export type SkuFreightZones = Partial<Record<FreightZoneKey, number>>

export function createEmptyFreightZones(): SkuFreightZones {
    return Object.fromEntries(FREIGHT_ZONE_FIELDS.map((f) => [f.value, undefined])) as SkuFreightZones
}


export function pickFreightZones(source: SkuFreightZones | Record<string, unknown> | null | undefined): SkuFreightZones {
    const result = createEmptyFreightZones()
    if (!source) return result
    for (const f of FREIGHT_ZONE_FIELDS) {
        const raw = (source as Record<string, unknown>)[f.value] ?? (source as Record<string, unknown>)[f.key]
        if (raw == null || raw === '') continue
        const num = Number(raw)
        if (!Number.isNaN(num)) result[f.value] = num
    }
    return result
}

export interface Sku extends SkuFreightZones {

    id?: number|null
    mid?: string|null
    name: string|null
    saleStatus: number|null
    subTitle: string|null
    brand: string|null
    /** UPC/EAN 条码（商品顶层字段；变体未单独维护 upcEan 时用于表单回显兜底） */
    upc?: string | null
    cateId: number|null
    imageUrl: string|null
    subImages?: string[]
    /** 详情描述页详情图（对应用户端产品描述 Tab 的 zimageList） */
    zimageList?: string[]
    skuDesc: string|null
    /** 国家站点，如 AU / NZ / US */
    site?: string | null
    /** 质保期（年） */
    warranty?: number | null
    /** 运费模版编码 */
    logiCode?: string | null
    variants: SkuVariant[]
    detail: SkuDetail
}


export interface SkuDetail {
    id?: number|null
    skuId?: number|null
    skuDesc: string|null
    techSpecs: string|null
    shippingInfo: string|null
}

export interface SkuVariant {
    id?: number|null
    skuId?: number|null
    variantSku?: string|null
    /** UPC/EAN 条码，前端必填 */
    upcEan?: string|null
    variantName?: string|null
    price: number
    stockQuantity?: number
    status?: number|null
    sortIndex?: number
    length?: number
    width?: number
    height?: number
    grossWeight?: number
    skuAttrValues?: SkuAttrValue[]
    images?: string[]
    /** 运费模版编码 */
    logiCode?: string | null
}

export interface LogiTemplate {
    logiCode: string
    logiName: string
}

export interface SkuAttr {

    id?: number
    attrName: string
    attrCode?: string
    attrValues?: SkuAttrValue[]


}

export interface SkuAttrValue {

    id?: number
    attrId?: number
    attrName?: string
    attrValue: string
    sortOrder?: number
}

export function queryAttr(){
    return request.get<unknown,ApiResult<SkuAttr[]>>('/adminapi/admin/skuAttr/list')
}


export function addAttrAndValue(data: {attrName: string,attrValue: string}){
    return request.post('/adminapi/admin/skuAttr/addAttrAndValue',data)
}

/** 与 SKU JSON 一并提交的商品图片文件字段名（multipart，可重复） */
export const ADD_PRODUCT_IMAGE_FILES_FIELD = 'files'
/** files 中每个文件对应的全局排序下标 sort_index（0 = 主图），与 files 平行 */
export const ADD_PRODUCT_IMAGE_FILE_INDEXES_FIELD = 'fileIndexes'
/** 已有远程地址的图片 URL 字段名（multipart，可重复） */
export const ADD_PRODUCT_IMAGE_URLS_FIELD = 'imageList'
/** urls 中每个 URL 对应的全局排序下标 sort_index（0 = 主图），与 urls 平行 */
export const ADD_PRODUCT_IMAGE_URL_INDEXES_FIELD = 'urlIndexes'

/** 随 SKU JSON 一并提交的图片载荷：URL 传地址、本地传文件，均带全局下标 */
export type AddProductImagePayload = {
    files?: File[]
    fileIndexes?: number[]
    urls?: string[]
    urlIndexes?: number[]
}

export function createAddProductFormData(data: Sku, images: AddProductImagePayload = {}): FormData {
    const formData = new FormData()
    formData.append('sku', JSON.stringify(data));
    const { files = [], fileIndexes = [], urls = [], urlIndexes = [] } = images
    const len = urls.length;
    const imageList:any = [];
    for (let i = 0; i < len; i++) {
        imageList.push({url: urls[i], sortIndex: urlIndexes[i]+1,skuId:data.id,imageType:1})
    }
    files.forEach((file) => {
        formData.append(ADD_PRODUCT_IMAGE_FILES_FIELD, file)
    })
    fileIndexes.forEach((index) => {
        formData.append(ADD_PRODUCT_IMAGE_FILE_INDEXES_FIELD, String(index))
    })
    formData.append(ADD_PRODUCT_IMAGE_URLS_FIELD, JSON.stringify(imageList))
    return formData
}


/** 点击确定后：SKU 数据与商品图片（URL/文件）通过同一接口批量提交 */
export function addProduct(data: Sku, images: AddProductImagePayload = {}) {
    return request.post('/adminapi/admin/sku/addProduct', createAddProductFormData(data, images))
}

export function getProductByMid(mid:string){
    return request.get<unknown, ApiResult<Sku>>(`/adminapi/admin/sku/getSkuDetail/${mid}`)
}


export function queryProduct(data: {saleStatus?: number|null,name?: string|null,sku?: string|null,pageNum?: number,pageSize?: number}){
    return request.post<ApiResult<PageResult<Sku[]>>>('/adminapi/admin/sku/list',data)
}

export function batchUpdateSaleStatus(data: {ids: number[],saleStatus: number}){
    return request.post('/adminapi/admin/sku/batchUpdateSaleStatus',data);
}

export function deleteProduct(id: number){
    return request.post('/adminapi/admin/sku/deleteProduct', { id });
}

export function queryLogiList() {
    return request.get<unknown, ApiResult<LogiTemplate[]>>('/adminapi/admin/sku/getLogisticsList', { silent: true })
}