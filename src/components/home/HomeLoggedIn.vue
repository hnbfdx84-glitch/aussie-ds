<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { ArrowLeft, ArrowRight, DArrowRight, ShoppingCart, User, Star } from '@element-plus/icons-vue'
import { useRouter } from 'vue-router'
import { useCartStore } from '@/stores/cart'
import { useFavoritesStore } from '@/stores/favorites'
import { getMarketingCategories, getSkuCategoryTree } from '@/api/categories.ts'
import { fetchProducts, fetchTopRanking, recentlyViewedLast5List } from '@/api/products'
import ProductCard, { type ProductCardData } from '@/components/product/ProductCard.vue'
import FootprintRecommend from '@/components/home/FootprintRecommend.vue'
import { mapProductCardList, toProductCardData } from '@/utils/productCard'
import { getMockTopRanking } from '@/data/mockCatalog'
import { MOCK_PRODUCTS, getMockProductById } from '@/data/mockProducts'
import type { SkuCategoryItem } from '@/types/catalog.ts'
import { useI18n } from 'vue-i18n'
import { categorySeoLocation } from '@/utils/seoLinks'
import { resolveMarketingCategoryLabel } from '@/utils/marketingCategory'
const router = useRouter()
const cartStore = useCartStore()
const favoritesStore = useFavoritesStore()
const categories = ref<SkuCategoryItem[]>([])
const { t, locale } = useI18n()
async function findSkuCategoryTree() {
  try {
    categories.value = await getSkuCategoryTree()
  } catch {
    categories.value = []
  }
}

interface BannerSlide {
  title: string
  subtitle: string
  image: string
}

const bannerSlides = ref<BannerSlide[]>([])

// 轮播图：取展示位置为 3 的营销分类，icon 作为图片
async function loadBannerSlides() {
  try {
    const list = await getMarketingCategories(3)
    bannerSlides.value = list
        .filter((item) => item.icon)
        .map((item) => ({
          title: resolveMarketingCategoryLabel(item, locale.value),
          subtitle: '',
          image: item.icon as string,
        }))
  } catch {
    bannerSlides.value = []
  }
}






const hoveredCategory = ref<number | string | null>(null)
const openCategoryId = ref<number | string | null>(null)
const openCategoryChildren = computed(() => {
  const id = openCategoryId.value
  if (id == null) return []
  return categories.value.find((cat) => cat.id === id)?.childrenList ?? []
})
const slideIndex = ref(0)
let timer: ReturnType<typeof setInterval> | undefined

// 轮播数据异步加载，未就绪时兜底空对象避免模板报错
const currentSlide = computed(() => bannerSlides.value[slideIndex.value]
    ?? bannerSlides.value[0]
    ?? { title: '', subtitle: '', image: '' })

const featuredProducts = ref<ProductCardData[]>([])
const recentlyViewed = ref<ProductCardData[]>([])
const youMayAlsoLike = ref<ProductCardData[]>([])
const rankingProducts = ref<ProductCardData[]>([])

function loadFeaturedFallback() {
  featuredProducts.value = MOCK_PRODUCTS.slice(0, 5).map((p) => toProductCardData(p))
}

function loadRankingFallback() {
  rankingProducts.value = getMockTopRanking(t).slice(0, 5).map((r) => {
    const p = getMockProductById(r.id)
    return toProductCardData({
      id: r.id,
      name: r.name,
      imageUrl: r.imageUrl,
      sku: p?.sku,
      supplyPrice: p?.supplyPrice ?? 20,
      sales: p?.sales,
      stock: p?.stock,
      shippingFrom: p?.shippingFrom,
      isBestseller: p?.isBestseller,
      isPreorder: p?.isPreorder,
    })
  })
}

async function loadRecentlyViewed() {
  try {
    const page = await recentlyViewedLast5List({ pageNum: 1, pageSize: 5 })
    if (page.list.length) {
      recentlyViewed.value = mapProductCardList(page.list)
      return
    }
  } catch {
    /* fall through */
  }
  try {
    recentlyViewed.value = mapProductCardList(await fetchTopRanking(8, 'recentlyView'))
  } catch {
    recentlyViewed.value = []
  }
}

async function loadHomeProducts() {
  try {
    const result = await fetchTopRanking(5,'recentlyView')
    if (result && result.length > 0){
      recentlyViewed.value = mapProductCardList(result)
      youMayAlsoLike.value = mapProductCardList(result[0].youMayAlsoLike)
    }
  } catch {
    loadFeaturedFallback()
  }

  try {
    const list = await fetchTopRanking(5)
    rankingProducts.value = mapProductCardList(list)
  } catch {
    loadRankingFallback()
  }

  await loadRecentlyViewed()
}

onMounted(() => {
  void findSkuCategoryTree()
  void loadHomeProducts()
  void loadBannerSlides()
  void favoritesStore.loadFavorites()
  timer = setInterval(() => {
    const len = bannerSlides.value.length
    if (len > 0) {
      slideIndex.value = (slideIndex.value + 1) % len
    }
  }, 5000)
})

onUnmounted(() => {
  if (timer) clearInterval(timer)
})

function prevSlide() {
  const len = bannerSlides.value.length
  if (len > 0) {
    slideIndex.value = (slideIndex.value - 1 + len) % len
  }
}

function nextSlide() {
  const len = bannerSlides.value.length
  if (len > 0) {
    slideIndex.value = (slideIndex.value + 1) % len
  }
}

function goProducts(query?: Record<string, string>) {
  void router.push({ name: 'Products', query })
}

function goCategory(cat: {id: number | string; cateName?: string; cateCode?: string}) {
  openCategoryId.value = null
  void router.push(categorySeoLocation({
    id: cat.id,
    name: cat.cateName,
    cateCode: cat.cateCode,
    cateName: cat.cateName,
  }))
}

function onCategoryClick(cat: SkuCategoryItem) {
  const children = cat.childrenList ?? []
  const narrow = window.matchMedia('(max-width: 992px)').matches
  if (narrow && children.length) {
    openCategoryId.value = openCategoryId.value === cat.id ? null : cat.id
    return
  }
  goCategory(cat)
}

function goHelpList(routeName: 'HelpOrdersRefunds' | 'HelpProductManagement' | 'HelpStoreSettings') {
  void router.push({ name: routeName })
}
</script>

<template>
  <div class="home-logged-in">
    <section class="home-logged-in__banner">
      <div class="container home-logged-in__banner-grid">
        <!-- 左侧分类 -->
        <aside class="home-logged-in__categories">
          <div class="home-logged-in__categories-scroll">
            <div
                v-for="cat in categories"
                :key="cat.id"
                class="home-logged-in__cat-item"
                @mouseenter="hoveredCategory = cat.id"
                @mouseleave="hoveredCategory = null"
            >
              <button
                  type="button"
                  class="home-logged-in__cat-btn"
                  :class="{ 'is-open': openCategoryId === cat.id }"
                  @click="onCategoryClick(cat)"
                >
                {{ cat.cateName }}
                <el-icon><ArrowRight /></el-icon>
              </button>

              <div
                  v-if="hoveredCategory === cat.id"
                  class="home-logged-in__submenu"
              >
                <button
                    v-for="sub in cat.childrenList"
                    :key="sub.id"
                    type="button"
                    @click="goCategory(sub)"
                >
                  {{ sub.cateName }}
                </button>
              </div>
            </div>
          </div>
          <div
              v-if="openCategoryChildren.length"
              class="home-logged-in__child-cards"
          >
            <button
                v-for="sub in openCategoryChildren"
                :key="`card-${sub.id}`"
                type="button"
                class="home-logged-in__child-btn"
                @click="goCategory(sub)"
            >
              {{ sub.cateName }}
            </button>
          </div>
        </aside>

        <!-- 轮播 -->
        <div class="home-logged-in__carousel">
          <el-image
              :src="currentSlide.image"
              fit="cover"
              class="home-logged-in__carousel-img"
          />
          <div class="home-logged-in__carousel-content">
<!--            <h2>{{ currentSlide.title }}</h2>-->
<!--            <p>{{ currentSlide.subtitle }}</p>-->
          </div>

          <button
              type="button"
              class="home-logged-in__arrow home-logged-in__arrow--left"
              @click="prevSlide"
          >
            <el-icon><ArrowLeft /></el-icon>
          </button>
          <button
              type="button"
              class="home-logged-in__arrow home-logged-in__arrow--right"
              @click="nextSlide"
          >
            <el-icon><ArrowRight /></el-icon>
          </button>

          <div class="home-logged-in__dots">
            <button
                v-for="(_, i) in bannerSlides"
                :key="i"
                type="button"
                :class="{ active: i === slideIndex }"
                @click="slideIndex = i"
            />
          </div>
        </div>

        <!-- 用户面板 -->
        <aside class="home-logged-in__user-panel">
          <div class="home-logged-in__user-head">
            <div class="home-logged-in__avatar">
              <el-icon :size="28"><User /></el-icon>
            </div>
            <div>
              <strong>{{ t('home.welcomeBack') }}</strong>
              <p>{{ t('home.premiumMember') }}</p>
            </div>
          </div>

          <button
              type="button"
              class="home-logged-in__quick"
              @click="router.push({ name: 'Orders' })"
          >
            <el-icon><ShoppingCart /></el-icon>
            <span>{{ t('home.myOrders') }}<small>{{ t('home.viewAll') }}</small></span>
          </button>

          <button
              type="button"
              class="home-logged-in__quick"
              @click="router.push({ name: 'Dashboard', query: { tab: 'selection' } })"
          >
            <el-icon color="#ef4444"><Star /></el-icon>
            <span>{{ t('home.mySelectionLibrary') }}<small>{{ t('home.itemsCount', { count: favoritesStore.count }) }}</small></span>
          </button>

          <button
              type="button"
              class="home-logged-in__quick"
              @click="router.push({ name: 'Cart' })"
          >
            <el-icon><ShoppingCart /></el-icon>
            <span>{{ t('home.cartList') }}<small>{{ t('home.pendingOrders', { count: cartStore.totalCount }) }}</small></span>
          </button>

<!--          <div class="home-logged-in__balance">-->
<!--            <span>您的余额</span>-->
<!--            <strong>$2,450.00</strong>-->
<!--            <el-button size="small" @click="router.push({ name: 'Dashboard' })">-->
<!--              查看详情-->
<!--            </el-button>-->
<!--          </div>-->
          <div
              class="home-logged-in__balance home-logged-in__balance--help"
              role="button"
              tabindex="0"
          >
            <p class="home-logged-in__title"  @click="router.push({ name: 'HelpCenter' })" @keydown.enter="router.push({ name: 'HelpCenter' })">{{ t('home.helpCenter') }}<el-icon><DArrowRight /></el-icon></p>
            <ul>
              <li @click="goHelpList('HelpOrdersRefunds')">{{ t('home.helpOrdersRefunds') }}</li>
              <li @click="goHelpList('HelpProductManagement')">{{ t('home.helpProductManagement') }}</li>
              <li @click="goHelpList('HelpStoreSettings')">{{ t('home.helpStoreSettings') }}</li>
            </ul>
          </div>
        </aside>
      </div>
    </section>


    <!-- 热销榜 -->
    <section class="container home-logged-in__ranking">
      <div class="home-logged-in__ranking-head">
        <h2>{{ t('home.rankingTitle') }}</h2>
        <el-button
            link
            type="primary"
            @click="goProducts({ filter: 'ranking' })"
        >
          {{ t('home.viewAllArrow') }}
        </el-button>
      </div>
      <div class="home-logged-in__products home-logged-in__products--5">
        <ProductCard
            v-for="item in rankingProducts"
            :key="`rank-${item.id}`"
            :product="item"
            show-price
            show-stock
        />
      </div>
    </section>

    <FootprintRecommend
        :products="youMayAlsoLike"
        view-all-filter="recentlyView"
    />
    <!-- 最近浏览 -->
    <section class="container home-logged-in__featured" v-if="recentlyViewed.length > 0">
      <div class="home-logged-in__ranking-head">
        <h2>{{ t('home.recentlyViewed') }}</h2>
        <el-button
            link
            type="primary"
            @click="goProducts({ filter: 'recentlyView' })"
        >
          {{ t('home.viewAllArrow') }}
        </el-button>
      </div>
      <div class="home-logged-in__products home-logged-in__products--5">
        <ProductCard
            v-for="item in recentlyViewed"
            :key="item.id"
            :product="item"
            show-price
            show-stock
        />
      </div>
    </section>


  </div>
</template>

<style scoped lang="scss">
.home-logged-in {
  ul{
    margin: 0px;
    padding-left: 18px;
  }
  li {
    color: #ffffff;
    font-size: 13px;
    line-height: 25px;
    margin-left: 0px;
    cursor: pointer;
  }

  &__title {
    margin-top: 0px;
    margin-bottom: 10px;
    font-weight: bold;
    color: #ffffff;
    display: flex;
    align-items: center;
    gap: 5px;
    cursor: pointer;
  }
  &__banner {
    background: #fff;
    border-bottom: 1px solid #eee;
    padding: 24px 0;
  }

  &__banner-grid {
    display: grid;
    grid-template-columns: 200px 1fr 260px;
    gap: 16px;
    align-items: stretch;
  }

  /* ===== 左侧分类 ===== */
  &__categories {
    background: linear-gradient(180deg, var(--gradient-left), var(--primary-blue));
    border-radius: 12px;
    padding: 8px;
    color: #fff;
  }

  &__categories-scroll {
    display: block;
  }

  &__child-cards {
    display: none;
  }

  &__cat-item {
    position: relative;

    /* ✅ 关键：hover 桥接，防止断层 */
    &::after {
      content: '';
      position: absolute;
      top: 0;

      width: 8px;
      height: 100%;
    }
  }

  &__cat-btn {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    border: none;
    background: transparent;
    color: inherit;
    padding: 10px 12px;
    border-radius: 8px;
    cursor: pointer;
    font-size: 13px;

    &:hover {
      background: rgba(255, 255, 255, 0.15);
    }
  }

  /* ===== 子菜单 ===== */
  &__submenu {
    position: absolute;
    left: 100%;
    top: 0;
    min-width: 160px;
    background: #fff;
    color: #333;
    border-radius: 8px;
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.12);
    padding: 8px;
    z-index: 10;
    pointer-events: auto;

    button {
      display: block;
      width: 100%;
      border: none;
      background: none;
      text-align: left;
      padding: 8px;
      border-radius: 6px;
      cursor: pointer;
      font-size: 13px;

      &:hover {
        background: #f3f4f6;
        color: var(--primary-blue);
      }
    }
  }

  /* ===== 轮播 ===== */
  &__carousel {
    position: relative;
    border-radius: 12px;
    overflow: hidden;
    min-height: 410px;
  }

  &__carousel-img {
    width: 100%;
    max-height: 410px;
  }

  &__carousel-content {
    position: absolute;
    inset: 0;
    background: linear-gradient(90deg, rgba(0, 0, 0, 0.55), transparent);
    color: #fff;
    display: flex;
    flex-direction: column;
    justify-content: center;
    padding: 90px;

    h2 {
      margin: 0 0 8px;
      font-size: 24px;
    }

    p {
      margin: 0 0 16px;
    }
  }

  &__arrow {
    position: absolute;
    top: 50%;
    transform: translateY(-50%);
    border: none;
    background: rgba(255, 255, 255, 0.85);
    width: 36px;
    height: 36px;
    border-radius: 50%;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;

    &--left {
      left: 12px;
    }

    &--right {
      right: 12px;
    }
  }

  &__dots {
    position: absolute;
    bottom: 12px;
    left: 50%;
    transform: translateX(-50%);
    display: flex;
    gap: 6px;

    button {
      width: 8px;
      height: 8px;
      border-radius: 999px;
      border: none;
      background: rgba(255, 255, 255, 0.5);
      cursor: pointer;
      padding: 0;

      &.active {
        width: 24px;
        background: #fff;
      }
    }
  }

  /* ===== 用户面板 ===== */
  &__user-panel {
    background: #f5f6fa;
    border: 1px solid #eee;
    border-radius: 12px;
    padding: 16px;
  }

  &__user-head {
    display: flex;
    gap: 12px;
    margin-bottom: 12px;

    p {
      margin: 0;
      font-size: 13px;
      color: #888;
    }
  }

  &__avatar {
    width: 48px;
    height: 48px;
    border-radius: 50%;
    background: var(--primary-blue);
    color: #fff;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  &__quick {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 10px;
    border: none;
    background: #fff;
    border-radius: 8px;
    padding: 10px;
    margin-bottom: 8px;
    cursor: pointer;
    text-align: left;
    transition: all 0.2s ease;

    small {
      display: block;
      color: #888;
      font-size: 13px;
    }

    &:hover {
      background: rgba(40, 38, 199, 0.08);
      transform: translateY(-2px);
      box-shadow: 0 10px 24px rgba(40, 38, 199, 0.12);
      color: var(--primary-blue);
    }
  }

  &__balance {
    margin-top: 12px;
    padding: 12px;
    border-radius: 8px;
    background: linear-gradient(135deg, var(--gradient-left), var(--primary-blue));
    color: #fff;

    &--help {
      cursor: pointer;
      transition: transform 0.2s ease, box-shadow 0.2s ease;

      &:hover {
        transform: translateY(-2px);
        box-shadow: 0 10px 24px rgba(40, 38, 199, 0.2);
      }
    }

    span {
      font-size: 13px;
      opacity: 0.9;
    }

    strong {
      display: block;
      font-size: 24px;
      margin: 4px 0 8px;
    }

    .el-button {
      width: 100%;
    }
  }

  /* ===== 商品列表 ===== */
  &__featured,
  &__ranking {
    padding: 48px 16px;
  }

  &__featured {
    padding-bottom: 16px;
  }

  &__featured h2,
  &__ranking h2 {
    margin: 0 0 4px;
    font-size: 24px;
  }

  &__featured p {
    margin: 0 0 24px;
    color: #666;
  }

  &__ranking-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 20px;
  }

  &__products {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 16px;

    &--5 {
      grid-template-columns: repeat(5, minmax(0, 1fr));
    }
  }
}

/* ===== 响应式 ===== */
@media (max-width: 1400px) {
  .home-logged-in__products,
  .home-logged-in__products--5 {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

@media (max-width: 1200px) {
  .home-logged-in__banner-grid {
    grid-template-columns: 180px 1fr 230px;
  }

  .home-logged-in__products,
  .home-logged-in__products--5 {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (max-width: 992px) {
  .home-logged-in__banner {
    padding: 12px 0;
  }

  .home-logged-in__banner-grid {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .home-logged-in__categories {
    order: 1;
    background: #fff;
    color: #111827;
    border: 1px solid #eee;
    border-radius: 12px;
    padding: 12px;
  }

  .home-logged-in__categories-scroll {
    display: flex;
    flex-direction: row;
    flex-wrap: nowrap;
    gap: 8px;
    overflow-x: auto;
    scrollbar-width: none;
    -webkit-overflow-scrolling: touch;

    &::-webkit-scrollbar {
      display: none;
    }
  }

  .home-logged-in__cat-item {
    flex: 0 0 auto;

    &::after {
      display: none;
    }
  }

  .home-logged-in__cat-btn {
    width: auto;
    min-height: 40px;
    padding: 0 14px;
    border-radius: 999px;
    border: 0;
    background: #f3f4f6;
    color: #111827;
    font-size: 14px;
    font-weight: 600;
    white-space: nowrap;

    :deep(.el-icon) {
      margin-left: 4px;
      transition: transform 0.2s ease;
    }

    &.is-open {
      border-color: #111827;
      background: #111827;
      color: #fff;

      :deep(.el-icon) {
        transform: rotate(90deg);
      }
    }
  }

  .home-logged-in__submenu {
    display: none;
  }

  .home-logged-in__child-cards {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 10px;
    padding-top: 10px;
    border-top: 1px solid #f3f4f6;
  }

  .home-logged-in__child-btn {
    width: auto;
    min-height: 36px;
    padding: 0 12px;
    border: 0;
    border-radius: 999px;
    background: #f3f4f6;
    color: #1f2937;
    font-size: 13px;
    font-weight: 600;
    text-align: center;
    cursor: pointer;
    white-space: nowrap;
  }

  .home-logged-in__carousel {
    order: 0;
    width: 100%;
    min-height: 0;
    height: auto;
    max-height: none;
    aspect-ratio: 16 / 9;
    border-radius: 12px;
  }

  .home-logged-in__carousel-content {
    display: none;
  }

  .home-logged-in__arrow {
    width: 32px;
    height: 32px;
  }

  .home-logged-in__carousel-img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    max-height: none;

    :deep(.el-image__inner),
    :deep(img) {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
  }

  .home-logged-in__user-panel {
    order: 2;
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
    align-content: start;
    padding: 12px;
  }

  .home-logged-in__user-head,
  .home-logged-in__balance {
    grid-column: 1 / -1;
    margin-bottom: 0;
  }

  .home-logged-in__quick {
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 4px;
    margin-bottom: 0;
    min-height: 72px;
    padding: 8px 6px;
    text-align: center;
    font-size: 12px;
    line-height: 1.3;

    small {
      display: none;
    }
  }

  .home-logged-in__products,
  .home-logged-in__products--5 {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }

  .home-logged-in__featured,
  .home-logged-in__ranking {
    padding: 20px 16px 8px;
  }

  .home-logged-in__featured h2,
  .home-logged-in__ranking h2 {
    font-size: 18px;
  }

  .home-logged-in__ranking-head {
    margin-bottom: 12px;
  }
}
</style>