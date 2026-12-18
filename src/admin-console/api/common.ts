import request from '@/utils/request'
import {validateContentImage} from '@/admin-console/utils/contentImage'

function unwrap<T>(response: unknown): T {
    const candidate = response as { data?: T } | null
    return candidate && Object.prototype.hasOwnProperty.call(candidate, 'data')
        ? candidate.data as T
        : response as T
}

function unwrapUploadUrl(response: unknown): string {
    const candidate = unwrap<unknown>(response)
    if (typeof candidate === 'string' && candidate.trim()) {
        return candidate.trim()
    }
    if (candidate && typeof candidate === 'object') {
        const record = candidate as Record<string, unknown>
        const nested = record.url ?? record.fileUrl
        if (typeof nested === 'string' && nested.trim()) {
            return nested.trim()
        }
    }
    throw new Error('上传成功但未返回图片地址')
}

/** Uploads an image through the authenticated admin API and returns its OSS URL. */
export function uploadContentImage(file: File): Promise<string> {
    validateContentImage(file)
    const formData = new FormData()
    formData.append('file', file)

    return request
        .post<unknown, unknown>('/adminapi/admin/common/upload', formData)
        .then(unwrapUploadUrl)
}
