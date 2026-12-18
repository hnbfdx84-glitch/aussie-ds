<script setup lang="ts">
defineProps<{
  title: string
  subtitle?: string
}>()
</script>

<template>
  <div class="admin-page-header">
    <h3>{{ title }}</h3>
    <p v-if="subtitle">{{ subtitle }}</p>
  </div>
</template>

<style scoped>
.admin-page-header h3 {
  margin: 0 0 4px;
  color: #1e293b;
}

.admin-page-header p {
  margin: 0;
  color: #64748b;
  font-size: 13px;
}
</style>
