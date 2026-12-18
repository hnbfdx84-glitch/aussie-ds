<script setup lang="ts">
import { useRouter } from 'vue-router'
import BrandLogo from '@/components/BrandLogo.vue'
import LocaleSwitcher from '@/components/LocaleSwitcher.vue'
import { useI18n } from 'vue-i18n'
const router = useRouter()
const { t } = useI18n()
function goHome() {
  void router.push({ name: 'Home' })
}
</script>

<template>
  <header class="register-header">
    <div
      class="register-header__brand"
      role="link"
      tabindex="0"
      @click="goHome"
      @keyup.enter="goHome"
    >
      <div class="register-header__logo">
        <BrandLogo />
      </div>
      <div>
        <div class="register-header__title">{{ t('common.distributionCenter') }}</div>
        <div class="register-header__subtitle">AusDropship</div>
      </div>
    </div>
    <LocaleSwitcher />
  </header>
</template>

<style scoped lang="scss">
.register-header {
  position: sticky;
  top: 0;
  z-index: 100;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  width: 100%;
  padding: 20px 42px 0 42px;

  &__brand {
    display: flex;
    align-items: center;
    gap: 12px;
    cursor: pointer;
    user-select: none;
  }

  &__logo {
    width: 56px;
    height: 56px;
    border-radius: 12px;
    overflow: hidden;
    flex-shrink: 0;
  }

  &__title {
    font-size: 16px;
    font-weight: 700;
    color: #0f172a;
    line-height: 1.15;
    letter-spacing: 0.01em;
  }

  &__subtitle {
    margin-top: 2px;
    font-size: 13px;
    color: #64748b;
    line-height: 1.2;
  }
}

@media (max-width: 768px) {
  .register-header {
    padding: 12px 12px 0;
    gap: 8px;

    &__brand {
      min-width: 0;
    }

    &__title,
    &__subtitle {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  }
}
</style>
