<script setup lang="ts">
import { computed, nextTick } from 'vue'
import { QuestionFilled } from '@element-plus/icons-vue'
import { useI18n } from 'vue-i18n'

const props = defineProps<{
  placeholder?: string
  tip?: string
}>()

const model = defineModel<string>({ default: '' })
const { t } = useI18n()
const tipText = computed(() => props.tip?.trim() || t('dashboard.multiKeywordTip'))

function normalize(value: string) {
  return value.replace(/[\r\n]+/g, ',')
}

function onInput(value: string) {
  const next = normalize(value)
  if (next !== value) model.value = next
}

function onEnter(event: KeyboardEvent) {
  event.preventDefault()
  const input = event.target as HTMLInputElement | null
  const value = model.value ?? ''
  const start = input?.selectionStart ?? value.length
  const end = input?.selectionEnd ?? start
  model.value = `${value.slice(0, start)},${value.slice(end)}`
  const cursor = start + 1
  if (!input) return
  nextTick(() => {
    input.setSelectionRange(cursor, cursor)
  })
}
</script>

<template>
  <el-input
    v-model="model"
    class="multi-keyword-input"
    :placeholder="placeholder"
    clearable
    @input="onInput"
    @keydown.enter="onEnter"
  >
    <template #append>
      <el-tooltip :content="tipText" placement="top" trigger="click">
        <button type="button" class="multi-keyword-input__tip" :aria-label="tipText">
          <el-icon><QuestionFilled /></el-icon>
        </button>
      </el-tooltip>
    </template>
  </el-input>
</template>

<style scoped>
.multi-keyword-input {
  width: 260px;
  vertical-align: middle;
}

.multi-keyword-input :deep(.el-input-group__append) {
  padding: 0;
}

.multi-keyword-input__tip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 100%;
  min-height: 30px;
  padding: 0;
  border: none;
  background: transparent;
  color: var(--el-text-color-secondary);
  font-size: 16px;
  line-height: 1;
  cursor: pointer;
}

.multi-keyword-input__tip:hover,
.multi-keyword-input__tip:focus-visible {
  color: var(--el-color-primary);
}

@media (max-width: 992px) {
  .multi-keyword-input {
    width: 100%;
  }
}
</style>
