<script setup lang="ts">
import {computed, nextTick, onMounted, ref, watch} from 'vue'
import {useRoute, useRouter} from 'vue-router'
import {getMarketingCategories} from '@/api/categories'
import type {MarketingBadgeType, MarketingCategoryItem} from '@/types/catalog'
import {resolveMarketingCategoryLabel} from '@/utils/marketingCategory'
import {useI18n} from 'vue-i18n'

const {t, locale} = useI18n()

interface TabItem {
  key: string
  label: string
  badge?: string
  badgeType?: MarketingBadgeType
  to: { name: string; query?: Record<string, string> }
}

const router = useRouter()
const route = useRoute()
const activeKey = ref<string | null>(null)
const rawMarketingCategories = ref<MarketingCategoryItem[]>([])

const FALLBACK_MARKETING_TABS = computed<MarketingCategoryItem[]>(() => [
  {id: 'all', cateName: t('home.tabAll'), cateCode: 'all'},
])

/** 登录/注册等页面不展示 Tab 高亮 */
const NO_TAB_HIGHLIGHT_ROUTES = new Set(['Login', 'Register', 'RegisterStatus', 'AdminLogin'])
const NO_TAB_HIGHLIGHT_PATHS = /^\/(login|register|register\/status|admin\/login)(\/|$)/

function isNoTabHighlightRoute() {
  const routeName = route.name as string | undefined
  return (
    (routeName && NO_TAB_HIGHLIGHT_ROUTES.has(routeName)) ||
    NO_TAB_HIGHLIGHT_PATHS.test(route.path)
  )
}

function buildTabs(marketingCategories: MarketingCategoryItem[]): TabItem[] {
  const seen = new Set<string>()
  const result: TabItem[] = []

  for (const item of marketingCategories) {
    const cateCode = item.cateCode?.trim()
    if (!cateCode) continue

    const key = cateCode.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    result.push(mapMarketingTab({...item, cateCode}))
  }
  return result
}

function mapMarketingTab(item: MarketingCategoryItem): TabItem {
  return {
    key: item.cateCode,
    label: resolveMarketingCategoryLabel(item, locale.value),
    to: {name: 'Products', query: {filter: item.cateCode}},
    badge: item.badge,
    badgeType: item.badgeType,
  }
}

const tabs = computed<TabItem[]>(() => {
  const source = rawMarketingCategories.value.length > 0
      ? rawMarketingCategories.value
      : FALLBACK_MARKETING_TABS.value
  return [...buildTabs(source)]
})

function syncActiveFromRoute() {
  const routeName = route.name as string | undefined

  if (isNoTabHighlightRoute()) {
    activeKey.value = null
    return
  }

  if (routeName === 'Home') {
    activeKey.value = 'all'
    return
  }

  const isProductsRoute = routeName === 'Products' || routeName === 'Category'
  if (!isProductsRoute) {
    activeKey.value = null
    return
  }

  const filter = route.query.filter as string | undefined
  const category = route.query.category as string | undefined

  if (filter) {
    const match = tabs.value.find((tab) => tab.to.query?.filter === filter)
    activeKey.value = match?.key ?? null
    return
  }

  if (!category && routeName === 'Products') {
    activeKey.value = 'all'
    return
  }

  activeKey.value = null
}

async function initMarketingCategories() {
  try {
    const marketingCategories = await getMarketingCategories(1)
    rawMarketingCategories.value = marketingCategories.filter((item) => Boolean(item?.cateCode?.trim()))
  } catch {
    rawMarketingCategories.value = []
  }
  syncActiveFromRoute()
  await nextTick()
  window.dispatchEvent(new Event('resize'))
}

function handleTabClick(tab: TabItem) {
  activeKey.value = tab.key
  void router.push(tab.to)
}

onMounted(() => {
  void initMarketingCategories()
})

watch(
  () => [route.path, route.name, route.query.filter, route.query.category] as const,
  () => syncActiveFromRoute(),
    {immediate: true},
)

watch(locale, () => syncActiveFromRoute())
</script>

<template>
  <nav class="category-tabs">
    <div class="container category-tabs__scroll">
      <button
        v-for="tab in tabs"
        :key="tab.key"
        type="button"
        class="category-tabs__item"
        :class="{'is-active': activeKey === tab.key}"
        @click="handleTabClick(tab)"
      >
        {{ tab.label }}
        <el-tag
          v-if="tab.badge"
          :type="tab.badgeType"
          size="small"
          effect="dark"
          round
          class="category-tabs__badge"
        >
          <el-icon>
            <component :is="tab.badge"/>
          </el-icon>
        </el-tag>
      </button>
    </div>
  </nav>
</template>

<style scoped lang="scss">
.category-tabs {
  background: #fff;
  border-bottom: 1px solid #eee;

  &__scroll {
    display: flex;
    align-items: center;
    gap: 2px;
    padding: 4px 16px;
    overflow-x: auto;
    scroll-snap-type: x proximity;
    scrollbar-width: none;

    &::-webkit-scrollbar {
      display: none;
    }
  }

  &__item {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    flex-shrink: 0;
    scroll-snap-align: start;
    border: none;
    background: transparent;
    padding: 6px 12px;
    border-radius: 6px;
    font-size: var(--font-size-md);
    font-weight: 700;
    line-height: 20px;
    color: #000;
    cursor: pointer;
    transition:
      background 0.2s ease,
      color 0.2s ease;

    &:hover {
      background: #D2FF40;
    }

    &.is-active {
      background: var(--accent-lime);
      color: #000;
    }
  }

  &__badge {
    height: 18px;
    padding: 0 5px;
    border: none;
  }
}
</style>
