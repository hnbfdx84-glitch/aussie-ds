<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useGuestNavigate } from '@/composables/useGuestNavigate'
import { useProductAccess } from '@/composables/useProductAccess'
import { useProductAssetActions } from '@/composables/useProductAssetActions'
import { useFavoritesStore } from '@/stores/favorites'
import { ElMessage } from 'element-plus'
// import { Coin, Download, Promotion } from '@element-plus/icons-vue'
import { Box, Download, Promotion } from '@element-plus/icons-vue'
import type { ProductSummary } from '@/types/catalog'
import { useI18n } from 'vue-i18n'
import { displayCurrency } from '@/utils/currencyDisplay'
import { productSeoLocation } from '@/utils/seoLinks'

const { t } = useI18n()

export interface ProductCardData {
  id: string
  name: string
  mid?:string
  imageUrl: string
  sku?: string
  stockMark?: string
  supplyPrice?: number
  retailPrice?: number
  minPrice?: number
  maxPrice?: number
  currencyCode?: string
  stock?: number
  sales?: number
  shippingFrom?: string
  isBestseller?: boolean
  isPreorder?: boolean
}

const props = defineProps<{
  product: ProductCardData
  showPrice?: boolean
  showFavorite?: boolean
  showAddButton?: boolean
  selectable?: boolean
  selected?: boolean
  listLayout?: boolean
  compact?: boolean
  showStock?: boolean
}>()

const emit = defineEmits<{
  added: []
  'toggle-select': []
}>()

const route = useRoute()
const { goLogin } = useGuestNavigate()
const { canViewDistributorInfo, priceCtaLabel } = useProductAccess()

const displayPrice = computed(() => canViewDistributorInfo.value && !!props.showPrice)

const favoritesStore = useFavoritesStore()
const { downloadProductAssets } = useProductAssetActions()

const priceDisplay = computed(() => {
  const min = props.product.minPrice ?? props.product.supplyPrice
  const max = props.product.maxPrice ?? min
  const code = displayCurrency(props.product.currencyCode)
  if (min == null) return null
  if (max != null && max > min) return `${code}${min} ~ ${max}`
  return `${code}${min}`
})

const showProductActions = computed(
  () => displayPrice.value && priceDisplay.value != null,
)

const showStockInfo = computed(() => {
  if (!canViewDistributorInfo.value) return false
  if (props.showStock === false) return false
  return displayPrice.value
})

const showLoginCta = computed(() => !canViewDistributorInfo.value)

const stockDisplay = computed(() => {
  return props.product.stockMark;
})







function onLoginCta(e: Event) {
  e.preventDefault()
  e.stopPropagation()
  goLogin(route.fullPath)
}

const productLocation = computed(() => productSeoLocation(props.product))


const isFavorite = computed(() => favoritesStore.isFavorite(props.product.id))

function onToggleFavorite(e: Event) {
  e.preventDefault()
  e.stopPropagation()
  const added = favoritesStore.toggle(props.product as ProductSummary)
  ElMessage.success(added ? t('products.addedToSelection') : t('products.removedFromSelection2'))
}


async function onDownload(e: Event) {
  e.preventDefault()
  e.stopPropagation()
  if (!canViewDistributorInfo.value) {
    goLogin(route.fullPath)
    return
  }
  await downloadProductAssets(props.product.sku|| props.product.id,props.product.sku)
}
</script>

<template>
  <article
    class="product-card"
    :class="{
      'is-selected': selected,
      'is-list': listLayout,
      'product-card--compact': compact,
    }"
  >
    <label
      v-if="selectable"
      class="product-card__select"
      @click.stop
    >
      <input
        type="checkbox"
        :checked="selected"
        @change="emit('toggle-select')"
      />
    </label>
    <RouterLink class="product-card__main" :to="productLocation">
    <div class="product-card__media">
      <el-image :src="product.imageUrl" :alt="product.name" fit="cover" lazy />
      <el-tag v-if="product.isBestseller" type="danger" size="small" class="product-card__tag">
        {{ t('products.hotSale') }}
      </el-tag>
      <el-tag v-if="product.isPreorder" type="warning" size="small" class="product-card__tag">
        {{ t('products.preorderTag') }}
      </el-tag>

    </div>

    <div class="product-card__body">
      <template v-if="displayPrice">
        <div class="product-card__price-box">
          <div class="product-card__price-row">
            <span class="product-card__price-label" style="color: var(--text-primary); font-weight: bold;">{{ t('products.supplyPrice') }}</span>
            <strong class="product-card__price-val">{{ priceDisplay }}</strong>
          </div>
        </div>
      </template>
      <h3>{{ product.name }}</h3>
      <button
        v-if="showLoginCta"
        type="button"
        class="product-card__login-hint"
        @click="onLoginCta"
      >
        {{ priceCtaLabel }}
      </button>
      <div v-else class="product-card__footer">
        <p v-if="showStockInfo" class="product-card__stock">
          <el-icon color="#22c55e"><Box /></el-icon>
          <span>{{ t('products.stockLabel') }}:</span> {{ stockDisplay }}
        </p>
        <div v-if="showProductActions" class="product-card__icons">
<!--          <el-tooltip :content="t('products.oneClickPublish')" placement="top">-->
<!--            <span class="product-card__icon-btn">-->
<!--              <el-icon color="#2826c7"><Promotion /></el-icon>-->
<!--            </span>-->
<!--          </el-tooltip>-->
          <el-tooltip :content="isFavorite ? t('products.removeFromFavorites') : t('products.addToFavorites')" placement="top">
            <el-button
                type="primary"
                class="product-card__favorite"
                :class="{ 'is-active': isFavorite }"
                @click="onToggleFavorite"
            >
              {{ isFavorite ? '♥' : '♡' }}
            </el-button>
          </el-tooltip>
          <el-tooltip :content="t('products.download')" placement="top">
            <el-button
                circle
                plain
                type="primary"
                class="product-card__download-btn"
                @click="onDownload"
            >
              <el-icon size="20"><Download /></el-icon>
            </el-button>
          </el-tooltip>
        </div>
      </div>
    </div>
    </RouterLink>

  </article>
</template>

<style scoped lang="scss">
.product-card {
  position: relative;
  display: flex;
  flex-direction: column;
  height: 100%;
  background: #fff;
  border-radius: 12px;
  overflow: hidden;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.06);
  cursor: pointer;
  transition:
    transform 0.3s ease,
    box-shadow 0.3s ease;
  border: 2px solid transparent;

  &.is-static {
    cursor: default;
  }

  &.is-selected {
    border-color: var(--primary-blue);
  }

  &.is-list {
    display: flex;
    flex-direction: row;
    height: auto;

    .product-card__main {
      flex-direction: row;
    }

    .product-card__media {
      width: 140px;
      flex-shrink: 0;
      aspect-ratio: 1;
    }

    .product-card__body {
      flex: 1;
      display: flex;
      flex-direction: column;
      justify-content: center;
    }

    .product-card__login-hint,
    .product-card__footer {
      margin-top: 8px;
    }
  }
  &:hover:not(.is-list):not(.is-static) {
    transform: translateY(-4px);
    box-shadow: 0 12px 28px rgba(0, 0, 0, 0.1);
  }

  &__select {
    position: absolute;
    z-index: 2;
    border-radius: 4px;
    padding: 4px;
    right: 2px;

    input {
      width: 16px;
      height: 16px;
      accent-color: var(--primary-blue);
    }
  }

  &__media {
    position: relative;
    width: 100%;
    aspect-ratio: 1;
    flex-shrink: 0;
    overflow: hidden;
    background: #f3f4f6;

    :deep(.el-image) {
      width: 100%;
      height: 100%;
      display: block;
    }

    :deep(.el-image__inner),
    :deep(img) {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
  }

  &__tag {
    position: absolute;
    top: 8px;
    left: 8px;
  }

  &__favorite {
    width: 34px;
    height: 34px;
    border: none;
    background: none;
    box-shadow: none;
    color: #2826c7;
    font-size: 16px;
    line-height: 1;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    z-index: 2;
    transition: all 0.2s ease;

    &:hover {
      transform: translateY(-1px);
    }

    &.is-active {
      font-size: 24px;
      border-color: #ef4444;
    }
  }

  &__body {
    flex: 1;
    display: flex;
    flex-direction: column;
    min-height: 0;
    padding: 8px;

    h3 {
      margin: 0;
      font-size: 14px;
      line-height: 1.4;
      min-height: calc(1.4em * 2);
      display: -webkit-box;
      -webkit-line-clamp: 2;
      line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
      word-break: break-word;
    }
  }

  &__main {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-width: 0;
    min-height: 0;
    color: inherit;
    text-decoration: none;
  }

  &__sku {
    margin: 0px;
    display: inline-flex;
    align-items: center;
    padding: 4px 8px;
    border-radius: 6px;
    background: #f4f6fb;
    color: #60708f;
    font-size: 13px;
    font-weight: 500;
  }

  &__meta-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 6px;
  }

  &__country {
    margin: 0 0 8px;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    color: #4f39f6;
    font-size: 13px;
    white-space: nowrap;
    flex-shrink: 0;
  }



  &__price-row {
    min-width: 135px;
    display: flex;
    align-items: baseline;
    gap: 8px;
    margin: 0;
  }

  &__price-row + &__price-row {
    margin-top: 6px;
  }

  &__price-label {
    font-size: 13px;
    color: var(--text-secondary);
  }

  &__price-val {
    color: var(--primary-blue);
    font-family: var(--font-sans);
    font-size: var(--font-size-price-sm);
    font-weight: 600;
    line-height: 1.2;
  }




  &__price-box {
    border-radius: 8px;
    display: flex;
    margin-bottom: 4px;
    flex-shrink: 0;
  }

  &__footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-top: auto;
    min-height: 34px;
  }

  &__stock {
    margin: 0;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 13px;
    color: #475569;
    font-weight: 500;
    flex-shrink: 0;
  }

  &__icon-btn {
    display: inline-flex;
    padding: 4px 6px;
    font-size: 16px;
    cursor: pointer;
  }

  &__download-btn {
    border-radius: 3px;
    margin-left: 0;
    background: none;
    border: none;
    color: #2826c7;
  }

  &__stats {
    margin-top: 10px;
    display: flex;
    justify-content: space-between;
    gap: 8px;
  }

  &__meta {
    margin: 0;
    font-size: 13px;
    color: #475569;
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }




  &__icons {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-left: auto;
  }

  &__chip {
    font-size: 13px;
    padding: 0 10px;
    border-radius: 10px;
    font-weight: 600;
    line-height: 34px;
    text-align: center;

    &--ok {
      color: #fff;
      background: linear-gradient(90deg, var(--primary-blue), var(--gradient-mid), #a855f7);
    }

  }

  &__login-hint {
    display: block;
    width: 100%;
    margin-top: auto;
    margin-bottom: 4px;
    padding: 8px 0;
    border: none;
    border-radius: 5px;
    background: #2826c7;
    color: #ffffff;
    font-size: 13px;
    font-weight: bold;
    text-align: center;
    cursor: pointer;
    line-height: 1.2;
  }

  &__add {
    width: 100%;
    margin-top: 8px;
  }

  &--compact {
    border-radius: 8px;
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.06);

    &:hover:not(.is-list):not(.is-static) {
      transform: translateY(-2px);
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.08);
    }

    .product-card__body {
      padding: 10px 10px 8px;

      h3 {
        font-size: 13px;
        min-height: calc(1.4em * 2);
        -webkit-line-clamp: 2;
        line-clamp: 2;
      }
    }

    .product-card__sku {
      font-size: 13px;
      margin-bottom: 6px;
    }

    .product-card__country {
      font-size: 13px;
      margin-bottom: 6px;
      max-width: 58%;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .product-card__price {
      margin-top: 6px;
      font-size: 13px;
    }


    .product-card__stats {
      margin-top: 8px;
    }

    .product-card__meta {
      font-size: 13px;
    }

    .product-card__add {
      margin-top: 6px;
      height: 28px;
      font-size: 13px;
    }

    .product-card__tag {
      transform: scale(0.9);
      transform-origin: top left;
    }
  }
}

@media (max-width: 992px) {
  .product-card:hover:not(.is-list):not(.is-static) {
    transform: none;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.06);
  }

  .product-card.is-list .product-card__media {
    width: 96px;
  }

  .product-card__price-row {
    min-width: 0;
    flex-wrap: wrap;
  }
}
</style>
