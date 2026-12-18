import type {Component} from 'vue'
import type {Router, RouteRecordRaw} from 'vue-router'
import type {AdminMenuNode} from '@/admin-console/api/auth'
import {normalizeAdminMenus, normalizeAdminPath} from '@/admin-console/utils/admin-menu'

const adminPageModules = import.meta.glob('/src/admin-console/pages/**/*.vue') as Record<
  string,
  () => Promise<{ default: Component }>
>

const registeredAdminRouteNames = new Set<string>()

function toUnixPath(value: string) {
  return value.replace(/\\/g, '/')
}

function stripVueSuffix(value: string) {
  return value.replace(/\.vue$/i, '')
}

export function normalizeComponentKey(componentKey?: string) {
  if (!componentKey) return ''
  let cleaned = toUnixPath(componentKey.trim())
  cleaned = stripVueSuffix(cleaned).replace(/^@\//, 'src/')
  cleaned = cleaned.replace(/^\/+/, '')
  if (cleaned.startsWith('src/')) return cleaned
  return `src/${cleaned}`
}

const legacyAdminComponentAliases: Record<string, string> = {
  AdminDashboard: '/src/admin-console/pages/DashboardPage.vue',
  AdminProductsList: '/src/admin-console/pages/products/ProductListPage.vue',
  AdminOrdersList: '/src/admin-console/pages/orders/OrderListPage.vue',
  AdminProductsRelated: '/src/admin-console/pages/products/ProductRelatedPage.vue',
  AdminProductsCategories: '/src/admin-console/pages/products/CategoryTreePage.vue',
  AdminProductsImport: '/src/admin-console/pages/products/ProductImportPage.vue',
  AdminProductsStockAdjust: '/src/admin-console/pages/products/StockAdjustPage.vue',
  AdminMarketingNew: '/src/admin-console/pages/marketing/MarketingNewPage.vue',
  AdminMarketingHot: '/src/admin-console/pages/marketing/MarketingHotPage.vue',
  AdminMarketingProfit: '/src/admin-console/pages/marketing/MarketingProfitPage.vue',
  AdminMarketingClearance: '/src/admin-console/pages/marketing/MarketingClearancePage.vue',
  AdminMarketingCategory: '/src/admin-console/pages/marketing/MarketingCategoryPage.vue',
  AdminMarketingCouponActivity: '/src/admin-console/pages/finance/CouponActivityPage.vue',
  AdminOrdersAfterSale: '/src/admin-console/pages/orders/AfterSaleOrdersPage.vue',
  AdminOrdersCancellation: '/src/admin-console/pages/orders/OrderCancellationPage.vue',
  AdminContentCategories: '/src/admin-console/pages/content/ContentCategoriesPage.vue',
  ContentCategoriesPage: '/src/admin-console/pages/content/ContentCategoriesPage.vue',
  AdminContentAgreements: '/src/admin-console/pages/content/AgreementsPage.vue',
  AdminContentArticles: '/src/admin-console/pages/content/ArticlesPage.vue',
  AdminContentNotices: '/src/admin-console/pages/content/NoticesPage.vue',
  AdminContentPrivacy: '/src/admin-console/pages/content/PrivacyPage.vue',
  AdminFinanceOverview: '/src/admin-console/pages/finance/FinanceOverviewPage.vue',
  AdminFinanceWalletOverview: '/src/admin-console/pages/finance/WalletOverviewPage.vue',
  AdminFinanceTransactions: '/src/admin-console/pages/finance/FinanceTransactionsPage.vue',
  AdminFinanceRechargeAudit: '/src/admin-console/pages/finance/RechargeAuditPage.vue',
  AdminFinanceWithdrawAudit: '/src/admin-console/pages/finance/WithdrawAuditPage.vue',
  AdminFinanceCouponGrantAudit: '/src/admin-console/pages/finance/CouponGrantAuditPage.vue',
  AdminFinanceCouponActivity: '/src/admin-console/pages/finance/CouponActivityPage.vue',
  AdminMembersList: '/src/admin-console/pages/members/MemberListPage.vue',
  AdminMembersDistributorList: '/src/admin-console/pages/members/AdminDistributorList.vue',
  AdminMembersDistributorAudit: '/src/admin-console/pages/members/DistributorAuditPage.vue',
  AdminMembersSupplierAudit: '/src/admin-console/pages/members/SupplierAuditPage.vue',
  AdminMembersCustomerSupport: '/src/admin-console/pages/cs/CustomerSupportPage.vue',
  AdminCsCustomerSupport: '/src/admin-console/pages/cs/CustomerSupportPage.vue',
  CustomerSupportPage: '/src/admin-console/pages/cs/CustomerSupportPage.vue',
  'src/admin-console/pages/members/CustomerSupportPage': '/src/admin-console/pages/cs/CustomerSupportPage.vue',
  'admin-console/pages/members/CustomerSupportPage': '/src/admin-console/pages/cs/CustomerSupportPage.vue',
  'src/admin-console/pages/cs/CustomerSupportPage': '/src/admin-console/pages/cs/CustomerSupportPage.vue',
  'admin-console/pages/cs/CustomerSupportPage': '/src/admin-console/pages/cs/CustomerSupportPage.vue',
  AdminPermissionsRoles: '/src/admin-console/pages/permissions/RoleListPage.vue',
  AdminPermissionsTree: '/src/admin-console/pages/permissions/PermissionControlPage.vue',
  AdminPermissionsData: '/src/admin-console/pages/permissions/DataPermissionPage.vue',
  AdminSettingsLang: '/src/admin-console/pages/settings/LanguageManagementPage.vue',
  AdminSettingsTranslate: '/src/admin-console/pages/settings/TranslationStoragePage.vue',
  AdminMailTmpPage: '/src/admin-console/pages/settings/MailTmpPage.vue',
  AdminSettingsSeo: '/src/admin-console/pages/settings/SeoSettingsPage.vue',
  SeoSettingsPage: '/src/admin-console/pages/settings/SeoSettingsPage.vue',
  AdminSettingsPayment: '/src/admin-console/pages/settings/PaymentSettingsPage.vue',
  AdminSettingsCurrency: '/src/admin-console/pages/settings/CurrencySettingsPage.vue',
  AdminSettingsFx: '/src/admin-console/pages/settings/FxRatePage.vue',
}

function collectComponentLookups(componentKey?: string) {
  const raw = toUnixPath(componentKey?.trim() ?? '')
  if (!raw) return []
  const normalized = normalizeComponentKey(raw)
  const withoutSrc = normalized.replace(/^src\//, '')
  const fileName = stripVueSuffix(raw.split('/').pop() || '')
  return [...new Set([
    raw,
    stripVueSuffix(raw),
    normalized,
    `/${normalized}`,
    `/${normalized}.vue`,
    `${normalized}.vue`,
    withoutSrc,
    `/${withoutSrc}`,
    `/${withoutSrc}.vue`,
    fileName,
  ].filter(Boolean))]
}

function resolveFromGlob(lookup: string) {
  const unix = toUnixPath(lookup)
  const trimmed = unix.replace(/^\/+/, '')
  return (
    adminPageModules[lookup] ??
    adminPageModules[unix] ??
    adminPageModules[`/${trimmed}`] ??
    adminPageModules[`/${trimmed}.vue`] ??
    adminPageModules[`${stripVueSuffix(unix)}.vue`] ??
    null
  )
}

function resolveByModuleSuffix(componentKey?: string) {
  const raw = toUnixPath(componentKey?.trim() ?? '')
  if (!raw) return null

  const suffixes = [
    `${stripVueSuffix(normalizeComponentKey(raw).replace(/^src\//, ''))}.vue`,
    `${stripVueSuffix(raw.replace(/^@\//, '').replace(/^\/?src\//, ''))}.vue`,
    `${stripVueSuffix(raw.split('/').pop() || '')}.vue`,
  ]
    .map((item) => item.replace(/^\/+/, '').toLowerCase())
    .filter((item) => item.length > 4)

  for (const [key, loader] of Object.entries(adminPageModules)) {
    const unix = toUnixPath(key).toLowerCase()
    if (suffixes.some((suffix) => unix === suffix || unix.endsWith(`/${suffix}`))) {
      return loader
    }
  }
  return null
}

export function resolveAdminComponent(componentKey?: string) {
  const lookups = collectComponentLookups(componentKey)
  for (const lookup of lookups) {
    const fromGlob = resolveFromGlob(lookup)
    if (fromGlob) return fromGlob

    const alias = legacyAdminComponentAliases[lookup] || legacyAdminComponentAliases[normalizeComponentKey(lookup)]
    if (alias) {
      const fromAlias = adminPageModules[alias] ?? resolveFromGlob(alias)
      if (fromAlias) return fromAlias
    }
  }

  return resolveByModuleSuffix(componentKey)
}

function resolveMenuComponent(menu: AdminMenuNode) {
  const keys = [menu.component, menu.componentKey]
    .map((value) => String(value ?? '').trim())
    .filter(Boolean)
  for (const key of keys) {
    const resolved = resolveAdminComponent(key)
    if (resolved) return resolved
  }
  return null
}

export function listAdminComponentOptions() {
  const options = new Set<string>()
  Object.keys(adminPageModules).forEach((key) => {
    const unix = toUnixPath(key)
    const marker = 'admin-console/pages/'
    const index = unix.indexOf(marker)
    if (index < 0) return
    const option = stripVueSuffix(unix.slice(index))
    if (option.endsWith('/AdminLayout') || option.endsWith('/ModulePage')) return
    options.add(option)
  })
  return [...options].sort()
}

function toAdminChildPath(path?: string) {
  const normalized = normalizeAdminPath(path)
  if (!normalized.startsWith('/admin/')) return ''
  return normalized.replace(/^\/admin\/?/, '')
}

function buildAdminRoute(menu: AdminMenuNode): RouteRecordRaw | null {
  const path = toAdminChildPath(menu.path || menu.apppath)
  const component = resolveMenuComponent(menu)
  if (!path || !component) {
    return null
  }

  const routeName = `AdminDynamic:${menu.id ?? path}`
  return {
    path,
    name: routeName,
    component,
    meta: {
      title: menu.name || '管理后台',
      requiresAuth: true,
      bare: true,
    },
  }
}

export function resetAdminDynamicRoutes(router: Router) {
  registeredAdminRouteNames.forEach((name) => {
    if (router.hasRoute(name)) {
      router.removeRoute(name)
    }
  })
  registeredAdminRouteNames.clear()
}

export function registerAdminDynamicRoutes(router: Router, menus: AdminMenuNode[] = []) {
  const nextNames = new Set<string>()
  const currentName = router.currentRoute.value.name

  const walk = (list: AdminMenuNode[]) => {
    list.forEach((menu) => {
      const route = buildAdminRoute(menu)
      if (route?.name) {
        const name = String(route.name)
        nextNames.add(name)
        if (router.hasRoute(name)) {
          if (name !== currentName) {
            router.removeRoute(name)
            router.addRoute('AdminRoot', route)
          }
        } else {
          router.addRoute('AdminRoot', route)
        }
      }

      if (menu.children?.length) {
        walk(menu.children)
      }
    })
  }

  walk(normalizeAdminMenus(menus))

  registeredAdminRouteNames.forEach((name) => {
    if (!nextNames.has(name) && name !== currentName && router.hasRoute(name)) {
      router.removeRoute(name)
    }
  })
  registeredAdminRouteNames.clear()
  nextNames.forEach((name) => registeredAdminRouteNames.add(name))
}
