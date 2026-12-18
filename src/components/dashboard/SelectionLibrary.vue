<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ElLoading, ElMessage } from 'element-plus'
import { Download } from '@element-plus/icons-vue'
import ListPlatformDialog from '@/components/product/ListPlatformDialog.vue'
import { batchDownloadSkuAssets, fetchProductById } from '@/api/products'

import { getMockProductById, MOCK_PRODUCTS } from '@/data/mockProducts'
import { useCartStore } from '@/stores/cart'
import { useCurrencyStore } from '@/stores/currency'
import { useFavoritesStore, type FavoriteEntry } from '@/stores/favorites'
import type { ProductSummary } from '@/types/catalog'
import { useI18n } from 'vue-i18n'
import { productSeoLocation } from '@/utils/seoLinks'

const { t } = useI18n()
/** 选品库列表项：由收藏条目映射，统一「收藏」与「我的选品库」 */
interface SelectionItem {
  lineId: string
  id: string
  detailId: string
  name: string
  imageUrl: string
  category: string
  symbol: string
  currencyCode: string
  supplyPrice: number
  retailPrice?: number
  stock?: number
  stockMark?: string
  shippingFee: string
  variantSku?: string
  sku?: string
}

const router = useRouter()
const favoritesStore = useFavoritesStore()
const cartStore = useCartStore()
const currencyStore = useCurrencyStore()

const loading = ref(false)
const syncVisible = ref(false)
const syncProductName = ref('')
const downloadLoading = ref(false)
const selectedLineIds = ref<string[]>([])
const resolvedItems = ref<SelectionItem[]>([])
const searchKeyword = ref('')
const searchQuery = ref('')

const total = computed(() => favoritesStore.total)
const products = computed(() => resolvedItems.value)

const lineIdList = computed(() => products.value.map((p) => p.lineId))
const isAllSelected = computed(
    () => lineIdList.value.length > 0 && selectedLineIds.value.length === lineIdList.value.length,
)

watch(lineIdList, (ids) => {
  const idSet = new Set(ids)
  selectedLineIds.value = selectedLineIds.value.filter((id) => idSet.has(id))
})

// watch(
//     () => favoritesStore.entries.map((e) => e.key).join(','),
//     () => {
//       if (favoritesStore.entries.length > 0) {
//         void loadItems()
//       }
//     },
// )

onMounted(async () => {
  await favoritesStore.refreshFavorites()
  await loadItems()
})


async function onSearch() {
  searchQuery.value = searchKeyword.value
  await favoritesStore.refreshFavorites(1, favoritesStore.pageSize, searchKeyword.value.trim())
  await loadItems()
}

async function onClearSearch() {
  searchKeyword.value = ''
  searchQuery.value = ''
  await favoritesStore.refreshFavorites(1, favoritesStore.pageSize)
  await loadItems()
}

async function resolveProduct(entry: FavoriteEntry): Promise<ProductSummary | null> {
  let p: ProductSummary | undefined
  if (entry.name && entry.imageUrl) {
    p = {
      id: entry.skuId,
      name: entry.name,
      mid: entry.mid,
      imageUrl: entry.imageUrl,
      sku: entry.sku,
      supplyPrice: entry.supplyPrice,
      currencyCode: entry.currencyCode,
      cateName: entry.cateName,
      symbol: entry.symbol,
      retailPrice: entry.retailPrice,
      stock: entry.stockQuantity,
      stockMark: entry.stockMark,
      shippingFrom: entry.shippingFrom,
    }
  }
  if (!p) {
    try {
      p = (await fetchProductById(entry.skuId)) as ProductSummary
    } catch {
      /* use mock */
    }
    if (!p) p = getMockProductById(entry.skuId)
  }
  if (!p) return null
  return {
    ...p,
    imageUrl: entry.imageUrl || p.imageUrl,
    sku: entry.sku || p.sku,
    supplyPrice: entry.supplyPrice ?? p.supplyPrice,
    stock: entry.stock ?? p.stock,
  }
}
function toSelectionItem(entry: FavoriteEntry, product: ProductSummary): SelectionItem {
  const mock = MOCK_PRODUCTS.find((x) => x.id === entry.skuId)
  const detailId = entry.mid || product.mid || entry.sku || entry.skuId
  return {
    lineId: entry.key,
    id: entry.skuId,
    detailId,
    name: product.name || entry.name ||  t('products.unnamedProduct'),
    imageUrl: entry.imageUrl || product.imageUrl,
    category: entry.cateName ?? '—',
    supplyPrice: product.supplyPrice ?? entry.supplyPrice ?? 0,
    retailPrice: product.retailPrice ?? entry.retailPrice,
    stock: product.stock ?? entry.stock,
    stockMark: product.stockMark ?? entry.stockMark,
    currencyCode: entry.currencyCode,
    symbol: entry.symbol,
    shippingFee: currencyStore.formatPrice(8),
    sku: product.sku || entry.sku || entry.skuId,
  }
}

async function loadItems() {
  loading.value = true
  try {
    const list: SelectionItem[] = []
    for (const entry of favoritesStore.entries) {
      const p = await resolveProduct(entry)
      if (!p) continue
      list.push(toSelectionItem(entry, p))
    }
    resolvedItems.value = list
  } finally {
    loading.value = false
  }
}

function checkedFromEvent(event: Event) {
  return (event.target as HTMLInputElement | null)?.checked ?? false
}

function toggleAll(checked: boolean) {
  selectedLineIds.value = checked ? [...lineIdList.value] : []
}

function toggleItem(lineId: string, checked: boolean) {
  if (checked) {
    if (!selectedLineIds.value.includes(lineId)) selectedLineIds.value.push(lineId)
    return
  }
  selectedLineIds.value = selectedLineIds.value.filter((id) => id !== lineId)
}

function productLocation(product: SelectionItem) {
  return productSeoLocation({
    id: product.id,
    sku: product.sku || product.variantSku,
    name: product.name,
  })
}

function openSyncDialog(product: SelectionItem) {
  syncProductName.value = product.name
  syncVisible.value = true
}

async function downloadSelectedAssets() {
  if (!selectedLineIds.value.length) {
    ElMessage.warning(t('products.pleaseSelectDownload'))
    return
  }

  const selected = resolvedItems.value.filter((p) => selectedLineIds.value.includes(p.lineId))
  if (!selected.length) return

  const skuIds = selected.map((p) => p.sku || p.id)

  downloadLoading.value = true
  const loadingInst = ElLoading.service({
    lock: true,
    text: t('products.downloadingAssets'),
    background: 'rgba(255, 255, 255, 0.7)',
  })
  try {
    await batchDownloadSkuAssets(skuIds)
    ElMessage.success(t('products.downloadAssetsSuccess', { count: skuIds.length }))
  } catch {
    ElMessage.error(t('products.downloadAssetsFailed'))
  } finally {
    downloadLoading.value = false
    loadingInst.close()
  }
}

async function deleteSelected() {
  if (!selectedLineIds.value.length) return
  for (const lineId of selectedLineIds.value) {
    favoritesStore.removeEntry(lineId)
  }

  const keyword = searchQuery.value.trim()
  let pageNum = favoritesStore.page
  await favoritesStore.refreshFavorites(pageNum, favoritesStore.pageSize, keyword)
  if (!favoritesStore.entries.length && favoritesStore.total > 0 && pageNum > 1) {
    pageNum = Math.max(1, Math.ceil(favoritesStore.total / favoritesStore.pageSize))
    await favoritesStore.refreshFavorites(pageNum, favoritesStore.pageSize, keyword)
  }
  await loadItems()
  selectedLineIds.value = []
  ElMessage.success(t('products.removedFromSelection'))
}

async function addSelectedToCart() {
  const targets = selectedLineIds.value.length
      ? resolvedItems.value.filter((p) => selectedLineIds.value.includes(p.lineId))
      : resolvedItems.value
  if (!targets.length) {
    ElMessage.warning(t('products.selectionEmpty2'))
    return
  }
  const batchItems = targets
      .filter((item) => item.sku || item.detailId)
      .map((item) => {
        const sku = item.sku || item.detailId
        return {
          id: item.id,
          name: item.name,
          imageUrl: item.imageUrl,
          sku: item.sku,
          supplyPrice: item.supplyPrice,
          retailPrice: item.retailPrice,
          stock: item.stock,
          skuVariant: {
            variantSku: sku,
            imageUrl: item.imageUrl,
            price: item.supplyPrice,
            stockQuantity: item.stock,
          },
        }
      })

  if (!batchItems.length) {
    ElMessage.warning(t('products.noProductsToAdd'))
    return
  }

  const ok = await cartStore.batchAddFromProducts(batchItems)
  if (ok) {
    ElMessage.success(t('products.addedToCart', { count: batchItems.length }))
    selectedLineIds.value = []
  } else {
    // ElMessage.error('加入购物车失败')
  }
}

function goCart() {
  void router.push({ name: 'Cart' })
}

function goProducts() {
  void router.push({ name: 'Products' })
}
</script>

<template>
  <div v-loading="loading" class="selection-library">
    <div class="selection-library__toolbar">
      <label>
        <input
          :checked="isAllSelected"
          type="checkbox"
          @change="toggleAll(checkedFromEvent($event))"
        />
        {{ t('products.selectAll') }}
      </label>
      <span class="selection-library__muted">{{ t('products.selectedCount', { count: selectedLineIds.length }) }}</span>
      <span class="selection-library__muted">{{ t('products.totalItems', { count: favoritesStore.count }) }}</span>

      <div class="selection-library__actions">
         <div class="selection-library__search">
            <el-input
                v-model="searchKeyword"
                :placeholder="t('products.searchByNameOrSku')"
                clearable
                style="width: 220px; margin-right: 12px;"
                @keyup.enter="onSearch"
                @clear="onClearSearch"
            />
            <el-button type="primary" @click="onSearch">{{ t('common.search') }}</el-button>
          </div>

        <el-button
          :disabled="!selectedLineIds.length || downloadLoading"
          :loading="downloadLoading"
          @click="downloadSelectedAssets"
        >
          <el-icon><Download /></el-icon>
          {{ t('products.downloadSelectedAssets') }}
        </el-button>
        <el-button :disabled="!total" @click="addSelectedToCart">
          {{ selectedLineIds.length ? t('products.addToCartList') : t('products.addToCartListAll') }}
        </el-button>
        <el-button text @click="goCart">{{ t('products.viewCartList') }}</el-button>
        <el-button
          text
          type="danger"
          :disabled="!selectedLineIds.length"
          @click="deleteSelected"
        >
          {{ t('products.delete') }}
        </el-button>
      </div>
    </div>

    <el-empty v-if="!total && !loading" :description="t('products.selectionEmpty')">
      <el-button type="primary" @click="goProducts">{{ t('products.browseProducts') }}</el-button>
    </el-empty>


    <template v-else-if="total">
      <div class="selection-library__list">
        <div v-for="p in products" :key="p.lineId" class="selection-library__card">
          <input
            :checked="selectedLineIds.includes(p.lineId)"
            class="selection-library__check"
            type="checkbox"
            @change="toggleItem(p.lineId, checkedFromEvent($event))"
          />
          <RouterLink :to="productLocation(p)" class="selection-library__img-link">
            <el-image :src="p.imageUrl" fit="cover" class="selection-library__img" />
          </RouterLink>
          <div class="selection-library__body">
            <h4 class="selection-library__title">
              <RouterLink :to="productLocation(p)">{{ p.name }}</RouterLink>
            </h4>
            <p class="selection-library__meta">
              <span>{{ t('products.category') }}：{{ p.category }}</span>
              <span>{{ t('products.supplyPrice') }}: {{p.symbol}}{{ p.supplyPrice }}</span>
              <span>{{ t('products.stock') }}: {{ p.stockMark }}</span>
<!--              <span>{{ t('products.shippingFee') }}: {{ p.shippingFee }}</span>-->
              <span v-if="p.variantSku">SKU: {{ p.variantSku }}</span>
            </p>
          </div>
<!--          <div class="selection-library__card-actions">-->
<!--            <el-button type="primary" class="btn-gradient" @click="openSyncDialog(p)">-->
<!--              {{ t('products.syncToShop') }}-->
<!--            </el-button>-->
<!--          </div>-->
        </div>
      </div>

      <div class="selection-library__pager">
        <span class="selection-library__muted">{{ t('products.totalRecords', { total }) }}</span>
        <el-pagination
            v-model:current-page="favoritesStore.page"
            v-model:page-size="favoritesStore.pageSize"
            :page-sizes="[20, 50, 100]"
            :total="total"
            layout="sizes, prev, pager, next"
            background
            @update:current-page="async (p: number) => { await favoritesStore.refreshFavorites(p); await loadItems() }"
            @update:page-size="async (s: number) => { await favoritesStore.refreshFavorites(1, s); await loadItems() }"
        />
      </div>
    </template>

    <ListPlatformDialog v-model:visible="syncVisible" :product-name="syncProductName" />
  </div>
</template>

<style scoped lang="scss">
.selection-library {
  &__toolbar {
    display: flex;
    align-items: center;
    gap: 16px;
    margin-bottom: 20px;
    flex-wrap: wrap;

    label {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 14px;
    }
  }

  &__actions {
    margin-left: auto;
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }

  &__muted {
    font-size: 14px;
    color: #6b7280;
  }

  &__list {
    display: flex;
    flex-direction: column;
    gap: 10px;
    width: 100%;
    min-width: 0;
  }

  &__card {
    background: #fff;
    border: 1px solid #e8edf3;
    border-radius: 14px;
    box-shadow: 0 2px 10px rgba(15, 23, 42, 0.04);
    padding: 12px 14px;
    display: flex;
    align-items: center;
    gap: 14px;
    width: 100%;
    min-width: 0;
    box-sizing: border-box;
  }

  &__check {
    width: 16px;
    height: 16px;
    flex-shrink: 0;
    cursor: pointer;
  }

  &__img-link {
    display: block;
    flex-shrink: 0;
    line-height: 0;
  }

  &__img {
    width: 80px;
    height: 80px;
    border-radius: 10px;
    overflow: hidden;
  }

  &__body {
    flex: 1 1 auto;
    min-width: 0;
  }

  &__title {
    margin: 0;
    font-size: 14px;
    font-weight: 650;
    color: #0f172a;
    line-height: 1.4;

    a {
      display: block;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      color: inherit;
      text-decoration: none;
      cursor: pointer;

      &:hover {
        color: var(--el-color-primary, #409eff);
      }
    }
  }

  &__meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 14px;
    margin: 6px 0 0;
    font-size: 13px;
    color: #64748b;
    line-height: 1.4;
  }

  &__card-actions {
    display: flex;
    gap: 8px;
    flex-shrink: 0;
  }

  &__pager {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 12px;
    margin-top: 16px;
    flex-wrap: wrap;
  }
}

@media (max-width: 768px) {
  .selection-library {
    &__actions {
      margin-left: 0;
      width: 100%;
    }

    &__card {
      flex-wrap: wrap;
      align-items: flex-start;
    }

    &__card-actions {
      width: 100%;
      justify-content: flex-end;
    }
  }
}
</style>
