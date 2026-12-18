<script setup lang="ts">
import { useI18n } from 'vue-i18n'
const { t } = useI18n()
</script>


<template>
  <footer class="register-footer">
    <div class="register-footer__inner">
      <span>© 2026 {{ t('common.distributionCenter') }}. All rights reserved.</span>
    </div>
  </footer>
</template>

<style scoped lang="scss">
.register-footer {
  margin-top: auto;
  position: relative;
  z-index: 1;
  background: transparent;
  color: #64748b;
  font-size: 13px;

  &__inner {
    margin: 0 auto;
    padding: 18px 20px 28px;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 8px 18px;
    text-align: center;
    border-top: 1px solid rgba(148, 163, 184, 0.28);
  }

}
</style>
