import {Extension, Mark, mergeAttributes} from '@tiptap/core'

const BLOCK_TYPES = ['paragraph', 'heading', 'blockquote', 'listItem']

const FONT_SIZE_PX: Record<string, string> = {
  '1': '10px',
  '2': '13px',
  '3': '16px',
  '4': '18px',
  '5': '24px',
  '6': '32px',
  '7': '48px',
}

const TEXT_STYLE_PROPS = new Set(['color', 'font-size', 'font-family', 'background-color', 'background'])

/** 读取除 text-align 以外的行内样式。对齐交给 TextAlign 扩展。 */
export function readExtraStyle(element: HTMLElement, omitTextStyle = false): string | null {
  const parts: string[] = []
  for (let index = 0; index < element.style.length; index += 1) {
    const prop = element.style.item(index)
    if (!prop) continue
    const key = prop.toLowerCase()
    if (key === 'text-align') continue
    if (omitTextStyle && TEXT_STYLE_PROPS.has(key)) continue
    const value = element.style.getPropertyValue(prop).trim()
    if (value) parts.push(`${prop}: ${value}`)
  }
  return parts.length ? parts.join('; ') : null
}

export function fontToStyle(element: HTMLElement): string | null {
  const parts: string[] = []
  const color = element.getAttribute('color')
  const face = element.getAttribute('face')
  const size = element.getAttribute('size')
  if (color) parts.push(`color: ${color}`)
  if (face) parts.push(`font-family: ${face}`)
  if (size && FONT_SIZE_PX[size]) parts.push(`font-size: ${FONT_SIZE_PX[size]}`)
  const extra = readExtraStyle(element)
  if (extra) parts.push(extra)
  return parts.length ? parts.join('; ') : null
}

/** 把常见的旧式标签转换成编辑器能保留样式的 HTML。 */
export function prepareHtmlForEditor(html: string): string {
  const source = html.trim()
  if (!source) return ''
  const doc = new DOMParser().parseFromString(`<div id="rich-style-root">${source}</div>`, 'text/html')
  const root = doc.getElementById('rich-style-root')
  if (!root) return source

  root.querySelectorAll('center').forEach((center) => {
    const paragraph = doc.createElement('p')
    paragraph.style.textAlign = 'center'
    paragraph.innerHTML = center.innerHTML
    center.replaceWith(paragraph)
  })

  root.querySelectorAll('font').forEach((font) => {
    const span = doc.createElement('span')
    const style = fontToStyle(font)
    if (style) span.setAttribute('style', style)
    span.innerHTML = font.innerHTML
    font.replaceWith(span)
  })

  root.querySelectorAll('[align]').forEach((element) => {
    if (!(element instanceof HTMLElement)) return
    const align = element.getAttribute('align')
    if (align && !element.style.textAlign) element.style.textAlign = align
  })

  Array.from(root.querySelectorAll('div')).reverse().forEach((div) => {
    const hasBlock = div.querySelector('div,p,h1,h2,h3,h4,ul,ol,blockquote,table,section')
    if (hasBlock) {
      div.replaceWith(...Array.from(div.childNodes))
      return
    }
    const paragraph = doc.createElement('p')
    const style = div.getAttribute('style')
    if (style) paragraph.setAttribute('style', style)
    paragraph.innerHTML = div.innerHTML
    div.replaceWith(paragraph)
  })

  return root.innerHTML
}

export const BlockStyle = Extension.create({
  name: 'blockStyle',
  addGlobalAttributes() {
    return [
      {
        types: BLOCK_TYPES,
        attributes: {
          extraStyle: {
            default: null,
            parseHTML: (element: HTMLElement) => readExtraStyle(element),
            renderHTML: (attributes: {extraStyle?: string | null}) => {
              if (!attributes.extraStyle) return {}
              return {style: attributes.extraStyle}
            },
          },
        },
      },
    ]
  },
})

export const InlineStyle = Mark.create({
  name: 'inlineStyle',
  excludes: '',
  parseHTML() {
    return [
      {
        tag: 'span[style]',
        getAttrs: (element) => (readExtraStyle(element as HTMLElement, true) ? {} : false),
      },
      {
        tag: 'font',
        getAttrs: (element) => (fontToStyle(element as HTMLElement) ? {} : false),
      },
    ]
  },
  renderHTML({HTMLAttributes}) {
    return ['span', mergeAttributes(HTMLAttributes), 0]
  },
  addAttributes() {
    return {
      style: {
        default: null,
        parseHTML: (element: HTMLElement) => (
          element.tagName === 'FONT' ? fontToStyle(element) : readExtraStyle(element, true)
        ),
        renderHTML: (attributes: {style?: string | null}) => (
          attributes.style ? {style: attributes.style} : {}
        ),
      },
    }
  },
})

type TextStyleAttrs = {
  color?: string | null
  fontSize?: string | null
  fontFamily?: string | null
  backgroundColor?: string | null
}

export function normalizeFontFamily(value: string | null | undefined): string | null {
  if (!value) return null
  const first = value.split(',')[0]?.trim().replace(/^['"]+|['"]+$/g, '')
  return first || null
}

function formatFontFamily(value: string) {
  return /[\s,]/.test(value) ? `"${value}"` : value
}

function readTextStyle(element: HTMLElement): TextStyleAttrs | false {
  const color = element.style.color || null
  const fontSize = element.style.fontSize || null
  const fontFamily = normalizeFontFamily(element.style.fontFamily)
  const backgroundColor = element.style.backgroundColor || null
  if (!color && !fontSize && !fontFamily && !backgroundColor) return false
  return {color, fontSize, fontFamily, backgroundColor}
}

export const TextStyle = Mark.create({
  name: 'textStyle',
  excludes: '',
  parseHTML() {
    return [
      {
        tag: 'span[style]',
        getAttrs: (element) => readTextStyle(element as HTMLElement),
      },
      {
        tag: 'font',
        getAttrs: (element) => readTextStyle(element as HTMLElement),
      },
    ]
  },
  renderHTML({HTMLAttributes}) {
    return ['span', mergeAttributes(HTMLAttributes), 0]
  },
  addAttributes() {
    return {
      color: {
        default: null,
        parseHTML: (element: HTMLElement) => element.style.color || null,
        renderHTML: (attributes: TextStyleAttrs) => (
          attributes.color ? {style: `color: ${attributes.color}`} : {}
        ),
      },
      fontSize: {
        default: null,
        parseHTML: (element: HTMLElement) => element.style.fontSize || null,
        renderHTML: (attributes: TextStyleAttrs) => (
          attributes.fontSize ? {style: `font-size: ${attributes.fontSize}`} : {}
        ),
      },
      fontFamily: {
        default: null,
        parseHTML: (element: HTMLElement) => normalizeFontFamily(element.style.fontFamily),
        renderHTML: (attributes: TextStyleAttrs) => (
          attributes.fontFamily ? {style: `font-family: ${formatFontFamily(attributes.fontFamily)}`} : {}
        ),
      },
      backgroundColor: {
        default: null,
        parseHTML: (element: HTMLElement) => element.style.backgroundColor || null,
        renderHTML: (attributes: TextStyleAttrs) => (
          attributes.backgroundColor ? {style: `background-color: ${attributes.backgroundColor}`} : {}
        ),
      },
    }
  },
})

export const Superscript = Mark.create({
  name: 'superscript',
  excludes: 'subscript',
  parseHTML() {
    return [{tag: 'sup'}]
  },
  renderHTML({HTMLAttributes}) {
    return ['sup', mergeAttributes(HTMLAttributes), 0]
  },
})

export const Subscript = Mark.create({
  name: 'subscript',
  excludes: 'superscript',
  parseHTML() {
    return [{tag: 'sub'}]
  },
  renderHTML({HTMLAttributes}) {
    return ['sub', mergeAttributes(HTMLAttributes), 0]
  },
})
