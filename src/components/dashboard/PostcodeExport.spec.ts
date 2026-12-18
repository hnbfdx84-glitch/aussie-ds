import { flushPromises, mount } from '@vue/test-utils'
import ElementPlus, { ElMessage } from 'element-plus'
import { createI18n } from 'vue-i18n'
import { describe, expect, it, vi } from 'vitest'
import zhCN from '@/i18n/locales/zh-CN'
import enUS from '@/i18n/locales/en-US'
import PostcodeExport from './PostcodeExport.vue'
import { downloadPostcodeZoneFile } from '@/api/downloadTemplate'

vi.mock('@/api/downloadTemplate', () => ({
  downloadPostcodeZoneFile: vi.fn(async () => undefined),
}))

function mountCard(locale: 'en-US' | 'zh-CN') {
  return mount(PostcodeExport, {
    global: {
      plugins: [
        ElementPlus,
        createI18n({
          legacy: false,
          locale,
          fallbackLocale: 'en-US',
          messages: { 'zh-CN': zhCN, 'en-US': enUS },
        }),
      ],
    },
  })
}

describe('PostcodeExport card', () => {
  it('matches the mapping card and downloads the backend file', async () => {
    vi.spyOn(ElMessage, 'success').mockReturnValue({} as never)
    vi.spyOn(ElMessage, 'error').mockReturnValue({} as never)
    const download = vi.mocked(downloadPostcodeZoneFile)
    download.mockClear()

    const wrapper = mountCard('en-US')
    expect(wrapper.text()).toContain('Postcodes and shipping zone mapping list')
    expect(wrapper.find('.postcode-export__fields').exists()).toBe(false)
    const button = wrapper.findAll('button').find((item) => item.text().trim() === 'Export')
    expect(button).toBeTruthy()

    await button!.trigger('click')
    await flushPromises()
    expect(download).toHaveBeenCalledTimes(1)
  })

  it('uses the Chinese labels', () => {
    const wrapper = mountCard('zh-CN')
    expect(wrapper.text()).toContain('邮编与运费分区对照列表')
    expect(wrapper.findAll('button').some((item) => item.text().includes('导出'))).toBe(true)
  })
})
