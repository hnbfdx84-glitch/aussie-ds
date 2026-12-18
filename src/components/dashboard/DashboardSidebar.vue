<script setup lang="ts">
import {computed, onBeforeUnmount, onMounted, ref} from 'vue'
import {useRoute, useRouter} from 'vue-router'
import {Bell, Clock, Collection, Download, Money, Odometer, Setting, ShoppingCart, Star, Tickets, Wallet,} from '@element-plus/icons-vue'
import {useUserStore} from '@/stores/user'
import {useI18n} from 'vue-i18n'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const onWalletPage = computed(() => route.name === 'Wallet')

export type DashboardTab =
  | 'overview'
  | 'orders'
  | 'products'
  | 'selection'
  | 'footprint'
  | 'stockExport'
  | 'finance'
  | 'bills'
  | 'afterSales'
  | 'messages'
  | 'settings'

const props = defineProps<{
  activeTab: DashboardTab
  orderBadge?: number
  messageBadge?: number
}>()

const emit = defineEmits<{
  'update:activeTab': [tab: DashboardTab]
}>()

const userStore = useUserStore()
const stickyTop = ref('152px')
const cardMaxHeight = ref('calc(100vh - 168px)')

let headerObserver: ResizeObserver | null = null

const displayName = computed(
    () => userStore.user?.nickname || userStore.user?.username || t('dashboard.distributor'),
)



const initials = computed(() => {
  const n = displayName.value
  return n.slice(0, 2).toUpperCase()
})

// const distributorId = computed(() => userStore.user?.buyerId ?? '12345')

const navItems = computed<
    { key: DashboardTab | 'wallet'; label: string; icon: typeof Odometer; badge?: number }[]
>(() => [
  { key: 'overview', label: t('dashboard.sidebarOverview'), icon: Odometer },
  { key: 'orders', label: t('dashboard.sidebarOrders'), icon: ShoppingCart, badge: props.orderBadge },
  // { key: 'products', label: '我的产品', icon: Box },
  { key: 'wallet', label: t('nav.wallet'), icon: Wallet },
  { key: 'selection', label: t('dashboard.sidebarFavorites'), icon: Star },
  { key: 'footprint', label: t('dashboard.sidebarFootprint'), icon: Clock },
  { key: 'stockExport', label: t('dashboard.sidebarStockExport'), icon: Download },
  { key: 'finance', label: t('dashboard.sidebarFinance'), icon: Money },
  { key: 'bills', label: t('dashboard.sidebarBills'), icon: Tickets },
  { key: 'afterSales', label: t('dashboard.sidebarAfterSales'), icon: Collection },
  { key: 'messages', label: t('dashboard.sidebarMessages'), icon: Bell, badge: props.messageBadge },
])

function syncStickyTop() {
  const header = document.querySelector('.app-header')
  const headerHeight = header instanceof HTMLElement ? header.offsetHeight : 0
  const offset = headerHeight + 16
  stickyTop.value = `${offset}px`
  cardMaxHeight.value = `calc(100vh - ${offset + 16}px)`
}

function selectTab(key: DashboardTab | 'wallet') {
  if (key === 'wallet') {
    void router.push({ name: 'Wallet' })
    return
  }
  if (route.name !== 'Dashboard') {
    void router.push({ name: 'Dashboard', query: { tab: key } })
    return
  }
  emit('update:activeTab', key)
}

function goAccount() {
  selectTab('settings')
}

function isNavActive(key: DashboardTab | 'wallet') {
  if (key === 'wallet') return onWalletPage.value
  return !onWalletPage.value && props.activeTab === key
}

onMounted(() => {
  syncStickyTop()
  const header = document.querySelector('.app-header')
  if (header instanceof HTMLElement) {
    headerObserver = new ResizeObserver(() => syncStickyTop())
    headerObserver.observe(header)
  }
  window.addEventListener('resize', syncStickyTop)
})

onBeforeUnmount(() => {
  headerObserver?.disconnect()
  headerObserver = null
  window.removeEventListener('resize', syncStickyTop)
})
</script>

<template>
  <aside class="dash-sidebar">
    <div
      class="dash-sidebar__card"
      :style="{ top: stickyTop, maxHeight: cardMaxHeight }"
    >
      <div class="dash-sidebar__profile">
        <div class="dash-sidebar__avatar">{{ initials }}</div>
        <div>
          <div class="dash-sidebar__name">{{ displayName }}</div>
<!--          <div class="dash-sidebar__id">ID: {{ distributorId }}</div>-->
        </div>
      </div>

      <nav class="dash-sidebar__nav">
        <button
          v-for="item in navItems"
          :key="item.key"
          type="button"
          class="dash-sidebar__nav-btn"
          :class="{ 'is-active': isNavActive(item.key) }"
          @click="selectTab(item.key)"
        >
          <el-icon :size="20"><component :is="item.icon" /></el-icon>
          <span>{{ item.label }}</span>
          <span v-if="item.badge" class="dash-sidebar__badge">{{ item.badge }}</span>
        </button>

        <button
          type="button"
          class="dash-sidebar__nav-btn"
          :class="{ 'is-active': !onWalletPage && activeTab === 'settings' }"
          @click="goAccount"
        >
          <el-icon :size="20"><Setting /></el-icon>
          <span>{{ t('dashboard.sidebarSettings') }}</span>
        </button>
      </nav>
    </div>
  </aside>
</template>

<style scoped lang="scss">
.dash-sidebar {
  width: 256px;
  flex-shrink: 0;
  /* 与右侧内容同高，给 sticky 卡片足够的吸附区间 */
  align-self: stretch;

  &__card {
    position: sticky;
    top: 152px;
    z-index: 20;
    background: #fff;
    border-radius: 8px;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
    max-height: calc(100vh - 168px);
    overflow-x: hidden;
    overflow-y: auto;
  }

  &__profile {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 24px;
    background: linear-gradient(90deg, var(--primary-blue), var(--gradient-mid));
    color: #fff;
  }

  &__avatar {
    width: 48px;
    height: 48px;
    border-radius: 50%;
    background: rgba(255, 255, 255, 0.2);
    display: flex;
    align-items: center;
    justify-content: center;
    font-weight: 700;
    font-size: 16px;
  }

  &__name {
    font-weight: 600;
    font-size: 14px;
  }

  &__id {
    font-size: 13px;
    opacity: 0.85;
    margin-top: 2px;
  }

  &__nav {
    padding: 16px;
  }

  &__nav-btn {
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    padding: 12px 16px;
    margin-bottom: 4px;
    border: none;
    border-radius: 8px;
    background: transparent;
    font-size: 14px;
    color: #374151;
    cursor: pointer;
    text-align: left;
    transition: background 0.15s;

    &:hover {
      background: #f9fafb;
    }

    &.is-active {
      background: rgba(40, 38, 199, 0.08);
      color: var(--primary-blue);
      font-weight: 600;
    }
  }

  &__badge {
    margin-left: auto;
    background: #ef4444;
    color: #fff;
    font-size: 13px;
    padding: 2px 8px;
    border-radius: 999px;
    font-weight: 600;
  }

}

@media (max-width: 992px) {
  .dash-sidebar {
    width: 100%;
    align-self: auto;

    &__card {
      position: static;
      max-height: none;
      overflow-y: visible;
    }
  }
}
</style>
