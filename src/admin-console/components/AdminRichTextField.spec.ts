import {flushPromises, mount} from '@vue/test-utils'
import {beforeAll, describe, expect, it} from 'vitest'
import AdminRichTextField from './AdminRichTextField.vue'

beforeAll(() => {
  document.elementFromPoint = () => document.body
  if (!Range.prototype.getBoundingClientRect) {
    Range.prototype.getBoundingClientRect = () => ({
      x: 0, y: 0, width: 0, height: 0, top: 0, right: 0, bottom: 0, left: 0, toJSON() { return {} },
    })
  }
  Range.prototype.getClientRects = () => ({
    length: 0,
    item: () => null,
    [Symbol.iterator]: function* () {},
  }) as unknown as DOMRectList
})

async function mountField(modelValue = '') {
  const wrapper = mount(AdminRichTextField, {
    props: {modelValue, placeholder: '请输入产品描述'},
    attachTo: document.body,
  })
  await flushPromises()
  return wrapper
}

describe('AdminRichTextField', () => {
  it('renders stored html as rich text and keeps formatting controls', async () => {
    const wrapper = await mountField('<p>Hello <strong>brand</strong></p>')

    expect(wrapper.get('.ProseMirror').text()).toContain('Hello')
    expect(wrapper.get('.ProseMirror').text()).toContain('brand')
    expect(wrapper.get('.ProseMirror strong').text()).toBe('brand')
    expect(wrapper.find('button[title="加粗"]').exists()).toBe(true)
    expect(wrapper.find('button[title="选择本地图片"]').exists()).toBe(true)
    expect(wrapper.get('.rich-preview').text()).toContain('Hello')
    expect(wrapper.get('.rich-preview').text()).toContain('brand')
    expect(wrapper.get('.rich-preview strong').text()).toBe('brand')
    expect(wrapper.text()).toContain('产品描述预览')
    wrapper.unmount()
  })

  it('edits html source and updates the preview', async () => {
    const wrapper = await mountField('<p>Hello <strong>brand</strong></p>')

    await wrapper.get('button[title="HTML代码"]').trigger('click')
    const textarea = wrapper.get('textarea')
    expect((textarea.element as HTMLTextAreaElement).value).toContain('<strong>brand</strong>')
    expect((textarea.element as HTMLTextAreaElement).wrap).toBe('soft')
    expect(wrapper.get('button[title="自动换行"]').classes()).toContain('active')

    await wrapper.get('button[title="自动换行"]').trigger('click')
    expect((textarea.element as HTMLTextAreaElement).wrap).toBe('off')

    await textarea.setValue('<p>代码<em>预览</em></p>')
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual(['<p>代码<em>预览</em></p>'])
    expect(wrapper.get('.rich-preview').text()).toContain('代码')
    expect(wrapper.get('.rich-preview').text()).toContain('预览')

    await wrapper.get('button[title="HTML代码"]').trigger('click')
    expect(wrapper.get('.ProseMirror').text()).toContain('代码')
    wrapper.unmount()
  })

  it('replaces the editor when stored html changes', async () => {
    const wrapper = await mountField('<p>卖点</p>')
    await wrapper.setProps({modelValue: '<p>新的产品描述</p>'})
    await flushPromises()

    expect(wrapper.get('.ProseMirror').text()).toContain('新的产品描述')
    expect(wrapper.get('.rich-preview').text()).toContain('新的产品描述')
    wrapper.unmount()
  })

  it('strips unsafe markup from the preview', async () => {
    const wrapper = await mountField('<img src="x" onerror="alert(1)"><p>safe</p>')
    const html = wrapper.get('.rich-preview').html()

    expect(html).not.toContain('onerror')
    expect(html).toContain('safe')
    wrapper.unmount()
  })

  it('converts html styles and rich text styles in both directions', async () => {
    const wrapper = await mountField('<p>原文</p>')

    await wrapper.get('button[title="HTML代码"]').trigger('click')
    await wrapper.get('textarea').setValue('<p style="text-align: center"><span style="color: red">居中红字</span></p>')
    await wrapper.get('button[title="HTML代码"]').trigger('click')

    const visual = wrapper.get('.ProseMirror').html()
    expect(visual).toMatch(/text-align:\s*center/i)
    expect(visual).toMatch(/color:\s*red/i)
    expect(wrapper.get('.ProseMirror').text()).toContain('居中红字')

    await wrapper.get('button[title="HTML代码"]').trigger('click')
    const source = (wrapper.get('textarea').element as HTMLTextAreaElement).value
    expect(source).toMatch(/text-align:\s*center/i)
    expect(source).toMatch(/color:\s*red/i)
    expect(source).toContain('居中红字')
    wrapper.unmount()
  })

  it('provides font size, colors, save, copy, cut, superscript and subscript', async () => {
    const wrapper = await mountField('<p><span style="font-size: 18px; font-family: Georgia; color: red; background-color: yellow">样式</span><sup>上</sup><sub>下</sub></p>')
    const visual = wrapper.get('.ProseMirror').html()

    expect(wrapper.find('select.tb-select--family').exists()).toBe(true)
    expect(wrapper.find('select.tb-select').exists()).toBe(true)
    expect(wrapper.findAll('input[type="color"]')).toHaveLength(2)
    expect(wrapper.find('button[title="保存"]').exists()).toBe(true)
    expect(wrapper.find('button[title="复制"]').exists()).toBe(true)
    expect(wrapper.find('button[title="剪切"]').exists()).toBe(true)
    expect(wrapper.find('button[title="上标"]').exists()).toBe(true)
    expect(wrapper.find('button[title="下标"]').exists()).toBe(true)
    expect(visual).toMatch(/font-size:\s*18px/i)
    expect(visual).toMatch(/font-family:\s*"?Georgia"?/i)
    expect(visual).toMatch(/color:\s*red/i)
    expect(visual).toMatch(/background-color:/i)
    expect(visual).toContain('<sup')
    expect(visual).toContain('<sub')

    await wrapper.get('button[title="保存"]').trigger('click')
    expect(String(wrapper.emitted('update:modelValue')?.at(-1)?.[0])).toMatch(/font-size:\s*18px/i)
    wrapper.unmount()
  })
})
