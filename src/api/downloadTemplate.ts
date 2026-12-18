import request from '@/utils/request'

/** 邮编与分区对照文件：后端模板文件名与前端保存文件名保持一致 */
export const POSTCODE_ZONE_FILE_NAME = 'postcode-zone.xlsx'

export async function downloadTemplate(fileName: string) {
    await request.get('/adminapi/admin/downloadFile/downloadTemp', {
        params: { fileName },
        responseType: 'blob',
        raw: true,
    })
}

/**
 * 下载邮编与分区对照文件（分销商控制台「邮编导出」）。
 * 与「下载模板」同一后端入口；silent 由调用方统一提示，避免重复弹错。
 */
export async function downloadPostcodeZoneFile() {
    await request.get('/mallapi/mall/downloadFile/downloadTemp', {
        params: { fileName: POSTCODE_ZONE_FILE_NAME },
        responseType: 'blob',
        raw: true,
        silent: true,
        fileName: POSTCODE_ZONE_FILE_NAME,
    })
}