<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { getMarketingCategories } from '@/api/categories'
import type { MarketingCategoryItem } from '@/types/catalog'
import { resolveMarketingCategoryLabel } from '@/utils/marketingCategory'
import { useGuestNavigate } from '@/composables/useGuestNavigate'
import { useI18n } from 'vue-i18n'

const { navigate } = useGuestNavigate()
const { t, locale } = useI18n()
const rawCategories = ref<MarketingCategoryItem[]>([])
const activeSlug = ref<string | null>(null)
const loading = ref(true)

const PLACEHOLDER_IMAGE =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240"><rect width="240" height="240" fill="#eef2ff"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="#2826C7" font-size="22" font-family="sans-serif">Aus</text></svg>',
  )

const categories = computed(() =>
  rawCategories.value
    .filter((item) => Boolean(item.cateCode?.trim()))
    .map((item) => ({
      id: String(item.id),
      slug: item.cateCode.trim(),
      name: resolveMarketingCategoryLabel(item, locale.value),
      imageUrl: item.icon?.trim() || PLACEHOLDER_IMAGE,
    })),
)

onMounted(async () => {
  try {
    rawCategories.value = await getMarketingCategories(2)
  } catch {
    rawCategories.value = []
  } finally {
    loading.value = false
  }
})

function onCategoryClick(slug: string) {
  navigate({ name: 'Products', query: { filter: slug } })
}
</script>

<template>
  <section class="category-nav">
    <div class="container">
      <div class="category-nav__head">
        <h2>{{ t('home.categoryNavTitle') }}</h2>
        <p>{{ t('home.categoryNavSubtitle') }}</p>
      </div>

      <div v-loading="loading" class="category-nav__grid">
        <button
          v-for="item in categories"
          :key="item.id"
          type="button"
          class="category-nav__card"
          :class="{ 'is-active': activeSlug === item.slug }"
          @click="activeSlug = item.slug; onCategoryClick(item.slug)"
          @mouseenter="activeSlug = item.slug"
          @mouseleave="activeSlug = null"
        >
          <el-image :src="item.imageUrl" :alt="item.name" fit="cover" class="category-nav__img" lazy />
          <div class="category-nav__overlay">
            <span>{{ item.name }}</span>
          </div>
        </button>
      </div>
    </div>
  </section>
</template>

<style scoped lang="scss">
.category-nav {
  padding: 64px 0;
  background: #fff;

  &__head {
    text-align: center;
    margin-bottom: 40px;

    h2 {
      margin: 0 0 8px;
      font-size: 24px;
      color: var(--primary-blue);
    }

    p {
      margin: 0;
      color: #000;
    }
  }

  &__grid {
    display: grid;
    grid-template-columns: repeat(6, 1fr);
    gap: 16px;
    min-height: 120px;
  }

  &__card {
    position: relative;
    border: none;
    padding: 0;
    border-radius: 16px;
    overflow: hidden;
    cursor: pointer;
    aspect-ratio: 1;
    background: #f3f4f6;
    transition:
      transform 0.3s ease,
      box-shadow 0.3s ease;

    &:hover,
    &.is-active {
      transform: scale(1.05);
      box-shadow: 0 12px 28px rgba(40, 38, 199, 0.2);

      .category-nav__overlay {
        background: var(--accent-lime);
        color: #000;
      }
    }
  }

  &__img {
    width: 100%;
    height: 100%;
  }

  &__overlay {
    position: absolute;
    inset: auto 0 0;
    padding: 12px;
    background: rgba(255, 255, 255, 0.85);
    text-align: center;
    font-weight: 600;
    font-size: 14px;
    transition: background 0.25s ease;
  }
}

@media (max-width: 992px) {
  .category-nav__grid {
    display: flex;
    flex-wrap: nowrap;
    overflow-x: auto;
    scroll-snap-type: x mandatory;
    gap: 12px;
    padding-bottom: 8px;
    scrollbar-width: none;
    -webkit-overflow-scrolling: touch;

    &::-webkit-scrollbar {
      display: none;
    }
  }

  .category-nav__card {
    flex: 0 0 140px;
    scroll-snap-align: start;
    aspect-ratio: auto;
    height: 88px;
  }
}
</style>
