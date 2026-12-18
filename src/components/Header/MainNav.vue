<script setup lang="ts">
import {computed, onMounted, ref, watch} from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useUserStore } from '@/stores/user'
import { useCartStore } from '@/stores/cart'
import { useFavoritesStore } from '@/stores/favorites'
import { useNoticeStore } from '@/stores/notice'
import { useI18n } from 'vue-i18n'
import LocaleSwitcher from '@/components/LocaleSwitcher.vue'

import BrandLogo from '@/components/BrandLogo.vue'
import {currentOnboardingLocation} from '@/constants/onboarding'

defineProps<{
  compact?: boolean
  /** 顶栏收起时在主导航展示语言切换，避免功能消失 */
  showLocale?: boolean
}>()
const { t } = useI18n()
const router = useRouter()
const route = useRoute()
const userStore = useUserStore()
const cartStore = useCartStore()
const favoritesStore = useFavoritesStore()
const noticeStore = useNoticeStore()
const searchKeyword = ref('')
const mobileMenuOpen = ref(false)

const isLoggedIn = computed(() => userStore.isDistributorActive)
const isOnboarding = computed(() => userStore.isOnboardingIncomplete)
const isHelpRoute = computed(() => {
  const name = route.name
  return name === 'HelpCenter' || name === 'HelpCategory' || name === 'HelpArticleDetail'
})
const compactLogo = computed(() => {
  const name = route.name
  return (
    name === 'RegisterStatus' ||
    name === 'RegisterPaymentSuccess' ||
    name === 'RegisterPaymentFail'
  )
})

onMounted(()=>{
  if (isLoggedIn.value) {
    cartStore.initializeCart()
    void noticeStore.loadUnreadCount()
  }
  if (typeof route.query.q === 'string') {
    searchKeyword.value = route.query.q
  }
})

watch(isLoggedIn, (loggedIn) => {
  if (loggedIn) {
    void noticeStore.loadUnreadCount()
    void cartStore.initializeCart()
  } else {
    noticeStore.reset()
  }
})

watch(
  () => route.query.q,
  (q) => {
    searchKeyword.value = typeof q === 'string' ? q : ''
  },
)

/** 跳转访客首页（/） */
function goHome() {
  if (route.name === 'Home') return
  void router.push({ name: 'Home' })
}

function goOnboarding() {
  closeMobile()
  void router.push(currentOnboardingLocation())
}

function onSearchFocus() {
  if (!searchKeyword.value.trim()) return
}

function onSearchSubmit() {
  const q = searchKeyword.value.trim()
  // 与列表高级筛选联动：在产品页搜索时保留已选筛选条件
  const query: Record<string, string> = {}
  if (route.name === 'Products') {
    const keepKeys = [
      'category',
      'sub',
      'inStock',
      'bestseller',
      'freeShip',
      'preorder',
      'priceMin',
      'priceMax',
    ] as const
    for (const key of keepKeys) {
      const v = route.query[key]
      if (typeof v === 'string' && v) query[key] = v
    }
  }
  if (q) query.q = q
  void router.push({
    name: 'Products',
    query: Object.keys(query).length ? query : undefined,
  })
  closeMobile()
}

function closeMobile() {
  mobileMenuOpen.value = false
}

function goLogin() {
  closeMobile()
  void router.push({ name: 'Login' })
}

function goRegister() {
  closeMobile()
  const href = router.resolve({ name: 'Register' }).href
  window.open(href, '_blank', 'noopener,noreferrer')
}

function goDashboard() {
  closeMobile()
  void router.push({ name: 'Dashboard' })
}

function goCart() {
  closeMobile()
  void router.push({ name: 'Cart' })
}

function goOrders() {
  closeMobile()
  void router.push({ name: 'Orders' })
}

function goWallet() {
  closeMobile()
  void router.push({ name: 'Wallet' })
}

function goFavorites() {
  closeMobile()
  void router.push({ name: 'Dashboard', query: { tab: 'selection' } })
}

function goMessages() {
  closeMobile()
  void router.push({ name: 'Dashboard', query: { tab: 'messages' } })
}

function goAccount() {
  closeMobile()
  void router.push({ name: 'Dashboard', query: { tab: 'settings' } })
}

function goHelpCenter() {
  closeMobile()
  void router.push({ name: 'HelpCenter' })
}

async function handleLogout() {
  closeMobile()
  await userStore.logout()
  void router.push("/login")
}
</script>

<template>
  <div
    class="main-nav"
    :class="{
      'main-nav--compact': compact,
      'main-nav--compact-logo': compactLogo,
    }"
  >
    <div class="container main-nav__inner">
      <div
          class="main-nav__brand"
          role="link"
          tabindex="0"
          @click="goHome"
          @keyup.enter="goHome"
      >
        <div class="main-nav__logo">
          <BrandLogo />
        </div>
      </div>

      <div class="main-nav__search">
        <el-input
            v-model="searchKeyword"
            :placeholder="t('nav.searchPlaceholder')"
            size="large"
            clearable
            @focus="onSearchFocus"
            @keyup.enter="onSearchSubmit"
        >
          <template #prefix>
            <el-icon><Search /></el-icon>
          </template>
        </el-input>
      </div>

      <div class="main-nav__actions">
        <RouterLink
          v-if="showLocale"
          :to="{ name: 'HelpCenter' }"
          class="main-nav__help"
          :class="{ 'is-active': isHelpRoute }"
        >
          {{ t('header.helpCenter') }}
        </RouterLink>
        <LocaleSwitcher v-if="showLocale" class="main-nav__locale" />
        <template v-if="isOnboarding">
          <el-button type="primary" class="main-nav__btn-join" @click="goOnboarding">
            {{ t('nav.onboardingProgress') }}
          </el-button>
          <el-button class="main-nav__btn-login" @click="handleLogout">{{ t('nav.logout') }}</el-button>
        </template>
        <template v-else-if="isLoggedIn">
          <el-badge :value="favoritesStore.count" :hidden="!favoritesStore.count" :max="99">
            <el-button class="main-nav__icon-btn" @click="goFavorites">
              <el-icon :size="20"><Star /></el-icon>
            </el-button>
          </el-badge>
          <el-badge :value="cartStore.totalCount" :hidden="!cartStore.totalCount" :max="99">
            <el-button class="main-nav__icon-btn" @click="goCart">
              <el-icon :size="20"><ShoppingCart /></el-icon>
            </el-button>
          </el-badge>
          <el-badge :value="noticeStore.unreadCount" :hidden="!noticeStore.unreadCount" :max="99">
            <el-button class="main-nav__icon-btn" :title="t('nav.messages')" @click="goMessages">
              <el-icon :size="20"><Bell /></el-icon>
            </el-button>
          </el-badge>
          <el-dropdown trigger="click">
            <el-button class="main-nav__btn-user" round>
              <el-icon><User /></el-icon>
              <span class="main-nav__btn-text">{{ userStore.user?.nickname || t('nav.account') }}</span>
            </el-button>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item @click="goDashboard">{{ t('nav.dashboard') }}</el-dropdown-item>
                <el-dropdown-item @click="goOrders">{{ t('nav.myOrders') }}</el-dropdown-item>
                <el-dropdown-item @click="goWallet">{{ t('nav.wallet') }}</el-dropdown-item>
                <el-dropdown-item @click="goCart">{{ t('nav.cart') }}</el-dropdown-item>
                <el-dropdown-item @click="goFavorites">{{ t('nav.favorites') }}</el-dropdown-item>
                <el-dropdown-item @click="goMessages">{{ t('nav.messages') }}</el-dropdown-item>
                <el-dropdown-item @click="goAccount">{{ t('nav.accountSettings') }}</el-dropdown-item>
                <el-dropdown-item divided @click="handleLogout">{{ t('nav.logout') }}</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </template>
        <template v-else>
          <el-button class="main-nav__btn-login" @click="goLogin">{{ t('nav.login') }}</el-button>
          <el-button type="primary" class="main-nav__btn-join" @click="goRegister">
            {{ t('nav.joinNow') }}
          </el-button>
        </template>

        <el-button class="main-nav__hamburger" text @click="mobileMenuOpen = !mobileMenuOpen">
          <el-icon :size="24"><Menu /></el-icon>
        </el-button>
      </div>
    </div>

    <el-collapse-transition>
      <div v-show="mobileMenuOpen" class="main-nav__mobile">
        <el-input
            v-model="searchKeyword"
            :placeholder="t('nav.searchProducts')"
            @focus="onSearchFocus"
            @keyup.enter="onSearchSubmit"
        />
        <LocaleSwitcher class="main-nav__locale main-nav__locale--mobile" />
        <el-button class="main-nav__help-btn" block @click="goHelpCenter">
          {{ t('header.helpCenter') }}
        </el-button>
        <template v-if="isOnboarding">
          <el-button type="primary" block @click="goOnboarding">{{ t('nav.onboardingProgress') }}</el-button>
          <el-button class="main-nav__btn-login" block @click="handleLogout">{{ t('nav.logout') }}</el-button>
        </template>
        <template v-else-if="!isLoggedIn">
          <el-button class="main-nav__btn-login" block @click="goLogin">{{ t('nav.login') }}</el-button>
          <el-button type="primary" block @click="goRegister">{{ t('nav.joinNow') }}</el-button>
        </template>
        <template v-else>
          <el-button block @click="goDashboard">{{ t('nav.dashboard') }}</el-button>
          <el-button block @click="goOrders">{{ t('nav.myOrders') }}</el-button>
          <el-button block @click="goWallet">{{ t('nav.wallet') }}</el-button>
          <el-button block @click="goCart">
            {{ t('nav.cart') }}<template v-if="cartStore.totalCount"> ({{ cartStore.totalCount }})</template>
          </el-button>
          <el-button block @click="goFavorites">{{ t('nav.favorites') }}</el-button>
          <el-button block @click="goMessages">
            {{ t('nav.messages') }}<template v-if="noticeStore.unreadCount"> ({{ noticeStore.unreadCount }})</template>
          </el-button>
          <el-button block @click="goAccount">{{ t('nav.accountSettings') }}</el-button>
          <el-button class="main-nav__btn-login" block @click="handleLogout">{{ t('nav.logout') }}</el-button>
        </template>
      </div>
    </el-collapse-transition>
  </div>
</template>

<style scoped lang="scss">
.main-nav {
  background: #fff;
  border-bottom: 1px solid #eee;

  &__inner {
    display: flex;
    align-items: center;
    gap: 24px;
    padding: calc(12px + (1 - var(--header-collapse, 0)) * 3px) 15px;
  }

  &__brand {
    display: flex;
    align-items: center;
    gap: 12px;
    cursor: pointer;
    flex-shrink: 0;
  }

  &__logo {
    width: calc(56px + (1 - var(--header-collapse, 0)) * 64px);
    height: calc(56px + (1 - var(--header-collapse, 0)) * 64px);
    border-radius: 12px;
    overflow: hidden;
    flex-shrink: 0;
  }

  &--compact-logo &__logo {
    width: 56px;
    height: 56px;
  }


  &__search {
    flex: 1;
    max-width: 600px;
    margin: 0px 160px;
  }

  &__actions {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-shrink: 0;
  }

  &__help {
    margin-right: 8px;
    color: var(--text-secondary);
    text-decoration: none;
    font-size: 13px;
    font-weight: 600;
    white-space: nowrap;

    &:hover,
    &.is-active {
      color: var(--primary-blue);
    }
  }

  &__locale {
    margin-right: 4px;
  }

  &__locale--mobile {
    align-self: flex-end;
    padding: 4px 0;
  }

  &__btn-login {
    background: var(--accent-lime) !important;
    border-color: var(--accent-lime) !important;
    color: #000 !important;
    font-weight: 600;

    &:hover {
      filter: brightness(0.95);
    }
  }

  &__btn-join {
    background: var(--primary-blue) !important;
    border-color: var(--primary-blue) !important;
  }

  &__icon-btn {
    padding: 8px 10px;
  }

  &__btn-text {
    margin-left: 4px;
  }

  &__hamburger {
    display: none;
    min-width: 44px;
    min-height: 44px;
  }

  &__mobile {
    padding: 0 16px 16px;
    display: flex;
    flex-direction: column;
    gap: 8px;

    :deep(.el-button) {
      width: 100%;
      min-height: 44px;
      margin-left: 0;
    }
  }
}

@media (max-width: 992px) {
  .main-nav__search {
    display: none;
  }

  .main-nav__btn-text {
    display: none;
  }

  .main-nav__hamburger {
    display: inline-flex;
  }

  .main-nav__actions .el-button:not(.main-nav__hamburger) {
    display: none;
  }

  .main-nav__help,
  .main-nav__locale:not(.main-nav__locale--mobile) {
    display: none;
  }
}
</style>
