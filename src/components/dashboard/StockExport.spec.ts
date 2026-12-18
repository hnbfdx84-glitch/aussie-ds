import { createI18n } from 'vue-i18n'
import { describe, expect, it, vi } from 'vitest'
import zhCN from '@/i18n/locales/zh-CN'
import enUS from '@/i18n/locales/en-US'
import StockExport from './StockExport.vue'
import { downloadPostcodeZoneFile } from '@/api/downloadTemplate'

vi.mock('@/api/downloadTemplate', () => ({
  downloadPostcodeZoneFile: vi.fn(async () => undefined),
}))

function mountPanel() {
  return mount(StockExport, {
    global: {
      plugins: [
        ElementPlus,
        createI18n({
          legacy: false,
          locale: 'zh-CN',
          fallbackLocale: 'en-US',
          messages: { 'zh-CN': zhCN, 'en-US': enUS },
        }),
      ],
    },
  })
}

describe('StockExport postcode export', () => {
  it('downloads a csv with zone and postcode columns', async () => {
    let captured: Blob | null = null
    let filename = ''
    vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
      captured = blob as Blob
      return 'blob:postcode'
    })
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      filename = this.download
    })

    const wrapper = mountPanel()
    const labels = wrapper.findAll('button').map((item) => item.text())
    const stockIndex = labels.findIndex((text) => text.includes('库存导出'))
    const postcodeIndex = labels.findIndex((text) => text.includes('邮编导出'))
    expect(stockIndex).toBeGreaterThanOrEqual(0)
    expect(postcodeIndex).toBe(stockIndex + 1)
    const button = wrapper.findAll('button')[postcodeIndex]
    await button!.trigger('click')

    expect(filename).toMatch(/^postcode-export-\d{4}-\d{2}-\d{2}\.csv$/)
    const csv = await captured!.text()
    expect(csv.includes('分区,邮编')).toBe(true)
    expect(csv).toContain('NSW_M,"=""2000"""')
    expect(csv).toContain('NT_M,"=""0800"""')
    expect(csv).not.toContain('0001')
  })
})
