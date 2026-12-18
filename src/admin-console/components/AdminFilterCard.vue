<template>
  <el-card shadow="never" class="admin-filter-card">
    <slot />
  </el-card>
</template>

<style scoped>
.admin-filter-card {
  :deep(.el-form-item) {
    margin-bottom: 0;
  }
}
</style>
