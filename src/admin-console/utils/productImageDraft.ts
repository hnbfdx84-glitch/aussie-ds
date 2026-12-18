/** 商品图片：第 1 张为主图，其余为副图（最多 10 张） */
export const PRODUCT_IMAGE_SUB_MAX = 10
export const PRODUCT_IMAGE_MAX = 1 + PRODUCT_IMAGE_SUB_MAX

export type ProductImageDraft = {
  uid: string
  previewUrl: string
  remoteUrl: string | null
  file: File | null
}

export function createRemoteProductImage(url: string): ProductImageDraft {
  return {
    uid: url,
    previewUrl: url,
    remoteUrl: url,
    file: null,
  }
}

export function createLocalProductImage(file: File, uid: string, previewUrl: string): ProductImageDraft {
  return {
    uid,
    previewUrl,
    remoteUrl: null,
    file,
  }
}

export function hydrateProductImages(
  imageUrl?: string | null,
  subImages?: (string | null)[] | null,
): ProductImageDraft[] {
  const urls: string[] = []
  if (imageUrl) urls.push(imageUrl)
  for (const url of subImages || []) {
    if (url && !urls.includes(url)) urls.push(url)
  }
  return urls.slice(0, PRODUCT_IMAGE_MAX).map(createRemoteProductImage)
}

export function splitProductImageUrls(items: ProductImageDraft[]): {
  imageUrl: string
  subImages: string[]
} {
  const urls = items
    .map((item) => item.remoteUrl || item.previewUrl)
    .filter((url): url is string => !!url)
  return {
    imageUrl: urls[0] || '',
    subImages: urls.slice(1),
  }
}

/**
 * 把 fromIndex 的项插到 toIndex。
 * 被移动的项占据目标位置，其余项保持相对顺序并顺势让位。
 * 例如 11 张图里把第 11 张拖到首位：它成为第 1 张，原来的第 1 到第 10 张依次后移一格。
 * 下标非法或未移动时返回原数组。
 */
export function moveListItem<T>(list: T[], fromIndex: number, toIndex: number): T[] {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= list.length ||
    toIndex >= list.length
  ) {
    return list
  }
  const next = list.slice()
  const [item] = next.splice(fromIndex, 1)
  next.splice(toIndex, 0, item as T)
  return next
}

export function revokeLocalProductImagePreviews(items: ProductImageDraft[]): void {
  for (const item of items) {
    if (item.file && item.previewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(item.previewUrl)
    }
  }
}

export function hasPendingProductImages(items: ProductImageDraft[]): boolean {
  return items.some((item) => !!item.file && !item.remoteUrl)
}


/** 拉取远程图片并转为 File，使已上传的旧图也能随本次提交重新上传 */
export async function remoteProductImageToFile(url: string): Promise<File> {
  // HTTPS 页面下 http 地址会被 Mixed Content 直接拦截，先尝试升级为 https
  const safeUrl = typeof window !== 'undefined' && window.location.protocol === 'https:'
      ? url.replace(/^http:\/\//i, 'https://')
      : url
  // cache: 'no-store' 关键：<img> 预加载会把"无 Access-Control-Allow-Origin 头"的响应写入缓存
  // （OSS 未发 Vary: Origin），fetch 复用该缓存会被判 CORS 失败；强制走网络才能拿到带 CORS 头的响应
  const response = await fetch(safeUrl, { mode: 'cors', credentials: 'omit', cache: 'no-store' })
  if (!response.ok) {
    throw new Error(`图片获取失败：${safeUrl}`)
  }
  const blob = await response.blob()
  const name = decodeURIComponent(safeUrl.split('/').filter(Boolean).pop() || `image-${Date.now()}.jpg`)
  return new File([blob], name, { type: blob.type || 'image/jpeg' })
}

/**
 * 组装保存接口所需的图片字段：已有远程地址的槽位写 URL，待上传槽位留空，
 * files 按从主图到副图的顺序对应这些空槽，随 SKU 一并提交。
 */
/** 保存接口所需的图片提交载荷 */
export type SkuImageSubmitPayload = {
  /** 主图 URL（本地待上传槽位为空串占位，兼容旧字段） */
  imageUrl: string
  /** 副图 URL 列表（本地待上传槽位为空串占位，兼容旧字段） */
  subImages: string[]
  /** 待上传的本地文件（按全局下标升序） */
  files: File[]
  /** 与 files 一一对应的全局下标 sort_index（0 = 主图） */
  fileIndexes: number[]
  /** 已有远程地址的图片 URL（按全局下标升序） */
  urls: string[]
  /** 与 urls 一一对应的全局下标 sort_index（0 = 主图） */
  urlIndexes: number[]
}

/**
 * 组装保存接口所需的图片字段：
 * - URL 图片直接提交其远程地址，本地文件提交 File 本体，不再回源拉取；
 * - URL 与 file 共用一套全局排序下标 sort_index（0 = 主图），通过
 *   files/fileIndexes 与 urls/urlIndexes 两组平行字段传输，后端按下标合并
 *   即可还原图片顺序，保证上传后顺序不变；
 * - imageUrl/subImages 仍按槽位保留（本地待上传槽位为空串），兼容旧逻辑。
 */
export function buildSkuImageSubmitPayload(
    items: ProductImageDraft[],
): SkuImageSubmitPayload {
  if (!items.length) {
    throw new Error('请选择商品图片')
  }

  const slots: string[] = []
  const files: File[] = []
  const fileIndexes: number[] = []
  const urls: string[] = []
  const urlIndexes: number[] = []

  items.forEach((item, index) => {
    if (item.file) {
      files.push(item.file)
      fileIndexes.push(index)
      slots.push('')
      return
    }
    if (item.remoteUrl) {
      urls.push(item.remoteUrl)
      urlIndexes.push(index)
      slots.push(item.remoteUrl)
      return
    }
    throw new Error('商品图片不完整，请重新选择')
  })

  return {
    imageUrl: slots[0] || '',
    subImages: slots.slice(1),
    files,
    fileIndexes,
    urls,
    urlIndexes,
  }
}
