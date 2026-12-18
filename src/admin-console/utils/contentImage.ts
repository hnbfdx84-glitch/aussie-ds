export const CONTENT_IMAGE_MAX_SIZE = 10 * 1024 * 1024
export const CONTENT_IMAGE_COMPRESSION_THRESHOLD = 1024 * 1024
export const CONTENT_IMAGE_MAX_EDGE = 2560
export const CONTENT_IMAGE_TARGET_SIZE = 1024 * 1024

const IMAGE_MIME_BY_EXTENSION: Record<string, string> = {
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
    gif: 'image/gif',
}

const IMAGE_EXTENSIONS = new Set(Object.keys(IMAGE_MIME_BY_EXTENSION))

export function getContentImageExtension(fileName: string): string {
    const lastDot = fileName.lastIndexOf('.')
    return lastDot < 0 ? '' : fileName.slice(lastDot + 1).toLowerCase()
}

export function isContentImage(file: File): boolean {
    const extension = getContentImageExtension(file.name)
    const mimeType = file.type.toLowerCase()
    return IMAGE_EXTENSIONS.has(extension) && isSupportedContentImageMime(extension, mimeType)
}

function isSupportedContentImageMime(extension: string, mimeType: string): boolean {
    if (extension === 'jpg' || extension === 'jpeg') {
        return mimeType === 'image/jpeg' || mimeType === 'image/jpg'
    }
    return mimeType === IMAGE_MIME_BY_EXTENSION[extension]
}

export function validateContentImage(file: File): void {
    if (!file || file.size <= 0) {
        throw new Error('图片文件不能为空')
    }

    if (file.size > CONTENT_IMAGE_MAX_SIZE) {
        throw new Error('图片大小不能超过 10MB')
    }

    const extension = getContentImageExtension(file.name)
    if (!IMAGE_EXTENSIONS.has(extension)) {
        throw new Error('仅支持 JPG、JPEG、PNG、WEBP、GIF 图片')
    }

    const mimeType = file.type.toLowerCase()
    if (!isSupportedContentImageMime(extension, mimeType)) {
        throw new Error('图片扩展名与文件类型不匹配')
    }
}

type DecodedImage = {
    source: CanvasImageSource
    width: number
    height: number
    dispose: () => void
}

async function decodeImage(file: File): Promise<DecodedImage> {
    if (typeof createImageBitmap === 'function') {
        try {
            const bitmap = await createImageBitmap(file, {
                imageOrientation: 'from-image',
            })
            return {
                source: bitmap,
                width: bitmap.width,
                height: bitmap.height,
                dispose: () => bitmap.close(),
            }
        } catch {
            // Fall back to an HTMLImageElement for browsers with partial bitmap support.
        }
    }

    if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
        throw new Error('当前浏览器不支持图片处理')
    }

    const objectUrl = URL.createObjectURL(file)
    try {
        const image = await new Promise<HTMLImageElement>((resolve, reject) => {
            const element = new Image()
            element.onload = () => resolve(element)
            element.onerror = () => reject(new Error('图片读取失败'))
            element.src = objectUrl
        })
        return {
            source: image,
            width: image.naturalWidth || image.width,
            height: image.naturalHeight || image.height,
            dispose: () => URL.revokeObjectURL(objectUrl),
        }
    } catch (error) {
        URL.revokeObjectURL(objectUrl)
        throw error
    }
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob | null> {
    return new Promise((resolve) => canvas.toBlob(resolve, type, quality))
}

async function renderImage(
    image: DecodedImage,
    file: File,
    width: number,
    height: number,
    type: string,
    quality?: number,
): Promise<File | null> {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d', {alpha: type !== 'image/jpeg'})
    if (!context) return null

    context.drawImage(image.source, 0, 0, width, height)
    const blob = await canvasToBlob(canvas, type, quality)
    if (!blob || blob.type.toLowerCase() !== type) return null

    return new File([blob], file.name, {
        type,
        lastModified: file.lastModified,
    })
}

/**
 * Compresses a content image before it is sent to OSS.
 * GIF files are returned unchanged so animated images are not flattened by Canvas.
 */
export async function compressContentImage(file: File): Promise<File> {
    validateContentImage(file)
    const extension = getContentImageExtension(file.name)
    if (extension === 'gif' || file.size <= CONTENT_IMAGE_COMPRESSION_THRESHOLD) {
        return file
    }

    const decoded = await decodeImage(file)
    try {
        if (!decoded.width || !decoded.height) {
            throw new Error('无法读取图片尺寸')
        }

        const scale = Math.min(1, CONTENT_IMAGE_MAX_EDGE / Math.max(decoded.width, decoded.height))
        const width = Math.max(1, Math.round(decoded.width * scale))
        const height = Math.max(1, Math.round(decoded.height * scale))
        const outputType = extension === 'png' ? 'image/png' : extension === 'webp' ? 'image/webp' : 'image/jpeg'

        if (outputType === 'image/png' && scale === 1) return file

        const qualities = outputType === 'image/png'
            ? [undefined]
            : [0.92, 0.86, 0.8, 0.74, 0.68, 0.62, 0.56, 0.5, 0.44, 0.38, 0.32]

        let best = file
        let rendered = false
        for (const quality of qualities) {
            const candidate = await renderImage(decoded, file, width, height, outputType, quality)
            if (!candidate) continue
            rendered = true
            if (candidate.size <= best.size) best = candidate
            if (candidate.size <= CONTENT_IMAGE_TARGET_SIZE) return candidate
        }

        if (!rendered) {
            throw new Error('图片压缩失败，请更换图片后重试')
        }

        return best.size <= file.size ? best : file
    } finally {
        decoded.dispose()
    }
}
