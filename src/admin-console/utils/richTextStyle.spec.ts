import {describe, expect, it} from 'vitest'
import {prepareHtmlForEditor} from './richTextStyle'

describe('prepareHtmlForEditor', () => {
  it('turns legacy tags into styled html the editor can keep', () => {
    const html = prepareHtmlForEditor('<center>居中</center><div style="color: red">红字</div><font color="#336699" size="5">标题</font>')

    expect(html).toContain('text-align: center')
    expect(html).toContain('居中')
    expect(html).toContain('color: red')
    expect(html).toContain('红字')
    expect(html).toContain('color: #336699')
    expect(html).toContain('font-size: 24px')
    expect(html).toContain('标题')
    expect(html).not.toContain('<font')
    expect(html).not.toContain('<center')
    expect(html).not.toContain('<div')
  })
})
