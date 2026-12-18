<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  advancedFiltersToQuery,
  PRODUCT_PAGE_SIZES,
  useProductList,
} from '@/composables/useProductList'
import ProductCard from '@/components/product/ProductCard.vue'
import ProductFilterSidebar from '@/components/products/ProductFilterSidebar.vue'
import ProductListToolbar from '@/components/products/ProductListToolbar.vue'
import { useUserStore } from '@/stores/user'
import { useProductAccess } from '@/composables/useProductAccess'
import { ElLoading, ElMessage } from 'element-plus'
import { batchDownloadSkuAssets } from '@/api/products'
import { getMarketingCategories, getSeoSkuCategoryTree } from '@/api/categories'
import { mapProductCardList } from '@/utils/productCard'
import { resolveMarketingCategoryLabel } from '@/utils/marketingCategory'
import type { MarketingCategoryItem, ProductAdvancedFilters as AdvancedFilters, SkuCategoryItem } from '@/types/catalog'
import { useFavoritesStore } from '@/stores/favorites'
const route = useRoute()
const router = useRouter()
const userStore = useUserStore()
const { canViewDistributorInfo, browseModeTitle, browseModeDesc } = useProductAccess()
import { useI18n } from 'vue-i18n'
import { useSeo } from '@/composables/useSeo'
import {
  buildCategorySeoPath,
  canonicalCategoryLabel,
  categorySeoLocation,
  findCategoryBySeoKey,
  humanizeCategorySlug,
} from '@/utils/seoLinks'
import {CATALOG_PAGE_HEADING, categoryPageHeading} from '@/utils/pageTitles'
import {resolvePublicPath} from '@/utils/hreflang'
const favoritesStore = useFavoritesStore()
const { t, locale } = useI18n()
const { ensureLoaded: ensureSeoLoaded, applyCategorySeo, applyProductsListSeo, localeConfig } = useSeo()
const {
  loading,
  products,
  total,
  page,
  pageSize,
  sort,
  categorySlug,
  filter,
  keyword,
  pageTitle,
  onPageSizeChange,
  setPage,
} = useProductList(route)

const viewMode = ref<'grid' | 'list'>('grid')
const selectedIds = ref<Set<string>>(new Set())
/** 顶部菜单营销分类（locationType=1） */
const topMenuCategories = ref<MarketingCategoryItem[]>([])
/** 游客页营销分类（locationType=2），作标题兜底 */
const guestMarketingCategories = ref<MarketingCategoryItem[]>([])
const skuCategoryTree = ref<SkuCategoryItem[]>([])

const cardProducts = computed(() => mapProductCardList(products.value))

const subSlug = computed(() => (route.query.sub as string) || undefined)
const isFilterMode = computed(() => Boolean(filter.value))

function findSkuCategoryNode(id: string | undefined): SkuCategoryItem | undefined {
  return findCategoryBySeoKey(skuCategoryTree.value, id)
}

function findSkuCategoryName(id: string | undefined): string | undefined {
  return findSkuCategoryNode(id)?.cateName
}

function officialCategoryName(label?: string): string {
  return canonicalCategoryLabel(label, skuCategoryTree.value)
}

/** 类目规范 URL：按 SEO 配置 regenerate，合并 ?category= 与旧 slug 形态 */
function resolveCategoryCanonicalPath(categoryKey: string | undefined): string {
  const node = findSkuCategoryNode(categoryKey)
  if (node) {
    return buildCategorySeoPath({
      id: node.id,
      cateCode: node.cateCode,
      name: node.cateName,
      cateName: node.cateName,
    })
  }
  if (route.name === 'Category') return route.path
  return '/products'
}

function resolveTopMenuTitle(code: string): string | undefined {
  const normalized = code.trim().toLowerCase()
  const pools = [...topMenuCategories.value, ...guestMarketingCategories.value]
  const item = pools.find((category) => category.cateCode?.trim().toLowerCase() === normalized)
  if (!item) return undefined
  return resolveMarketingCategoryLabel(item, locale.value) || undefined
}

const isPlainCatalog = computed(
  () => route.name === 'Products' && !filter.value && !categorySlug.value && !keyword.value,
)

const currentListTitle = computed(() => {
  const code = filter.value?.trim()
  if (code) {
    // 顶部菜单 / 营销分类动态标题
    const marketingTitle = officialCategoryName(resolveTopMenuTitle(code))
    if (marketingTitle) return marketingTitle

    // 内置筛选（如 recentlyView / ranking），即使不在营销分类里也要正确展示
    const builtin: Record<string, string> = {
      all: t('products.allProducts'),
      new: t('products.filterNew'),
      ranking: t('products.filterRanking'),
      profit: t('products.filterProfit'),
      exclusive: t('products.filterExclusive'),
      clearance: t('products.filterClearance'),
      recentlyView: t('home.recentlyViewed'),
    }
    const builtinTitle = builtin[code] || builtin[code.toLowerCase()]
    if (builtinTitle) return builtinTitle
  }

  // 侧边栏 /category/{slug}。游客的登录类目树是空的，名称来自公开 SEO 类目树。
  if (categorySlug.value || route.name === 'Category') {
    const skuName = officialCategoryName(findSkuCategoryName(categorySlug.value))
    if (skuName) return skuName
    const marketingName = officialCategoryName(
      resolveTopMenuTitle(categorySlug.value || '') ||
      resolveTopMenuTitle(String(route.params.slug || '')),
    )
    if (marketingName) return marketingName
    const fromSlug = officialCategoryName(
      humanizeCategorySlug(String(route.params.slug || categorySlug.value || '')),
    )
    if (fromSlug) return fromSlug
  }

  if (!canViewDistributorInfo.value && !keyword.value) {
    return t('home.categoryNavTitle')
  }

  // 无筛选时：优先 SEO 配置的列表页标题
  if (!code && !categorySlug.value && !keyword.value) {
    const seoTitle = localeConfig.value?.productsTitle?.trim()
    if (seoTitle) return seoTitle
  }

  return pageTitle.value
})

const isCategoryView = computed(() => {
  if (route.name === 'Category' || categorySlug.value) return true
  const code = filter.value?.trim()
  return Boolean(code && resolveTopMenuTitle(code))
})

const pageHeading = computed(() => {
  if (isPlainCatalog.value) return CATALOG_PAGE_HEADING
  if (isCategoryView.value) {
    const heading = categoryPageHeading(officialCategoryName(currentListTitle.value))
    if (heading) return heading
  }
  return currentListTitle.value
})

function buildQuery(patch: Record<string, string | undefined>) {
  const query: Record<string, string> = {}
  for (const [k, v] of Object.entries(route.query)) {
    if (typeof v === 'string') query[k] = v
  }
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) delete query[k]
    else query[k] = v
  }
  return query
}

function onSelectCategory(payload?: {id: string; cateCode?: string; cateName?: string}) {
  if (!payload?.id) {
    void router.push({
      name: 'Products',
      query: buildQuery({
        category: undefined,
        sub: undefined,
        page: undefined,
      }),
    })
    return
  }
  void router.push({
    ...categorySeoLocation({
      id: payload.id,
      name: payload.cateName,
      cateCode: payload.cateCode,
      cateName: payload.cateName,
    }),
    query: buildQuery({
      category: undefined,
      sub: undefined,
      page: undefined,
      filter: undefined,
    }),
  })
}

function onAdvancedFiltersApply(value: AdvancedFilters) {
  void router.push({
    name: 'Products',
    query: buildQuery({
      ...advancedFiltersToQuery(value),
      page: undefined,
    }),
  })
}

function onSortChange(v: string) {
  sort.value = v as typeof sort.value
}

function onPageChange(p: number) {
  setPage(p)
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

function onSizeChange(size: number) {
  onPageSizeChange(size)
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

function toggleSelect(id: string) {
  const next = new Set(selectedIds.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  selectedIds.value = next
}

function toggleSelectAll() {
  if (selectedIds.value.size === products.value.length && products.value.length > 0) {
    selectedIds.value = new Set()
  } else {
    selectedIds.value = new Set(products.value.map((p) => p.id))
  }
}

function addSelectedToCart() {
  if (!userStore.isAuthenticated) {
    void router.push({ name: 'Login', query: { redirect: route.fullPath } })
    return
  }

  const selected = products.value.filter((p) => selectedIds.value.has(p.id))
  const addedCount = favoritesStore.batchAdd(selected)

  selectedIds.value = new Set()
  ElMessage.success(t('products.addToFavoriteListSuccess', { count: addedCount }))
}

async function downloadSelected() {
  if (!userStore.isAuthenticated) {
    void router.push({ name: 'Login', query: { redirect: route.fullPath } })
    return
  }
  if (selectedIds.value.size === 0) return

  const selected = products.value.filter((p) => selectedIds.value.has(p.id))
  const skuIds = selected.map((p) => p.id)

  const loadingInst = ElLoading.service({
    lock: true,
    text:  t('products.downloading'),
  })
  try {
    await batchDownloadSkuAssets(skuIds)
    ElMessage.success(t('products.downloadSuccess', { count: skuIds.length }))
    selectedIds.value = new Set()
  } catch {
    ElMessage.error(t('products.downloadFailed') + t('common.retryLater'))
  } finally {
    loadingInst.close()
  }
}

watch(
  () => {
    route.fullPath
  },
  () => {
    selectedIds.value = new Set()
  },
)

watch(
  () => [canViewDistributorInfo.value, route.query.category, route.query.sub] as const,
  () => {
    if (canViewDistributorInfo.value) return
    if (!route.query.category && !route.query.sub) return
    const query = { ...route.query }
    delete query.category
    delete query.sub
    void router.replace({ name: 'Products', query })
  },
  { immediate: true },
)

async function loadMarketingCategories() {
  const [topMenu, guestPage] = await Promise.all([
    getMarketingCategories(1).catch(() => [] as MarketingCategoryItem[]),
    getMarketingCategories(2).catch(() => [] as MarketingCategoryItem[]),
  ])
  topMenuCategories.value = topMenu.filter((item) => Boolean(item?.cateCode?.trim()))
  guestMarketingCategories.value = guestPage.filter((item) => Boolean(item?.cateCode?.trim()))
}

async function loadSkuCategoryTree() {
  try {
    // 登录态类目树对游客返回空数组，标题必须用公开 SEO 类目树才能填入真实品类名
    skuCategoryTree.value = await getSeoSkuCategoryTree()
  } catch {
    skuCategoryTree.value = []
  }
}

function syncCategoryFriendlyPath() {
  if (!categorySlug.value || !skuCategoryTree.value.length) return
  const canonical = resolveCategoryCanonicalPath(categorySlug.value)
  if (!canonical.startsWith('/category/')) return
  const hasLegacyQuery = Boolean(route.query.category)
  if (route.path === canonical && !hasLegacyQuery) return
  void router.replace({
    path: canonical,
    query: buildQuery({
      category: undefined,
      sub: undefined,
      filter: undefined,
    }),
  }).catch(() => {})
}

function redirectUnknownCategory() {
  if (route.name !== 'Category') return false
  if (!skuCategoryTree.value.length) return false
  const key = categorySlug.value || String(route.params.slug || '')
  if (findSkuCategoryNode(key)) return false
  void router.replace(resolvePublicPath('/')).catch(() => {})
  return true
}

function syncListSeoTitle() {
  if (redirectUnknownCategory()) return
  const title = currentListTitle.value?.trim()
  if (!title) return
  const name = route.name
  const marketingCategory = filter.value ? resolveTopMenuTitle(filter.value) : undefined
  const isCategoryPage = name === 'Category' || Boolean(categorySlug.value) || Boolean(marketingCategory)
  if (isCategoryPage) {
    const categoryName = officialCategoryName(marketingCategory || title)
    if (!categoryName) return
    if (categorySlug.value || name === 'Category') syncCategoryFriendlyPath()
    applyCategorySeo(categoryName, route.fullPath)
    return
  }
  if (name === 'Products') {
    applyProductsListSeo(title, route.fullPath)
  }
}

watch(canViewDistributorInfo, () => {
  void loadMarketingCategories()
  void loadSkuCategoryTree()
})

watch(
  () => [
    route.name,
    route.fullPath,
    currentListTitle.value,
    locale.value,
    categorySlug.value,
    filter.value,
    topMenuCategories.value.length,
    guestMarketingCategories.value.length,
    skuCategoryTree.value.length,
  ] as const,
  async () => {
    await ensureSeoLoaded()
    syncListSeoTitle()
  },
  {immediate: true},
)

onMounted(() => {
  void favoritesStore.loadFavorites()
  void loadMarketingCategories().then(() => syncListSeoTitle())
  void loadSkuCategoryTree().then(() => syncListSeoTitle())
})
</script>

<template>
  <div class="products-page">
    <div class="products-page__inner">
      <el-breadcrumb separator="/" class="products-page__crumb">
        <el-breadcrumb-item :to="{ name: 'Home' }">{{ t('products.breadcrumbHome') }}</el-breadcrumb-item>
        <el-breadcrumb-item>{{ currentListTitle }}</el-breadcrumb-item>
      </el-breadcrumb>
      <header class="products-page__head">
        <h1>{{ pageHeading }}</h1>
      </header>
      <div class="products-page__layout">
        <ProductFilterSidebar
          v-if="canViewDistributorInfo && !isFilterMode"
          :category-slug="categorySlug"
          :sub-slug="subSlug"
          :show-category-nav="!filter"
          :q="keyword"
          @select-category="onSelectCategory"
        />

        <div class="products-page__main" :class="{ 'products-page__main--full': isFilterMode || !canViewDistributorInfo }">
          <el-alert
            v-if="!canViewDistributorInfo"
            type="info"
            :closable="false"
            show-icon
            class="products-page__guest-alert"
            :title="browseModeTitle"
            :description="browseModeDesc"
          />

          <ProductListToolbar
            :selected-count="selectedIds.size"
            :total-count="products.length"
            :sort="sort"
            :view-mode="viewMode"
            :logged-in="canViewDistributorInfo"
            :show-filters="!isFilterMode"
            @update:sort="onSortChange"
            @update:view-mode="viewMode = $event"
            @toggle-all="toggleSelectAll"
            @add-to-cart="addSelectedToCart"
            @download="downloadSelected"
            @apply-filters="onAdvancedFiltersApply"
          />

          <div
            v-loading="loading"
            class="products-page__grid-wrap"
            :class="{
              'products-page__grid-wrap--list': viewMode === 'list',
              'products-page__grid-wrap--full': isFilterMode,
            }"
          >
            <div
              v-if="products.length"
              class="products-page__grid"
            >
              <ProductCard
                v-for="item in cardProducts"
                :key="item.id"
                :product="item"
                compact
                :show-price="canViewDistributorInfo"
                :show-stock="canViewDistributorInfo"
                :show-favorite="canViewDistributorInfo"
                :show-add-button="canViewDistributorInfo"
                :selectable="canViewDistributorInfo"
                :selected="selectedIds.has(item.id)"
                :list-layout="viewMode === 'list'"
                @toggle-select="toggleSelect(item.id)"
              />
            </div>
            <el-empty v-else :description="t('products.noProducts')" />
          </div>

          <div v-if="total > 0" class="products-page__pager">
            <el-pagination
              :current-page="page"
              :page-size="pageSize"
              :page-sizes="[...PRODUCT_PAGE_SIZES]"
              :total="total"
              layout="sizes, prev, pager, next, total"
              background
              @current-change="onPageChange"
              @size-change="onSizeChange"
            />
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
@use '@/styles/variables.scss' as *;

/* 侧栏 248 + 间距 24 + 主区 1200 = 与全局 container 一致 */
$sidebar-w: 248px;
$main-w: 1200px;
$layout-gap: 24px;
$layout-w: $layout-max-width;

.products-page {
  background: #f9fafb;
  padding: 24px 0 56px;
  min-height: calc(100vh - 160px);

  &__inner {
    width: $layout-w;
    max-width: 100%;
    margin: 0 auto;
    padding: 0 16px;
    box-sizing: border-box;
  }

  &__crumb {
    margin-bottom: 16px;
  }

  &__layout {
    display: flex;
    gap: $layout-gap;
    align-items: flex-start;
    width: 100%;
  }

  &__main {
    width: $main-w;
    max-width: calc(100% - #{$sidebar-w} - #{$layout-gap});
    flex-shrink: 0;
  }

  &__main--full {
    width: 100%;
    max-width: 100%;
    background: #fff;
    border: 1px solid #eef0f4;
    border-radius: 12px;
    padding: 20px 20px 24px;
    box-shadow: 0 2px 10px rgba(15, 23, 42, 0.04);
  }

  &__guest-alert {
    margin-bottom: 16px;
  }

  &__head {
    margin-bottom: 16px;

    h1 {
      margin: 0 0 4px;
      font-size: 24px;
      font-weight: 700;
      color: #111827;
    }

    p {
      margin: 0;
      font-size: 13px;
      color: #6b7280;
    }
  }

  &__count {
    margin-left: 8px;
    padding: 2px 8px;
    border-radius: 999px;
    background: rgba(40, 38, 199, 0.1);
    color: var(--primary-blue);
    font-size: 13px;
    font-weight: 500;
  }

  &__grid {
    display: grid;
    gap: 16px;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    align-items: stretch;
  }

  &__grid-wrap--full .products-page__grid {
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 18px;
  }

  &__grid-wrap--list .products-page__grid {
    grid-template-columns: 1fr;
  }

  &__pager {
    margin-top: 24px;
    display: flex;
    justify-content: center;
  }
}

@media (max-width: 1500px) {
  .products-page__inner {
    width: 100%;
  }

  .products-page__main {
    flex: 1;
    max-width: none;
    width: auto;
  }

  .products-page__grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }

}

@media (max-width: 1200px) {
  .products-page__grid,
  .products-page__grid-wrap--full .products-page__grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (max-width: 992px) {
  .products-page {
    padding: 12px 0 32px;
  }

  .products-page__inner {
    padding: 0 12px;
  }

  .products-page__layout {
    flex-direction: column;
    gap: 12px;
  }

  .products-page__main {
    width: 100%;
    max-width: 100%;
  }

  .products-page__grid,
  .products-page__grid-wrap--full .products-page__grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }

  .products-page__main--full {
    padding: 0;
    border: 0;
    border-radius: 0;
    box-shadow: none;
    background: transparent;
  }

  .products-page__pager :deep(.el-pagination) {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    row-gap: 8px;
    width: 100%;
  }
}

@media (max-width: 768px) {
  .products-page__grid,
  .products-page__grid-wrap--full .products-page__grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }
}
</style>
