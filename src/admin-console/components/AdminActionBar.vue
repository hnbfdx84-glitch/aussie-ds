<template>
  <div class="admin-action-bar">
    <div class="admin-action-bar__left">
      <slot name="left" />
    </div>
    <div class="admin-action-bar__right">
      <slot name="right" />
    </div>
  </div>
</template>

<style scoped>
.admin-action-bar {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 12px;
}

.admin-action-bar__left,
.admin-action-bar__right {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
</style>
