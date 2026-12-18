import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import FootprintRecommend from './FootprintRecommend.vue'
import { useBrowseHistoryStore } from '@/stores/browseHistory'
import { useUserStore } from '@/stores/user'
import zhCN from '@/i18n/locales/zh-CN'
import enUS from '@/i18n/locales/en-US'

vi.mock('@/api/products', () => ({
  fetchTopRanking: vi.fn().mockResolvedValue([]),
}))

vi.mock('vue-router', () => ({
  useRouter: () => ({
    push: vi.fn(),
    resolve: () => ({ fullPath: '/', name: 'Home', href: '/' }),
  }),
}))

function createI18nPlugin() {
  return createI18n({
    legacy: false,
    locale: 'zh-CN',
    fallbackLocale: 'en-US',
    messages: { 'zh-CN': zhCN, 'en-US': enUS },
  })
}

function mountSection(props: Record<string, unknown> = {}) {
  const pinia = createPinia()
  setActivePinia(pinia)
  return mount(FootprintRecommend, {
    props,
    global: {
      plugins: [createI18nPlugin(), pinia],
      stubs: {
        'el-icon': true,
        'el-button': { template: '<button><slot /></button>' },
        'el-image': { template: '<img />' },
      },
    },
  })
}

describe('FootprintRecommend', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('shows empty state when there is no browsing history or fallback products', async () => {
    const wrapper = mountSection()
    await flushPromises()

    expect(wrapper.text()).toContain('足迹推荐')
    expect(wrapper.text()).toContain('还没有浏览记录')
    expect(wrapper.findAll('.footprint-recommend__card')).toHaveLength(0)
  })

  it('renders recently viewed products in a horizontal track', async () => {
    const wrapper = mountSection()
    const historyStore = useBrowseHistoryStore()
    const userStore = useUserStore()
    userStore.token = 'test-token'

    historyStore.recordVisit({
      id: 'sku-1',
      name: '无线耳机',
      imageUrl: 'https://example.com/a.png',
      sku: 'SKU-1',
      supplyPrice: 12,
    })
    await flushPromises()

    expect(wrapper.text()).toContain('无线耳机')
    expect(wrapper.text()).toContain('看过')
    expect(wrapper.text()).toContain('查看全部足迹')
    expect(wrapper.findAll('.footprint-recommend__card')).toHaveLength(1)
    expect(wrapper.find('.footprint-recommend__track').exists()).toBe(true)
    expect(wrapper.find('.footprint-recommend__panel').exists()).toBe(true)
  })

  it('fills the row with fallback products when history is short', async () => {
    const wrapper = mountSection({
      fallbackProducts: [
        { id: 'sku-1', name: '无线耳机', imageUrl: '' },
        { id: 'sku-2', name: '智能手表', imageUrl: '' },
        { id: 'sku-3', name: '便携音箱', imageUrl: '' },
      ],
    })
    const historyStore = useBrowseHistoryStore()
    historyStore.recordVisit({
      id: 'sku-1',
      name: '无线耳机',
      imageUrl: 'https://example.com/a.png',
      sku: 'SKU-1',
    })
    await flushPromises()

    expect(wrapper.text()).toContain('无线耳机')
    expect(wrapper.text()).toContain('智能手表')
    expect(wrapper.text()).toContain('为你推荐')
    expect(wrapper.findAll('.footprint-recommend__card').length).toBeGreaterThanOrEqual(3)
  })
})
