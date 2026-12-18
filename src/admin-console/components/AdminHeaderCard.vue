<script setup lang="ts">
import AdminPageHeader from '@/admin-console/components/AdminPageHeader.vue'

defineProps<{
  title: string
  subtitle?: string
}>()
</script>

<template>
  <el-card shadow="never" class="admin-header-card">
    <div class="admin-header-card__row">
      <AdminPageHeader :title="title" :subtitle="subtitle" />
      <div v-if="$slots.actions" class="admin-header-card__actions">
        <slot name="actions" />
      </div>
    </div>
  </el-card>
</template>

<style scoped lang="scss">
.admin-header-card__row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
}

.admin-header-card__actions {
  display: flex;
  gap: 8px;
  flex-shrink: 0;
}
</style>
