<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElLoading, ElMessage } from 'element-plus'
import {
  ArrowDown,
  ArrowUp,
  Box,
  Download,
  Lock,
  Minus,
  Plus,
  Star,
  Upload,
  Picture,
} from '@element-plus/icons-vue'
import ProductImageMagnifier from '@/components/product/ProductImageMagnifier.vue'
import { useProductVariants } from '@/composables/useProductVariants'
import { fetchProductBySku, batchDownloadSkuAssets,calcShippingByErp ,type FreightItem} from '@/api/products'
import type { ProductDetail, SkuCategoryItem } from '@/types/catalog'
import { enrichProductDetail } from '@/data/productDetailContent'
import { useCurrencyStore } from '@/stores/currency'
import { useCartStore } from '@/stores/cart'
import { useFavoritesStore } from '@/stores/favorites'
import { useBrowseHistoryStore } from '@/stores/browseHistory'
import ListPlatformDialog from '@/components/product/ListPlatformDialog.vue'
import ProductShareBar from '@/components/product/ProductShareBar.vue'
import ProductCard from '@/components/product/ProductCard.vue'
import { mapProductCardList } from '@/utils/productCard'
import { displayCurrency } from '@/utils/currencyDisplay'
import ShippingCalcDialog from '@/components/product/ShippingCalcDialog.vue'
import { useProductAccess } from '@/composables/useProductAccess'
import { useGuestNavigate } from '@/composables/useGuestNavigate'
import { useI18n } from 'vue-i18n'
import { quoteSkuFreight } from '@/utils/auFreightZone'
import { useSeo } from '@/composables/useSeo'
import { buildProductSeoPath, parseProductSeoKey } from '@/utils/seoLinks'
import { resolvePublicPath } from '@/utils/hreflang'
import { isMissingResource } from '@/utils/missingResource'
import { productPageHeading } from '@/utils/pageTitles'
import { isAdminPreviewMode } from '@/stores/user'
import { getProductByMid, type Sku } from '@/admin-console/api/product'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const currencyStore = useCurrencyStore()
const cartStore = useCartStore()
const favoritesStore = useFavoritesStore()
const browseHistoryStore = useBrowseHistoryStore()
const { canViewDistributorInfo, loginHint, detailCtaLabel, sanitizeProductForGuest } = useProductAccess()
const { goLogin } = useGuestNavigate()
const { ensureLoaded: ensureSeoLoaded, applyProductSeo } = useSeo()

/** 解析前必须 await SEO 配置，避免默认 mode 与线上不一致 */
async function resolveProductLookupKey(raw: unknown): Promise<string> {
  const settings = await ensureSeoLoaded()
  return parseProductSeoKey(String(raw || ''), settings)
}

const loading = ref(true)
const loadFailed = ref(false)
const syncVisible = ref(false)
const shippingCalcVisible = ref(false)
const productRaw = ref<ProductDetail | null>(null)
const product = ref<ProductDetail | null>(null)
const activeImage = ref('')
const activeThumbIndex = ref(0)
const thumbOffset = ref(0)
const quantity = ref(1)

// 新增属性选择相关状态
const skuAttributes = ref<any[]>([])
const selectedAttributes = ref<Record<number, number>>({}) // { attrId: attrValueId }
const skuVariants = ref<any[]>([])
const selectedSkuVariant = ref<any>(null)

const {
  hasVariants,
  activeVariant,
  selectionLabel,
  isSelectionComplete,
} = useProductVariants(product)


const variantShowErrors = ref(false)



function requireVariantSelection(): boolean {
  if (!hasVariants.value || isSelectionComplete()) return true
  variantShowErrors.value = true
  return false
}

const MAIN_IMAGE_SIZE = 500
const THUMB_GAP = 8
const THUMB_SIZE = 72
const THUMB_NAV_HEIGHT = 28
const THUMB_COL_GAP = 8
const THUMB_ITEM_HEIGHT = THUMB_SIZE + THUMB_GAP
const THUMB_VIEWPORT_HEIGHT =
    MAIN_IMAGE_SIZE - THUMB_NAV_HEIGHT * 2 - THUMB_COL_GAP * 2
const visibleThumbCount = Math.max(1, Math.floor(THUMB_VIEWPORT_HEIGHT / THUMB_ITEM_HEIGHT))
const breadcrumbs = ref<SkuCategoryItem[]>()
const imageItems = computed(() => {
  const p = product.value
  if (!p) return []
  const extras = Array.isArray(p.subImages) ? p.subImages : []
  const extraItems = extras.filter(Boolean).map((url, i) => ({
    id: i + 1,
    url,
    defaultFlag: 0,
  }))
  if (p.imageUrl) {
    const urls = [p.imageUrl, ...extras.filter((url) => url && url !== p.imageUrl)]
    return urls.map((url, i) => ({
      id: i + 1,
      url,
      defaultFlag: i === 0 ? 1 : 0,
    }))
  }
  if (p.images?.length) return p.images
  return extraItems
})
const shareImageUrls = computed(() => imageItems.value.map((image) => image.url))

const thumbTrackStyle = computed(() => ({
  '--thumb-scroll': `${thumbOffset.value * THUMB_ITEM_HEIGHT}px`,
}))

const canThumbScrollUp = computed(() => thumbOffset.value > 0)
const canThumbScrollDown = computed(
    () => thumbOffset.value + visibleThumbCount < shareImageUrls.value.length,
)

const displaySupplyPrice = computed(
    () => activeVariant.value?.supplyPrice ?? product.value?.supplyPrice,
)

const displayRetailPrice = computed(
    () => activeVariant.value?.retailPrice ?? product.value?.retailPrice,
)

const displayStock = computed(() => activeVariant.value?.stock ?? product.value?.stock)
const displaySku = computed(() => activeVariant.value?.sku ?? product.value?.sku)
const displayBrand = computed(() => {
  const raw = product.value?.brand
  const value = raw == null ? '' : String(raw).trim()
  return value || '--'
})

const supplyPrice = computed(() =>
    displaySupplyPrice.value != null
        ? currencyStore.formatPrice(displaySupplyPrice.value)
        : '—',
)

const retailPrice = computed(() =>
    displayRetailPrice.value != null
        ? currencyStore.formatPrice(displayRetailPrice.value)
        : displaySupplyPrice.value != null
            ? currencyStore.formatPrice(displaySupplyPrice.value)
            : '—',
)

interface TechSpecPair {
  label: string
  value: string
}

const techSpecRows = computed<TechSpecPair[][]>(() => {
  const raw = product.value?.detail?.techSpecs
  if (raw == null) return []
  const pairs = String(raw)
      .split(/[;；]/)
      .map((segment) => segment.trim())
      .map((segment) => (segment.includes(':') ? segment : segment.replace('：', ':')))
      .filter((segment) => segment.includes(':'))
      .map((segment) => {
        const separatorIndex = segment.indexOf(':')
        return {
          label: segment.slice(0, separatorIndex).trim(),
          value: segment.slice(separatorIndex + 1).trim(),
        }
      })
      .filter((pair) => pair.label.length > 0)
  const rows: TechSpecPair[][] = []
  for (let i = 0; i < pairs.length; i += 2) {
    rows.push(pairs.slice(i, i + 2))
  }
  return rows
})

const subtotal = computed(() => {
  if (!quantity.value) return '—'
  const total = selectedSkuVariant.value.price * quantity.value;
  return `${displayCurrency(product.value?.currencyCode)}${total.toFixed(2)}`
})

watch(displayStock, (stock) => {
  const max = stock ?? 999
  if (quantity.value > max) {
    quantity.value = Math.max(1, max)
  }
})

const POSTCODE_STORAGE_KEY = 'ds_shipping_postcode'

const shippingPostcode = ref('')
const postcodeInputRef = ref<HTMLInputElement | null>(null)

watch(shippingPostcode, (value) => {
  const digits = String(value ?? '').replace(/\D/g, '').slice(0, 4)
  if (digits !== value) {
    shippingPostcode.value = digits
    return
  }
  if (digits.length === 4) {
    try {
      localStorage.setItem(POSTCODE_STORAGE_KEY, digits)
    } catch {
      /* ignore quota / private mode */
    }
  }
})

const quotePostcode = computed(() => shippingPostcode.value)

const shippingQuote = computed(() => {
  if (!product.value) return null
  return freightItem.value.freight
})

const shippingFeeDisplay = computed(() => {
  const amount = shippingQuote.value?.amount
  if (amount == null) return '--'
  return `${displayCurrency(product.value?.currencyCode)}${Number(amount).toFixed(2)}`
})

const shippingQuoteHint = computed(() => {
  if (shippingPostcode.value.length !== 4) return ''
  if (!shippingQuote.value) return t('products.shippingInvalidPostcode')
  if (shippingQuote.value.amount == null) return t('products.shippingNoRate')
  return ''
})


const isFavorite = computed(() =>
    product.value ? favoritesStore.isFavorite(product.value.id) : false,
)


function initSkuVariants(detail: ProductDetail & { variants?: any[] }) {
  skuAttributes.value = []
  skuVariants.value = []
  selectedSkuVariant.value = null
  selectedAttributes.value = {}

  if (!canViewDistributorInfo.value) return

  if (detail.skuAttrs) {
    skuAttributes.value = detail.skuAttrs
  }
  if (!detail.variants?.length) return

  skuVariants.value = detail.variants
  const variantLen = skuVariants.value.length
  if (variantLen === 1) {
    const firstVariant = skuVariants.value[0]
    selectedSkuVariant.value = firstVariant
    if (firstVariant?.attrPath) {
      const attrPaths = firstVariant.attrPath
        .split(',')
        .filter((p: string) => p.trim() !== '')
      const initialSelection: Record<number, number> = {}
      for (const path of attrPaths) {
        const [attrId, valueId] = path.split('_').map(Number)
        if (!isNaN(attrId) && !isNaN(valueId)) {
          initialSelection[attrId] = valueId
        }
      }
      selectedAttributes.value = initialSelection
    }
  }
}

watch(shareImageUrls, (list) => {
  if (!list.length) {
    activeImage.value = ''
    return
  }
  const maxOffset = Math.max(0, list.length - visibleThumbCount)
  if (thumbOffset.value > maxOffset) {
    thumbOffset.value = maxOffset
  }
  if (activeThumbIndex.value >= list.length) {
    // resetGalleryState()
    return
  }
  const current = list[activeThumbIndex.value]
  if (current) {
    activeImage.value = current
  }
})

function applyViewerProduct() {
  if (!productRaw.value) return
  const canView = canViewDistributorInfo.value
  product.value = canView
    ? productRaw.value
    : sanitizeProductForGuest(productRaw.value)
  if (canView) {
    initSkuVariants(productRaw.value as ProductDetail & { variants?: any[] })
  } else {
    skuVariants.value = []
    skuAttributes.value = []
    selectedSkuVariant.value = null
    selectedAttributes.value = {}
  }
}

watch(canViewDistributorInfo, () => {
  applyViewerProduct()
})

watch(
  () => route.params.id,
  (newId, oldId) => {
    if (newId && newId !== oldId) {
      void (async () => {
        const key = await resolveProductLookupKey(newId)
        await loadProductData(key)
      })()
    }
  },
)

function readPositiveAmount(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) return value
  if (typeof value === 'string') {
    const amount = Number(value.replace(/,/g, '').replace(/[^\d.]/g, ''))
    if (Number.isFinite(amount) && amount > 0 && !value.includes('*')) return amount
  }
  return undefined
}

function priceFromRecord(record: Record<string, unknown> | null | undefined) {
  if (!record) return undefined
  return (
    readPositiveAmount(record.price) ??
    readPositiveAmount(record.supplyPrice) ??
    readPositiveAmount(record.minPrice) ??
    readPositiveAmount(record.retailPrice)
  )
}

function currentDropshipPrice(detail: ProductDetail | null | undefined) {
  const selectedAmount = priceFromRecord(selectedSkuVariant.value as Record<string, unknown> | null)
  if (selectedAmount) return selectedAmount
  const variants = (detail as (ProductDetail & { variants?: Array<Record<string, unknown>> }) | null)?.variants
  for (const item of variants || []) {
    const amount = priceFromRecord(item)
    if (amount) return amount
  }
  return priceFromRecord(detail as unknown as Record<string, unknown>)
}

const productHeading = computed(() => {
  const name = product.value?.name || productRaw.value?.name || ''
  if (!name.trim()) return ''
  return productPageHeading(name)
})

function syncProductSeo(detail: ProductDetail) {
  const name = product.value?.name || detail.name || ''
  if (!name) return
  const summary = product.value?.description || detail.description || name
  const canonicalPath = buildProductSeoPath({
    id: detail.id,
    sku: detail.sku,
    slug: detail.slug,
    name,
    mid: detail.mid,
  })
  const images = [
    detail.imageUrl,
    ...(Array.isArray(detail.subImages) ? detail.subImages : []),
  ]
  applyProductSeo(name, summary, canonicalPath, currentDropshipPrice(detail), {
    sku: detail.sku,
    image: images,
    brand: detail.brand,
    stock: detail.stock ?? detail.stockQuantity ?? detail.totalStock,
    stockMark: detail.stockMark,
  })
}

async function showLoadedProduct(enriched: ProductDetail) {
  productRaw.value = enriched
  applyViewerProduct()
  const view = product.value
  if (!view) return
  breadcrumbs.value = view.breadcrumbs
  browseHistoryStore.recordVisit(view)
  variantShowErrors.value = false
  await ensureSeoLoaded()
  syncProductSeo(enriched)
}

function adminSkuRecord(result: unknown): Sku | null {
  if (!result || typeof result !== 'object') return null
  if ('data' in result && (result as {data?: unknown}).data && typeof (result as {data?: unknown}).data === 'object') {
    return (result as {data: Sku}).data
  }
  if ('name' in result || 'variants' in result) return result as Sku
  return null
}

async function loadAdminPreviewProduct(sku: string): Promise<ProductDetail | null> {
  if (!isAdminPreviewMode()) return null
  const record = adminSkuRecord(await getProductByMid(sku))
  if (!record) return null
  const price = record.variants?.find((item) => Number(item.price) > 0)?.price
  return enrichProductDetail({
    id: String(record.mid || record.id || sku),
    mid: record.mid || undefined,
    sku,
    name: record.name || sku,
    imageUrl: record.imageUrl || '',
    subImages: record.subImages,
    brand: record.brand,
    description: record.detail?.skuDesc || record.skuDesc || '',
    supplyPrice: price,
    detail: record.detail,
    variants: record.variants,
  })
}

async function loadProductData(id: string) {
  selectedSkuVariant.value = null
  selectedAttributes.value = {}
  skuAttributes.value = []
  skuVariants.value = []
  loading.value = true
  loadFailed.value = false
  try {
    await showLoadedProduct(enrichProductDetail(await fetchProductBySku(id)))
  } catch (error) {
    if (isAdminPreviewMode()) {
      try {
        const adminProduct = await loadAdminPreviewProduct(id)
        if (adminProduct) {
          await showLoadedProduct(adminProduct)
          return
        }
      } catch {
        // 后台详情也失败时留在当前地址，不送回首页
      }
      productRaw.value = null
      product.value = null
      loadFailed.value = true
      document.title = t('products.loadFailed')
      return
    }
    productRaw.value = null
    product.value = null
    if (isMissingResource(error)) {
      void router.replace(resolvePublicPath('/'))
      return
    }
    loadFailed.value = true
    document.title = t('products.loadFailed')
  } finally {
    loading.value = false
  }
}

watch(selectedSkuVariant, () => {
  if (productRaw.value) syncProductSeo(productRaw.value)
})

onMounted(() => {
  void (async () => {
    const id = await resolveProductLookupKey(route.params.id)
    await loadProductData(id)
  })()
  if (canViewDistributorInfo.value) {
    void favoritesStore.loadFavorites()
  }
})


// 计算当前选中的SKU变体
const computeSelectedSkuVariant = computed(() => {
  if (Object.keys(selectedAttributes.value).length !== skuAttributes.value.length) {
    return null
  }

  // 构建当前选择的路径字符串，例如 "1_2,2_3,4_7,"
  const selectedPath = Object.entries(selectedAttributes.value)
      .map(([attrId, valueId]) => `${attrId}_${valueId}`)
      .sort() // 排序确保顺序一致
      .join(',')
  // 查找匹配的SKU变体
  return skuVariants.value.find(variant =>
      variant.attrPath === selectedPath + ','
  ) || null
})

// 计算符合当前属性选择的变体
const filteredVariants = computed(() => {
  if (Object.keys(selectedAttributes.value).length === 0) {
    // 如果还没有选择任何属性，则显示所有变体
    return skuVariants.value
  }
  // 根据已选择的属性过滤变体
  const tmpSkuVariants = skuVariants.value.filter(variant => {
    // 解析变体的属性路径
    const variantAttrs = variant.attrPath.split(',').filter(path => path.trim() !== '')
    // 检查当前选择的每个属性是否与变体匹配
    for (const [attrIdStr, valueIdStr] of Object.entries(selectedAttributes.value)) {
      const attrId = parseInt(attrIdStr)
      const valueId = parseInt(valueIdStr)
      // 检查这个属性值对是否存在于变体的属性路径中
      const expectedPath = `${attrId}_${valueId}`
      if (!variantAttrs.includes(expectedPath)) {
        return false
      }
    }
    return true
  })
  return tmpSkuVariants
})

// 监听计算结果的变化
watch(computeSelectedSkuVariant, (newVal) => {
  selectedSkuVariant.value = newVal
})

// 处理属性选择变化
function handleAttributeSelect(attrId: number, valueId: number) {
  // 如果当前选择的就是这个值，则取消选择
  if (selectedAttributes.value[attrId] === valueId) {
    // 删除该属性的选择
    const newSelection = { ...selectedAttributes.value };
    delete newSelection[attrId];
    selectedAttributes.value = newSelection;
  } else {
    // 否则设置新的选择
    selectedAttributes.value[attrId] = valueId;
  }

  // 更新选择标签
  const attr = skuAttributes.value.find(a => a.id === attrId)
  const value = attr?.attrValues.find(v => v.id === valueId)



  if (attr && value) {
    // 更新显示价格和库存等信息
    updateDisplayInfo()
  }

  if (filteredVariants.value.length === 1){
    // selectVariant1(filteredVariants.value[0])
    selectedSkuVariant.value = filteredVariants.value[0]
  }else if (filteredVariants.value.length  === 0){
    selectedSkuVariant.value = null
  }

}

// 选择特定变体
function selectVariant(variant: any) {
  selectedSkuVariant.value = variant

  // 根据所选变体更新属性选择
  if (variant.attrPath) {
    const attrPaths = variant.attrPath.split(',').filter(p => p.trim() !== '')
    const newSelection: Record<number, number> = {}

    for (const path of attrPaths) {
      const [attrId, valueId] = path.split('_').map(Number)
      if (!isNaN(attrId) && !isNaN(valueId)) {
        newSelection[attrId] = valueId
      }
    }

    selectedAttributes.value = newSelection
  }

  // 更新显示信息
  updateDisplayInfo()
}

// 选择特定变体
function selectVariant1(variant: any) {
  selectedSkuVariant.value = variant

  // 根据所选变体更新属性选择
  if (variant.attrPath) {
    const attrPaths = variant.attrPath.split(',').filter(p => p.trim() !== '')
    const newSelection: Record<number, number> = {}

    for (const path of attrPaths) {
      const [attrId, valueId] = path.split('_').map(Number)
      if (!isNaN(attrId) && !isNaN(valueId)) {
        newSelection[attrId] = valueId
      }
    }

    selectedAttributes.value = newSelection
  }
}

// 更新显示信息
function updateDisplayInfo() {
  if (selectedSkuVariant.value) {
    // 使用选中的SKU变体信息更新显示
    activeVariant.value = selectedSkuVariant.value
  } else {
    // 如果没有选中变体，则回退到基础产品信息
    activeVariant.value = null
  }
}


async function addToCart() {
  if (!product.value) return
  if (!canViewDistributorInfo.value) {
    goLogin(route.fullPath)
    return
  }
  if (!selectedSkuVariant.value){
    ElMessage.warning(t('products.pleaseSelectSku'));
    return
  }
  const stock = selectedSkuVariant.value.tc
  if (stock != null && stock <= 0) {
    ElMessage.warning(t('products.noStockForVariant'))
    return
  }
  if (stock < quantity.value){
    ElMessage.warning(t('products.insufficientStock'));
    return
  }
  variantShowErrors.value = false
  let res:any = await cartStore.addFromProduct(product.value, quantity.value, {
    sku: displaySku.value,
    skuVariant: selectedSkuVariant.value,
    variantSpecs: hasVariants.value ? selectionLabel.value : undefined,
  })
  if (res){
    ElMessage.success(t('products.addToCartSuccess'));
  }
}


function toggleFavorite() {
  if (!product.value) return
  if (!isFavorite.value && skuVariants.value.length > 1 && !selectedSkuVariant.value) {
    variantShowErrors.value = true
    ElMessage.warning(t('products.pleaseSelectSkuSpec'))
    return
  }

  const added = favoritesStore.toggle(product.value)
  variantShowErrors.value = false
  ElMessage.success(added ? t('products.addToFavoritesSuccess') : t('products.removeFromFavorites2'))
}

async function downloadAssets() {
  if (!product.value) return
  if (!canViewDistributorInfo.value) {
    goLogin(route.fullPath)
    return
  }
  const sku = selectedSkuVariant.value?.variantSku || product.value.sku
  if (!sku) {
    ElMessage.warning(t('products.cannotGetSku'))
    return
  }

  const loadingInst = ElLoading.service({
    lock: true,
    text: t('products.downloadingProduct'),
    background: 'rgba(255, 255, 255, 0.7)',
  })
  try {
    await batchDownloadSkuAssets([sku],product.value.sku)
    ElMessage.success(t('products.productDownloadSuccess'))
  } catch {
    ElMessage.error(t('products.downloadFailedRetry'))
  } finally {
    loadingInst.close()
  }
}

function oneClickList() {
  if (!canViewDistributorInfo.value) {
    goLogin(route.fullPath)
    return
  }
  syncVisible.value = true
}

const freightItem = ref<FreightItem>({postCode:'',freight: 0,currency:''})

async function calcShipping() {
  if (!shippingPostcode.value || shippingPostcode.value.trim().length < 3){
    return
  }
  const res: any = await calcShippingByErp({logiCode: selectedSkuVariant.value.logiCode, postCode: shippingPostcode.value})
  freightItem.value = res.data;
}

function warehousePickup() {
  ElMessage.info(t('products.warehousePickup'))
}

function changeQty(delta: number) {
  const max = selectedSkuVariant.value && selectedSkuVariant.value.tc ? selectedSkuVariant.value.tc : 0
  quantity.value = Math.min(max, Math.max(1, quantity.value + delta))
}

function scrollThumbs(delta: number) {
  const maxOffset = Math.max(0, shareImageUrls.value.length - visibleThumbCount)
  thumbOffset.value = Math.min(maxOffset, Math.max(0, thumbOffset.value + delta))
}

function onThumbHover(url: string, index: number) {
  activeThumbIndex.value = index
  activeImage.value = url
  ensureActiveThumbVisible()
}

function ensureActiveThumbVisible() {
  const idx = activeThumbIndex.value
  if (idx < 0) return
  if (idx < thumbOffset.value) {
    thumbOffset.value = idx
    return
  }
  if (idx >= thumbOffset.value + visibleThumbCount) {
    thumbOffset.value = idx - visibleThumbCount + 1
  }
}

function categoryBreadcrumbTo(item: SkuCategoryItem) {
  if (!canViewDistributorInfo.value) {
    const code = item.cateCode?.trim()
    if (code) {
      return { name: 'Products' as const, query: { filter: code } }
    }
    return { name: 'Home' as const }
  }
  return { name: 'Products' as const, query: { category: String(item.id) } }
}
</script>

<template>
  <div v-loading="loading" class="product-detail">
    <div class="container">
      <el-breadcrumb separator="/" class="product-detail__crumb">
        <el-breadcrumb-item :to="{ name: 'Home' }">{{ t('products.breadcrumbHome') }}</el-breadcrumb-item>
        <el-breadcrumb-item v-for="(item,index) in breadcrumbs" :key="index" :to="categoryBreadcrumbTo(item)">{{item.cateName}}</el-breadcrumb-item>
        <el-breadcrumb-item>{{ product?.name ?? t('products.productDetail') }}</el-breadcrumb-item>
      </el-breadcrumb>

      <el-empty v-if="loadFailed && !product" :description="t('products.loadFailed')" />

      <div v-if="product" class="product-detail__main">
        <div class="product-detail__media">
          <div class="product-detail__gallery">
            <div class="product-detail__gallery-body">
              <div class="product-detail__thumbs-col">
                <button
                    type="button"
                    class="product-detail__thumb-nav"
                    :disabled="!canThumbScrollUp"
                    :aria-label="t('products.prevThumb')"
                    @click="scrollThumbs(-1)"
                >
                  <el-icon><ArrowUp /></el-icon>
                </button>
                <div class="product-detail__thumbs">
                  <div class="product-detail__thumbs-track" :style="thumbTrackStyle">
                    <div
                        v-for="(img, index) in shareImageUrls"
                        :key="index"
                        class="product-detail__thumb-slot"
                    >
                      <button
                          type="button"
                          class="product-detail__thumb"
                          :class="{ 'is-active': index === activeThumbIndex }"
                          @mouseenter="onThumbHover(img, index)"
                      >
                        <el-image :src="img" fit="cover"/>
                      </button>
                    </div>
                  </div>
                </div>
                <button
                    type="button"
                    class="product-detail__thumb-nav"
                    :disabled="!canThumbScrollDown"
                    :aria-label="t('products.nextThumb')"
                    @click="scrollThumbs(1)"
                >
                  <el-icon><ArrowDown /></el-icon>
                </button>
              </div>
              <ProductImageMagnifier
                  v-if="activeImage"
                  :src="activeImage"
                  :title="product.name"
                  :preview-list="shareImageUrls"
                  :initial-index="activeThumbIndex"
                  class="product-detail__magnifier"
                  @select="onThumbHover"
              />
            </div>
            <ProductShareBar
                :name="product.name"
                :sku="product.sku"
                :supply-price="supplyPrice"
                :retail-price="retailPrice"
                :description="product.description"
                :image-urls="shareImageUrls"
            />
          </div>
        </div>

        <div class="product-detail__card">
          <div class="product-detail__badges">
<!--            <span class="product-detail__badge product-detail__badge&#45;&#45;deal">{{ t('products.badgeDeal') }}</span>-->
<!--            <span class="product-detail__badge product-detail__badge&#45;&#45;ship">{{ t('products.badgeFreeShip') }}</span>-->
            <span class="product-detail__badge product-detail__badge--fast">{{ t('products.badgeFastDelivery') }}</span>
          </div>


          <h1>{{ productHeading }}</h1>

          <div v-if="!canViewDistributorInfo" class="guest-view-tip-row">
            <div class="tip-text">
              <el-icon class="icon-lock"><Lock /></el-icon>
              <span>{{ loginHint }}</span>
            </div>
            <div class="btn-area">
              <button type="button" class="login-btn" @click="goLogin(route.fullPath)">
                {{ detailCtaLabel }}
              </button>
            </div>
          </div>

          <div v-if="canViewDistributorInfo" class="product-detail__meta-grid">
            <p class="product-detail__meta-line product-detail__brand-line">
              {{ t('products.brandLabel') }}<span class="product-detail__meta-val">{{ product.brand }}</span>
            </p>
            <div class="product-detail__meta-col">
              <p class="product-detail__meta-line">
                {{ t('products.skuLabel') }}<span class="product-detail__meta-val">{{selectedSkuVariant && selectedSkuVariant.variantSku ? selectedSkuVariant.variantSku : '--' }}</span>
              </p>
              <p class="product-detail__meta-line">
                {{ t('products.warehouseCountry') }}<span class="product-detail__meta-val">{{ product.shippingFrom ?? t('products.defaultWarehouse') }}</span>
              </p>
            </div>
            <div class="product-detail__meta-col">
              <p class="product-detail__meta-line">
                {{ t('products.supplyPriceLabel') }}<span style="font-weight: 700; color: #DA0A18; " class="">{{ displayCurrency(product.currencyCode) }}{{ selectedSkuVariant && selectedSkuVariant.price ? selectedSkuVariant.price : '--' }}</span>
              </p>
              <p class="product-detail__meta-line product-detail__meta-line--fee">
                <span class="product-detail__shipping-quote">
                  <input
                      ref="postcodeInputRef"
                      v-model="shippingPostcode"
                      class="product-detail__postcode-input"
                      type="text"
                      inputmode="numeric"
                      maxlength="4"
                      @blur="calcShipping()"
                      autocomplete="postal-code"
                      :placeholder="t('products.postcodePlaceholder')"
                      :aria-label="t('products.postcodePlaceholder')"
                  />
                </span>
                <button
                    type="button"
                    class="product-detail__shipping-trigger"
                    @click="calcShipping"
                >
                  {{ t('products.shippingQuoteLabel') }}
                </button>
                <span class="product-detail__meta-val is-green">{{ freightItem.freight == 0 ? '--' : freightItem.freight }}</span>
<!--                <span v-if="shippingQuoteHint" class="product-detail__shipping-hint">{{ shippingQuoteHint }}</span>-->
              </p>
            </div>
          </div>
              <!--运费试算与仓库自提注释-->
<!--          <div v-if="canViewDistributorInfo" class="product-detail__service-btns">-->
<!--            <el-button size="small" class="product-detail__svc product-detail__svc&#45;&#45;orange" @click="calcShipping">-->
<!--              运费试算-->
<!--            </el-button>-->
<!--            <el-button size="small" class="product-detail__svc product-detail__svc&#45;&#45;green" @click="warehousePickup">-->
<!--              仓库自提-->
<!--            </el-button>-->
<!--          </div>-->


          <!-- SKU属性选择器 -->
          <div v-if="canViewDistributorInfo && skuAttributes.length > 0" class="product-detail__sku-selector">
            <div
                v-for="attr in skuAttributes"
                :key="attr.id"
                class="product-detail__attr-group"
            >
              <h4 class="product-detail__attr-title">{{ attr.attrName }}：</h4>
              <div class="product-detail__attr-values">
                <el-button
                    v-for="value in attr.attrValues"
                    :key="value.id"
                    size="small"
                    :type="selectedAttributes[attr.id] === value.id ? 'primary' : 'default'"
                    @click="handleAttributeSelect(attr.id, value.id)"
                    class="product-detail__attr-value-btn"
                >
                  {{ value.attrValue }}
                </el-button>
              </div>
            </div>

            <!-- 变体缩略图列表 -->
            <div v-if="filteredVariants.length > 0" :style="{ '--out-of-stock-text': `'${t('products.outOfStock')}'` }" class="product-detail__variant-thumbnails">
              <h4 class="product-detail__attr-title">{{ t('products.selectVariant') }}</h4>
              <div class="product-detail__variant-list">
                <div
                    v-for="variant in filteredVariants"
                    :key="variant.id"
                    :class="['product-detail__variant-item', {
                      'is-selected': selectedSkuVariant && selectedSkuVariant.id === variant.id,
                      'is-out-of-stock': !variant.tc || variant.tc <= 0
                    }]"
                    @click="!(!variant.tc || variant.tc <= 0) && selectVariant(variant)"
                >
                  <div class="product-detail__variant-image">
                    <el-image
                        v-if="variant.imageUrl"
                        :src="variant.imageUrl"
                        fit="cover"
                        :alt="variant.variantSku"
                    />
                    <div v-else class="product-detail__variant-placeholder">
                      <el-icon><Picture /></el-icon>
                    </div>
                  </div>
                  <div class="product-detail__variant-info">
                    <p class="product-detail__variant-sku">{{ variant.variantSku }}</p>
                    <p class="product-detail__variant-price">{{ currencyStore.formatPrice(variant.price) }}</p>
                    <p class="product-detail__variant-stock">
                      {{ t('products.stockLabel') }}:
                      <template v-if="variant.tc !== null && variant.tc !== undefined">
                        {{ variant.stockQuantity }}
                      </template>
                      <template v-else>
                        --
                      </template>
                    </p>
                  </div>
                </div>
              </div>
            </div>
            <!-- 没有符合条件的SKU变体时的提示 -->
            <div v-else-if="Object.keys(selectedAttributes).length > 0" class="product-detail__no-match-variant">
              <p>{{ t('products.noMatchingVariant') }}</p>
            </div>


          </div>
          <!-- 库存字段与数量选择器并排，总销量和配送时效已移除 -->
          <div v-if="canViewDistributorInfo" class="product-detail__qty-row">
            <div class="product-detail__qty-left">
              <!-- 数量选择器 -->
              <div class="product-detail__qty">
                <button type="button" :disabled="!selectedSkuVariant || !selectedSkuVariant.tc" @click="changeQty(-1)"><el-icon><Minus /></el-icon></button>
                <input v-model.number="quantity" type="number" min="1"  />
                <button type="button" :disabled="!selectedSkuVariant || !selectedSkuVariant.tc" @click="changeQty(1)"><el-icon><Plus /></el-icon></button>
              </div>
              <!-- 库存字段 -->
              <div class="product-detail__stock">
                <el-icon><Box /></el-icon>
                <div>
                  <span>{{ t('products.stockLabel2') }}</span>
                  <strong>{{ selectedSkuVariant && selectedSkuVariant.stockMark ? selectedSkuVariant.stockMark : '—' }}</strong>
                </div>
              </div>
            </div>

<!--            <div class="product-detail__subtotal">-->
<!--              <span>{{ t('products.subtotalLabel') }}</span>-->
<!--              <strong>{{ subtotal }}</strong>-->
<!--            </div>-->
          </div>

          <div v-if="canViewDistributorInfo" class="product-detail__primary-actions">
            <el-button
                class="product-detail__cart-btn"
                size="large"
                @click="addToCart"
            >
              {{ t('products.addToCart') }}
            </el-button>
            <el-button
                size="large"
                class="product-detail__fav-btn"
                :class="{ 'is-active': isFavorite }"
                @click="toggleFavorite"
            >
              <el-icon><Star /></el-icon>
              {{ isFavorite ? t('products.alreadyInFavorites') : t('products.addToFavorites2') }}
            </el-button>
          </div>

          <div v-if="canViewDistributorInfo" class="product-detail__secondary-actions">
            <el-button size="large" class="product-detail__asset-btn" @click="downloadAssets()">
              <span class="product-detail__action-icon product-detail__action-icon--download">
                <el-icon><Download /></el-icon>
              </span>
              {{ t('products.downloadProductAssets') }}
            </el-button>
<!--            <el-button size="large" class="product-detail__asset-btn" @click="oneClickList">-->
<!--              <span class="product-detail__action-icon product-detail__action-icon&#45;&#45;list">-->
<!--                <el-icon><Upload /></el-icon>-->
<!--              </span>-->
<!--              {{ t('products.oneClickPublish2') }}-->
<!--            </el-button>-->
          </div>
        </div>
      </div>

      <ListPlatformDialog v-if="product" v-model:visible="syncVisible" :product-name="product.name" />
      <ShippingCalcDialog
          v-if="product"
          v-model:visible="shippingCalcVisible"
          :initial-sku="product.sku"
          :initial-warehouse="product.shippingFrom ?? 'Sydney AU Warehouse'"
      />

      <section v-if="product?.similarSkus?.length > 0" class="product-detail__related">
        <div class="product-detail__related-head">
          <h2>{{ t('products.youMayAlsoLike') }}</h2>
        </div>
        <div class="product-detail__related-grid">
          <ProductCard
              v-for="item in mapProductCardList(product.similarSkus)"
              :key="item.mid"
              :product="item"
              compact
              :show-price="canViewDistributorInfo"
              :show-favorite="canViewDistributorInfo"
              :show-stock="canViewDistributorInfo"
          />
        </div>
      </section>

      <el-tabs v-if="product && canViewDistributorInfo" class="product-detail__tabs">
        <el-tab-pane :label="t('products.productDescription')">
<!--          <div v-if="product.subImages && product.subImages.length > 0" class="detail-zimage-container">-->
<!--            <img v-for="item in [product.imageUrl,...product.subImages]"  :src="item" />-->
<!--          </div>-->
          <div v-if="product.detail && product.detail.skuDesc" class="detail-pane detail-pane--desc">
            <div v-html="product.detail.skuDesc"  class="detail-pane__summary">
            </div>
          </div>
          <p v-else class="detail-pane__fallback">{{ product.description || t('products.noDescription') }}</p>
        </el-tab-pane>

        <el-tab-pane :label="t('products.techSpecs')">
          <div class="detail-pane detail-pane--specs">
            <section v-if="product.detail.techSpecs" class="detail-spec-block">
              <h4 class="detail-spec-block__title">{{ t('products.techSpecsTitle') }}</h4>
              <dl v-if="techSpecRows.length > 0" class="detail-spec-table">
                <div
                    v-for="(row, rowIndex) in techSpecRows"
                    :key="rowIndex"
                    class="detail-spec-table__row detail-spec-table__row--double"
                >
                  <template v-for="(pair, pairIndex) in row" :key="`${rowIndex}-${pairIndex}`">
                    <dt :title="pair.label">{{ pair.label }}</dt>
                    <dd :title="pair.value">{{ pair.value || '—' }}</dd>
                  </template>
                  <template v-if="row.length === 1">
                    <dt class="detail-spec-table__cell--blank"></dt>
                    <dd class="detail-spec-table__cell--blank"></dd>
                  </template>
                </div>
              </dl>
              <div v-else v-html="product.detail.techSpecs" class="detail-pane__summary"></div>
            </section>
            <!--            <section v-if="product.boxSpecs?.length" class="detail-spec-block">-->
            <!--              <h4 class="detail-spec-block__title">包装箱规</h4>-->
            <!--              <dl class="detail-spec-table">-->
            <!--                <div-->
            <!--                    v-for="row in product.boxSpecs"-->
            <!--                    :key="row.label"-->
            <!--                    class="detail-spec-table__row"-->
            <!--                >-->
            <!--                  <dt>{{ row.label }}</dt>-->
            <!--                  <dd>{{ row.value }}</dd>-->
            <!--                </div>-->
            <!--              </dl>-->
            <!--            </section>-->
          </div>
        </el-tab-pane>

        <el-tab-pane v-if="false" :label="t('products.shippingInfo')">
          <div v-if="product.detail && product.detail.shippingInfo" class="detail-pane detail-pane--ship">
            <div class="detail-ship-cards">
              <div class="detail-ship-card">
                <span class="detail-ship-card__label">{{ t('products.shippingInfoLabel') }}</span>
                <strong v-html="product.detail.shippingInfo"></strong>
              </div>
            </div>
            <!--              <div class="detail-ship-card">-->
            <!--                <span class="detail-ship-card__label">处理时效</span>-->
            <!--                <strong>{{ product.shippingDetail.processingTime }}</strong>-->
            <!--              </div>-->
            <!--              <div class="detail-ship-card">-->
            <!--                <span class="detail-ship-card__label">送达时效</span>-->
            <!--                <strong>{{ product.shippingDetail.deliveryTime }}</strong>-->
            <!--              </div>-->
            <!--            </div>-->
            <!--            <div class="detail-ship-carriers">-->
            <!--              <span class="detail-ship-carriers__label">合作物流</span>-->
            <!--              <div class="detail-ship-carriers__tags">-->
            <!--                <span-->
            <!--                    v-for="c in product.shippingDetail.carriers"-->
            <!--                    :key="c"-->
            <!--                    class="detail-ship-tag"-->
            <!--                >-->
            <!--                  {{ c }}-->
            <!--                </span>-->
            <!--              </div>-->
            <!--            </div>-->
            <!--            <div class="detail-ship-regions">-->
            <!--              <h4>区域时效参考</h4>-->
            <!--              <table>-->
            <!--                <thead>-->
            <!--                <tr>-->
            <!--                  <th>配送区域</th>-->
            <!--                  <th>参考时效</th>-->
            <!--                  <th>备注</th>-->
            <!--                </tr>-->
            <!--                </thead>-->
            <!--                <tbody>-->
            <!--                <tr v-for="(row, i) in product.shippingDetail.regions" :key="i">-->
            <!--                  <td>{{ row.region }}</td>-->
            <!--                  <td>{{ row.time }}</td>-->
            <!--                  <td>{{ row.note || '—' }}</td>-->
            <!--                </tr>-->
            <!--                </tbody>-->
            <!--              </table>-->
            <!--            </div>-->
            <!--            <ul class="detail-ship-notes">-->
            <!--              <li v-for="(note, i) in product.shippingDetail.notes" :key="i">-->
            <!--                {{ note }}-->
            <!--              </li>-->
            <!--            </ul>-->
          </div>
        </el-tab-pane>
      </el-tabs>
    </div>
  </div>
</template>

<style scoped lang="scss">
.product-detail__variant-item {
  width: 100px;
  border: 2px solid #e5e7eb;
  border-radius: 8px;
  padding: 8px;
  cursor: pointer;
  transition: all 0.2s ease;

  &:hover {
    border-color: #a5b4fc;
    box-shadow: 0 0 0 3px rgba(99, 102, 241, 0.2);
  }

  &.is-selected {
    border-color: var(--primary-blue);
    box-shadow: 0 0 0 3px rgba(40, 38, 199, 0.2);
  }

  &.is-out-of-stock {
    opacity: 0.5;
    cursor: not-allowed;
    position: relative;

    &::after {
      content: var(--out-of-stock-text, 'Out of Stock');
      position: absolute;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      background: rgba(0, 0, 0, 0.7);
      color: white;
      padding: 4px 8px;
      border-radius: 4px;
      font-size: 13px;
      z-index: 1;
    }

    &::before {
      content: '';
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background: rgba(255, 255, 255, 0.6);
      border-radius: 8px;
      z-index: 0;
    }

    .product-detail__variant-image,
    .product-detail__variant-info {
      position: relative;
      z-index: 1;
    }
  }
}
.product-detail__no-match-variant {
  margin-top: 16px;
  padding: 12px;
  background: #fef2f2;
  border: 1px solid #fecaca;
  border-radius: 6px;
  color: #b91c1c;
  font-size: 14px;
  text-align: center;
}

.product-detail__selected-variant-info {
  margin-top: 12px;
  padding: 10px;
  background: #e0f2fe;
  border-radius: 6px;
  border-left: 3px solid #0ea5e9;

  p {
    margin: 4px 0;
    font-size: 13px;
    color: #0f172a;
  }
}
.product-detail__sku-selector {
  margin: 16px 0;
  padding: 16px;
  background: #f9fafb;
  border-radius: 8px;
  border: 1px solid #e5e7eb;
}

.product-detail__attr-group {
  margin-bottom: 12px;
}

.product-detail__attr-title {
  font-size: 14px;
  margin: 0 0 8px;
  color: #374151;
  font-weight: 600;
}

.product-detail__attr-values {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.product-detail__attr-value-btn {
  margin: 0 !important;
  border-radius: 6px;
  height: 32px;
  font-size: 13px;
}

.product-detail__variant-thumbnails {
  margin-top: 16px;
}

.product-detail__variant-list {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 8px;
}

.product-detail__variant-item {
  width: 100px;
  border: 2px solid #e5e7eb;
  border-radius: 8px;
  padding: 8px;
  cursor: pointer;
  transition: all 0.2s ease;

  &:hover {
    border-color: #a5b4fc;
    box-shadow: 0 0 0 3px rgba(99, 102, 241, 0.2);
  }

  &.is-selected {
    border-color: var(--primary-blue);
    box-shadow: 0 0 0 3px rgba(40, 38, 199, 0.2);
  }
}

.product-detail__variant-image {
  width: 100%;
  height: 80px;
  margin-bottom: 6px;
  border-radius: 4px;
  overflow: hidden;

  .el-image {
    width: 100%;
    height: 100%;
  }
}

.product-detail__variant-placeholder {
  width: 100%;
  height: 80px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #f3f4f6;
  color: #9ca3af;
}

.product-detail__variant-info {
  font-size: 13px;

  .product-detail__variant-sku {
    font-weight: 600;
    color: #111827;
    margin: 0 0 2px;
  }

  .product-detail__variant-price {
    color: #059669;
    font-family: var(--font-sans);
    font-size: var(--font-size-price-sm);
    font-weight: 600;
    line-height: 1.2;
  }

  .product-detail__variant-stock {
    color: #6b7280;
    margin: 0;
  }
}

.product-detail__selected-variant-info {
  margin-top: 12px;
  padding: 10px;
  background: #e0f2fe;
  border-radius: 6px;
  border-left: 3px solid #0ea5e9;

  p {
    margin: 4px 0;
    font-size: 13px;
    color: #0f172a;
  }
}

.product-detail__sku-selector {
  margin: 16px 0;
  padding: 16px;
  background: #f9fafb;
  border-radius: 8px;
  border: 1px solid #e5e7eb;
}

.product-detail__attr-group {
  margin-bottom: 12px;
}

.product-detail__attr-title {
  font-size: 14px;
  margin: 0 0 8px;
  color: #374151;
  font-weight: 600;
}

.product-detail__attr-values {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.product-detail__attr-value-btn {
  margin: 0 !important;
  border-radius: 6px;
  height: 32px;
  font-size: 13px;
}

.product-detail__selected-variant-info {
  margin-top: 12px;
  padding: 10px;
  background: #e0f2fe;
  border-radius: 6px;
  border-left: 3px solid #0ea5e9;

  p {
    margin: 4px 0;
    font-size: 13px;
    color: #0f172a;
  }
}


.product-detail {
  --gallery-image-size: 500px;
  --gallery-thumb-size: 72px;
  --gallery-thumb-gap: 8px;
  --gallery-thumb-nav: 28px;

  background: #f5f6fa;
  padding: 20px 0 56px;
  min-height: calc(100vh - 120px);

  &__crumb {
    margin-bottom: 20px;
  }

  &__main {
    display: grid;
    grid-template-columns: max-content minmax(0, 1fr);
    gap: 24px;
    align-items: stretch;
  }

  &__media {
    position: relative;
    z-index: 2;
    width: max-content;
    max-width: 100%;
    display: flex;
    flex-direction: column;
    min-height: 0;
    overflow: visible;
  }

  &__gallery {
    position: relative;
    z-index: 3;
    display: flex;
    flex-direction: column;
    min-height: 0;
    background: #fff;
    border: 1px solid #e5e7eb;
    border-radius: 12px;
    padding: 16px;
    overflow: visible;
  }

  &__gallery-body {
    display: flex;
    flex-direction: row;
    align-items: flex-start;
    gap: 16px;
    height: auto;
    min-height: 0;
    overflow: visible;
  }

  &__magnifier {
    width: var(--gallery-image-size);
    height: auto;
    flex: none;
    min-width: 0;
  }

  &__thumbs-col {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--gallery-thumb-gap);
    flex-shrink: 0;
    height: var(--gallery-image-size);
  }

  &__thumb-nav {
    width: var(--gallery-thumb-size);
    height: var(--gallery-thumb-nav);
    border: 1px solid #e5e7eb;
    border-radius: 8px;
    background: #fff;
    color: #475569;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    transition:
        background 0.2s ease,
        color 0.2s ease;

    &:hover:not(:disabled) {
      background: #f3f4f6;
      color: var(--primary-blue);
    }

    &:disabled {
      opacity: 0.35;
      cursor: not-allowed;
    }
  }

  &__thumbs {
    width: var(--gallery-thumb-size);
    flex: 1;
    min-height: 0;
    overflow: hidden;
  }

  &__thumbs-track {
    display: flex;
    flex-direction: column;
    gap: var(--gallery-thumb-gap);
    transform: translateY(calc(-1 * var(--thumb-scroll, 0px)));
    transition: transform 0.35s cubic-bezier(0.4, 0, 0.2, 1);
    will-change: transform;
  }

  &__thumb-slot {
    flex-shrink: 0;
    width: var(--gallery-thumb-size);
    height: var(--gallery-thumb-size);
    box-sizing: border-box;
  }

  &__thumb {
    width: var(--gallery-thumb-size);
    height: var(--gallery-thumb-size);
    padding: 0;
    border: 2px solid transparent;
    border-radius: 8px;
    overflow: hidden;
    cursor: pointer;
    background: #fff;
    flex-shrink: 0;
    transition: border-color 0.2s ease;

    &.is-active {
      border-color: var(--primary-blue);
      box-shadow: 0 0 0 2px rgba(40, 38, 199, 0.25);
    }

    .el-image {
      width: 100%;
      height: 100%;
    }
  }
  &__card {
    display: flex;
    flex-direction: column;
    min-width: 0;
    height: 100%;
    background: #fff;
    border: 1px solid #e5e7eb;
    border-radius: 12px;
    padding: 22px 24px 24px;
  }

  .guest-view-tip-row {
    background-color: #f5f7fa;
    border-radius: 12px;
    padding: 40px 0;
    margin-bottom: 20px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 20px;
  }

  .tip-text {
    font-size: 14px;
    color: #606266;
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .icon-lock {
    font-size: 16px;
    color: #fec04e;
  }

  .btn-area {
    text-align: center;
  }

  .login-btn {
    padding: 10px 24px;
    font-size: 14px;
    font-weight: 500;
    color: #fff;
    background-color: #2826c7;
    border: none;
    border-radius: 5px;
    cursor: pointer;
    transition:
        background-color 0.25s ease,
        color 0.25s ease;
  }

  .login-btn:hover {
    background-color: #d2ff40;
    color: #000;
    font-weight: bold;
  }

  .login-btn:active {
    background-color: #2826c7;
  }

  &__badges {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    margin-bottom: 12px;
  }

  &__badge {
    font-size: 13px;
    font-weight: 600;
    padding: 4px 10px;
    border-radius: 6px;

    &--deal {
      background: #fee2e2;
      color: #b91c1c;
    }

    &--ship {
      background: #dcfce7;
      color: #15803d;
    }

    &--fast {
      background: #dbeafe;
      color: #1d4ed8;
    }
  }

  h1 {
    margin: 0 0 16px;
    font-size: 24px;
    line-height: 1.35;
    color: #111827;
  }

  &__meta-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 12px 28px;
    margin-bottom: 14px;
    font-size: 13px;
  }

  &__brand-line {
    grid-column: 1 / -1;
  }

  &__meta-col {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  &__meta-line {
    margin: 0;
    font-size: 13px;
    line-height: 1.55;
    color: #6b7280;
  }

  &__meta-line--fee {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 8px;
  }

  &__shipping-trigger {
    padding: 0;
    border: none;
    background: none;
    font-size: 13px;
    line-height: 1.55;
    color: var(--primary-blue);
    font-weight: 600;
    cursor: pointer;

    &:hover {
      text-decoration: underline;
    }
  }

  &__shipping-quote {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }

  &__postcode-input {
    width: 76px;
    height: 26px;
    padding: 0 8px;
    border: 1px solid #d1d5db;
    border-radius: 6px;
    font-size: 13px;
    color: #111827;
    background: #fff;
    outline: none;

    &::placeholder {
      color: #9ca3af;
    }

    &:focus {
      border-color: var(--primary-blue);
      box-shadow: 0 0 0 2px rgba(40, 38, 199, 0.12);
    }
  }

  &__shipping-hint {
    font-size: 12px;
    font-weight: 400;
    color: #9ca3af;
  }

  &__meta-val {
    color: #111827;
    font-weight: 600;
    word-break: break-all;

    &.is-green {
      color: #16a34a;
    }
  }

  &__tabs {
    margin-top: 32px;
    background: #fff;
    border-radius: 12px;
    padding: 4px 24px 28px;
    border: 1px solid #e5e7eb;
    box-shadow: 0 2px 12px rgba(0, 0, 0, 0.04);

    :deep(.el-tabs__header) {
      margin-bottom: 20px;
    }

    :deep(.el-tabs__item) {
      font-size: 14px;
      font-weight: 500;
      padding: 0 20px;
      height: 48px;

      &.is-active {
        color: var(--primary-blue);
        font-weight: 600;
      }
    }

    :deep(.el-tabs__active-bar) {
      background: var(--primary-blue);
      height: 3px;
      border-radius: 2px;
    }

    :deep(.el-tabs__nav-wrap::after) {
      height: 1px;
      background: #eef0f4;
    }
  }
  :deep(.el-tabs__nav-wrap::after) {
    height: 1px;
    background: #eef0f4;
  }

  :deep(.el-tabs__content) {
    padding: 0;
  }

  :deep(.el-tab-pane) {
    padding: 0;
  }

  &__service-btns {
    display: flex;
    gap: 10px;
    margin-bottom: 16px;
  }

  &__svc {
    border: none;
    color: #fff;
    font-weight: 600;

    &--orange {
      background: #f97316;
    }

    &--green {
      background: #22c55e;
    }
  }

  &__price-box {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 16px;
    padding: 16px 18px;
    border-radius: 10px;
    background: rgba(40, 38, 199, 0.06);
    border: 1px solid rgba(40, 38, 199, 0.12);
    margin-bottom: 16px;

    span {
      display: block;
      font-size: 13px;
      color: var(--text-secondary);
      margin-bottom: 4px;
    }
  }

  // 原 stats 区块已移除，库存字段移至 qty-row 中

  &__qty-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    margin-bottom: 16px;
  }

  &__qty-left {
    display: flex;
    align-items: center;
    gap: 16px;
    flex-wrap: wrap;
  }

  &__stock {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 14px 6px 10px;
    background: #f9fafb;
    border-radius: 8px;
    border: 1px solid #eef0f4;
    flex-shrink: 0;

    .el-icon {
      font-size: 16px;
      color: var(--primary-blue);
    }

    div {
      display: flex;
      align-items: baseline;
      gap: 4px;
    }

    span {
      font-size: 13px;
      color: #9ca3af;
    }

    strong {
      font-size: 14px;
      color: #111827;
      font-weight: 600;
    }
  }

  &__qty {
    display: flex;
    align-items: center;
    border: 1px solid #d1d5db;
    border-radius: 8px;
    overflow: hidden;
    flex-shrink: 0;

    button {
      width: 36px;
      height: 36px;
      border: none;
      background: #f9fafb;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;

      &:hover {
        background: #eef0f4;
      }
    }

    input {
      width: 48px;
      height: 36px;
      border: none;
      border-left: 1px solid #e5e7eb;
      border-right: 1px solid #e5e7eb;
      text-align: center;
      font-size: 14px;
      outline: none;

      &::-webkit-inner-spin-button,
      &::-webkit-outer-spin-button {
        -webkit-appearance: none;
        margin: 0;
      }
      -moz-appearance: textfield;
    }
  }

  &__subtotal {
    text-align: right;
    flex-shrink: 0;

    span {
      display: block;
      font-size: 13px;
      color: var(--text-secondary);
    }

    strong {
      font-family: var(--font-sans);
      font-size: var(--font-size-price-lg);
      font-weight: 700;
      color: var(--primary-blue);
      line-height: 1.2;
    }
  }

  &__primary-actions {
    display: flex;
    gap: 12px;
    margin-bottom: 12px;
  }

  &__cart-btn {
    flex: 1;
    border: none;
    color: #fff;
    font-weight: 700;
    background: linear-gradient(90deg, var(--primary-blue), var(--gradient-mid), #a855f7);
    box-shadow: 0 8px 20px rgba(40, 38, 199, 0.35);

    &:hover {
      opacity: 0.95;
    }
  }

  &__fav-btn {
    min-width: 110px;
    border: 1px solid var(--primary-blue);
    color: var(--primary-blue);
    background: #fff;

    &.is-active {
      background: rgba(40, 38, 199, 0.08);
    }
  }

  &__secondary-actions {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
  }

  &__asset-btn {
    width: 100%;
    justify-content: flex-start;
    padding-left: 14px;
    padding-right: 14px;
  }

  &__action-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    margin-right: 10px;
    border-radius: 50%;
    flex-shrink: 0;

    .el-icon {
      font-size: 14px;
      color: #fff;
    }

    &--download {
      background: linear-gradient(135deg, #3b82f6, #2563eb);
      box-shadow: 0 2px 8px rgba(37, 99, 235, 0.35);
    }

    &--list {
      background: linear-gradient(135deg, #8b5cf6, #7c3aed);
      box-shadow: 0 2px 8px rgba(124, 58, 237, 0.35);
    }
  }

  &__related {
    margin-top: 36px;
    padding-top: 4px;
  }

  &__related-head {
    margin-bottom: 20px;

    h2 {
      margin: 0 0 4px;
      font-size: 24px;
      color: var(--text-primary);
    }

    p {
      margin: 0;
      font-size: 14px;
      color: var(--text-secondary);
    }
  }

  &__related-grid {
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
    gap: 16px;
  }
}

.detail-zimage-container {
  display: block;
  width: 100%;

  img {
    display: block;
    width: 100%;
    height: auto;
  }
}

.detail-pane {
  &--desc {
    width: 100%;
  }

  &__summary {
    padding: 16px 18px;
    margin-bottom: 18px;
    font-size: 14px;
    line-height: 1.65;
    color: #1f2937;
    background: linear-gradient(135deg, rgba(40, 38, 199, 0.06), rgba(168, 85, 247, 0.05));
    border-left: 3px solid var(--primary-blue);
    border-radius: 0 8px 8px 0;
  }

  &__highlights {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin: 0 0 20px;
    padding: 0;
    list-style: none;

    li {
      font-size: 13px;
      color: #374151;
      background: #f3f4f8;
      border: 1px solid #e8eaf2;
      padding: 6px 12px;
      border-radius: 20px;
      line-height: 1.4;

      &::before {
        content: '✓';
        margin-right: 6px;
        color: var(--primary-blue);
        font-weight: 700;
      }
    }
  }

  &__para {
    margin: 0 0 14px;
    font-size: 14px;
    line-height: 1.75;
    color: #4b5563;

    &:last-child {
      margin-bottom: 0;
    }
  }

  &__includes {
    margin-top: 22px;
    padding: 16px 18px;
    background: #fafbfc;
    border: 1px solid #eef0f4;
    border-radius: 8px;

    h4 {
      margin: 0 0 10px;
      font-size: 14px;
      font-weight: 600;
      color: #111827;
    }

    ul {
      margin: 0;
      padding-left: 18px;
      color: #4b5563;
      font-size: 14px;
      line-height: 1.8;
    }
  }

  &__fallback {
    margin: 0;
    line-height: 1.7;
    color: #374151;
  }

  &--specs {
    display: flex;
    flex-direction: column;
    gap: 28px;
  }

  &--ship {
    max-width: 100%;
  }
}

.detail-spec-block {
  &__title {
    margin: 0 0 12px;
    font-size: 14px;
    font-weight: 600;
    color: #111827;
    padding-left: 10px;
    border-left: 3px solid var(--primary-blue);
  }
}

.detail-spec-table {
  margin: 0;
  border: 1px solid #e8eaf2;
  border-radius: 8px;
  overflow: hidden;

  &__row {
    display: grid;
    grid-template-columns: minmax(120px, 32%) 1fr;
    border-bottom: 1px solid #eef0f4;

    &:last-child {
      border-bottom: none;
    }
  }

  &__row--double {
    grid-template-columns: minmax(110px, 22%) 1fr minmax(110px, 22%) 1fr;

    dd:first-of-type {
      border-right: 1px solid #eef0f4;
    }

    dd {
      overflow-wrap: break-word;
    }
  }

  &__cell--blank {
    visibility: hidden;
  }

  dt,
  dd {
    margin: 0;
    padding: 11px 16px;
    font-size: 13px;
  }

  dt {
    background: #f8f9fc;
    color: #6b7280;
    font-weight: 500;
    border-right: 1px solid #eef0f4;
  }

  dd {
    color: #111827;
    font-weight: 500;
    background: #fff;
  }
}

.detail-ship-cards {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 14px;
  margin-bottom: 20px;
}

.detail-ship-card {
  padding: 14px 16px;
  background: #f8f9fc;
  border: 1px solid #e8eaf2;
  border-radius: 8px;

  &__label {
    display: block;
    font-size: 13px;
    color: #9ca3af;
    margin-bottom: 6px;
  }

  strong {
    display: block;
    font-size: 14px;
    line-height: 1.45;
    color: #111827;
    font-weight: 600;
  }
}

.detail-ship-carriers {
  margin-bottom: 22px;

  &__label {
    display: block;
    font-size: 13px;
    color: #6b7280;
    margin-bottom: 10px;
  }

  &__tags {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
}

.detail-ship-tag {
  font-size: 13px;
  font-weight: 500;
  color: var(--primary-blue);
  background: rgba(40, 38, 199, 0.08);
  border: 1px solid rgba(40, 38, 199, 0.15);
  padding: 5px 12px;
  border-radius: 6px;
}

.detail-ship-regions {
  margin-bottom: 18px;

  h4 {
    margin: 0 0 12px;
    font-size: 14px;
    font-weight: 600;
    color: #111827;
  }

  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 13px;
    border: 1px solid #e8eaf2;
    border-radius: 8px;
    overflow: hidden;
  }

  th,
  td {
    padding: 11px 14px;
    text-align: left;
    border-bottom: 1px solid #eef0f4;
  }

  th {
    background: #f3f4f8;
    color: #374151;
    font-weight: 600;
  }

  td {
    color: #4b5563;
  }

  tbody tr:last-child td {
    border-bottom: none;
  }
}

.detail-ship-notes {
  margin: 0;
  padding: 14px 16px 14px 32px;
  background: #fffbeb;
  border: 1px solid #fde68a;
  border-radius: 8px;
  font-size: 13px;
  line-height: 1.65;
  color: #92400e;

  li + li {
    margin-top: 6px;
  }
}

@media (max-width: 1100px) {
  .product-detail__main {
    grid-template-columns: 1fr;
  }

  .product-detail__media {
    width: 100%;
    max-width: 100%;
  }

  .product-detail__gallery {
    width: max-content;
    max-width: 100%;
  }
}

@media (max-width: 768px) {
  .detail-spec-table__row--double {
    grid-template-columns: minmax(100px, 32%) 1fr;
  }

  .product-detail {
    --gallery-thumb-size: 56px;
    --gallery-thumb-nav: 24px;
  }

  .product-detail__gallery {
    width: 100%;
  }

  .product-detail__gallery-body {
    flex-direction: row;
    align-items: stretch;
    gap: 10px;
    height: auto;
  }

  .product-detail__thumbs-col {
    flex-shrink: 0;
    height: auto;
    align-self: stretch;
  }

  .product-detail__thumbs {
    width: var(--gallery-thumb-size);
    flex: 1;
    min-height: 0;
  }

  .product-detail__magnifier {
    flex: 1;
    width: auto;
    height: auto;
    max-width: var(--gallery-image-size);
    min-width: 0;
  }
}

@media (max-width: 1200px) {
  .product-detail__related-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .detail-ship-cards {
    grid-template-columns: 1fr;
  }
}


@media (max-width: 992px) {
  .product-detail__main {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 768px) {
  .product-detail__meta-grid {
    grid-template-columns: 1fr;
  }

  .product-detail__related-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .product-detail__primary-actions,
  .product-detail__secondary-actions {
    flex-direction: column;
    grid-template-columns: 1fr;
  }

  .product-detail__qty-row {
    flex-wrap: wrap;
    justify-content: center;
  }

  .product-detail__qty-left {
    flex: 1 1 100%;
    justify-content: center;
  }

  .product-detail__subtotal {
    flex: 1 1 100%;
    text-align: center;
  }
}
</style>
