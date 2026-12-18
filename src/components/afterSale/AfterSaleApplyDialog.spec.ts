import {flushPromises, mount} from '@vue/test-utils'
import {createI18n} from 'vue-i18n'
import {beforeEach, describe, expect, it, vi} from 'vitest'
import zhCN from '@/i18n/locales/zh-CN'
import enUS from '@/i18n/locales/en-US'
import AfterSaleApplyDialog from './AfterSaleApplyDialog.vue'

const api = vi.hoisted(() => ({
    createAfterSale: vi.fn(),
    resubmitAfterSale: vi.fn(),
    fetchActiveAfterSale: vi.fn(),
    fetchAfterSaleReasons: vi.fn(),
    fetchAfterSaleEvidenceExamples: vi.fn(),
    uploadAfterSaleEvidence: vi.fn(),
    fetchOrderById: vi.fn(),
}))

vi.mock('@/api/afterSale', () => ({
    createAfterSale: api.createAfterSale,
    resubmitAfterSale: api.resubmitAfterSale,
    fetchActiveAfterSale: api.fetchActiveAfterSale,
    fetchAfterSaleReasons: api.fetchAfterSaleReasons,
    fetchAfterSaleEvidenceExamples: api.fetchAfterSaleEvidenceExamples,
    uploadAfterSaleEvidence: api.uploadAfterSaleEvidence,
}))

vi.mock('@/api/orders', () => ({fetchOrderById: api.fetchOrderById}))

const VOUCHER = {
    id: null,
    mediaType: 'IMAGE' as const,
    url: 'https://oss.ausdropship.com.au/image/2026/10/09/demo.jpg',
    originalFilename: 'demo.jpg',
    fileSize: 53902,
    contentType: 'image/jpeg',
    sortOrder: 0,
}

const ORDER = {
    orderId: '202601010001',
    status: 'SHIPPED',
    currency: 'AUD',
    items: [{id: 273, sku: 'SKU-1'}],
}

const SUBMIT_TEXT = zhCN.afterSale.submit

/** 桩 el-upload 在收到一次 input 时抛出的售后原因值，测试可改写它来模拟不同售后原因。 */
let selectedReason = 1

function deferred<T>() {
    let resolve!: (value: T) => void
    let reject!: (reason?: unknown) => void
    const promise = new Promise<T>((res, rej) => {
        resolve = res
        reject = rej
    })
    return {promise, resolve, reject}
}

type CapturedUpload = { httpRequest: (options: any) => unknown; accept: string; uid: number; remove: () => void }

/**
 * el-upload 的 http-request 只能通过 props 拿到；用桩组件把它抓出来，
 * 再按 Element Plus 的真实调用方式驱动（见 upload-content 的 doUpload）。
 * 通用凭证上传接受视频、凭证位上传只接受图片，据此区分两者。
 * 桩按真实 el-upload 的行为维护各自的 file-list（含删除）：添加入口在真实 DOM 中始终存在，
 * 由凭证位容器上的 `.evidence-slot__upload--filled` 决定是否隐藏。
 */
function mountDialog() {
    const captured: { uploads: CapturedUpload[] } = {uploads: []}
    let uploadSeq = 0
    const wrapper = mount(AfterSaleApplyDialog, {
        global: {
            plugins: [
                createI18n({legacy: false, locale: 'zh-CN', fallbackLocale: 'en-US', messages: {'zh-CN': zhCN, 'en-US': enUS}}),
            ],
            stubs: {
                'el-dialog': {template: '<div><slot /><slot name="footer" /></div>'},
                'el-form': {template: '<form><slot /></form>'},
                'el-form-item': {template: '<div><slot /></div>'},
                'el-input': true,
                'el-select': {
                    props: ['modelValue'],
                    emits: ['update:modelValue'],
                    template: '<input class="reason-select" @input="emitReason" />',
                    methods: {
                        emitReason(this: { $emit: (event: string, value: number) => void }) {
                            this.$emit('update:modelValue', selectedReason)
                        },
                    },
                },
                'el-option': true,
                'el-button': {props: ['disabled'], template: '<button :disabled="disabled"><slot /></button>'},
                'el-image': true,
                'el-icon': true,
                'el-upload': {
                    props: ['httpRequest', 'accept', 'limit', 'fileList', 'onRemove'],
                    data() {
                        return {uid: (uploadSeq += 1)}
                    },
                    template: `
                      <div class="upload-stub" :data-uid="uid">
                        <div class="el-upload--picture-card" :data-uid="uid"></div>
                      </div>`,
                    created(this: any) {
                        const self = this
                        const uid = this.uid
                        captured.uploads.push({
                            accept: String(this.accept || ''),
                            uid,
                            // 复刻 upload-content 的 doUpload + useHandlers：成功后写入 file.response，
                            // 失败时把该文件移出 file-list（Element Plus 的 handleError 会 removeFile）。
                            httpRequest: (options: any) => {
                                const request = (self.httpRequest as (o: any) => unknown)(options)
                                if (request instanceof Promise) {
                                    request.then(
                                        (voucher: unknown) => {
                                            self.$emit('update:fileList', [{
                                                name: options.file.name,
                                                status: 'success',
                                                response: voucher
                                            }])
                                        },
                                        () => {
                                            self.$emit('update:fileList', [])
                                        },
                                    )
                                }
                                return request
                            },
                            /** 复刻 el-upload 删除：触发 on-remove 并清空 file-list */
                            remove: () => {
                                self.onRemove?.({name: 'removed.jpg'})
                                self.$emit('update:fileList', [])
                            },
                        })
                    },
                },
            },
        },
    })
    return {wrapper, captured}
}

/** 通用凭证上传（接受视频）；凭证位上传只接受图片 */
function generalUpload(captured: { uploads: CapturedUpload[] }) {
    return captured.uploads.find((upload) => upload.accept.includes('video'))!.httpRequest
}

/** 必传凭证位上传 */
function slotUpload(captured: { uploads: CapturedUpload[] }) {
    return captured.uploads.find((upload) => !upload.accept.includes('video'))!.httpRequest
}

/** 凭证位已上传图片时隐藏添加入口，判断依据就是这个类 */
const FILLED_CLASS = 'evidence-slot__upload--filled'

function submitButton(wrapper: ReturnType<typeof mountDialog>['wrapper']) {
    return wrapper.findAll('button').find((button) => button.text().includes(SUBMIT_TEXT))!
}

/** 复刻 upload-content 的 doUpload：返回值是 Promise 时交给 onSuccess 处理。 */
function startElementUpload(httpRequest: (options: any) => unknown, file: File) {
    const responses: unknown[] = []
    const options = {file, onSuccess: (res: unknown) => responses.push(res), onError: (err: unknown) => responses.push(err)}
    const request = httpRequest(options)
    const settled = request instanceof Promise
        ? request.then(
            (res) => options.onSuccess(res),
            (err) => options.onError(err),
        )
        : Promise.resolve()
    return {responses, settle: () => settled.then(() => flushPromises())}
}

async function openDialog(order: unknown = ORDER, examples: unknown[] = []) {
    api.fetchOrderById.mockResolvedValue(order)
    api.fetchAfterSaleReasons.mockResolvedValue([{key: '1', value: '质量问题'}])
    api.fetchAfterSaleEvidenceExamples.mockResolvedValue(examples)
    api.fetchActiveAfterSale.mockResolvedValue(null)
    const mounted = mountDialog()
    await (mounted.wrapper.vm as unknown as { open: (o: unknown) => Promise<void> }).open(order)
    await flushPromises()
    expect(mounted.captured.uploads.length).toBeGreaterThan(0)
    return mounted
}

describe('AfterSaleApplyDialog evidence upload', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        selectedReason = 1
    })

    it('hands the uploaded voucher to el-upload so file.response is not overwritten', async () => {
        api.uploadAfterSaleEvidence.mockResolvedValue(VOUCHER)
        const {captured} = await openDialog()

        const file = new File(['x'], 'demo.jpg', {type: 'image/jpeg'})
        const {responses, settle} = startElementUpload(generalUpload(captured), file)
        await settle()

        expect(api.uploadAfterSaleEvidence).toHaveBeenCalledTimes(1)
        // 单次回调，且拿到的是真凭证（此前 async 实现会被 Promise 解析出的 undefined 覆盖）
        expect(responses).toEqual([expect.objectContaining({url: VOUCHER.url, mediaType: 'IMAGE', sortOrder: 0})])
    })

    it('blocks submit while an upload is in flight', async () => {
        const pending = deferred<typeof VOUCHER>()
        api.uploadAfterSaleEvidence.mockReturnValue(pending.promise)
        const {wrapper, captured} = await openDialog()
        await wrapper.find('.reason-select').trigger('input')

        const file = new File(['x'], 'demo.jpg', {type: 'image/jpeg'})
        const {settle} = startElementUpload(generalUpload(captured), file)
        await flushPromises()

        expect(submitButton(wrapper).attributes('disabled')).toBeDefined()

        pending.resolve(VOUCHER)
        await settle()

        expect(submitButton(wrapper).attributes('disabled')).toBeUndefined()
    })

    it('submits the voucher that was uploaded', async () => {
        api.uploadAfterSaleEvidence.mockResolvedValue(VOUCHER)
        api.createAfterSale.mockResolvedValue({})
        const {wrapper, captured} = await openDialog()
        await wrapper.find('.reason-select').trigger('input')

        const file = new File(['x'], 'demo.jpg', {type: 'image/jpeg'})
        const {settle} = startElementUpload(generalUpload(captured), file)
        await settle()

        await submitButton(wrapper).trigger('click')
        await flushPromises()

        expect(api.createAfterSale).toHaveBeenCalledTimes(1)
        expect(api.createAfterSale.mock.calls[0][0]).toMatchObject({
            orderId: ORDER.orderId,
            orderItemId: 273,
            reason: 1,
            vouchers: [expect.objectContaining({url: VOUCHER.url})],
        })
    })

    it('does not submit when an upload failed', async () => {
        api.uploadAfterSaleEvidence.mockRejectedValue(new Error('upload failed'))
        const {wrapper, captured} = await openDialog()
        await wrapper.find('.reason-select').trigger('input')

        const file = new File(['x'], 'demo.jpg', {type: 'image/jpeg'})
        const {settle} = startElementUpload(generalUpload(captured), file)
        await settle()

        await submitButton(wrapper).trigger('click')
        await flushPromises()

        expect(api.createAfterSale).not.toHaveBeenCalled()
    })

    it('shows only the evidence slots of the selected reason, using the video first frame as the preview', async () => {
        // 2 = 商品破损，只展示 Task Number 凭证位
        selectedReason = 2
        const {wrapper} = await openDialog(ORDER, [
            {key: 'https://oss.example.com/example/Model%20number.png', value: 'Model number.png'},
            {key: 'https://oss.example.com/example/Task%20Number.mp4', value: 'Task Number.mp4'},
        ])
        await wrapper.find('.reason-select').trigger('input')
        await flushPromises()

        const slots = wrapper.findAll('.evidence-slot')
        expect(slots).toHaveLength(1)
        // 名称展示去掉媒体扩展名
        expect(wrapper.findAll('.evidence-slot__name').map((n) => n.text())).toEqual(['Task Number'])
        // 视频加 #t=0.1 让浏览器 seek 出第一帧
        expect(wrapper.find('.evidence-slot__media').attributes('src')).toBe('https://oss.example.com/example/Task%20Number.mp4#t=0.1')
    })

    it('blocks submit when the reason requires more evidence than uploaded', async () => {
        // 2 = 商品破损，要求上传 Task Number 凭证位
        selectedReason = 2
        api.uploadAfterSaleEvidence.mockResolvedValue(VOUCHER)
        const {wrapper, captured} = await openDialog()
        await wrapper.find('.reason-select').trigger('input')
        await flushPromises()

        // 只传了通用凭证，必传凭证位仍为空
        const file = new File(['x'], 'demo.jpg', {type: 'image/jpeg'})
        const {settle} = startElementUpload(generalUpload(captured), file)
        await settle()

        await submitButton(wrapper).trigger('click')
        await flushPromises()

        expect(api.createAfterSale).not.toHaveBeenCalled()
    })

    it('submits once every required evidence slot has been uploaded', async () => {
        selectedReason = 2
        api.uploadAfterSaleEvidence.mockResolvedValue(VOUCHER)
        api.createAfterSale.mockResolvedValue({})
        const {wrapper, captured} = await openDialog()
        await wrapper.find('.reason-select').trigger('input')
        await flushPromises()

        const file = new File(['x'], 'task-number.jpg', {type: 'image/jpeg'})
        const {settle} = startElementUpload(slotUpload(captured), file)
        await settle()

        await submitButton(wrapper).trigger('click')
        await flushPromises()

        expect(api.createAfterSale).toHaveBeenCalledTimes(1)
        expect(api.createAfterSale.mock.calls[0][0]).toMatchObject({
            reason: 2,
            vouchers: [expect.objectContaining({url: VOUCHER.url, slotKey: 'TASK_NUMBER'})],
        })
    })

    it('hides the slot add button after its image is uploaded and restores it after removal', async () => {
        // 2 = 商品破损，凭证位 Task Number 只允许 1 张图片
        selectedReason = 2
        api.uploadAfterSaleEvidence.mockResolvedValue(VOUCHER)
        const {wrapper, captured} = await openDialog()
        await wrapper.find('.reason-select').trigger('input')
        await flushPromises()

        /** 凭证位容器是否处于「已上传」态（添加入口被隐藏） */
        const slotFilled = () => wrapper.find('.evidence-slot__upload').classes(FILLED_CLASS)
        expect(slotFilled()).toBe(false)

        const slotUploader = captured.uploads.find((upload) => !upload.accept.includes('video'))!
        const file = new File(['x'], 'task-number.jpg', {type: 'image/jpeg'})
        const {settle} = startElementUpload(slotUploader.httpRequest, file)
        await settle()

        // 已上传 1 张：该凭证位的添加入口隐藏
        expect(slotFilled()).toBe(true)

        // 删除该图片：添加入口恢复
        slotUploader.remove()
        await flushPromises()

        expect(slotFilled()).toBe(false)
    })
})
