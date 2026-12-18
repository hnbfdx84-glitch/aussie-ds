import {flushPromises, mount} from '@vue/test-utils'
import {computed, type ComputedRef, defineComponent, h, inject, provide} from 'vue'
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import type {AdminMarketingCategoryRecord} from '@/admin-console/api/marketingCategory'
import MarketingCategoryPage from './MarketingCategoryPage.vue'

const api = vi.hoisted(() => ({
  createMarketingCategory: vi.fn(),
  deleteMarketingCategory: vi.fn(),
  getMarketingCategory: vi.fn(),
  listMarketingCategories: vi.fn(),
  updateMarketingCategory: vi.fn(),
}))

vi.mock('@/admin-console/api/marketingCategory', () => api)

const tableRowKey = Symbol('table-row')

const AdminContainer = defineComponent({
  setup(_props, {slots}) {
    return () => h('div', slots.default?.())
  },
})

const ElTable = defineComponent({
  props: {
    data: {
      type: Array as () => AdminMarketingCategoryRecord[],
      default: () => [],
    },
  },
  setup(props, {slots}) {
    provide(tableRowKey, computed(() => props.data[0]))
    return () => h('div', {class: 'el-table'}, slots.default?.())
  },
})

const ElTableColumn = defineComponent({
  setup(_props, {slots}) {
    const row = inject<ComputedRef<AdminMarketingCategoryRecord | undefined>>(tableRowKey)
    return () => row?.value
      ? h('div', {class: 'el-table-column'}, slots.default?.({row: row.value}))
      : null
  },
})

const ElDialog = defineComponent({
  props: {
    modelValue: Boolean,
    title: String,
  },
  setup(props, {slots}) {
    return () => props.modelValue
      ? h('div', {class: 'el-dialog', 'data-title': props.title}, [
          slots.default?.(),
          slots.footer?.(),
        ])
      : null
  },
})

const ElUpload = defineComponent({
  props: {
    action: String,
  },
  setup(props, {slots}) {
    return () => h('div', {
      class: 'el-upload',
      'data-action': props.action,
    }, slots.default?.())
  },
})

const ElInput = defineComponent({
  props: {
    modelValue: String,
    placeholder: String,
  },
  setup(props) {
    return () => h('input', {
      class: 'el-input',
      value: props.modelValue,
      placeholder: props.placeholder,
    })
  },
})

function record(): AdminMarketingCategoryRecord {
  return {
    id: 9,
    cateName: '首页新品',
    cateCode: 'new-arrivals',
    sortIndex: 1,
    icon: 'https://cdn.example/icon.png',
    badge: 'Star',
    badgeType: 'primary',
    locationType: 1,
    enableFlag: 1,
    translations: {
      'zh-CN': '首页新品',
      'en-US': 'New Arrivals',
    },
  }
}

function mountPage() {
  return mount(MarketingCategoryPage, {
    global: {
      stubs: {
        AdminPageShell: AdminContainer,
        AdminFilterCard: AdminContainer,
        AdminTableCard: AdminContainer,
        AdminTableActions: AdminContainer,
        AdminActionButton: {
          inheritAttrs: false,
          template: '<button class="admin-action-btn" v-bind="$attrs"><slot /></button>',
        },
        AdminStatusTag: true,
        ElForm: AdminContainer,
        ElFormItem: AdminContainer,
        ElButton: {
          inheritAttrs: false,
          template: '<button v-bind="$attrs"><slot /></button>',
        },
        ElInput,
        ElSelect: true,
        ElOption: true,
        ElSwitch: true,
        ElInputNumber: true,
        ElTooltip: AdminContainer,
        ElIcon: AdminContainer,
        ElImage: true,
        ElDialog,
        ElUpload,
        ElTable,
        ElTableColumn,
      },
    },
  })
}

describe('MarketingCategoryPage icon upload', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.listMarketingCategories.mockResolvedValue({
      list: [record()],
      total: 1,
      pageNum: 1,
      pageSize: 10,
    })
    api.getMarketingCategory.mockResolvedValue(record())
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('shows local icon upload in the edit marketing category dialog', async () => {
    const wrapper = mountPage()
    await flushPromises()

    const editButton = wrapper.findAll('.admin-action-btn').find((button) => button.text() === '编辑')
    expect(editButton).toBeTruthy()
    await editButton!.trigger('click')
    await flushPromises()

    expect(api.getMarketingCategory).toHaveBeenCalledWith(9)
    expect(wrapper.find('.el-dialog').attributes('data-title')).toBe('编辑营销分类')

    const uploader = wrapper.find('.el-upload')
    expect(uploader.exists()).toBe(true)
    expect(uploader.attributes('data-action')).toBe('/ds/mallapi/common/uploadFile/upload')
    expect(wrapper.find('img[alt="图标预览"]').attributes('src')).toBe('https://cdn.example/icon.png')
    expect(wrapper.find('input[placeholder="也可直接填写图标 URL"]').exists()).toBe(true)
  })
})
