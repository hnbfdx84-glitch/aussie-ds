<script setup lang="ts">
defineProps<{ title: string }>()
</script>

<template>
  <div class="legal-layout container">
    <h1>{{ title }}</h1>
    <div class="legal-layout__body">
      <slot />
    </div>
  </div>
</template>

<style scoped lang="scss">
.legal-layout {
  padding: 40px 16px 64px;
  max-width: 800px;

  h1 {
    margin: 0 0 24px;
    color: var(--primary-blue);
  }

  &__body {
    background: #fff;
    border-radius: 12px;
    padding: 28px 32px;
    line-height: 1.7;
    color: #444;
    box-shadow: 0 2px 12px rgba(0, 0, 0, 0.05);

    h3 {
      margin: 24px 0 8px;
      color: #222;
      font-size: 16px;
    }

    p {
      margin: 0 0 12px;
    }
  }
}
</style>
