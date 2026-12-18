import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useUserStore } from '@/stores/user'
import type { ProductDetail } from '@/types/catalog'

type ProductDetailRuntime = ProductDetail & {
  detail?: Record<string, unknown>
  variants?: unknown
}

/** 分销商价格、箱规、详情等敏感信息需开通后查看（仅分销商登录态，不含管理端 token） */
export function useProductAccess() {
  const userStore = useUserStore()
  const { t } = useI18n()

  const canViewDistributorInfo = computed(() => userStore.isDistributorActive)
  const isOnboardingIncomplete = computed(() => userStore.isOnboardingIncomplete)

  const loginHint = computed(() =>
    isOnboardingIncomplete.value
      ? t('products.onboardingHint')
      : t('products.guestHint'),
  )

  const priceCtaLabel = computed(() =>
    isOnboardingIncomplete.value
      ? t('products.completeOnboardingToView')
      : t('products.loginToView'),
  )

  const detailCtaLabel = computed(() =>
    isOnboardingIncomplete.value
      ? t('products.viewOnboardingProgress')
      : t('products.loginOrRegister'),
  )

  const browseModeTitle = computed(() =>
    isOnboardingIncomplete.value
      ? t('products.onboardingMode')
      : t('products.guestMode'),
  )

  const browseModeDesc = computed(() =>
    isOnboardingIncomplete.value
      ? t('products.onboardingModeDesc')
      : t('products.guestModeDesc'),
  )

  function requireLoginMessage() {
    return loginHint.value
  }

  /** 游客可见字段：仅保留图文展示，剥离 SKU 核心商业参数 */
  function sanitizeProductForGuest(product: ProductDetail): ProductDetail {
    const raw = product as ProductDetailRuntime
    const images = raw.images?.map((img) => ({ ...img }))
    return {
      ...raw,
      sku: undefined,
      supplyPrice: undefined,
      retailPrice: undefined,
      minPrice: undefined,
      maxPrice: undefined,
      currencyCode: undefined,
      stock: undefined,
      stockQuantity: undefined,
      totalStock: undefined,
      barcode: undefined,
      profitMargin: undefined,
      specs: undefined,
      techSpecs: undefined,
      boxSpecs: undefined,
      detail: raw.detail
        ? {
            ...raw.detail,
            techSpecs: undefined,
            shippingInfo: undefined,
            skuDesc: undefined,
          }
        : undefined,
      descriptionDetail: undefined,
      shippingDetail: undefined,
      skuAttrs: undefined,
      variants: undefined,
      images,
    } as ProductDetail
  }

  return {
    canViewDistributorInfo,
    isOnboardingIncomplete,
    loginHint,
    priceCtaLabel,
    detailCtaLabel,
    browseModeTitle,
    browseModeDesc,
    requireLoginMessage,
    sanitizeProductForGuest,
  }
}
