import {createRouter, createWebHistory, type RouteRecordRaw} from 'vue-router'
import {useUserStore} from '@/stores/user'
import {currentOnboardingLocation,} from '@/constants/onboarding'

import i18n from '@/i18n'
import {applyCanonicalAndHreflang, applyRouteSeo, applyStandalonePageTitle, refreshStandalonePageTitle} from '@/composables/useSeo'
import {isZhPublicPath, notePublicPath, shouldPrefixZh, toZhPath} from '@/utils/hreflang'
import {DISTRIBUTOR_ENTRY_FEE_AUD} from '@/constants/onboarding'
import {HELP_PAGE_TITLE, HOME_PAGE_TITLE, pricingPageTitle} from '@/utils/pageTitles'
import {fallbackPublicPath} from '@/utils/seoDocument'

const routes: RouteRecordRaw[] = [
  {
    path: '/',
    alias: '/zh',
    component: () => import('@/layouts/DefaultLayout.vue'),
    children: [
      {
        path: '',
        name: 'Home',
        component: () => import('@/pages/Home.vue'),
        meta: { titleKey: 'route.home' },
      },
      {

        path: 'products',
        name: 'Products',
        component: () => import('@/pages/Products.vue'),
        meta:  { titleKey: 'route.products' },
      },
      {
        path: 'product/:id',
        name: 'ProductDetail',
        component: () => import('@/pages/ProductDetail.vue'),
        meta: { titleKey: 'route.productDetail' },
      },
      {
        path: 'category/:slug',
        name: 'Category',
        component: () => import('@/pages/Products.vue'),
        meta: { titleKey: 'route.category' },
      },
      {
        path: 'pricing',
        name: 'Pricing',
        component: () => import('@/pages/Pricing.vue'),
        meta: { titleKey: 'route.pricing' },
      },
      {
        path: 'dashboard',
        name: 'Dashboard',
        component: () => import('@/pages/Dashboard.vue'),
        meta: { titleKey: 'route.dashboard', requiresAuth: true },
      },
      {
        path: 'cart',
        name: 'Cart',
        component: () => import('@/pages/Cart.vue'),
        meta:  { titleKey: 'route.cart', requiresAuth: true },
      },
      {
        path: 'orders',
        name: 'Orders',
        component: () => import('@/pages/Orders.vue'),
        meta:  { titleKey: 'route.orders', requiresAuth: true },
      },
      {
        path: 'wallet',
        name: 'Wallet',
        component: () => import('@/pages/Wallet.vue'),
        meta: { titleKey: 'route.wallet', requiresAuth: true },
      },
      {
        path: 'order/payment/success',
        name: 'OrderPaymentSuccess',
        component: () => import('@/pages/OrderPaymentSuccess.vue'),
        meta: { titleKey: 'route.orderPaymentSuccess', requiresAuth: true },
      },
      {
        path: 'order/:id',
        name: 'OrderDetail',
        component: () => import('@/pages/OrderDetail.vue'),
        meta:  { titleKey: 'route.orderDetail', requiresAuth: true },
      },
      {
        path: 'favorites',
        redirect: { name: 'Dashboard', query: { tab: 'selection' } },
      },
      {
        path: 'footprint',
        redirect: { name: 'Dashboard', query: { tab: 'footprint' } },
      },
      {
        path: 'account',
        name: 'Account',
        redirect: { name: 'Dashboard', query: { tab: 'settings' } },
      },
      {
        path: 'bills',
        redirect: { name: 'Dashboard', query: { tab: 'bills' } },
      },
      {
        path: 'about',
        name: 'About',
        component: () => import('@/pages/About.vue'),
        meta: { titleKey: 'route.about' },
      },
      {
        path: 'help',
        name: 'HelpCenter',
        component: () => import('@/components/help/helpcenter.vue'),
        meta: { titleKey: 'route.helpCenter' },
      },
      {
          path: 'help/category/:categoryCode',
          name: 'HelpCategory',
          component: () => import('@/components/help/HelpArticleListPage.vue'),
          props: (route) => ({
              categoryCode: String(route.params.categoryCode),
              categoryName: route.query.categoryName ? String(route.query.categoryName) : '',
          }),
          meta: { titleKey: 'route.helpCategory' },
      },
      {
        path: 'help/article/:id',
        name: 'HelpArticleDetail',
        component: () => import('@/components/help/HelpArticleDetail.vue'),
        meta: { titleKey: 'route.helpArticle' },
      },
        {
            path: 'help/:pathMatch(.*)*',
            redirect: '/help',
        },
        {
            // policyKey 为语义化 slug（/legal/policy/privacy-policy），历史数字 id 仍可访问并会被替换为 slug
            path: 'legal/policy/:policyKey',
            name: 'LegalPolicy',
            component: () => import('@/pages/legal/PolicyDetail.vue'),
            meta: {titleKey: 'route.legalPolicy'},
        },
    ],
  },
  {
    path: '/login',
    alias: '/zh/login',
    name: 'Login',
    component: () => import('@/pages/Login.vue'),
    meta: { titleKey: 'route.login', guestOnly: true, bare: true },
  },
  {
    path: '/forgot-password',
    alias: '/zh/forgot-password',
    name: 'ForgotPassword',
    component: () => import('@/pages/ForgotPassword.vue'),
    meta: { titleKey: 'route.forgotPassword', guestOnly: true, bare: true },
  },
  {
    path: '/admin/login',
    name: 'AdminLogin',
    component: () => import('@/pages/AdminLogin.vue'),
    meta: { titleKey: 'route.adminLogin', guestOnly: true, bare: true },
  },
  {
    path: '/admin/forgot-password',
    name: 'AdminForgotPassword',
    component: () => import('@/pages/AdminForgotPassword.vue'),
    meta: { titleKey: 'route.adminForgotPassword', guestOnly: true, bare: true },
  },
  {
    path: '/register',
    alias: '/zh/register',
    name: 'Register',
    component: () => import('@/pages/Register.vue'),
    meta:  { titleKey: 'route.register', guestOnly: true, bare: true },
  },
  {
    path: '/register/status',
    alias: '/zh/register/status',
    name: 'RegisterStatus',
    component: () => import('@/pages/RegisterStatus.vue'),
    meta: { titleKey: 'route.registerStatus', bare: true },
  },
  {
    path: '/register/payment/success',
    alias: '/zh/register/payment/success',
    name: 'RegisterPaymentSuccess',
    component: () => import('@/pages/RegisterPaymentSuccess.vue'),
    meta: { titleKey: 'route.registerPaymentSuccess', bare: true },
  },
  {
    path: '/register/payment/fail',
    alias: '/zh/register/payment/fail',
    name: 'RegisterPaymentFail',
    component: () => import('@/pages/RegisterPaymentFail.vue'),
    meta: { titleKey: 'route.registerPaymentFail', bare: true },
  },
  {
    path: '/admin',
    name: 'AdminRoot',
    component: () => import('@/admin-console/pages/AdminLayout.vue'),
    meta: { titleKey: 'route.admin', requiresAuth: true, bare: true },
  },

  {
    path: '/:pathMatch(.*)*',
    name: 'NotFound',
    redirect: (to) => fallbackPublicPath(to.path),
  },
]

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
  scrollBehavior: () => ({ top: 0 }),
})

router.beforeEach(async (to) => {
  notePublicPath(to.path)
  if (shouldPrefixZh(to.path)) {
    return { path: toZhPath(to.path), query: to.query, hash: to.hash, replace: true }
  }

  const userStore = useUserStore()

  const isAdminRoute = to.path.startsWith('/admin')
  if (!isAdminRoute) {
    const pathLocale = isZhPublicPath(to.path) ? 'zh-CN' : 'en-US'
    // 语言以当前窗口的 URL 为准，不写入共享的 APP_LOCALE，避免和其他窗口互相刷新。
    if (i18n.global.locale.value !== pathLocale) {
      i18n.global.locale.value = pathLocale
    }
    document.documentElement.lang = pathLocale === 'zh-CN' ? 'zh-CN' : 'en-AU'
  }

  if (isAdminRoute && !userStore.adminInitialized) {
    await userStore.fetchAdminMe()
  } else if (!isAdminRoute && !userStore.distributorInitialized) {
    await userStore.fetchMe()
  }

  // 未开通分销权限：前台按游客浏览（含商品详情）；控制台/购物车/订单仍需完成入驻
  if (!isAdminRoute && userStore.isOnboardingIncomplete && to.meta.requiresAuth) {
    return currentOnboardingLocation()
  }

  // 2. 已登录用户访问登录/注册页，重定向到对应的首页
  if (to.meta.guestOnly) {
    if (isAdminRoute && userStore.isAdminAuthenticated) {
      return { path: userStore.getFirstAdminPath() }
    }
    if (!isAdminRoute && userStore.isDistributorActive) {
      return { name: 'Home' }
    }
  }

  // 3. 需要认证但未登录，跳转到对应的登录页
  if (to.meta.requiresAuth) {
    if (isAdminRoute && !userStore.isAdminAuthenticated) {
      return {
        name: 'AdminLogin',
        query: { redirect: to.fullPath },
      }
    }
    if (!isAdminRoute && !userStore.isDistributorAuthenticated) {
      return {
        name: 'Login',
        query: { redirect: to.fullPath },
      }
    }
  }

  if (isAdminRoute && /^\/admin\/?$/.test(to.path)) {
    return { path: userStore.getFirstAdminPath() }
  }

  if (isAdminRoute && userStore.isAdminAuthenticated && !userStore.canAccessAdminPath(to.path)) {
    return { path: userStore.getFirstAdminPath() }
  }

  // 4. 设置页面标题 / SEO meta。标题文案走 i18n，后缀走 SEO 配置，不再写死中文或品牌名。
  // Products / Category / ProductDetail / LegalPolicy 标题由页面动态设置，避免守卫异步覆盖
  const pageOwnsTitle =
    to.name === 'Products' ||
    to.name === 'Category' ||
    to.name === 'ProductDetail' ||
    to.name === 'LegalPolicy'
  const locale = String(i18n.global.locale.value)
  const baseTitle = to.meta.titleKey
    ? String(i18n.global.t(String(to.meta.titleKey)))
    : typeof to.meta.title === 'string'
      ? to.meta.title
      : ''
  const fixedTitle =
    to.name === 'Home'
      ? HOME_PAGE_TITLE
      : to.name === 'HelpCenter'
        ? HELP_PAGE_TITLE
        : to.name === 'Pricing'
          ? pricingPageTitle(DISTRIBUTOR_ENTRY_FEE_AUD)
          : ''

  if (fixedTitle) {
    document.title = fixedTitle
  } else if (!pageOwnsTitle && baseTitle) {
    applyStandalonePageTitle(baseTitle, locale)
  }

  if (isAdminRoute) {
    if (baseTitle) void refreshStandalonePageTitle(baseTitle, locale)
    applyCanonicalAndHreflang(to.path, false)
  } else {
    void applyRouteSeo(to.name, locale, to.query as Record<string, unknown>, baseTitle, to.fullPath)
  }
  return true
})

export default router
