<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { ArrowDown, Download, Grid, List, Plus } from '@element-plus/icons-vue'
import type { ProductAdvancedFilters } from '@/types/catalog'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
const props = defineProps<{
  selectedCount: number
  totalCount: number
  sort: string
  viewMode: 'grid' | 'list'
  loggedIn?: boolean
  showFilters?: boolean
  filters?: ProductAdvancedFilters
}>()

const emit = defineEmits<{
  'update:sort': [value: string]
  'update:viewMode': [value: 'grid' | 'list']
  'toggle-all': []
  'add-to-cart': []
  download: []
  'apply-filters': [value: ProductAdvancedFilters]
}>()

const allSelected = computed(
    () => props.totalCount > 0 && props.selectedCount === props.totalCount,
)

const sortModel = computed({
  get: () => props.sort,
  set: (v: string) => emit('update:sort', v),
})

const quickOpen = ref(false)
const priceOpen = ref(false)

const form = reactive({
  inStock: false,
  bestseller: false,
  freeShip: false,
  preorder: false,
  priceMin: undefined as number | undefined,
  priceMax: undefined as number | undefined,
})

function syncFromProps(value?: ProductAdvancedFilters) {
  form.inStock = Boolean(value?.inStock)
  form.bestseller = Boolean(value?.bestseller)
  form.freeShip = Boolean(value?.freeShip)
  form.preorder = Boolean(value?.preorder)
  form.priceMin = value?.priceMin
  form.priceMax = value?.priceMax
}

watch(
    () => props.filters,
    (value) => syncFromProps(value),
    { immediate: true, deep: true },
)

const quickActiveCount = computed(() => {
  let n = 0
  if (props.filters?.inStock) n += 1
  if (props.filters?.bestseller) n += 1
  if (props.filters?.freeShip) n += 1
  if (props.filters?.preorder) n += 1
  return n
})

const hasPriceFilter = computed(
    () =>
        props.filters?.priceMin !== undefined ||
        props.filters?.priceMax !== undefined,
)

const quickLabel = computed(() =>
    quickActiveCount.value > 0 ? t('products.quickFilterCount', { count: quickActiveCount.value }) : t('products.quickFilter'),
)


const priceLabel = computed(() => {
  const min = props.filters?.priceMin
  const max = props.filters?.priceMax
  if (min !== undefined && max !== undefined) return `A$${min} – A$${max}`
  if (min !== undefined) return `≥ A$${min}`
  if (max !== undefined) return `≤ A$${max}`
  return t('products.priceRange')
})

function buildValue(): ProductAdvancedFilters {
  return {
    inStock: form.inStock || undefined,
    bestseller: form.bestseller || undefined,
    freeShip: form.freeShip || undefined,
    preorder: form.preorder || undefined,
    priceMin: form.priceMin,
    priceMax: form.priceMax,
  }
}

function applyQuick() {
  emit('apply-filters', buildValue())
  quickOpen.value = false
}

function resetQuick() {
  form.inStock = false
  form.bestseller = false
  form.freeShip = false
  form.preorder = false
  emit('apply-filters', buildValue())
  quickOpen.value = false
}

function applyPrice() {
  emit('apply-filters', buildValue())
  priceOpen.value = false
}

function resetPrice() {
  form.priceMin = undefined
  form.priceMax = undefined
  emit('apply-filters', buildValue())
  priceOpen.value = false
}

function onAdd() {
  if (props.selectedCount === 0) return
  emit('add-to-cart')
  // ElMessage.success(`已添加 ${props.selectedCount} 款产品到购物车清单`)
}

function onDownload() {
  if (props.selectedCount === 0) return
  emit('download')
  // ElMessage.info(`正在下载 ${props.selectedCount} 款产品信息`)
}
</script>

<template>
  <div class="product-toolbar">
    <div class="product-toolbar__left">
      <label class="product-toolbar__select-all">
        <input
            type="checkbox"
            :checked="allSelected"
            @change="emit('toggle-all')"
        />
        <span>{{ selectedCount > 0 ? t('products.selectedCount', { count: selectedCount }) : t('products.selectAll') }}</span>
      </label>
    </div>

    <div class="product-toolbar__right">
      <template v-if="loggedIn !== false">
        <el-button
            type="primary"
            :disabled="selectedCount === 0"
            @click="onAdd"
        >
          <el-icon><Plus /></el-icon>
          {{ t('products.addToFavoriteList') }}
        </el-button>
        <el-button :disabled="selectedCount === 0" @click="onDownload" style="margin-left: 0px;">
          <el-icon><Download /></el-icon>
          {{ t('products.downloadSkuPackage') }}
        </el-button>
      </template>
      <template v-if="showFilters !== false">
        <el-popover
            v-model:visible="quickOpen"
            placement="bottom-end"
            :width="220"
            trigger="click"
        >
          <template #reference>
            <button
                type="button"
                class="product-toolbar__filter-btn"
                :class="{ 'is-active': quickActiveCount > 0 || quickOpen }"
            >
              <span>{{ quickLabel }}</span>
              <el-icon :size="14"><ArrowDown /></el-icon>
            </button>
          </template>
          <div class="product-toolbar__panel">
            <label class="product-toolbar__check">
              <input v-model="form.inStock" type="checkbox" />
              <span>{{ t('products.inStock') }}</span>
            </label>
<!--            <label class="product-toolbar__check">-->
<!--              <input v-model="form.bestseller" type="checkbox" />-->
<!--              <span>{{ t('products.bestseller') }}</span>-->
<!--            </label>-->

            <div class="product-toolbar__panel-actions">
              <el-button size="small" @click="resetQuick">{{ t('products.reset') }}</el-button>
              <el-button type="primary" size="small" @click="applyQuick">{{ t('products.apply') }}</el-button>
            </div>
          </div>
        </el-popover>

        <el-popover
            v-model:visible="priceOpen"
            placement="bottom-end"
            :width="200"
            trigger="click"
        >
          <template #reference>
            <button
                type="button"
                class="product-toolbar__filter-btn"
                :class="{ 'is-active': hasPriceFilter || priceOpen }"
            >
              <span>{{ priceLabel }}</span>
              <el-icon :size="14"><ArrowDown /></el-icon>
            </button>
          </template>
          <div class="product-toolbar__panel">
            <div class="product-toolbar__price-row">
              <el-input-number
                  v-model="form.priceMin"
                  :min="0"
                  :controls="false"
                  :placeholder="t('products.priceMin')"
              />
              <span>—</span>
              <el-input-number
                  v-model="form.priceMax"
                  :min="0"
                  :controls="false"
                  :placeholder="t('products.priceMax')"
              />
            </div>
            <div class="product-toolbar__panel-actions">
              <el-button size="small" @click="resetPrice">{{ t('products.reset') }}</el-button>
              <el-button type="primary" size="small" @click="applyPrice">{{ t('products.apply') }}</el-button>
            </div>
          </div>
        </el-popover>
      </template>

      <el-select v-model="sortModel" class="product-toolbar__sort" size="default">
        <el-option :label="t('products.sortBestseller')" value="sales" />
        <el-option :label="t('products.sortPriceLowToHigh')" value="price_asc" />
        <el-option :label="t('products.sortPriceHighToLow')" value="price_desc" />
      </el-select>

      <div class="product-toolbar__view-toggle">
        <button
            type="button"
            :class="{ 'is-active': viewMode === 'grid' }"
            @click="emit('update:viewMode', 'grid')"
        >
          <el-icon><Grid /></el-icon>
        </button>
        <button
            type="button"
            :class="{ 'is-active': viewMode === 'list' }"
            @click="emit('update:viewMode', 'list')"
        >
          <el-icon><List /></el-icon>
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.product-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 16px;
  background: #fff;
  border-radius: 8px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
  padding: 12px 16px;
  margin-bottom: 16px;

  &__left,
  &__right {
    display: flex;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
  }

  :deep(.el-button--primary) {
    box-shadow: 0 4px 12px rgba(40, 38, 199, 0.2);
  }

  &__select-all {
    display: flex;
    align-items: center;
    gap: 8px;
    cursor: pointer;
    font-size: 14px;
    color: #6b7280;

    input {
      width: 16px;
      height: 16px;
      accent-color: var(--primary-blue);
    }
  }

  &__filter-btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 32px;
    padding: 0 12px;
    box-sizing: border-box;
    border: 1px solid #d1d5db;
    border-radius: 8px;
    background: #fff;
    color: #374151;
    font-size: 13px;
    line-height: 1;
    cursor: pointer;
    transition:
        border-color 0.15s,
        color 0.15s,
        background 0.15s;

    &:hover {
      border-color: var(--primary-blue);
      color: var(--primary-blue);
    }

    &.is-active {
      border-color: var(--primary-blue);
      color: var(--primary-blue);
      background: rgba(40, 38, 199, 0.06);
    }
  }

  &__sort {
    width: 160px;

    :deep(.el-select__wrapper) {
      min-height: 32px;
      height: 32px;
      border-radius: 8px;
      box-shadow: 0 0 0 1px #d1d5db inset;
    }

    :deep(.el-select__wrapper:hover) {
      box-shadow: 0 0 0 1px var(--primary-blue) inset;
    }

    :deep(.el-select__wrapper.is-focused) {
      box-shadow: 0 0 0 1px var(--primary-blue) inset !important;
    }
  }

  &__view-toggle {
    display: flex;
    height: 32px;
    box-sizing: border-box;
    border: 1px solid #d1d5db;
    border-radius: 8px;
    overflow: hidden;

    button {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 0 10px;
      border: none;
      background: #fff;
      color: #6b7280;
      cursor: pointer;

      &.is-active {
        background: var(--primary-blue);
        color: #fff;
      }

      &:hover:not(.is-active) {
        background: #f9fafb;
      }
    }
  }
}

.product-toolbar__panel {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.product-toolbar__check {
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  font-size: 13px;
  color: #374151;

  input {
    width: 16px;
    height: 16px;
    accent-color: var(--primary-blue);
  }

  &:hover span {
    color: var(--primary-blue);
  }
}

.product-toolbar__price-row {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;

  .el-input-number {
    width: 72px;
  }

  span {
    color: #9ca3af;
  }
}

.product-toolbar__panel-actions {
  display: flex;
  justify-content: center;
  gap: 8px;
  padding-top: 4px;
}

@media (max-width: 992px) {
  .product-toolbar {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    flex-wrap: nowrap;
    gap: 10px;
    overflow: visible;
    padding: 12px;
    margin-bottom: 12px;
    border-radius: 12px;
  }

  .product-toolbar__left,
  .product-toolbar__right {
    width: 100%;
    flex-wrap: wrap;
    gap: 8px;
  }

  .product-toolbar__right :deep(.el-button) {
    flex: 1 1 calc(50% - 8px);
    margin-left: 0;
    min-height: 40px;
  }

  .product-toolbar__right :deep(.el-tooltip__trigger) {
    flex: 1 1 calc(50% - 8px);
    min-width: 0;
  }

  .product-toolbar__filter-btn {
    width: 100%;
    min-height: 40px;
    height: auto;
    justify-content: center;
  }

  .product-toolbar__sort {
    flex: 1 1 160px;
    width: auto;
    min-width: 0;
  }

  .product-toolbar__sort :deep(.el-select__wrapper) {
    min-height: 40px;
    height: 40px;
  }

  .product-toolbar__view-toggle {
    flex: 0 0 auto;
    height: 40px;
    margin-left: auto;
  }
}
</style>
