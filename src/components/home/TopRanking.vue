<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { Trophy } from '@element-plus/icons-vue'
import { fetchTopRanking } from '@/api/products'
import { getMockTopRanking } from '@/data/mockCatalog'
import type { ProductSummary } from '@/types/catalog'
import { useGuestNavigate } from '@/composables/useGuestNavigate'
import { useProductAccess } from '@/composables/useProductAccess'
import { useI18n } from 'vue-i18n'
import { productSeoLocation } from '@/utils/seoLinks'
const { goLogin } = useGuestNavigate()
const { isOnboardingIncomplete } = useProductAccess()
const products = ref<ProductSummary[]>([])
const loading = ref(true)
const { t } = useI18n()
onMounted(async () => {
  try {
    products.value = await fetchTopRanking(6)
  } catch {
    products.value = getMockTopRanking(t)
  } finally {
    loading.value = false
  }
})

</script>

<template>
  <section class="top-ranking">
    <div class="container">
      <div class="top-ranking__head">
        <div class="top-ranking__title">
          <h2>{{ t('home.rankingTitle') }}</h2>
          <el-icon :size="28" color="#f97316"><Trophy /></el-icon>
        </div>
        <p>{{ t('home.rankingSubtitle') }}</p>
      </div>

      <div v-loading="loading" class="top-ranking__grid">
        <RouterLink
          v-for="(item, index) in products"
          :key="item.id"
          class="top-ranking__card"
          :to="productSeoLocation(item)"
        >
          <el-image :src="item.imageUrl" :alt="item.name" fit="cover" class="top-ranking__img" lazy />
          <span class="top-ranking__badge">{{ item.rank ?? index + 1 }}</span>
          <div class="top-ranking__name">{{ item.name }}</div>
        </RouterLink>
      </div>

      <div class="top-ranking__cta">
        <el-button type="primary" size="large" class="top-ranking__cta-btn" @click="goLogin('/pricing')">
          {{ isOnboardingIncomplete ? t('home.completeOnboardingToViewPrice') : t('home.loginToViewPrice') }}
        </el-button>
      </div>
    </div>
  </section>
</template>

<style scoped lang="scss">
.top-ranking {
  padding: 64px 0;
  background: linear-gradient(180deg, #f5f6fa 0%, #fff 100%);

  &__head {
    text-align: center;
    margin-bottom: 40px;

    p {
      margin: 8px 0 0;
      color: #000;
    }
  }

  &__title {
    display: inline-flex;
    align-items: center;
    gap: 8px;

    h2 {
      margin: 0;
      font-size: 24px;
      background: linear-gradient(90deg, #f97316, #ef4444);
      -webkit-background-clip: text;
      background-clip: text;
      color: transparent;
    }
  }

  &__grid {
    display: grid;
    grid-template-columns: repeat(6, 1fr);
    gap: 16px;
    min-height: 140px;
  }

  &__card {
    display: block;
    color: inherit;
    text-decoration: none;
    position: relative;
    border: none;
    padding: 0;
    border-radius: 16px;
    overflow: hidden;
    cursor: pointer;
    background: #fff;
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.08);
    transition:
      transform 0.3s ease,
      box-shadow 0.3s ease;

    &.is-static {
      cursor: default;
    }

    &:hover:not(.is-static) {
      transform: scale(1.05);
      box-shadow: 0 12px 28px rgba(0, 0, 0, 0.12);

      .top-ranking__name {
        opacity: 1;
        transform: translateY(0);
      }
    }
  }

  &__img {
    width: 100%;
    aspect-ratio: 1;
    display: block;
  }

  &__badge {
    position: absolute;
    top: 10px;
    left: 10px;
    width: 32px;
    height: 32px;
    border-radius: 50%;
    background: linear-gradient(135deg, #f97316, #ef4444);
    color: #fff;
    font-weight: 700;
    font-size: 14px;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  &__name {
    position: absolute;
    inset: auto 0 0;
    padding: 12px;
    background: linear-gradient(transparent, rgba(0, 0, 0, 0.75));
    color: #fff;
    font-weight: 600;
    font-size: 14px;
    text-align: center;
    opacity: 0;
    transform: translateY(8px);
    transition:
      opacity 0.3s ease,
      transform 0.3s ease;
  }

  &__cta {
    text-align: center;
    margin-top: 40px;
  }

  &__cta-btn {
    background: var(--primary-blue) !important;
    border-color: var(--primary-blue) !important;
    padding: 12px 40px;
    font-weight: 600;
  }
}

@media (max-width: 992px) {
  .top-ranking__grid {
    grid-template-columns: repeat(3, 1fr);
  }
}

@media (max-width: 768px) {
  .top-ranking__grid {
    display: flex;
    overflow-x: auto;
    scroll-snap-type: x mandatory;
    gap: 12px;

    .top-ranking__card {
      flex: 0 0 calc(50% - 6px);
      scroll-snap-align: start;
    }
  }
}
</style>
