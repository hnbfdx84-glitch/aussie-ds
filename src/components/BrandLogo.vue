<script setup lang="ts">
import logoImg from '@/images/logo.png'

withDefaults(
  defineProps<{
    alt?: string
  }>(),
  {
    alt: 'AusDropship',
  },
)
</script>

<template>
  <img class="brand-logo" :src="logoImg" :alt="alt" />
</template>

<style scoped lang="scss">
.brand-logo {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
}
</style>
