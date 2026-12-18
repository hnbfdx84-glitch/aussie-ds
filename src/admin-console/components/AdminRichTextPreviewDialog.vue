<script setup lang="ts">
import {computed} from 'vue'
import {sanitizeHtml} from '@/utils/sanitizeHtml'

const props = withDefaults(defineProps<{
  modelValue: boolean
  title: string
  content?: string
  width?: string
}>(), {
  content: '',
  width: '860px',
})

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  closed: []
}>()

const visible = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value),
})

const sanitizedContent = computed(() => sanitizeHtml(props.content))
</script>

<template>
  <el-dialog
      v-model="visible"
      :title="title"
      :width="width"
      class="admin-rich-preview-dialog"
      destroy-on-close
      @closed="emit('closed')"
  >
    <div class="preview-content" v-html="sanitizedContent"/>
  </el-dialog>
</template>

<style scoped>
.preview-content {
  min-height: 180px;
  max-height: 72vh;
  overflow-x: hidden;
  overflow-y: auto;
  padding: 28px 32px;
  background: #f9fafb;
  border-radius: 12px;
  color: #1e293b;
  font-size: 14px;
  line-height: 1.75;
  letter-spacing: 0.2px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  word-break: break-word;
}

.preview-content :deep(*) {
  white-space: pre-wrap !important;
  overflow-wrap: anywhere;
  word-break: break-word;
}

.preview-content :deep(h1),
.preview-content :deep(h2),
.preview-content :deep(h3),
.preview-content :deep(h4) {
  margin: 1.2em 0 0.6em;
  color: #0f172a;
  font-weight: 600;
  line-height: 1.3;
}

.preview-content :deep(h1) {
  font-size: 1.8em;
}

.preview-content :deep(h2) {
  font-size: 1.5em;
}

.preview-content :deep(h3) {
  font-size: 1.25em;
}

.preview-content :deep(h4) {
  font-size: 1.1em;
}

.preview-content :deep(p) {
  margin: 0.8em 0;
}

.preview-content :deep(ul),
.preview-content :deep(ol) {
  margin: 0.6em 0;
  padding-left: 1.6em;
}

.preview-content :deep(li) {
  margin: 0.3em 0;
}

.preview-content :deep(blockquote) {
  margin: 1em 0;
  padding: 0.5em 1.2em;
  border-left: 4px solid #4f7cff;
  border-radius: 0 8px 8px 0;
  background: #eef2ff;
}

.preview-content :deep(code) {
  padding: 0.2em 0.4em;
  border-radius: 4px;
  background: #e2e8f0;
  font-family: 'JetBrains Mono', 'Fira Code', monospace;
  font-size: 0.9em;
}

.preview-content :deep(pre) {
  overflow-x: auto;
  padding: 1em 1.2em;
  border-radius: 8px;
  background: #1e293b;
  color: #e2e8f0;
  font-size: 0.9em;
  line-height: 1.6;
}

.preview-content :deep(a) {
  color: #4f7cff;
}

.preview-content :deep(img) {
  display: block;
  width: auto;
  max-width: 100%;
  height: auto;
  max-height: min(60vh, 560px);
  object-fit: contain;
  margin: 1em auto;
  border-radius: 8px;
  box-shadow: 0 2px 8px rgb(0 0 0 / 6%);
}

.preview-content :deep(table) {
  width: 100%;
  margin: 1em 0;
  border-collapse: collapse;
}

.preview-content :deep(th),
.preview-content :deep(td) {
  padding: 0.5em 0.8em;
  border: 1px solid #d1d5db;
  text-align: left;
}

.preview-content :deep(th) {
  background: #eef2ff;
  font-weight: 600;
}
</style>
