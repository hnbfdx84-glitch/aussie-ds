import {mount} from '@vue/test-utils'
import {createI18n} from 'vue-i18n'
import {describe, expect, it} from 'vitest'
import zhCN from '@/i18n/locales/zh-CN'
import enUS from '@/i18n/locales/en-US'
import FileViewer from './FileViewer.vue'

const IMAGES = [
    {fileUrl: 'https://oss.example.com/example/1.png', fileName: '1.png', fileType: 'image' as const},
    {fileUrl: 'https://oss.example.com/example/2.png', fileName: '2.png', fileType: 'image' as const},
    {fileUrl: 'https://oss.example.com/example/3.png', fileName: '3.png', fileType: 'image' as const},
]

function mountViewer(initialIndex = 0) {
    return mount(FileViewer, {
        props: {modelValue: true, fileArray: IMAGES, initialIndex},
        global: {
            plugins: [
                createI18n({legacy: false, locale: 'zh-CN', fallbackLocale: 'en-US', messages: {'zh-CN': zhCN, 'en-US': enUS}}),
            ],
            stubs: {
                'el-dialog': {template: '<div><slot /><slot name="footer" /></div>'},
                'el-image': true,
                'el-icon': true,
                'el-button': {props: ['disabled'], template: '<button :disabled="disabled"><slot /></button>'},
            },
        },
    })
}

function toolbarButton(wrapper: ReturnType<typeof mountViewer>, title: string) {
    return wrapper.findAll('button').find((button) => button.attributes('title') === title)!
}

describe('FileViewer image zoom and navigation', () => {
    it('switches between files with the arrows and shows the counter', async () => {
        const wrapper = mountViewer(0)

        expect(wrapper.find('.file-counter').text()).toBe('1 / 3')
        expect(wrapper.find('.nav-arrow-left').attributes('disabled')).toBeDefined()

        await wrapper.find('.nav-arrow-right').trigger('click')
        expect(wrapper.find('.file-counter').text()).toBe('2 / 3')

        await wrapper.find('.nav-arrow-right').trigger('click')
        expect(wrapper.find('.file-counter').text()).toBe('3 / 3')
        expect(wrapper.find('.nav-arrow-right').attributes('disabled')).toBeDefined()

        await wrapper.find('.nav-arrow-left').trigger('click')
        expect(wrapper.find('.file-counter').text()).toBe('2 / 3')
    })

    it('zooms the image in and out and resets to the original size', async () => {
        const wrapper = mountViewer(0)

        expect(wrapper.find('.image-toolbar__scale').text()).toBe('100%')
        // scale=1 时用百分比宽高自适应，放大后按比例撑开视口
        expect(wrapper.find('.preview-image').attributes('style')).toContain('width: 100%')

        await toolbarButton(wrapper, zhCN.fileViewer.zoomIn).trigger('click')
        expect(wrapper.find('.image-toolbar__scale').text()).toBe('125%')
        expect(wrapper.find('.preview-image').attributes('style')).toContain('width: 125%')

        await toolbarButton(wrapper, zhCN.fileViewer.zoomOut).trigger('click')
        await toolbarButton(wrapper, zhCN.fileViewer.zoomOut).trigger('click')
        expect(wrapper.find('.image-toolbar__scale').text()).toBe('75%')

        await toolbarButton(wrapper, zhCN.fileViewer.resetZoom).trigger('click')
        expect(wrapper.find('.image-toolbar__scale').text()).toBe('100%')
    })

    it('resets the zoom when switching to another file', async () => {
        const wrapper = mountViewer(0)

        await toolbarButton(wrapper, zhCN.fileViewer.zoomIn).trigger('click')
        await toolbarButton(wrapper, zhCN.fileViewer.zoomIn).trigger('click')
        expect(wrapper.find('.image-toolbar__scale').text()).toBe('150%')

        await wrapper.find('.nav-arrow-right').trigger('click')
        expect(wrapper.find('.image-toolbar__scale').text()).toBe('100%')
    })

    it('opens on the requested index and hides navigation for a single file', () => {
        const wrapper = mountViewer(2)
        expect(wrapper.find('.file-counter').text()).toBe('3 / 3')

        const single = mount(FileViewer, {
            props: {modelValue: true, fileArray: [IMAGES[0]]},
            global: {
                plugins: [
                    createI18n({
                        legacy: false,
                        locale: 'zh-CN',
                        fallbackLocale: 'en-US',
                        messages: {'zh-CN': zhCN, 'en-US': enUS}
                    }),
                ],
                stubs: {
                    'el-dialog': {template: '<div><slot /><slot name="footer" /></div>'},
                    'el-image': true,
                    'el-icon': true,
                    'el-button': {props: ['disabled'], template: '<button :disabled="disabled"><slot /></button>'},
                },
            },
        })
        expect(single.find('.file-counter').exists()).toBe(false)
        expect(single.find('.nav-arrow-right').exists()).toBe(false)
    })
})
