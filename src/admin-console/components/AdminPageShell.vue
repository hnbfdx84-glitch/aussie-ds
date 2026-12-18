<template>
  <div class="admin-page">
    <slot />
  </div>
</template>

<style scoped lang="scss">
.admin-page {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
</style>
