import {flushPromises, mount} from '@vue/test-utils'
import ElementPlus from 'element-plus'
import {afterEach, describe, expect, it, vi} from 'vitest'
import ProductListPage from './ProductListPage.vue'

vi.mock('vue-router', () => ({
  useRouter: () => ({
    resolve: () => ({href: '/product/demo'}),
  }),
}))

vi.mock('@/admin-console/api/product.ts', () => ({
  addAttrAndValue: vi.fn(),
  addProduct: vi.fn(),
  batchUpdateSaleStatus: vi.fn(),
  deleteProduct: vi.fn(),
  getProductByMid: vi.fn(),
  queryAttr: vi.fn(async () => ({data: []})),
  queryLogiList: vi.fn(async () => ({data: []})),
  queryProduct: vi.fn(async () => ({data: {records: [], total: 0}})),
}))

vi.mock('@/admin-console/api/skuCategory.ts', () => ({
  categoryList: vi.fn(async () => ({data: []})),
  exportSkuCsv: vi.fn(),
  importSkuCsv: vi.fn(),
  importSkuImageExcel: vi.fn(),
  updateSkuByBatch: vi.fn(),
}))

vi.mock('@/api/downloadTemplate', () => ({
  downloadTemplate: vi.fn(),
}))

function formLabels() {
  return [...document.body.querySelectorAll('.el-form-item__label')]
    .map((node) => (node.textContent || '').replace(/\s/g, ''))
    .filter(Boolean)
}

async function openAddDialog() {
  const wrapper = mount(ProductListPage, {
    attachTo: document.body,
    global: {
      plugins: [ElementPlus],
      stubs: {
        AdminRichTextField: true,
      },
    },
  })
  await flushPromises()
  const addButton = wrapper.findAll('button').find((button) => button.text().includes('新增商品'))
  expect(addButton).toBeTruthy()
  await addButton!.trigger('click')
  await flushPromises()
  return wrapper
}

describe('新增商品 UPC/EAN', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('显示在 SKU 与价格之间，且为必填', async () => {
    const wrapper = await openAddDialog()
    const labels = formLabels()
    const skuIndex = labels.indexOf('SKU')
    const upcIndex = labels.indexOf('UPC/EAN')
    const priceIndex = labels.indexOf('价格')

    expect(skuIndex).toBeGreaterThanOrEqual(0)
    expect(upcIndex).toBeGreaterThan(skuIndex)
    expect(priceIndex).toBeGreaterThan(upcIndex)

    const upcItem = [...document.body.querySelectorAll('.el-form-item')].find((item) =>
      item.querySelector('.el-form-item__label')?.textContent?.includes('UPC/EAN'),
    )
    expect(upcItem?.classList.contains('is-required')).toBe(true)

    wrapper.unmount()
  })
})

function dispatchDrag(target: Element, type: string, files: File[], types = ['Files']) {
  const event = new Event(type, {bubbles: true, cancelable: true})
  Object.defineProperty(event, 'dataTransfer', {
    value: {
      files,
      types,
      dropEffect: 'none',
    },
  })
  target.dispatchEvent(event)
}

describe('商品图片拖拽上传', () => {
  afterEach(() => {
    document.body.innerHTML = ''
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('拖入本地图片后按顺序加入，并忽略非图片文件', async () => {
    class FakeImage {
      naturalWidth = 1000
      naturalHeight = 1000
      onload: (() => void) | null = null
      onerror: (() => void) | null = null
      set src(_value: string) {
        queueMicrotask(() => this.onload?.())
      }
    }
    vi.stubGlobal('Image', FakeImage)
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:dropped-product')
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})

    const wrapper = await openAddDialog()
    const uploader = document.body.querySelector('.product-image-uploader')
    const list = document.body.querySelector('.product-image-list')
    expect(uploader).toBeTruthy()
    expect(list).toBeTruthy()

    const mask = () => document.body.querySelector('.product-image-drop-mask') as HTMLElement
    expect(mask().style.display).toBe('none')

    dispatchDrag(list!, 'dragenter', [], ['text/plain'])
    expect(mask().style.display).toBe('none')

    const files = [
      new File(['a'], 'first.jpg', {type: 'image/jpeg'}),
      new File(['note'], 'readme.txt', {type: 'text/plain'}),
      new File(['b'], 'second.png', {type: 'image/png'}),
    ]
    dispatchDrag(list!, 'dragenter', files)
    await flushPromises()
    expect(uploader!.classList.contains('is-file-dragover')).toBe(true)
    expect(mask().style.display).not.toBe('none')
    expect(mask().textContent).toContain('松开以上传图片')

    dispatchDrag(list!, 'drop', files)
    await flushPromises()

    const items = [...document.body.querySelectorAll('.product-image-item')]
    expect(items).toHaveLength(2)
    expect(items[0].querySelector('.main-image-badge')?.textContent).toContain('主图')
    expect(items.map((item) => item.querySelector('img')?.getAttribute('src'))).toEqual([
      'blob:dropped-product',
      'blob:dropped-product',
    ])
    expect(items.every((item) => item.textContent?.includes('待上传'))).toBe(true)
    expect(uploader!.classList.contains('is-file-dragover')).toBe(false)
    expect(mask().style.display).toBe('none')

    wrapper.unmount()
  })
})
