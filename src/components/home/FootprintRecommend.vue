<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { ArrowLeft, ArrowRight, Clock } from '@element-plus/icons-vue'
import { useI18n } from 'vue-i18n'
import { fetchTopRanking } from '@/api/products'
import { useGuestNavigate } from '@/composables/useGuestNavigate'
import { useProductAccess } from '@/composables/useProductAccess'
import type { ProductCardData } from '@/components/product/ProductCard.vue'
import { mapProductCardList } from '@/utils/productCard'
import { displayCurrency } from '@/utils/currencyDisplay'
import { productSeoLocation } from '@/utils/seoLinks'
import { useBrowseHistoryStore } from '@/stores/browseHistory'
import { useCurrencyStore } from '@/stores/currency'

interface DisplayItem {
  id: string
  name: string
  imageUrl: string
  sku?: string
  supplyPrice?: number
  minPrice?: number
  currencyCode?: string
  viewCount?: number
  fromFootprint: boolean
}

const props = defineProps<{
  products?: ProductCardData[]
  fallbackProducts?: ProductCardData[]
  viewAllFilter?: string
}>()

const MAX_ITEMS = 16
const MIN_FILL = 8

const { t } = useI18n()
const route = useRoute()
const { navigate, goLogin } = useGuestNavigate()
const { canViewDistributorInfo, priceCtaLabel } = useProductAccess()
const historyStore = useBrowseHistoryStore()
const currencyStore = useCurrencyStore()

const localFallback = ref<ProductCardData[]>([])
const loading = ref(false)
const trackRef = ref<HTMLElement | null>(null)
const canScrollLeft = ref(false)
const canScrollRight = ref(false)
let resizeObserver: ResizeObserver | undefined

const fallbackList = computed(() =>
  props.fallbackProducts?.length ? props.fallbackProducts : localFallback.value,
)

const historyItems = computed<DisplayItem[]>(() =>
  historyStore.entries.slice(0, MAX_ITEMS).map((entry) => ({
    id: entry.productId,
    name: entry.name,
    imageUrl: entry.imageUrl,
    sku: entry.sku,
    supplyPrice: entry.supplyPrice,
    viewCount: entry.viewCount,
    fromFootprint: true,
  })),
)

const apiItems = computed<DisplayItem[]>(() =>
  (props.products ?? []).map((item) => ({
    id: String(item.id || item.sku || ''),
    name: item.name,
    imageUrl: item.imageUrl,
    sku: item.sku,
    supplyPrice: item.supplyPrice ?? item.minPrice,
    minPrice: item.minPrice,
    currencyCode: item.currencyCode,
    fromFootprint: true,
  })),
)

const sourceItems = computed(() => (apiItems.value.length ? apiItems.value : historyItems.value))

function itemKeys(item: { id: string; sku?: string }) {
  return [item.id, item.sku].filter(Boolean) as string[]
}

const displayItems = computed<DisplayItem[]>(() => {
  const seen = new Set<string>()
  const list: DisplayItem[] = []

  const pushUnique = (item: DisplayItem) => {
    const keys = itemKeys(item)
    if (!keys.length || keys.some((key) => seen.has(key))) return false
    keys.forEach((key) => seen.add(key))
    list.push(item)
    return true
  }

  sourceItems.value.forEach((item) => pushUnique(item))

  if (list.length < MIN_FILL) {
    for (const product of fallbackList.value) {
      const id = String(product.id || product.sku || '')
      if (!id) continue
      pushUnique({
        id,
        name: product.name,
        imageUrl: product.imageUrl,
        sku: product.sku,
        supplyPrice: product.supplyPrice ?? product.minPrice,
        minPrice: product.minPrice,
        currencyCode: product.currencyCode,
        fromFootprint: false,
      })
      if (list.length >= MIN_FILL) break
    }
  }

  return list.slice(0, MAX_ITEMS)
})

const hasItems = computed(() => displayItems.value.length > 0)
const showArrows = computed(() => canScrollLeft.value || canScrollRight.value)
const hasFootprint = computed(() => sourceItems.value.length > 0)

function priceText(item: DisplayItem) {
  const amount = item.minPrice ?? item.supplyPrice
  if (amount == null) return null
  if (item.currencyCode) return `${displayCurrency(item.currencyCode)}${amount}`
  return currencyStore.formatPrice(amount)
}

function onPriceCta(e: Event) {
  e.preventDefault()
  e.stopPropagation()
  goLogin(route.fullPath)
}

function goViewAll() {
  if (props.viewAllFilter) {
    navigate({ name: 'Products', query: { filter: props.viewAllFilter } })
    return
  }
  navigate({ name: 'Dashboard', query: { tab: 'footprint' } })
}

function goProducts() {
  navigate({ name: 'Products' })
}

function updateScrollState() {
  const el = trackRef.value
  if (!el) {
    canScrollLeft.value = false
    canScrollRight.value = false
    return
  }
  canScrollLeft.value = el.scrollLeft > 8
  canScrollRight.value = el.scrollLeft + el.clientWidth < el.scrollWidth - 8
}

function scrollByCards(dir: -1 | 1) {
  const el = trackRef.value
  if (!el) return
  const card = el.querySelector('.footprint-recommend__card') as HTMLElement | null
  const gap = 14
  const step = card ? (card.offsetWidth + gap) * 3 : Math.max(el.clientWidth * 0.75, 280)
  el.scrollBy({ left: dir * step, behavior: 'smooth' })
}

async function loadFallback() {
  if (props.fallbackProducts !== undefined || props.products !== undefined) return
  loading.value = true
  try {
    localFallback.value = mapProductCardList(await fetchTopRanking(8))
  } catch {
    localFallback.value = []
  } finally {
    loading.value = false
  }
}

watch(
  () => [displayItems.value.length, fallbackList.value.length],
  async () => {
    await nextTick()
    updateScrollState()
  },
)

onMounted(() => {
  void loadFallback()
  void nextTick(() => {
    updateScrollState()
    if (trackRef.value && typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => updateScrollState())
      resizeObserver.observe(trackRef.value)
    }
  })
})

onUnmounted(() => {
  resizeObserver?.disconnect()
})
</script>

<template>
  <section class="footprint-recommend" aria-labelledby="footprint-recommend-title">
    <div class="container">
      <div class="footprint-recommend__panel">
        <header class="footprint-recommend__head">
          <div class="footprint-recommend__title-wrap">
            <span class="footprint-recommend__icon" aria-hidden="true">
              <el-icon :size="18"><Clock /></el-icon>
            </span>
            <div>
              <h2 id="footprint-recommend-title">{{ t('products.youMayAlsoLike') }}</h2>
            </div>
          </div>
<!--          <el-button-->
<!--            v-if="hasFootprint"-->
<!--            class="footprint-recommend__more"-->
<!--            link-->
<!--            type="primary"-->
<!--            @click="goViewAll"-->
<!--          >-->
<!--            {{ t('home.footprintRecommendViewAll') }}-->
<!--            <el-icon class="footprint-recommend__more-icon"><ArrowRight /></el-icon>-->
<!--          </el-button>-->
        </header>

        <div v-if="!hasItems && !loading" class="footprint-recommend__empty">
          <div class="footprint-recommend__empty-icon" aria-hidden="true">
            <el-icon :size="28"><Clock /></el-icon>
          </div>
          <p>{{ t('home.footprintRecommendEmpty') }}</p>
          <el-button type="primary" round @click="goProducts">
            {{ t('home.footprintRecommendGoBrowse') }}
          </el-button>
        </div>

        <div v-else v-loading="loading && !hasItems" class="footprint-recommend__scroller">
          <button
            v-if="showArrows"
            type="button"
            class="footprint-recommend__arrow footprint-recommend__arrow--left"
            :disabled="!canScrollLeft"
            :aria-label="t('home.footprintScrollPrev')"
            @click="scrollByCards(-1)"
          >
            <el-icon :size="16"><ArrowLeft /></el-icon>
          </button>

          <div
            ref="trackRef"
            class="footprint-recommend__track"
            @scroll="updateScrollState"
          >
            <article
              v-for="item in displayItems"
              :key="item.id"
              class="footprint-recommend__card"
            >
              <RouterLink class="footprint-recommend__link" :to="productSeoLocation(item)">
              <div class="footprint-recommend__media">
                <el-image :src="item.imageUrl" :alt="item.name" fit="cover" lazy />
                <span
                  class="footprint-recommend__badge"
                  :class="item.fromFootprint ? 'is-viewed' : 'is-recommend'"
                >
                  {{ item.fromFootprint ? t('home.footprintRecommendViewed') : t('home.footprintRecommendForYou') }}
                </span>
              </div>
              <div class="footprint-recommend__body">
                <h3>{{ item.name || t('products.unnamedProduct') }}</h3>
                <div
                  class="footprint-recommend__meta"
                  :class="{ 'is-stacked': !canViewDistributorInfo }"
                >
                  <strong v-if="canViewDistributorInfo && priceText(item)">{{ priceText(item) }}</strong>
                  <button
                    v-else-if="!canViewDistributorInfo"
                    type="button"
                    class="footprint-recommend__login"
                    @click="onPriceCta"
                  >
                    {{ priceCtaLabel }}
                  </button>
                  <em v-if="item.fromFootprint && item.viewCount">
                    {{ t('dashboard.footprintViewCount', { count: item.viewCount }) }}
                  </em>
                </div>
              </div>
              </RouterLink>
            </article>
          </div>

          <button
            v-if="showArrows"
            type="button"
            class="footprint-recommend__arrow footprint-recommend__arrow--right"
            :disabled="!canScrollRight"
            :aria-label="t('home.footprintScrollNext')"
            @click="scrollByCards(1)"
          >
            <el-icon :size="16"><ArrowRight /></el-icon>
          </button>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped lang="scss">
.footprint-recommend {
  padding: 24px 0 48px;

  &__panel {
    background: #fff;
    border: 1px solid #eef0f7;
    border-radius: 16px;
    padding: 20px 20px 16px;
    box-shadow: 0 10px 32px rgba(40, 38, 199, 0.06);
  }

  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    margin-bottom: 16px;
  }

  &__title-wrap {
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 0;

    h2 {
      margin: 0;
      font-size: 16px;
      font-weight: 700;
      color: var(--text-primary);
      line-height: 1.3;
    }

    p {
      margin: 4px 0 0;
      font-size: 13px;
      color: #6b7280;
      line-height: 1.4;
    }
  }

  &__icon {
    width: 40px;
    height: 40px;
    flex-shrink: 0;
    border-radius: 12px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: #fff;
    background: linear-gradient(135deg, var(--gradient-left), var(--primary-blue));
    box-shadow: 0 6px 14px rgba(40, 38, 199, 0.22);
  }

  &__more {
    flex-shrink: 0;
    font-weight: 600;
  }

  &__more-icon {
    margin-left: 2px;
  }

  &__empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 12px;
    min-height: 180px;
    padding: 28px 16px;
    border-radius: 12px;
    background: linear-gradient(180deg, #f8f9ff 0%, #f5f6fa 100%);
    border: 1px dashed #d9def2;

    p {
      margin: 0;
      font-size: 14px;
      color: #6b7280;
      text-align: center;
    }
  }

  &__empty-icon {
    width: 56px;
    height: 56px;
    border-radius: 16px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--primary-blue);
    background: rgba(40, 38, 199, 0.08);
  }

  &__scroller {
    position: relative;
    padding: 0 18px;
  }

  &__track {
    display: flex;
    gap: 14px;
    overflow-x: auto;
    scroll-snap-type: x mandatory;
    scroll-padding-inline: 2px;
    padding: 2px 2px 10px;
    scrollbar-width: none;
    -ms-overflow-style: none;

    &::-webkit-scrollbar {
      display: none;
    }
  }

  &__link {
    display: block;
    color: inherit;
    text-decoration: none;
  }

  &__card {
    flex: 0 0 158px;
    scroll-snap-align: start;
    background: #fff;
    border: 1px solid #eef0f4;
    border-radius: 12px;
    overflow: hidden;
    cursor: pointer;
    transition:
      transform 0.22s ease,
      box-shadow 0.22s ease,
      border-color 0.22s ease;

    &.is-static {
      cursor: default;
    }

    &:hover:not(.is-static) {
      transform: translateY(-4px);
      border-color: rgba(40, 38, 199, 0.18);
      box-shadow: 0 12px 24px rgba(15, 23, 42, 0.1);
    }
  }

  &__media {
    position: relative;
    aspect-ratio: 1;
    background: #f3f4f6;

    .el-image {
      width: 100%;
      height: 100%;
      display: block;
    }
  }

  &__badge {
    position: absolute;
    top: 8px;
    left: 8px;
    padding: 2px 7px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 600;
    line-height: 1.4;
    color: #fff;

    &.is-viewed {
      background: rgba(17, 24, 39, 0.72);
      backdrop-filter: blur(4px);
    }

    &.is-recommend {
      background: linear-gradient(135deg, var(--gradient-left), var(--primary-blue));
    }
  }

  &__body {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 10px 12px 12px;
    min-height: 86px;

    h3 {
      margin: 0;
      min-height: 36px;
      font-size: 13px;
      font-weight: 600;
      line-height: 1.4;
      color: var(--text-primary);
      display: -webkit-box;
      -webkit-line-clamp: 2;
      line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
  }

  &__meta {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
    margin-top: auto;
    min-height: 20px;

    &.is-stacked {
      flex-direction: column;
      align-items: stretch;
      gap: 6px;
    }

    strong {
      font-size: 14px;
      font-weight: 700;
      color: var(--primary-blue);
      font-family: var(--font-sans);
      white-space: nowrap;
    }

    em {
      font-style: normal;
      font-size: 12px;
      color: #9ca3af;
      white-space: nowrap;
    }
  }

  &__login {
    display: block;
    width: 100%;
    margin: 0;
    padding: 6px 8px;
    border: none;
    border-radius: 5px;
    background: #2826c7;
    color: #fff;
    font-size: 12px;
    font-weight: 700;
    line-height: 1.3;
    text-align: center;
    white-space: nowrap;
    cursor: pointer;
  }

  &__arrow {
    position: absolute;
    top: 42%;
    z-index: 2;
    width: 36px;
    height: 36px;
    border: 1px solid #e5e7eb;
    border-radius: 50%;
    background: rgba(255, 255, 255, 0.96);
    box-shadow: 0 6px 16px rgba(15, 23, 42, 0.12);
    color: var(--text-primary);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition:
      background 0.2s ease,
      transform 0.2s ease,
      opacity 0.2s ease;

    &:hover:not(:disabled) {
      background: #fff;
      transform: scale(1.06);
      color: var(--primary-blue);
    }

    &:disabled {
      opacity: 0.35;
      cursor: default;
    }

    &--left {
      left: 0;
    }

    &--right {
      right: 0;
    }
  }
}

@media (max-width: 992px) {
  .footprint-recommend {
    padding: 16px 0 40px;

    &__panel {
      padding: 16px 14px 12px;
      border-radius: 14px;
    }

    &__card {
      flex-basis: 164px;
    }

    &__scroller {
      padding: 0;
    }

    &__arrow {
      display: none;
    }
  }
}

@media (max-width: 768px) {
  .footprint-recommend {
    &__head {
      align-items: flex-start;
    }

    &__title-wrap {
      align-items: flex-start;
    }

    &__card {
      flex-basis: 152px;
    }

    &__body {
      min-height: 80px;
      padding: 8px 10px 10px;
    }
  }
}
</style>
