<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import TopBar from './TopBar.vue'
import MainNav from './MainNav.vue'
import CategoryTabs from './CategoryTabs.vue'
import SupportTicketForm from '@/components/support/SupportTicketForm.vue'
import { useI18n } from 'vue-i18n'
import { useUserStore } from '@/stores/user'

const route = useRoute()
const userStore = useUserStore()
const supportVisible = ref(false)

const { t } = useI18n()
const showCategoryTabs = computed(() => userStore.isDistributorActive)
/** 入驻结果页 Logo 已固定为紧凑尺寸，不参与滚动收起 */
const staticCompactRoutes = new Set([
  'RegisterStatus',
  'RegisterPaymentSuccess',
  'RegisterPaymentFail',
])
/** 使用此前台头部的页面：滚动时头部高度跟手收起，回到顶部再展开 */
const compactEnabled = computed(() => !staticCompactRoutes.has(String(route.name ?? '')))
/** Logo 120 → 56，主导航上下内边距 15 → 12 */
const LOGO_SAVINGS = 64
const NAV_PADDING_SAVINGS = 6
const isCompact = ref(false)
const rootRef = ref<HTMLElement | null>(null)
let collapseRange = 1
let collapseFrame = 0
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

function measureHeader() {
  const root = rootRef.value
  if (!root) return
  const header = root.querySelector<HTMLElement>('.app-header')
  if (!header) return
  const previousCollapse = header.style.getPropertyValue('--header-collapse')
  header.style.setProperty('--header-collapse', '0')
  const slots = [...header.querySelectorAll<HTMLElement>('.app-header__slot')]
  slots.forEach((slot) => {
    slot.style.height = 'auto'
  })
  const topSize = header.querySelector<HTMLElement>('.app-header__slot--top')?.offsetHeight ?? 0
  const tabsSize = header.querySelector<HTMLElement>('.app-header__slot--tabs')?.offsetHeight ?? 0
  const expanded = header.offsetHeight
  slots.forEach((slot) => {
    slot.style.height = ''
  })
  header.style.setProperty('--header-top-size', `${topSize}px`)
  header.style.setProperty('--header-tabs-size', `${tabsSize}px`)
  header.style.setProperty('--header-collapse', previousCollapse || '0')
  root.style.setProperty('--header-spacer', `${expanded}px`)
  collapseRange = Math.max(1, topSize + tabsSize + LOGO_SAVINGS + NAV_PADDING_SAVINGS)
}

function updateCollapse() {
  collapseFrame = 0
  const root = rootRef.value
  const header = root?.querySelector<HTMLElement>('.app-header')
  if (!header) return
  if (!compactEnabled.value) {
    header.style.setProperty('--header-collapse', '0')
    isCompact.value = false
    return
  }
  const y = Math.max(0, window.scrollY || window.pageYOffset)
  const progress = reduceMotion.matches
    ? (y > 0 ? 1 : 0)
    : Math.min(1, y / collapseRange)
  header.style.setProperty('--header-collapse', progress.toFixed(4))
  isCompact.value = progress >= 0.999
}

function onScroll() {
  if (collapseFrame) return
  collapseFrame = requestAnimationFrame(updateCollapse)
}

watch([compactEnabled, showCategoryTabs, () => route.fullPath], async () => {
  await nextTick()
  measureHeader()
  updateCollapse()
})

onMounted(() => {
  measureHeader()
  updateCollapse()
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('resize', onResize)
})

function onResize() {
  measureHeader()
  updateCollapse()
}

onUnmounted(() => {
  if (collapseFrame) cancelAnimationFrame(collapseFrame)
  window.removeEventListener('scroll', onScroll)
  window.removeEventListener('resize', onResize)
})

const supportFormRef = ref<InstanceType<typeof SupportTicketForm>>()

async function submitSupport() {
  await supportFormRef.value?.submit()
}
</script>

<template>
  <div ref="rootRef" class="app-header-root">
  <header
    class="app-header"
    :class="{ 'app-header--compact': isCompact && compactEnabled }"
  >
    <div class="app-header__slot app-header__slot--top">
      <div class="app-header__clip">
        <TopBar @open-support="supportVisible = true" />
      </div>
    </div>
    <MainNav :compact="isCompact && compactEnabled" :show-locale="isCompact && compactEnabled" />
    <div v-if="showCategoryTabs" class="app-header__slot app-header__slot--tabs">
      <div class="app-header__clip">
        <CategoryTabs />
      </div>
    </div>

    <el-dialog
        v-model="supportVisible"
        :title="t('header.customerSupport')"
        width="480px"
        class="support-dialog"
        destroy-on-close
    >
      <SupportTicketForm ref="supportFormRef" @submitted="supportVisible = false" />
      <template #footer>
        <el-button @click="supportVisible = false">{{ t('common.cancel') }}</el-button>
        <el-button type="primary" :loading="supportFormRef?.submitting" @click="submitSupport">
          {{ t('header.submit') }}
        </el-button>
      </template>
    </el-dialog>
  </header>
  <div class="app-header__spacer" aria-hidden="true" />
  </div>
</template>

<style scoped lang="scss">
.app-header-root {
  overflow-anchor: none;
}

.app-header {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  z-index: 100;
  padding-top: env(safe-area-inset-top, 0px);
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.06);
  overflow-anchor: none;
  background: #fff;

  &__spacer {
    height: var(--header-spacer, 0px);
  }

  &__slot {
    overflow: hidden;
    pointer-events: none;
  }

  &__slot--top {
    height: calc((1 - var(--header-collapse, 0)) * var(--header-top-size, 0px));
    pointer-events: auto;
  }

  &__slot--tabs {
    height: calc((1 - var(--header-collapse, 0)) * var(--header-tabs-size, 0px));
    pointer-events: auto;
  }

  &__clip {
    overflow: hidden;
    opacity: calc(1 - var(--header-collapse, 0));
  }

  &--compact &__slot {
    pointer-events: none;
  }
}
</style>
