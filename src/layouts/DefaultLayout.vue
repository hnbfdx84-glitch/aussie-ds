<script setup lang="ts">
import { computed } from 'vue'
import AppHeader from '@/components/Header/index.vue'
import AppFooter from '@/components/Footer/index.vue'
import BackToTop from '@/components/BackToTop.vue'
import BalancePayDialog from '@/components/order/BalancePayDialog.vue'
import SupportFloat from '@/components/support/SupportFloat.vue'
import { useUserStore } from '@/stores/user'

const userStore = useUserStore()
/** 审核完成并已登录的分销商不再展示客户支持 */
const showCustomerSupport = computed(() => !userStore.isDistributorActive)
</script>

<template>
  <div class="default-layout">
    <AppHeader />
    <main class="default-layout__main">
      <RouterView />
    </main>
    <AppFooter />
    <BalancePayDialog />
    <SupportFloat v-if="showCustomerSupport" />
    <BackToTop :raised="showCustomerSupport" />
  </div>
</template>

<style scoped lang="scss">
.default-layout {
  min-height: 100vh;
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
  font-family: var(--font-sans);
  color: var(--text-primary);
  /* 头部收起改变文档高度时，避免滚动锚定逐帧修正导致卡顿 */
  overflow-anchor: none;

  &__main {
    flex: 1;
  }
}
</style>
