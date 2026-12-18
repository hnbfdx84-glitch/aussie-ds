import { computed, ref, watch, type Ref } from 'vue'
import type {
  ProductDetail,
  ProductSkuVariant,
  ProductVariantDimension,
  ProductVariantDimensionKey,
} from '@/types/catalog'

export const VARIANT_ALL = '__all__'

export const VARIANT_VALIDATION_MESSAGES: Record<ProductVariantDimensionKey, string> = {
  color: 'Please select a Colour',
  size: 'Please select a Size',
  material: 'Please select a Material',
}

export type VariantSelection = Record<ProductVariantDimensionKey, string>

function buildAllSelection(config?: { dimensions: ProductVariantDimension[] }): VariantSelection {
  const selection = emptySelection()
  if (!config) return selection
  for (const dim of config.dimensions) {
    selection[dim.key] = VARIANT_ALL
  }
  return selection
}

function emptySelection(): VariantSelection {
  return { color: VARIANT_ALL, size: VARIANT_ALL, material: VARIANT_ALL }
}

function isAllValue(value: string) {
  return !value || value === VARIANT_ALL
}

export function hasSpecificSelection(selection: VariantSelection) {
  return Object.values(selection).some((value) => value && value !== VARIANT_ALL)
}

export function isAllSelected(selection: VariantSelection) {
  return Object.values(selection).every(isAllValue)
}

function matchesSelection(
  variant: ProductSkuVariant,
  selection: VariantSelection,
  ignoreKey?: ProductVariantDimensionKey,
) {
  return (Object.keys(selection) as ProductVariantDimensionKey[]).every((key) => {
    if (key === ignoreKey) return true
    if (isAllValue(selection[key])) return true
    return variant[key] === selection[key]
  })
}

export function useProductVariants(product: Ref<ProductDetail | null>) {
  const selection = ref<VariantSelection>(emptySelection())

  const variantConfig = computed(() => product.value?.variantConfig ?? null)
  const hasVariants = computed(() => !!variantConfig.value?.variants.length)

  watch(
    variantConfig,
    (config) => {
      selection.value = buildAllSelection(config ?? undefined)
    },
    { immediate: true },
  )

  const activeVariant = computed<ProductSkuVariant | null>(() => {
    const config = variantConfig.value
    if (!config) return null
    const allSpecific = config.dimensions.every((dim) => {
      const value = selection.value[dim.key]
      return value && value !== VARIANT_ALL
    })
    if (!allSpecific) return null
    return (
      config.variants.find((v) =>
        config.dimensions.every((dim) => v[dim.key] === selection.value[dim.key]),
      ) ?? null
    )
  })

  function isOptionAvailable(
    dimensionKey: ProductVariantDimensionKey,
    optionValue: string,
  ) {
    const config = variantConfig.value
    if (!config) return true
    if (optionValue === VARIANT_ALL) return true
    return config.variants.some(
      (v) =>
        v[dimensionKey] === optionValue &&
        matchesSelection(v, selection.value, dimensionKey) &&
        v.stock > 0,
    )
  }

  function isOptionSelected(
    dimensionKey: ProductVariantDimensionKey,
    optionValue: string,
  ) {
    return selection.value[dimensionKey] === optionValue
  }

  function selectOption(
    dimensionKey: ProductVariantDimensionKey,
    optionValue: string,
  ) {
    const config = variantConfig.value
    if (!config) return false
    if (optionValue !== VARIANT_ALL && !isOptionAvailable(dimensionKey, optionValue)) {
      return false
    }
    selection.value = {
      ...selection.value,
      [dimensionKey]: optionValue,
    }
    return true
  }

  function isSelectionComplete() {
    const config = variantConfig.value
    if (!config) return true
    return config.dimensions.every((dim) => {
      const value = selection.value[dim.key]
      return value && value !== VARIANT_ALL
    })
  }

  function getIncompleteDimensions() {
    const config = variantConfig.value
    if (!config) return []
    return config.dimensions.filter((dim) => isAllValue(selection.value[dim.key]))
  }

  function formatAllOptionLabel(dim: ProductVariantDimension) {
    return dim.options.map((opt) => opt.label).join(' / ')
  }

  function formatSelectionLabel(sel: VariantSelection) {
    const config = variantConfig.value
    if (!config) return ''
    if (isAllSelected(sel)) return ''
    return config.dimensions
      .map((dim) => {
        const value = sel[dim.key]
        if (isAllValue(value)) return ''
        const opt = dim.options.find((o) => o.value === value)
        return opt?.label ?? value
      })
      .filter(Boolean)
      .join(' · ')
  }

  const selectionLabel = computed(() => formatSelectionLabel(selection.value))

  return {
    variantConfig,
    hasVariants,
    selection,
    activeVariant,
    selectionLabel,
    isOptionAvailable,
    isOptionSelected,
    selectOption,
    isSelectionComplete,
    isAllSelected,
    getIncompleteDimensions,
    formatAllOptionLabel,
    VARIANT_ALL,
  }
}
