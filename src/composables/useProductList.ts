import { computed, ref, watch } from 'vue'
import { useRouter, type RouteLocationNormalizedLoaded } from 'vue-router'
import { fetchProducts } from '@/api/products'
import type { ProductAdvancedFilters, ProductSummary } from '@/types/catalog'
import { getMockCategories } from '@/data/mockCatalog'
import { useI18n } from 'vue-i18n'
import { useProductAccess } from '@/composables/useProductAccess'
import { findCategoryBySeoKey, parseCategorySeoKey } from '@/utils/seoLinks'
import { fetchSeoSettings, getCachedSeoSettings, seoSettingsState } from '@/api/seo'
import {getSeoSkuCategoryTree, getSkuCategoryTree} from '@/api/categories'
export const PRODUCT_PAGE_SIZES = [50, 100, 200, 500] as const
export const DEFAULT_PRODUCT_PAGE_SIZE = 50


function parseBoolQuery(v: unknown): boolean | undefined {
  if (v === true || v === '1' || v === 'true') return true
  if (v === false || v === '0' || v === 'false') return false
  return undefined
}

function parseNumberQuery(v: unknown): number | undefined {
  if (typeof v === 'number' && Number.isFinite(v)) return v
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v)
    if (Number.isFinite(n)) return n
  }
  return undefined
}

export function parseAdvancedFiltersFromQuery(
  query: RouteLocationNormalizedLoaded['query'],
): ProductAdvancedFilters {
  return {
    inStock: parseBoolQuery(query.inStock) || undefined,
    bestseller: parseBoolQuery(query.bestseller) || undefined,
    freeShip: parseBoolQuery(query.freeShip) || undefined,
    preorder: parseBoolQuery(query.preorder) || undefined,
    priceMin: parseNumberQuery(query.priceMin),
    priceMax: parseNumberQuery(query.priceMax),
  }
}

function parsePage(v: unknown): number {
  const n = parseNumberQuery(v)
  if (n !== undefined && Number.isInteger(n) && n >= 1) return n
  return 1
}

function parsePageSize(v: unknown): number {
  const n = parseNumberQuery(v)
  if (n !== undefined && (PRODUCT_PAGE_SIZES as readonly number[]).includes(n)) return n
  return DEFAULT_PRODUCT_PAGE_SIZE
}

function pageToQuery(page: number): string | undefined {
  return page > 1 ? String(page) : undefined
}

function pageSizeToQuery(size: number): string | undefined {
  return size !== DEFAULT_PRODUCT_PAGE_SIZE ? String(size) : undefined
}

export function advancedFiltersToQuery(
  filters: ProductAdvancedFilters,
): Record<string, string | undefined> {
  return {
    inStock: filters.inStock ? '1' : undefined,
    bestseller: filters.bestseller ? '1' : undefined,
    freeShip: filters.freeShip ? '1' : undefined,
    preorder: filters.preorder ? '1' : undefined,
    priceMin:
      filters.priceMin !== undefined && filters.priceMin !== null
        ? String(filters.priceMin)
        : undefined,
    priceMax:
      filters.priceMax !== undefined && filters.priceMax !== null
        ? String(filters.priceMax)
        : undefined,
    // 清理历史发货地参数
    shipFrom: undefined,
  }
}

/** Header 搜索等场景需保留的高级筛选 query 键 */
export const ADVANCED_FILTER_QUERY_KEYS = [
  'inStock',
  'bestseller',
  'freeShip',
  'preorder',
  'priceMin',
  'priceMax',
] as const

export function useProductList(route: RouteLocationNormalizedLoaded) {
  const { t } = useI18n()
  const router = useRouter()
  const { canViewDistributorInfo } = useProductAccess()
  const loading = ref(false)
  const products = ref<ProductSummary[]>([])
  const total = ref(0)
  const sort = ref<'default' | 'price_asc' | 'price_desc' | 'sales' | 'newest'>('default')
  // 确保解析前发起加载；seoSettingsState 更新后 computed 会重算
  void fetchSeoSettings()

  const categorySlug = computed(() => {
    const settings = seoSettingsState.value || getCachedSeoSettings()
    if (route.name === 'Category') {
      return parseCategorySeoKey(String(route.params.slug || ''), settings)
    }
    return (route.query.category as string) || undefined
  })

  const filter = computed(() => (route.query.filter as string) || undefined)

  const page = computed(() => parsePage(route.query.page))
  const pageSize = computed(() => parsePageSize(route.query.pageSize))
  const keyword = computed(() => (route.query.q as string) || undefined)
  const advancedFilters = computed(() => parseAdvancedFiltersFromQuery(route.query))

  function buildListQuery(patch: Record<string, string | undefined>) {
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

  let pendingQueryPatch: Record<string, string | undefined> | null = null

  function pushListQuery(patch: Record<string, string | undefined>) {
    pendingQueryPatch = { ...pendingQueryPatch, ...patch }
    queueMicrotask(() => {
      if (!pendingQueryPatch) return
      const merged = pendingQueryPatch
      pendingQueryPatch = null
      void router.push({
        name: route.name ?? undefined,
        params: route.params,
        query: buildListQuery(merged),
      }).catch(() => {})
    })
  }

  function setPage(nextPage: number) {
    const normalized = parsePage(nextPage)
    if (normalized === page.value) return
    pushListQuery({ page: pageToQuery(normalized) })
  }

  function onPageSizeChange(size: number) {
    const nextSize = parsePageSize(size)
    if (nextSize === pageSize.value && page.value === 1) return
    pushListQuery({
      pageSize: pageSizeToQuery(nextSize),
      page: undefined,
    })
  }

  const filterLabels = computed<Record<string, string>>(() => ({
    all: t('products.allProducts'),
    new: t('products.filterNew'),
    ranking: t('products.filterRanking'),
    profit: t('products.filterProfit'),
    exclusive: t('products.filterExclusive'),
    clearance: t('products.filterClearance'),
    recentlyView: t('home.recentlyViewed'),
  }))

  const pageTitle = computed(() => {
    if (categorySlug.value) {
      const cats = getMockCategories(t)
      const cat = cats.find((c) => c.slug === categorySlug.value)
      return cat?.name ?? t('products.categoryProducts')
    }
    const filterCode = filter.value?.trim()
    if (filterCode) {
      const byCode = filterLabels.value[filterCode] || filterLabels.value[filterCode.toLowerCase()]
      if (byCode) return byCode
    }
    if (keyword.value) {
      return `${t('products.searchPrefix')}: ${keyword.value}`
    }
    return t('products.allProducts')
  })

  async function resolveCategoryQueryKey(key: string | undefined): Promise<string | undefined> {
    if (!key) return undefined
    if (/^\d+$/.test(key)) return key
    try {
      const node = findCategoryBySeoKey(await getSeoSkuCategoryTree(), key)
      if (node?.id != null) return String(node.id)
    } catch {
      // keep original key
    }
    return key
  }

  async function loadList() {
    loading.value = true
    try {
      const af = advancedFilters.value
      // const categoryKey = canViewDistributorInfo.value
      //   ? await resolveCategoryQueryKey(categorySlug.value)
      //   : undefined

      const categoryKey = await resolveCategoryQueryKey(categorySlug.value);


      const result = await fetchProducts({
        pageNum: page.value,
        pageSize: pageSize.value,
        category: categoryKey,
        sub: canViewDistributorInfo.value ? (route.query.sub as string | undefined) : undefined,
        filter: filter.value,
        q: keyword.value,
        sort: sort.value,
        inStock: af.inStock ? 1 : undefined,
        bestseller: af.bestseller ? 1 : undefined,
        freeShip: af.freeShip ? 1 : undefined,
        preorder: af.preorder ? 1 : undefined,
        priceMin: af.priceMin,
        priceMax: af.priceMax,
      })
      products.value = result.list
      total.value = result.total
    } finally {
      loading.value = false
    }
  }

  watch(
    () => [route.fullPath, sort.value, seoSettingsState.value?.categoryUrlMode] as const,
    () => {
      void loadList()
    },
    { immediate: true },
  )

  return {
    loading,
    products,
    total,
    page,
    pageSize,
    sort,
    categorySlug,
    filter,
    keyword,
    advancedFilters,
    pageTitle,
    loadList,
    setPage,
    onPageSizeChange,
  }
}
