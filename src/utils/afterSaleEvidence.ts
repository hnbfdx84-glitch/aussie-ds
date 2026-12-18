/**
 * 分销商端售后申请 / 编辑共用的凭证规则与图片压缩。
 * 申请售后弹窗与「我的售后订单」编辑弹窗保持同一套校验，避免两处规则漂移。
 */

/** 凭证示例条目：资源名称 + 播放地址 */
export interface EvidenceExample {
    name: string
    url: string
    isVideo: boolean
}

/**
 * 需要单独上传的「凭证位」（字典 aus_drop_after_sales_reason 的数据项值）。
 * 每个凭证位只允许上传 1 张图片且必传，并与同名的凭证示例（字典 aus_drop_after_sale_example_imgs）成对展示。
 * 2-商品破损：Task Number
 * 3-错发商品：Shipping label、Model Number、Packing list
 * 其余售后原因不展示凭证示例，仅提供通用图片 / 视频上传。
 */
export const EVIDENCE_SLOTS_BY_REASON: Record<number, string[]> = {
    2: ['Task Number'],
    3: ['Shipping label', 'Model Number', 'Packing list'],
}

/** 视频资源的常见扩展名，用于判断示例是图片还是视频 */
export const VIDEO_EXTENSIONS = ['.mp4', '.webm', '.mov', '.m4v', '.ogv']

/** 展示示例名称时去掉的媒体扩展名（字典里配的是文件名） */
const MEDIA_EXTENSION_PATTERN = /\.(png|jpe?g|webp|gif|bmp|mp4|webm|mov|m4v|ogv)$/i

export function isVideoUrl(url: string) {
    const path = String(url || '').split('?')[0].split('#')[0].toLowerCase()
    return VIDEO_EXTENSIONS.some((extension) => path.endsWith(extension))
}

export function evidenceExampleDisplayName(name: string, url: string) {
    const fallback = decodeURIComponent(String(url || '').split('/').pop() || '')
    const raw = String(name || '').trim() || fallback
    return raw.replace(MEDIA_EXTENSION_PATTERN, '') || raw
}

/** 售后原因对应的必传凭证位名称；返回空数组表示该原因不展示凭证示例 */
export function evidenceSlotsForReason(reason: unknown): string[] {
    if (reason === null || reason === undefined || reason === '') return []
    return EVIDENCE_SLOTS_BY_REASON[Number(reason)] || []
}

/** 凭证位标识：由示例名称归一化而来，随凭证一起保存，便于编辑 / 重新提交时回填 */
export function evidenceSlotKey(name: string) {
    return String(name || '').toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '')
}

/** 名称归一化：忽略大小写、空格与扩展名，用于把凭证位与字典示例匹配起来 */
export function normalizeEvidenceName(name: string) {
    return String(name || '').toLowerCase().replace(/[^a-z0-9]/g, '')
}

/** 在示例列表中查找与凭证位同名的示例；找不到时返回 null（凭证位仍会展示上传入口） */
export function findEvidenceExample(examples: EvidenceExample[], slotName: string) {
    const target = normalizeEvidenceName(slotName)
    return examples.find((example) => normalizeEvidenceName(example.name) === target) || null
}

/** 超过 700KB 的凭证图片才做压缩；压到 700KB 以内即停止，尽量保留画质 */
const IMAGE_COMPRESSION_THRESHOLD = 700 * 1024
const IMAGE_COMPRESSION_TARGET = 500 * 1024
/** 缩放的兜底下限：长边不低于 960px，避免凭证看不清 */
const MIN_IMAGE_LONG_EDGE = 960
const COMPRESSIBLE_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number) {
    return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality))
}

/** 借用 Canvas 重编码图片：PNG 像素无损，JPEG / WEBP 由 quality 控制画质 */
async function renderCompressedImage(source: CanvasImageSource, file: File, width: number, height: number, quality?: number) {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d', {alpha: file.type === 'image/png'})
    if (!context) return null
    context.drawImage(source, 0, 0, width, height)
    const blob = await canvasToBlob(canvas, file.type, quality)
    return blob ? new File([blob], file.name, {type: file.type, lastModified: file.lastModified}) : null
}

/**
 * 压缩超限的凭证图片，分两步：
 * 1. 无损压缩：保持原始尺寸与格式重编码，仅丢掉 EXIF 等元数据 —— PNG 是像素级无损，
 *    JPEG / WEBP 浏览器无法真正无损重编码，这里用最高画质重编码且只在体积更小时采用；
 * 2. 仍超过 700KB 时按比例缩放并递进降低画质，长边最低保留 960px。
 * 不支持的环境或压缩失败时原样返回，不阻塞上传。
 */
export async function compressAfterSaleImage(file: File) {
    if (file.size <= IMAGE_COMPRESSION_THRESHOLD || !COMPRESSIBLE_IMAGE_TYPES.has(file.type)) return file

    try {
        const bitmap = await createImageBitmap(file)
        try {
            const originalWidth = bitmap.width
            const originalHeight = bitmap.height
            if (!originalWidth || !originalHeight) return file

            // 第一步：无损压缩（PNG 传 undefined 即按无损编码）
            const lossless = await renderCompressedImage(
                bitmap, file, originalWidth, originalHeight, file.type === 'image/png' ? undefined : 1)
            let bestFile = lossless && lossless.size < file.size ? lossless : file
            if (bestFile.size <= IMAGE_COMPRESSION_TARGET) return bestFile

            // 第二步：按比例缩放 + 递进降质
            let scale = 1
            const minimumScale = Math.min(1, MIN_IMAGE_LONG_EDGE / Math.max(originalWidth, originalHeight))
            const qualities = file.type === 'image/png' ? [undefined] : [0.92, 0.86, 0.8, 0.76, 0.72]

            for (let resizeAttempt = 0; resizeAttempt < 8; resizeAttempt += 1) {
                const width = Math.max(1, Math.round(originalWidth * scale))
                const height = Math.max(1, Math.round(originalHeight * scale))

                for (const quality of qualities) {
                    const compressed = await renderCompressedImage(bitmap, file, width, height, quality)
                    if (!compressed) continue
                    if (compressed.size < bestFile.size) bestFile = compressed
                    if (compressed.size <= IMAGE_COMPRESSION_TARGET) return compressed
                }

                if (scale <= minimumScale) break
                scale = Math.max(minimumScale, scale * 0.8)
            }

            return bestFile
        } finally {
            bitmap.close()
        }
    } catch {
        return file
    }
}
