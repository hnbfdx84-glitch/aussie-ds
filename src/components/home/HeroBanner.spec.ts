import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import { describe, expect, it, vi } from 'vitest'
import HeroBanner from './HeroBanner.vue'
import zhCN from '@/i18n/locales/zh-CN'
import enUS from '@/i18n/locales/en-US'

vi.mock('vue-router', () => ({
  useRouter: () => ({
    push: vi.fn(),
    resolve: () => ({ fullPath: '/', name: 'Home', href: '/' }),
  }),
}))

function mountBanner() {
  const pinia = createPinia()
  setActivePinia(pinia)
  return mount(HeroBanner, {
    global: {
      plugins: [
        pinia,
        createI18n({
          legacy: false,
          locale: 'zh-CN',
          fallbackLocale: 'en-US',
          messages: { 'zh-CN': zhCN, 'en-US': enUS },
        }),
      ],
      stubs: {
        'el-icon': true,
        'el-button': { template: '<button><slot /></button>' },
      },
    },
  })
}

describe('HeroBanner', () => {
  it('keeps the original copy, CTAs and benefit cards', () => {
    const wrapper = mountBanner()

    expect(wrapper.text()).toContain('立即开启您的')
    expect(wrapper.text()).toContain('成为分销商')
    expect(wrapper.text()).toContain('登录查看价格')
    expect(wrapper.findAll('.hero__card')).toHaveLength(4)
  })

  it('keeps copy and CTAs on the first slide only, with three image-only slides', async () => {
    const wrapper = mountBanner()
    const heroSlide = wrapper.find('.hero__slide--hero')
    const photos = wrapper.findAll('.hero__slide--photo')
    const dots = wrapper.findAll('.hero__dots button')

    expect(photos).toHaveLength(3)
    expect(dots).toHaveLength(4)
    expect(heroSlide.classes()).toContain('is-active')
    expect(heroSlide.attributes('aria-hidden')).toBeUndefined()

    await dots[2].trigger('click')

    expect(wrapper.find('.hero__slide--hero').classes()).not.toContain('is-active')
    expect(wrapper.find('.hero__slide--hero').attributes('aria-hidden')).toBe('true')
    expect(wrapper.findAll('.hero__slide--photo')[1].classes()).toContain('is-active')
    expect(wrapper.findAll('.hero__slide--photo')[1].find('img').exists()).toBe(true)
  })
})
