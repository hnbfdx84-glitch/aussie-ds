import type { ProductDetail, ProductVariantConfig } from '@/types/catalog'

const DEFAULT_VARIANT_CONFIG: ProductVariantConfig = {
  dimensions: [
    {
      key: 'color',
      label: '颜色',
      options: [
        { value: 'black', label: '黑色' },
        { value: 'white', label: '白色' },
        { value: 'blue', label: '蓝色' },
      ],
    },
    {
      key: 'size',
      label: '尺寸',
      options: [
        { value: '30x25x20', label: '30×25×20cm' },
        { value: '40x35x30', label: '40×35×30cm' },
        { value: '50x45x40', label: '50×45×40cm' },
      ],
    },
    {
      key: 'material',
      label: '材质',
      options: [
        { value: 'abs', label: 'ABS' },
        { value: 'silicone', label: '硅胶' },
        { value: 'metal', label: '金属' },
      ],
    },
  ],
  variants: [
    { sku: 'VAR-BLK-30-ABS', color: 'black', size: '30x25x20', material: 'abs', stock: 320 },
    { sku: 'VAR-BLK-30-SIL', color: 'black', size: '30x25x20', material: 'silicone', stock: 180 },
    { sku: 'VAR-BLK-40-ABS', color: 'black', size: '40x35x30', material: 'abs', stock: 95 },
    { sku: 'VAR-BLK-40-MET', color: 'black', size: '40x35x30', material: 'metal', stock: 42 },
    { sku: 'VAR-BLK-50-ABS', color: 'black', size: '50x45x40', material: 'abs', stock: 28 },
    { sku: 'VAR-WHT-30-ABS', color: 'white', size: '30x25x20', material: 'abs', stock: 210 },
    { sku: 'VAR-WHT-30-SIL', color: 'white', size: '30x25x20', material: 'silicone', stock: 156 },
    { sku: 'VAR-WHT-40-ABS', color: 'white', size: '40x35x30', material: 'abs', stock: 64 },
    { sku: 'VAR-WHT-50-MET', color: 'white', size: '50x45x40', material: 'metal', stock: 18 },
    { sku: 'VAR-BLU-30-ABS', color: 'blue', size: '30x25x20', material: 'abs', stock: 0 },
    { sku: 'VAR-BLU-40-SIL', color: 'blue', size: '40x35x30', material: 'silicone', stock: 0 },
    { sku: 'VAR-BLU-50-MET', color: 'blue', size: '50x45x40', material: 'metal', stock: 0 },
  ],
}

function buildVariantConfig(product: ProductDetail): ProductVariantConfig {
  const baseSku = product.sku ?? product.id
  const baseSupply = product.supplyPrice ?? 0
  const baseRetail = product.retailPrice ?? 0

  const sizePriceFactor: Record<string, number> = {
    '30x25x20': 0,
    '40x35x30': 5,
    '50x45x40': 12,
  }
  const materialPriceFactor: Record<string, number> = {
    abs: 0,
    silicone: 2,
    metal: 8,
  }

  return {
    ...DEFAULT_VARIANT_CONFIG,
    variants: DEFAULT_VARIANT_CONFIG.variants.map((v) => ({
      ...v,
      sku: `${baseSku}-${v.sku.split('-').slice(1).join('-')}`,
      supplyPrice: baseSupply + (sizePriceFactor[v.size] ?? 0) + (materialPriceFactor[v.material] ?? 0),
      retailPrice: baseRetail + (sizePriceFactor[v.size] ?? 0) * 1.8 + (materialPriceFactor[v.material] ?? 0) * 1.8,
    })),
  }
}

/** 为商品详情补全规格矩阵（后端未返回时生成演示数据） */
export function enrichProductVariants(product: ProductDetail): ProductDetail {
  if (product.variantConfig?.variants?.length) {
    return product
  }
  return {
    ...product,
    variantConfig: buildVariantConfig(product),
  }
}
