<script setup lang="ts">
import {computed, nextTick, ref, watch} from 'vue'
import {ElMessage, useFormItem} from 'element-plus'
import {EditorContent, useEditor} from '@tiptap/vue-3'
import type {Editor} from '@tiptap/vue-3'
import StarterKit from '@tiptap/starter-kit'
import Underline from '@tiptap/extension-underline'
import Placeholder from '@tiptap/extension-placeholder'
import TextAlign from '@tiptap/extension-text-align'
import Link from '@tiptap/extension-link'
import Image from '@tiptap/extension-image'
import {uploadContentImage} from '@/admin-console/api/common'
import {compressContentImage, validateContentImage} from '@/admin-console/utils/contentImage'
import {BlockStyle, InlineStyle, prepareHtmlForEditor, Subscript, Superscript, TextStyle} from '@/admin-console/utils/richTextStyle'
import {sanitizeHtml} from '@/utils/sanitizeHtml'

const props = withDefaults(defineProps<{
  modelValue?: string | null
  placeholder?: string
  required?: boolean
}>(), {
  modelValue: '',
  placeholder: '请输入内容...',
  required: false,
})

const emit = defineEmits<{
  'update:modelValue': [value: string]
  blur: []
  change: []
}>()

const {formItem} = useFormItem()
const fileInput = ref<HTMLInputElement | null>(null)
const isUploadingImage = ref(false)
const sourceMode = ref(false)
const autoWrap = ref(true)
const htmlSource = ref(props.modelValue || '')
const sourceTextareaRef = ref<HTMLTextAreaElement | null>(null)
const sourceGutterRef = ref<HTMLElement | null>(null)
const previewHtml = computed(() => sanitizeHtml(sourceMode.value ? htmlSource.value : props.modelValue))
const sourceLineNumbers = computed(() => {
  const count = Math.max(htmlSource.value.split('\n').length, 1)
  return Array.from({length: count}, (_, index) => String(index + 1)).join('\n')
})

function toModelHtml(instance: Editor) {
  const html = instance.getHTML()
  const hasImage = /<img\b/i.test(html)
  if (!hasImage && !instance.getText().trim()) return ''
  return html
}

function notify(trigger: 'blur' | 'change') {
  const result = formItem?.validate?.(trigger)
  if (result && typeof (result as Promise<unknown>).catch === 'function') {
    void (result as Promise<unknown>).catch(() => undefined)
  }
}

const editor = useEditor({
  content: prepareHtmlForEditor(props.modelValue || ''),
  onUpdate: ({editor: instance}) => {
    emit('update:modelValue', toModelHtml(instance))
    emit('change')
    notify('change')
  },
  onBlur: () => {
    emit('blur')
    notify('blur')
  },
  editorProps: {
    handlePaste: (_view, event: ClipboardEvent) => {
      const files = Array.from(event.clipboardData?.files || []).filter((file) => file.type.startsWith('image/'))
      if (!files.length) return false
      event.preventDefault()
      void handleImageFiles(files)
      return true
    },
    handleDrop: (view, event: DragEvent) => {
      const files = Array.from(event.dataTransfer?.files || []).filter((file) => file.type.startsWith('image/'))
      if (!files.length) return false
      event.preventDefault()
      const coordinates = view.posAtCoords({left: event.clientX, top: event.clientY})
      void handleImageFiles(files, coordinates ? {from: coordinates.pos, to: coordinates.pos} : undefined)
      return true
    },
  },
  extensions: [
    StarterKit.configure({
      heading: {levels: [1, 2, 3]},
      link: false,
      underline: false,
    }),
    Underline,
    Placeholder.configure({placeholder: props.placeholder}),
    TextAlign.configure({types: ['heading', 'paragraph']}),
    Link.configure({
      openOnClick: false,
      HTMLAttributes: {rel: 'noopener noreferrer', target: '_blank'},
    }),
    Image.configure({inline: false}),
    BlockStyle,
    InlineStyle,
    TextStyle,
    Superscript,
    Subscript,
  ],
})

watch(
    () => props.modelValue,
    (value) => {
      const incoming = value || ''
      if (sourceMode.value) {
        if (incoming !== htmlSource.value) htmlSource.value = incoming
        return
      }
      const instance = editor.value
      if (!instance) return
      if (incoming === toModelHtml(instance)) return
      instance.commands.setContent(prepareHtmlForEditor(incoming), {emitUpdate: false})
    },
)

function publishConverted(value: string) {
  if ((props.modelValue || '') === value) return
  emit('update:modelValue', value)
  emit('change')
  notify('change')
}

function toggleSourceMode() {
  const instance = editor.value
  if (!instance) return
  if (sourceMode.value) {
    instance.commands.setContent(prepareHtmlForEditor(htmlSource.value || ''), {emitUpdate: false})
    const converted = toModelHtml(instance)
    htmlSource.value = converted
    sourceMode.value = false
    publishConverted(converted)
    return
  }
  const converted = toModelHtml(instance)
  htmlSource.value = converted
  sourceMode.value = true
  publishConverted(converted)
}

function publishSource(value: string) {
  htmlSource.value = value
  emit('update:modelValue', value.trim() ? value : '')
  emit('change')
  notify('change')
}

function onSourceInput(event: Event) {
  publishSource((event.target as HTMLTextAreaElement).value)
}

function onSourceBlur() {
  emit('blur')
  notify('blur')
}

function syncSourceGutter() {
  if (sourceTextareaRef.value && sourceGutterRef.value) {
    sourceGutterRef.value.scrollTop = sourceTextareaRef.value.scrollTop
  }
}

function onSourceTab(event: KeyboardEvent) {
  const el = event.target as HTMLTextAreaElement
  const start = el.selectionStart ?? 0
  const end = el.selectionEnd ?? start
  const next = `${htmlSource.value.slice(0, start)}  ${htmlSource.value.slice(end)}`
  publishSource(next)
  nextTick(() => {
    const node = sourceTextareaRef.value
    if (!node) return
    node.selectionStart = node.selectionEnd = start + 2
    syncSourceGutter()
  })
}

function openImagePicker() {
  if (!isUploadingImage.value) fileInput.value?.click()
}

function onImageFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files || [])
  input.value = ''
  if (files.length) void handleImageFiles(files)
}

async function handleImageFiles(files: File[], position?: { from: number; to: number }) {
  if (!editor.value || isUploadingImage.value) return

  const imageFiles = files.filter((file) => file.type.startsWith('image/'))
  if (!imageFiles.length) {
    if (files.length) ElMessage.error('请选择 JPG、JPEG、PNG、WEBP 或 GIF 图片')
    return
  }

  const validImageFiles: File[] = []
  for (const file of imageFiles) {
    try {
      validateContentImage(file)
      validImageFiles.push(file)
    } catch (error) {
      ElMessage.error(`${file.name || '图片'}：${(error as Error).message}`)
    }
  }
  if (!validImageFiles.length) return

  isUploadingImage.value = true
  let insertPosition = position?.from ?? editor.value.state.selection.from
  try {
    for (const file of validImageFiles) {
      try {
        const compressedFile = await compressContentImage(file)
        const url = await uploadContentImage(compressedFile)
        if (!editor.value) break

        editor.value
            .chain()
            .focus()
            .setTextSelection({from: insertPosition, to: insertPosition})
            .setImage({src: url})
            .run()
        insertPosition = editor.value.state.selection.to
      } catch (error) {
        ElMessage.error(`${file.name || '图片'}上传失败：${(error as Error).message || '请稍后重试'}`)
      }
    }
  } finally {
    isUploadingImage.value = false
  }
}

const FONT_SIZES = ['12px', '14px', '16px', '18px', '20px', '24px', '28px', '32px', '36px']
const FONT_FAMILIES = [
  {label: 'Arial', value: 'Arial'},
  {label: 'Times New Roman', value: 'Times New Roman'},
  {label: 'Georgia', value: 'Georgia'},
  {label: 'Verdana', value: 'Verdana'},
  {label: 'Courier New', value: 'Courier New'},
  {label: '微软雅黑', value: 'Microsoft YaHei'},
  {label: '宋体', value: 'SimSun'},
  {label: '黑体', value: 'SimHei'},
  {label: '楷体', value: 'KaiTi'},
]
const currentFontSize = ref('')
const currentFontFamily = ref('')
const currentColor = ref('#222222')
const currentBackground = ref('#ffffff')

function toColorInput(value: string | null | undefined, fallback: string) {
  if (!value) return fallback
  const hex = value.trim()
  if (/^#[0-9a-fA-F]{6}$/.test(hex)) return hex.toLowerCase()
  const rgb = hex.match(/rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i)
  if (!rgb) return fallback
  const part = (channel: string) => Number(channel).toString(16).padStart(2, '0')
  return `#${part(rgb[1] || '0')}${part(rgb[2] || '0')}${part(rgb[3] || '0')}`
}

function syncTextStyle() {
  const attrs = editor.value?.getAttributes('textStyle') ?? {}
  currentFontSize.value = typeof attrs.fontSize === 'string' ? attrs.fontSize : ''
  currentFontFamily.value = typeof attrs.fontFamily === 'string' ? attrs.fontFamily : ''
  currentColor.value = toColorInput(attrs.color, '#222222')
  currentBackground.value = toColorInput(attrs.backgroundColor, '#ffffff')
}

watch(editor, (instance) => {
  if (!instance) return
  instance.on('selectionUpdate', syncTextStyle)
  instance.on('transaction', syncTextStyle)
  syncTextStyle()
})

function patchTextStyle(patch: {
  color?: string | null
  fontSize?: string | null
  fontFamily?: string | null
  backgroundColor?: string | null
}) {
  const instance = editor.value
  if (!instance) return
  const current = instance.getAttributes('textStyle')
  const next = {
    color: patch.color === undefined ? current.color || null : patch.color,
    fontSize: patch.fontSize === undefined ? current.fontSize || null : patch.fontSize,
    fontFamily: patch.fontFamily === undefined ? current.fontFamily || null : patch.fontFamily,
    backgroundColor: patch.backgroundColor === undefined ? current.backgroundColor || null : patch.backgroundColor,
  }
  if (!next.color && !next.fontSize && !next.fontFamily && !next.backgroundColor) {
    instance.chain().focus().unsetMark('textStyle').run()
  } else {
    instance.chain().focus().setMark('textStyle', next).run()
  }
  syncTextStyle()
}

function onFontSize(event: Event) {
  const fontSize = (event.target as HTMLSelectElement).value
  patchTextStyle({fontSize: fontSize || null})
}

function onFontFamily(event: Event) {
  const fontFamily = (event.target as HTMLSelectElement).value
  patchTextStyle({fontFamily: fontFamily || null})
}

function onTextColor(event: Event) {
  patchTextStyle({color: (event.target as HTMLInputElement).value})
}

function onBackgroundColor(event: Event) {
  patchTextStyle({backgroundColor: (event.target as HTMLInputElement).value})
}

function saveContent() {
  if (sourceMode.value) {
    publishSource(htmlSource.value)
  } else if (editor.value) {
    const html = toModelHtml(editor.value)
    emit('update:modelValue', html)
    emit('change')
    notify('change')
  }
  ElMessage.success('产品描述已保存')
}

async function writeClipboard(text: string) {
  if (!text) {
    ElMessage.warning('请先选中内容')
    return false
  }
  if (!navigator.clipboard?.writeText) {
    ElMessage.warning('当前环境无法访问剪贴板')
    return false
  }
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    ElMessage.warning('复制失败，请检查浏览器权限')
    return false
  }
}

async function copySelection() {
  if (sourceMode.value) {
    const el = sourceTextareaRef.value
    if (!el) return
    const selected = htmlSource.value.slice(el.selectionStart ?? 0, el.selectionEnd ?? 0)
    if (await writeClipboard(selected)) ElMessage.success('已复制')
    return
  }
  const instance = editor.value
  if (!instance || instance.state.selection.empty) {
    ElMessage.warning('请先选中内容')
    return
  }
  const {from, to} = instance.state.selection
  const selected = instance.state.doc.textBetween(from, to, '\n')
  if (await writeClipboard(selected)) ElMessage.success('已复制')
}

async function cutSelection() {
  if (sourceMode.value) {
    const el = sourceTextareaRef.value
    if (!el) return
    const start = el.selectionStart ?? 0
    const end = el.selectionEnd ?? 0
    const selected = htmlSource.value.slice(start, end)
    if (!(await writeClipboard(selected))) return
    publishSource(htmlSource.value.slice(0, start) + htmlSource.value.slice(end))
    ElMessage.success('已剪切')
    return
  }
  const instance = editor.value
  if (!instance || instance.state.selection.empty) {
    ElMessage.warning('请先选中内容')
    return
  }
  const {from, to} = instance.state.selection
  const selected = instance.state.doc.textBetween(from, to, '\n')
  if (!(await writeClipboard(selected))) return
  instance.chain().focus().deleteSelection().run()
  ElMessage.success('已剪切')
}

function toggleLink() {
  if (!editor.value) return
  const prev = editor.value.getAttributes('link').href
  const url = window.prompt('输入链接地址', prev || 'https://')
  if (url === null) return
  if (url === '') {
    editor.value.chain().focus().unsetLink().run()
  } else {
    editor.value.chain().focus().setLink({href: url}).run()
  }
}

function addImage() {
  const url = window.prompt('输入图片地址', 'https://')
  if (url) {
    editor.value?.chain().focus().setImage({src: url}).run()
  }
}
</script>

<template>
  <div v-if="editor" class="rich-split">
    <section class="rich-split__pane">
      <header class="rich-split__head">
        <span v-if="required" class="rich-split__required">*</span>
        <span>产品描述</span>
      </header>
      <div class="editor-wrapper">
    <div class="editor-toolbar" :class="{ 'is-source': sourceMode }">
      <button
          type="button"
          class="tb-btn"
          :class="{ disabled: !editor.can().undo() }"
          :disabled="!editor.can().undo()"
          title="撤销"
          @click="editor.chain().focus().undo().run()"
      >
        ↩
      </button>
      <button
          type="button"
          class="tb-btn"
          :class="{ disabled: !editor.can().redo() }"
          :disabled="!editor.can().redo()"
          title="重做"
          @click="editor.chain().focus().redo().run()"
      >
        ↪
      </button>

      <span class="tb-divider"/>

      <button
          type="button"
          class="tb-btn"
          :class="{ active: editor.isActive('bold') }"
          title="加粗"
          @click="editor.chain().focus().toggleBold().run()"
      >
        <strong>B</strong>
      </button>
      <button
          type="button"
          class="tb-btn"
          :class="{ active: editor.isActive('italic') }"
          title="斜体"
          @click="editor.chain().focus().toggleItalic().run()"
      >
        <em>I</em>
      </button>
      <button
          type="button"
          class="tb-btn"
          :class="{ active: editor.isActive('underline') }"
          title="下划线"
          @click="editor.chain().focus().toggleUnderline().run()"
      >
        <u>U</u>
      </button>
      <button
          type="button"
          class="tb-btn"
          :class="{ active: editor.isActive('strike') }"
          title="删除线"
          @click="editor.chain().focus().toggleStrike().run()"
      >
        <s>S</s>
      </button>

      <label class="tb-field" title="字体">
        <span>字体</span>
        <select
            class="tb-select tb-select--family"
            :value="currentFontFamily"
            :disabled="sourceMode"
            :style="{fontFamily: currentFontFamily || 'inherit'}"
            @change="onFontFamily"
        >
          <option value="">默认</option>
          <option
              v-if="currentFontFamily && !FONT_FAMILIES.some((item) => item.value === currentFontFamily)"
              :value="currentFontFamily"
          >
            {{ currentFontFamily }}
          </option>
          <option
              v-for="item in FONT_FAMILIES"
              :key="item.value"
              :value="item.value"
              :style="{fontFamily: item.value}"
          >
            {{ item.label }}
          </option>
        </select>
      </label>
      <label class="tb-field" title="字号大小">
        <span>字号</span>
        <select class="tb-select" :value="currentFontSize" :disabled="sourceMode" @change="onFontSize">
          <option value="">默认</option>
          <option v-for="size in FONT_SIZES" :key="size" :value="size">{{ size }}</option>
        </select>
      </label>
      <label class="tb-field" title="字体颜色">
        <span>颜色</span>
        <input class="tb-color" type="color" :value="currentColor" :disabled="sourceMode" @input="onTextColor">
      </label>
      <label class="tb-field" title="背景色">
        <span>背景</span>
        <input class="tb-color" type="color" :value="currentBackground" :disabled="sourceMode" @input="onBackgroundColor">
      </label>

      <button type="button" class="tb-btn tb-btn--keep" title="保存" @click="saveContent">保存</button>
      <button type="button" class="tb-btn tb-btn--keep" title="复制" @click="copySelection">复制</button>
      <button type="button" class="tb-btn tb-btn--keep" title="剪切" @click="cutSelection">剪切</button>
      <button
          type="button"
          class="tb-btn"
          :class="{ active: editor.isActive('superscript') }"
          title="上标"
          @click="editor.chain().focus().toggleMark('superscript').run()"
      >
        x²
      </button>
      <button
          type="button"
          class="tb-btn"
          :class="{ active: editor.isActive('subscript') }"
          title="下标"
          @click="editor.chain().focus().toggleMark('subscript').run()"
      >
        x₂
      </button>

      <span class="tb-divider"/>

      <button
          type="button"
          class="tb-btn"
          :class="{ active: editor.isActive('heading', { level: 1 }) }"
          title="标题 1"
          @click="editor.chain().focus().toggleHeading({ level: 1 }).run()"
      >
        H1
      </button>
      <button
          type="button"
          class="tb-btn"
          :class="{ active: editor.isActive('heading', { level: 2 }) }"
          title="标题 2"
          @click="editor.chain().focus().toggleHeading({ level: 2 }).run()"
      >
        H2
      </button>
      <button
          type="button"
          class="tb-btn"
          :class="{ active: editor.isActive('heading', { level: 3 }) }"
          title="标题 3"
          @click="editor.chain().focus().toggleHeading({ level: 3 }).run()"
      >
        H3
      </button>

      <span class="tb-divider"/>

      <button
          type="button"
          class="tb-btn"
          :class="{ active: editor.isActive('bulletList') }"
          title="无序列表"
          @click="editor.chain().focus().toggleBulletList().run()"
      >
        •≡
      </button>
      <button
          type="button"
          class="tb-btn"
          :class="{ active: editor.isActive('orderedList') }"
          title="有序列表"
          @click="editor.chain().focus().toggleOrderedList().run()"
      >
        1.
      </button>

      <span class="tb-divider"/>

      <button
          type="button"
          class="tb-btn"
          :class="{ active: editor.isActive({ textAlign: 'left' }) }"
          title="左对齐"
          @click="editor.chain().focus().setTextAlign('left').run()"
      >
        左
      </button>
      <button
          type="button"
          class="tb-btn"
          :class="{ active: editor.isActive({ textAlign: 'center' }) }"
          title="居中"
          @click="editor.chain().focus().setTextAlign('center').run()"
      >
        中
      </button>
      <button
          type="button"
          class="tb-btn"
          :class="{ active: editor.isActive({ textAlign: 'right' }) }"
          title="右对齐"
          @click="editor.chain().focus().setTextAlign('right').run()"
      >
        右
      </button>

      <span class="tb-divider"/>

      <button
          type="button"
          class="tb-btn"
          :class="{ active: editor.isActive('blockquote') }"
          title="引用"
          @click="editor.chain().focus().toggleBlockquote().run()"
      >
        ❝
      </button>
      <button
          type="button"
          class="tb-btn"
          title="分割线"
          @click="editor.chain().focus().setHorizontalRule().run()"
      >
        —
      </button>

      <span class="tb-divider"/>

      <button
          type="button"
          class="tb-btn"
          :class="{ active: editor.isActive('link') }"
          title="链接"
          @click="toggleLink"
      >
        链接
      </button>
      <button type="button" class="tb-btn" title="通过地址添加图片" @click="addImage">
        图片地址
      </button>
      <button
          type="button"
          class="tb-btn"
          :class="{ disabled: isUploadingImage }"
          :disabled="isUploadingImage"
          title="选择本地图片"
          @click="openImagePicker"
      >
        {{ isUploadingImage ? '上传中…' : '本地图片' }}
      </button>
      <input
          ref="fileInput"
          class="image-file-input"
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          multiple
          @change="onImageFileChange"
      />

      <span class="tb-divider"/>

      <button
          type="button"
          class="tb-btn"
          title="清除格式"
          @click="editor.chain().focus().clearNodes().unsetAllMarks().run()"
      >
        ✕
      </button>

      <span class="tb-divider tb-divider--push"/>

      <button
          type="button"
          class="tb-btn tb-btn--keep"
          :class="{ active: autoWrap }"
          title="自动换行"
          @click="autoWrap = !autoWrap"
      >
        自动换行
      </button>
      <button
          type="button"
          class="tb-btn tb-btn--html"
          :class="{ active: sourceMode }"
          title="HTML代码"
          @click="toggleSourceMode"
      >
        HTML
      </button>
    </div>

    <div v-show="sourceMode" class="html-source" :class="{ 'is-wrap': autoWrap }">
      <pre v-show="!autoWrap" ref="sourceGutterRef" class="html-source__gutter" aria-hidden="true">{{ sourceLineNumbers }}</pre>
      <textarea
          ref="sourceTextareaRef"
          class="html-source__code"
          :value="htmlSource"
          spellcheck="false"
          :wrap="autoWrap ? 'soft' : 'off'"
          autocomplete="off"
          placeholder="在此编辑 HTML 代码"
          @input="onSourceInput"
          @blur="onSourceBlur"
          @scroll="syncSourceGutter"
          @keydown.tab.prevent="onSourceTab"
      />
    </div>
    <EditorContent v-show="!sourceMode" class="rich-editor" :class="{ 'is-wrap': autoWrap }" :editor="editor"/>
      </div>
    </section>
    <section class="rich-split__pane">
      <header class="rich-split__head">产品描述预览</header>
      <div v-if="previewHtml" class="rich-preview" v-html="previewHtml"/>
      <div v-else class="rich-preview rich-preview--empty">预览内容将显示在这里</div>
    </section>
  </div>
</template>

<style scoped>
.rich-split {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 12px;
  width: 100%;
  align-items: stretch;
}

.rich-split__pane {
  display: flex;
  flex-direction: column;
  min-width: 0;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  overflow: hidden;
  background: #fff;
}

.rich-split__head {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 36px;
  padding: 0 12px;
  background: #f8fafc;
  border-bottom: 1px solid #e2e8f0;
  color: #374151;
  font-size: 13px;
  font-weight: 600;
}

.rich-split__required {
  color: var(--el-color-danger, #f56c6c);
}

.editor-wrapper {
  display: flex;
  flex-direction: column;
  flex: 1;
  width: 100%;
  min-height: 0;
  border: 0;
  border-radius: 0;
  overflow: hidden;
  background: #fff;
}

.editor-toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 2px;
  padding: 6px 10px;
  background: #f8fafc;
  border-bottom: 1px solid #e2e8f0;
}

.tb-divider {
  width: 1px;
  height: 22px;
  background: #e2e8f0;
  margin: 0 4px;
}

.tb-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 30px;
  height: 30px;
  padding: 0 4px;
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  color: #475569;
  cursor: pointer;
  font-size: 13px;
  transition: all 0.15s;
}

.tb-btn:hover {
  background: #e2e8f0;
  border-color: #cbd5e1;
  color: #1e293b;
}

.tb-btn.active {
  background: #dbeafe;
  border-color: #93c5fd;
  color: #2563eb;
}

.tb-btn.disabled,
.tb-btn:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

.tb-btn.disabled:hover,
.tb-btn:disabled:hover {
  background: transparent;
  border-color: transparent;
  color: #475569;
}

.editor-toolbar.is-source .tb-btn:not(.tb-btn--html):not(.tb-btn--keep),
.editor-toolbar.is-source .tb-field {
  opacity: 0.35;
  pointer-events: none;
}

.tb-field {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 30px;
  margin: 0 2px;
  color: #475569;
  font-size: 12px;
}

.tb-select {
  height: 28px;
  padding: 0 4px;
  border: 1px solid #e2e8f0;
  border-radius: 6px;
  background: #fff;
  color: #1e293b;
  font-size: 12px;
}

.tb-select--family {
  max-width: 132px;
}

.tb-color {
  width: 28px;
  height: 24px;
  padding: 0;
  border: 1px solid #e2e8f0;
  border-radius: 4px;
  background: #fff;
  cursor: pointer;
}

.tb-divider--push {
  margin-left: auto;
}

.html-source {
  display: flex;
  flex: 1;
  min-height: 320px;
  background: #f8fafc;
}

.html-source__gutter,
.html-source__code {
  margin: 0;
  border: 0;
  padding: 12px 0;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, "Courier New", monospace;
  font-size: 13px;
  line-height: 20px;
}

.html-source__gutter {
  flex: 0 0 42px;
  overflow: hidden;
  padding-right: 8px;
  text-align: right;
  color: #94a3b8;
  background: #f1f5f9;
  border-right: 1px solid #e2e8f0;
  user-select: none;
}

.html-source__code {
  flex: 1;
  min-width: 0;
  height: auto;
  min-height: 320px;
  padding: 12px;
  resize: none;
  outline: none;
  color: #0f172a;
  background: transparent;
  white-space: pre;
  overflow: auto;
}

.html-source.is-wrap .html-source__code {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  word-break: break-word;
  overflow-x: hidden;
}

.html-source__code::placeholder {
  color: #94a3b8;
}

.rich-editor {
  min-height: 320px;
  padding: 16px;
  overflow-x: auto;
  font-size: 14px;
  line-height: 1.7;
  color: #1e293b;
  cursor: text;
}

.rich-editor :deep(.ProseMirror) {
  min-height: 320px;
  outline: none;
  white-space: pre;
}

.rich-editor.is-wrap {
  overflow-x: hidden;
}

.rich-editor.is-wrap :deep(.ProseMirror),
.rich-editor.is-wrap :deep(.ProseMirror *) {
  white-space: pre-wrap !important;
  overflow-wrap: anywhere;
  word-break: break-word;
}

.rich-editor :deep(.ProseMirror p) {
  margin: 0 0 8px;
}

.rich-editor :deep(.ProseMirror h1) {
  font-size: 24px;
  font-weight: 700;
  margin: 0 0 12px;
  line-height: 1.4;
}

.rich-editor :deep(.ProseMirror h2) {
  font-size: 20px;
  font-weight: 600;
  margin: 0 0 10px;
  line-height: 1.4;
}

.rich-editor :deep(.ProseMirror h3) {
  font-size: 16px;
  font-weight: 600;
  margin: 0 0 8px;
  line-height: 1.4;
}

.rich-editor :deep(.ProseMirror ul),
.rich-editor :deep(.ProseMirror ol) {
  padding-left: 24px;
  margin: 0 0 8px;
}

.rich-editor :deep(.ProseMirror li) {
  margin-bottom: 4px;
}

.rich-editor :deep(.ProseMirror blockquote) {
  border-left: 3px solid #93c5fd;
  padding: 6px 12px;
  margin: 0 0 8px;
  background: #f8fafc;
  border-radius: 0 6px 6px 0;
  color: #475569;
}

.rich-editor :deep(.ProseMirror hr) {
  border: none;
  border-top: 1px solid #e2e8f0;
  margin: 16px 0;
}

.rich-editor :deep(.ProseMirror a) {
  color: #2563eb;
  text-decoration: underline;
  cursor: pointer;
}

.image-file-input {
  display: none;
}

.rich-editor :deep(.ProseMirror img) {
  display: block;
  width: auto;
  max-width: 100%;
  height: auto;
  max-height: 420px;
  object-fit: contain;
  margin: 12px auto;
  border-radius: 6px;
}

.rich-editor :deep(.ProseMirror p.is-editor-empty:first-child::before) {
  content: attr(data-placeholder);
  color: #94a3b8;
  pointer-events: none;
  float: left;
  height: 0;
}

.rich-editor :deep(.ProseMirror sup),
.rich-editor :deep(.ProseMirror sub),
.rich-preview :deep(sup),
.rich-preview :deep(sub) {
  font-size: 0.75em;
}

.rich-preview {
  flex: 1;
  min-height: 320px;
  overflow: auto;
  padding: 16px;
  color: #1e293b;
  font-size: 14px;
  line-height: 1.7;
  background: #fff;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  word-break: break-word;
}

.rich-preview :deep(*) {
  white-space: pre-wrap !important;
  overflow-wrap: anywhere;
  word-break: break-word;
}

.rich-preview--empty {
  color: #94a3b8;
}

.rich-preview :deep(img) {
  display: block;
  max-width: 100%;
  height: auto;
  margin: 12px auto;
  border-radius: 6px;
}

.rich-preview :deep(p) {
  margin: 0 0 8px;
}

.rich-preview :deep(h1),
.rich-preview :deep(h2),
.rich-preview :deep(h3) {
  margin: 0.8em 0 0.4em;
  color: #0f172a;
  line-height: 1.3;
}

@media (max-width: 860px) {
  .rich-split {
    grid-template-columns: 1fr;
  }
}
</style>
