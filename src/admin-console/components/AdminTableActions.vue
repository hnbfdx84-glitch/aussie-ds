<template>
  <div class="admin-table-actions">
    <slot />
  </div>
</template>

<style scoped lang="scss">
.admin-table-actions {
  display: flex;
  justify-content: center;
  align-items: center;
  align-content: center;
  flex-wrap: wrap;
  gap: 6px;
  max-width: 100%;
  vertical-align: middle;

  :deep(.el-button) {
    margin: 0;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  :deep(> span) {
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }
}
</style>
