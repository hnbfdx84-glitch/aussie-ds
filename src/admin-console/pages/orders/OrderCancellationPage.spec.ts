import { flushPromises, mount } from '@vue/test-utils'
import { computed, type ComputedRef, defineComponent, h, inject, provide } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import OrderCancellationPage from './OrderCancellationPage.vue'

const api = vi.hoisted(() => ({
  fetchAdminOrderCancellationList: vi.fn(),
  fetchAdminOrderCancellationDetail: vi.fn(),
  fetchAdminOrderById: vi.fn(),
  auditAdminOrderCancellation: vi.fn(),
  previewAdminCancelSupplement: vi.fn(),
  supplementAdminCancelRequest: vi.fn(),
}))

vi.mock('@/api/orders', () => api)
vi.mock('vue-router', () => ({
  useRoute: () => ({ query: { tab: '1' } }),
}))

const tableRowsKey = Symbol('table-rows')

const PassThrough = defineComponent({
  setup(_props, { slots }) {
    return () => h('div', [slots.toolbar?.(), slots.default?.(), slots.footer?.()])
  },
})

const ElTable = defineComponent({
  inheritAttrs: false,
  props: {
    data: { type: Array, default: () => [] },
  },
  setup(props, { slots, attrs }) {
    provide(tableRowsKey, computed(() => props.data))
    return () => h('div', { class: ['el-table', attrs.class] }, slots.default?.())
  },
})

const ElTableColumn = defineComponent({
  props: { label: String },
  setup(props, { slots }) {
    const rows = inject<ComputedRef<Array<Record<string, unknown>>>>(tableRowsKey)
    return () =>
      h(
        'section',
        { class: 'el-table-column', 'data-label': props.label || '' },
        (rows?.value || []).map((row, index) =>
          h('div', { class: 'cell', key: `${props.label}-${index}` }, slots.default?.({ row })),
        ),
      )
  },
})

const ElTooltip = defineComponent({
  props: { content: String },
  setup(props, { slots }) {
    return () => h('div', { class: 'el-tooltip', 'data-content': props.content }, slots.default?.())
  },
})

function mountPage() {
  return mount(OrderCancellationPage, {
    global: {
      stubs: {
        AdminPageShell: PassThrough,
        AdminFilterCard: PassThrough,
        AdminTableCard: PassThrough,
        AdminTableActions: PassThrough,
        AdminDistributorSelect: true,
        DateTimeRangePicker: true,
        OrderDetailDialog: true,
        FileViewer: true,
        AdminActionButton: {
          inheritAttrs: false,
          template: '<button class="admin-action-btn"><slot /></button>',
        },
        ElForm: PassThrough,
        ElFormItem: PassThrough,
        ElTabs: PassThrough,
        ElTabPane: true,
        ElButton: {
          inheritAttrs: false,
          template: '<button><slot /></button>',
        },
        ElInput: true,
        ElSelect: true,
        ElOption: true,
        ElDialog: true,
        ElAlert: true,
        ElInputNumber: true,
        ElUpload: true,
        ElTimeline: true,
        ElTimelineItem: true,
        ElTag: true,
        ElIcon: true,
        ElTable,
        ElTableColumn,
        ElTooltip,
      },
    },
  })
}

describe('OrderCancellationPage list', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.fetchAdminOrderCancellationList.mockResolvedValue({
      list: [
        {
          id: 11,
          orderId: 'SO-1001',
          auditStatus: 1,
          salesChannel: 'Shopify',
          cancelReason: '客户改了收货地址，希望整单取消后重下',
          createTime: '2026-09-30 10:00:00',
          items: [
            { lineOrderId: 'L1', sku: 'SKU-A', skuTitle: '台灯', quantity: 2 },
            { lineOrderId: 'L2', sku: 'SKU-B', skuTitle: '灯罩', quantity: 1 },
            { lineOrderId: 'L3', sku: 'SKU-C', skuTitle: '灯泡', quantity: 4 },
          ],
        },
        {
          id: 12,
          orderId: 'SO-1002',
          auditStatus: 3,
          salesChannel: '',
          cancelReason: '',
          rejectReason: '商品已发货，请等待物流更新',
          auditName: 'Ada',
          createTime: '2026-09-29 09:00:00',
          updateTime: '2026-09-29 11:30:00',
          skuText: 'SKU-Z x1',
        },
      ],
      total: 2,
    })
  })

  it('renders status, sku summary and empty placeholders in the record list', async () => {
    const wrapper = mountPage()
    await flushPromises()

    expect(wrapper.find('.cancel-record-table').exists()).toBe(true)
    expect(wrapper.find('.cancel-table-toolbar').exists()).toBe(false)
    expect(wrapper.find('[data-label=""]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('已选')

    const pills = wrapper.findAll('.status-pill')
    expect(pills[0].text()).toContain('待处理')
    expect(pills[0].classes()).toContain('status-pill--1')
    expect(pills[1].text()).toContain('已拒绝')
    expect(pills[1].classes()).toContain('status-pill--3')

    const skuColumn = wrapper.find('[data-label="SKU"]')
    expect(skuColumn.text()).toContain('SKU-A')
    expect(skuColumn.text()).toContain('x2')
    expect(skuColumn.text()).toContain('共 3 项')
    expect(skuColumn.text()).not.toContain('SKU-C')
    expect(skuColumn.find('.el-tooltip').attributes('data-content')).toContain('SKU-A x2 台灯')

    expect(wrapper.find('.reason-cell').text()).toContain('客户改了收货地址')
    expect(wrapper.find('[data-label="销售渠道"] .muted-dash').exists()).toBe(true)
    expect(wrapper.find('[data-label="拒绝原因"] .muted-dash').exists()).toBe(true)
    expect(wrapper.find('[data-label="拒绝原因"] .reason-cell').text()).toContain('商品已发货')
  })
})
