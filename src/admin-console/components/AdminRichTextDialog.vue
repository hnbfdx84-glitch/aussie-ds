<script setup lang="ts">
import {computed, nextTick, ref, watch} from 'vue'
import {ElMessage} from 'element-plus'
import {EditorContent, useEditor} from '@tiptap/vue-3'
import StarterKit from '@tiptap/starter-kit'
import Underline from '@tiptap/extension-underline'
import Placeholder from '@tiptap/extension-placeholder'
import TextAlign from '@tiptap/extension-text-align'
import Link from '@tiptap/extension-link'
import Image from '@tiptap/extension-image'
import {uploadContentImage} from '@/admin-console/api/common'
import {compressContentImage, validateContentImage} from '@/admin-console/utils/contentImage'

const props = defineProps<{
  modelValue: boolean
  title: string
  initialContent?: string
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  save: [content: string]
}>()

const visible = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value),
})

const editor = useEditor({
  content: props.initialContent || '',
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
    Placeholder.configure({placeholder: '请输入内容...'}),
    TextAlign.configure({types: ['heading', 'paragraph']}),
    Link.configure({
      openOnClick: false,
      HTMLAttributes: {rel: 'noopener noreferrer', target: '_blank'},
    }),
    Image.configure({inline: false}),
  ],
})

let syncSession = 0
const fileInput = ref<HTMLInputElement | null>(null)
const isUploadingImage = ref(false)
const autoWrap = ref(true)

watch(
    () => [props.modelValue, props.initialContent] as const,
    async ([show, content]) => {
      const session = ++syncSession
      if (!show || !editor.value) return

      await nextTick()
      if (session !== syncSession || !props.modelValue || !editor.value) return

      editor.value.commands.setContent(content || '', {emitUpdate: false})
      editor.value.commands.focus()
  },
)

function onSave() {
  if (isUploadingImage.value) {
    ElMessage.warning('图片仍在上传，请稍候')
    return
  }
  if (editor.value) {
    emit('save', editor.value.getHTML())
  }
  visible.value = false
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
  <el-dialog
    v-model="visible"
    :title="title"
    width="820px"
    class="admin-rich-dialog"
    destroy-on-close
  >
    <div class="dialog-form-fields">
      <slot/>
    </div>
    <div class="editor-wrapper" v-if="editor">
      <div class="editor-toolbar">
        <!-- Undo / Redo -->
        <button
            class="tb-btn"
            :class="{ disabled: !editor.can().undo() }"
            :disabled="!editor.can().undo()"
            @click="editor.chain().focus().undo().run()"
            title="撤销"
        >
          ↩
        </button>
        <button
            class="tb-btn"
            :class="{ disabled: !editor.can().redo() }"
            :disabled="!editor.can().redo()"
            @click="editor.chain().focus().redo().run()"
            title="重做"
        >
          ↪
        </button>

        <span class="tb-divider"/>

        <!-- Text style -->
        <button
            class="tb-btn"
            :class="{ active: editor.isActive('bold') }"
            @click="editor.chain().focus().toggleBold().run()"
            title="加粗"
        >
          <strong>B</strong>
        </button>
        <button
            class="tb-btn"
            :class="{ active: editor.isActive('italic') }"
            @click="editor.chain().focus().toggleItalic().run()"
            title="斜体"
        >
          <em>I</em>
        </button>
        <button
            class="tb-btn"
            :class="{ active: editor.isActive('underline') }"
            @click="editor.chain().focus().toggleUnderline().run()"
            title="下划线"
        >
          <u>U</u>
        </button>
        <button
            class="tb-btn"
            :class="{ active: editor.isActive('strike') }"
            @click="editor.chain().focus().toggleStrike().run()"
            title="删除线"
        >
          <s>S</s>
        </button>

        <span class="tb-divider"/>

        <!-- Heading -->
        <button
            class="tb-btn"
            :class="{ active: editor.isActive('heading', { level: 1 }) }"
            @click="editor.chain().focus().toggleHeading({ level: 1 }).run()"
            title="标题 1"
        >
          H1
        </button>
        <button
            class="tb-btn"
            :class="{ active: editor.isActive('heading', { level: 2 }) }"
            @click="editor.chain().focus().toggleHeading({ level: 2 }).run()"
            title="标题 2"
        >
          H2
        </button>
        <button
            class="tb-btn"
            :class="{ active: editor.isActive('heading', { level: 3 }) }"
            @click="editor.chain().focus().toggleHeading({ level: 3 }).run()"
            title="标题 3"
        >
          H3
        </button>

        <span class="tb-divider"/>

        <!-- Lists -->
        <button
            class="tb-btn"
            :class="{ active: editor.isActive('bulletList') }"
            @click="editor.chain().focus().toggleBulletList().run()"
            title="无序列表"
        >
          •≡
        </button>
        <button
            class="tb-btn"
            :class="{ active: editor.isActive('orderedList') }"
            @click="editor.chain().focus().toggleOrderedList().run()"
            title="有序列表"
        >
          1.
        </button>

        <span class="tb-divider"/>

        <!-- Alignment -->
        <button
            class="tb-btn"
            :class="{ active: editor.isActive({ textAlign: 'left' }) }"
            @click="editor.chain().focus().setTextAlign('left').run()"
            title="左对齐"
        >
          左
        </button>
        <button
            class="tb-btn"
            :class="{ active: editor.isActive({ textAlign: 'center' }) }"
            @click="editor.chain().focus().setTextAlign('center').run()"
            title="居中"
        >
          中
        </button>
        <button
            class="tb-btn"
            :class="{ active: editor.isActive({ textAlign: 'right' }) }"
            @click="editor.chain().focus().setTextAlign('right').run()"
            title="右对齐"
        >
          右
        </button>

        <span class="tb-divider"/>

        <!-- Blockquote & HR -->
        <button
            class="tb-btn"
            :class="{ active: editor.isActive('blockquote') }"
            @click="editor.chain().focus().toggleBlockquote().run()"
            title="引用"
        >
          ❝
        </button>
        <button
            class="tb-btn"
            @click="editor.chain().focus().setHorizontalRule().run()"
            title="分割线"
        >
          —
        </button>

        <span class="tb-divider"/>

        <!-- Link / Image -->
        <button
            class="tb-btn"
            :class="{ active: editor.isActive('link') }"
            @click="toggleLink"
            title="链接"
        >
          链接
        </button>
        <button
            class="tb-btn"
            :disabled="isUploadingImage"
            @click="addImage"
            title="通过地址添加图片"
        >
          图片地址
        </button>
        <button
            class="tb-btn"
            :class="{ disabled: isUploadingImage }"
            :disabled="isUploadingImage"
            @click="openImagePicker"
            title="选择本地图片"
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
            :class="{ active: autoWrap }"
            title="自动换行"
            @click="autoWrap = !autoWrap"
        >
          自动换行
        </button>

        <span class="tb-divider"/>

        <!-- Clear -->
        <button
            class="tb-btn"
            @click="editor.chain().focus().clearNodes().unsetAllMarks().run()"
            title="清除格式"
        >
          ✕
        </button>
      </div>

      <EditorContent class="rich-editor" :class="{ 'is-wrap': autoWrap }" :editor="editor"/>
    </div>

    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="isUploadingImage" :disabled="isUploadingImage" @click="onSave">保存</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.dialog-form-fields {
  padding: 0 0 16px;
}

.editor-wrapper {
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  overflow: hidden;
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

.tb-btn.disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

.tb-btn.disabled:hover {
  background: transparent;
  border-color: transparent;
  color: #475569;
}

.rich-editor {
  min-height: 280px;
  padding: 16px;
  overflow-x: auto;
  font-size: 14px;
  line-height: 1.7;
  color: #1e293b;
  cursor: text;
}

.rich-editor :deep(.ProseMirror) {
  min-height: 280px;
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
  font-size: 24px;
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
</style>
