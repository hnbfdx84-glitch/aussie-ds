<script setup lang="ts">
defineOptions({inheritAttrs: false})
</script>

<template>
  <el-button
      class="custom-button--native"
      v-bind="$attrs"
  >
    <slot/>
  </el-button>
</template>
<style scoped>
</style>