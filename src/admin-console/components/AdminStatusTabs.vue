<script setup lang="ts">
const props = defineProps<{
  modelValue: string
  options: Array<{ label: string; value: string }>
}>()

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

function onSelect(value: string) {
  emit('update:modelValue', value)
}
</script>

<template>
  <div class="admin-status-tabs">
    <button
      v-for="item in props.options"
      :key="item.value"
      :class="['admin-status-tabs__tab', { 'is-active': props.modelValue === item.value }]"
      @click="onSelect(item.value)"
    >
      {{ item.label }}
    </button>
  </div>
</template>

<style scoped>
.admin-status-tabs {
  display: flex;
  gap: 18px;
  border-bottom: 1px solid #e2e8f0;
  margin-bottom: 12px;
}

.admin-status-tabs__tab {
  background: transparent;
  border: none;
  border-bottom: 2px solid transparent;
  padding: 0 0 10px;
  font-size: 14px;
  font-weight: 500;
  color: #64748b;
  cursor: pointer;
}

.admin-status-tabs__tab.is-active {
  color: #2563eb;
  border-bottom-color: #2563eb;
  font-weight: 700;
}
</style>
