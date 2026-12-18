<script setup lang="ts">
import { computed } from 'vue'
import { useCurrencyStore } from '@/stores/currency'
import type { ProductSummary } from '@/types/catalog'
import { useI18n } from 'vue-i18n'
import { productSeoLocation } from '@/utils/seoLinks'
const props = defineProps<{
  product: ProductSummary
}>()
const { t } = useI18n()
const currencyStore = useCurrencyStore()

const supply = computed(() =>
  props.product.supplyPrice != null
    ? currencyStore.formatPrice(props.product.supplyPrice)
    : '—',
)

const retail = computed(() =>
  props.product.retailPrice != null
    ? currencyStore.formatPrice(props.product.retailPrice)
    : '—',
)

const productLocation = computed(() => productSeoLocation(props.product))
</script>

<template>
  <RouterLink
    class="recommend-card"
    :to="productLocation"
  >
    <el-image :src="product.imageUrl" :alt="product.name" fit="cover" class="recommend-card__img" />
    <div class="recommend-card__body">
      <h3>{{ product.name }}</h3>
      <p class="recommend-card__supply">{{ t('recommend.yourPrice') }} <strong>{{ supply }}</strong></p>
      <p class="recommend-card__retail">{{ t('recommend.retailPrice') }} {{ retail }}</p>
      <p v-if="product.sales != null" class="recommend-card__sales">{{ t('recommend.sold') }} {{ product.sales }}</p>
    </div>
  </RouterLink>
</template>

<style scoped lang="scss">
.recommend-card {
  display: block;
  color: inherit;
  text-decoration: none;
  border: 1px solid #e5e7eb;
  border-radius: 10px;
  overflow: hidden;
  background: #fff;
  cursor: pointer;
  transition:
    box-shadow 0.2s ease,
    transform 0.2s ease;

  &.is-static {
    cursor: default;
  }

  &:hover:not(.is-static) {
    transform: translateY(-3px);
    box-shadow: 0 10px 24px rgba(0, 0, 0, 0.08);
  }

  &__img {
    width: 100%;
    aspect-ratio: 1;
  }

  &__body {
    padding: 12px;

    h3 {
      margin: 0 0 8px;
      font-size: 13px;
      font-weight: 600;
      line-height: 1.35;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
      color: var(--text-primary);
    }
  }

  &__supply {
    margin: 0 0 4px;
    font-size: 13px;
    color: var(--text-secondary);

    strong {
      color: var(--primary-blue);
      font-family: var(--font-sans);
      font-size: var(--font-size-price-sm);
      font-weight: 600;
    }
  }

  &__retail {
    margin: 0 0 4px;
    font-size: 13px;
    color: var(--text-secondary);
  }

  &__sales {
    margin: 0;
    font-size: 13px;
    color: var(--text-secondary);
  }
}
</style>
