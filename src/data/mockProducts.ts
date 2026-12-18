import type { ProductDetail, ProductSummary } from '@/types/catalog'
import { DEMO_PRODUCT_GALLERY } from '@/data/demoProductGallery'

export const MOCK_PRODUCTS: ProductDetail[] = [
  {
    id: '1',
    name: '高级无线降噪耳机',
    sku: 'WH-2024-001',
    barcode: '6938120240001',
    imageUrl: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=600',
    images: DEMO_PRODUCT_GALLERY['WH-2024-001'],
    supplyPrice: 45.99,
    retailPrice: 89.99,
    stock: 1250,
    sales: 3420,
    categorySlug: 'electronics',
    isBestseller: true,
    shippingFrom: '悉尼, 澳大利亚',
    profitMargin: 96,
    description:
      '主动降噪、30 小时续航，适合电商分销的高毛利爆款。支持一件代发至澳新地区。',
    specs: [
      { label: '连接', value: '蓝牙 5.3' },
      { label: '续航', value: '30 小时' },
      { label: '重量', value: '250g' },
    ],
  },
  {
    id: '2',
    name: '智能健身追踪器带心率监测',
    sku: 'FT-2024-045',
    barcode: '6938120240458',
    imageUrl: 'https://images.unsplash.com/photo-1572635196237-14b3f281503f?w=600',
    images: DEMO_PRODUCT_GALLERY['FT-2024-045'],
    supplyPrice: 28.5,
    retailPrice: 59.99,
    stock: 890,
    sales: 2156,
    categorySlug: 'sports',
    isBestseller: true,
    shippingFrom: '墨尔本, 澳大利亚',
    profitMargin: 110,
    description: '全天候心率与睡眠监测，防水设计，分销商热销品类。',
    descriptionDetail: {
      summary:
        '智能健身追踪器 FT-2024-045：7 天典型续航、5 ATM 防水、24 小时心率监测，墨尔本仓现货，适合健康穿戴品类快速铺货。',
      highlights: [
        '平台运动品类热销款，分销商复购率领先',
        '5 ATM 游泳级防水 + 50+ 运动模式',
        '配套 AusDropship App，支持中/英界面',
        '单件轻小件，头程与尾程运费友好',
      ],
      paragraphs: [
        'FT-2024-045 面向澳新及东南亚健康穿戴市场，表盘采用 1.47 英寸 AMOLED，户外可视性良好。心率算法经过多轮腕部数据库校准，睡眠分期准确度满足日常消费级需求。',
        '包装内含磁吸充电底座，单次充电约 2 小时，典型使用场景下续航可达 7 天。支持来电提醒、消息推送、久坐提醒等常用功能，固件可通过 App OTA 升级。',
        'AusDropship 提供标准电商主图、模特场景图及短视频脚本建议，支持白标说明书定制（MOQ 500 台起）。',
      ],
      includes: [
        '智能手环主机 × 1',
        '磁吸充电线 × 1',
        '中英文说明书 × 1',
        '保修卡（电子档可下载）',
      ],
    },
    techSpecs: [
      { label: '型号', value: 'FT-2024-045' },
      { label: '传感器', value: '光学心率 + 三轴加速度 + 陀螺仪' },
      { label: '防水等级', value: '5 ATM（50 米游泳级）' },
      { label: '屏幕', value: '1.47" AMOLED，分辨率 336×480' },
      { label: '续航', value: '典型使用 7 天 / 省电模式 14 天' },
      { label: '蓝牙', value: 'Bluetooth 5.2，有效距离约 10 m' },
      { label: '兼容', value: 'iOS 12+ / Android 8.0+' },
      { label: '表带', value: '硅胶 20 mm 快拆，附赠黑色标准款' },
    ],
    boxSpecs: [
      { label: '彩盒尺寸', value: '16.5 × 9.5 × 3.2 cm' },
      { label: '单件毛重', value: '0.12 kg（含包装）' },
      { label: '外箱尺寸', value: '42 × 32 × 26 cm' },
      { label: '外箱毛重', value: '7.2 kg' },
      { label: '装箱数量', value: '50 pcs / 箱' },
      { label: '外箱条码', value: '6938120240458（EAN-13）' },
    ],
    shippingDetail: {
      warehouse: '墨尔本, 澳大利亚 · AusDropship VIC 仓',
      processingTime: '工作日 24 小时内出库（14:00 前订单当日处理）',
      deliveryTime: '维州同城 1–2 天 · 澳新其他州 2–5 天',
      carriers: ['Australia Post', 'StarTrack', 'Aramex'],
      regions: [
        { region: '墨尔本大都会', time: '1–2 工作日', note: '小件默认经济渠道' },
        { region: '悉尼 / 布里斯班', time: '2–4 工作日' },
        { region: '珀斯 / 阿德莱德', time: '3–5 工作日' },
        { region: '新西兰主要城市', time: '5–7 工作日', note: '国际段+本地派送' },
      ],
      notes: [
        '单件直发适用「小件包邮」活动仓规则，详情请咨询客户经理。',
        '批量订单支持托盘出库，提供装箱单与商业发票。',
      ],
    },
  },
  {
    id: '3',
    name: '便携式蓝牙音箱 - 防水设计',
    sku: 'SP-2024-089',
    imageUrl: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=600',
    supplyPrice: 22,
    retailPrice: 49.99,
    stock: 2340,
    sales: 4890,
    categorySlug: 'electronics',
    shippingFrom: '布里斯班, 澳大利亚',
    profitMargin: 127,
  },
  {
    id: '4',
    name: '设计师运动鞋 - 限量版系列',
    sku: 'SN-2024-112',
    imageUrl: 'https://images.unsplash.com/photo-1491553895911-0055eca6402d?w=600',
    supplyPrice: 55,
    retailPrice: 129.99,
    stock: 450,
    sales: 1230,
    categorySlug: 'fashion',
    isPreorder: true,
    shippingFrom: '悉尼, 澳大利亚',
    profitMargin: 136,
  },
  {
    id: '5',
    name: '人体工学办公椅',
    sku: 'CH-2024-201',
    imageUrl: 'https://images.unsplash.com/photo-1506439773946-419a4640c0bc?w=600',
    supplyPrice: 120,
    retailPrice: 249.99,
    stock: 180,
    sales: 560,
    categorySlug: 'home',
    shippingFrom: '悉尼, 澳大利亚',
    profitMargin: 108,
  },
  {
    id: '6',
    name: '电动跑步机家用款',
    sku: 'TM-2024-088',
    imageUrl: 'https://images.unsplash.com/photo-1571902943202-507ec2618e8f?w=600',
    supplyPrice: 299,
    retailPrice: 599,
    stock: 65,
    sales: 210,
    categorySlug: 'sports',
    shippingFrom: '墨尔本, 澳大利亚',
    profitMargin: 100,
  },
  {
    id: '7',
    name: '北欧风电视柜',
    sku: 'TV-2024-033',
    imageUrl: 'https://images.unsplash.com/photo-1616486338812-3dadae4b4ace?w=600',
    supplyPrice: 85,
    retailPrice: 179.99,
    stock: 320,
    sales: 890,
    categorySlug: 'home',
    shippingFrom: '布里斯班, 澳大利亚',
  },
  {
    id: '8',
    name: '记忆棉床垫 Queen',
    sku: 'BD-2024-077',
    imageUrl: 'https://images.unsplash.com/photo-1631049307264-da0ec9d70304?w=600',
    supplyPrice: 199,
    retailPrice: 399,
    stock: 95,
    sales: 445,
    categorySlug: 'home',
    shippingFrom: '珀斯, 澳大利亚',
  },
  {
    id: '9',
    name: '20寸登机行李箱',
    sku: 'LG-2024-015',
    imageUrl: 'https://images.unsplash.com/photo-1565026057447-b90a8009c025?w=600',
    supplyPrice: 38,
    retailPrice: 79.99,
    stock: 760,
    sales: 1980,
    categorySlug: 'fashion',
    shippingFrom: '悉尼, 澳大利亚',
  },
  {
    id: '10',
    name: '儿童益智积木套装',
    sku: 'TY-2024-056',
    imageUrl: 'https://images.unsplash.com/photo-1515488042361-ee00e0ddd4e4?w=600',
    supplyPrice: 18.5,
    retailPrice: 39.99,
    stock: 1500,
    sales: 3200,
    categorySlug: 'toys',
    shippingFrom: '阿德莱德, 澳大利亚',
  },
  {
    id: '11',
    name: '玻尿酸补水面膜 10片装',
    sku: 'BT-2024-120',
    imageUrl: 'https://images.unsplash.com/photo-1596462502278-27bfdc403348?w=600',
    supplyPrice: 8.9,
    retailPrice: 24.99,
    stock: 5000,
    sales: 8900,
    categorySlug: 'beauty',
    shippingFrom: '悉尼, 澳大利亚',
  },
  {
    id: '12',
    name: '4K 运动相机',
    sku: 'CM-2024-009',
    imageUrl: 'https://images.unsplash.com/photo-1498049794561-7780e7231661?w=600',
    supplyPrice: 89,
    retailPrice: 189.99,
    stock: 420,
    sales: 1100,
    categorySlug: 'electronics',
    shippingFrom: '墨尔本, 澳大利亚',
  },
]

function isTruthyFlag(v: unknown): boolean {
  return v === true || v === 1 || v === '1' || v === 'true'
}

function normalizeSkuList(skus?: string | string[]): string[] {
  const raw = Array.isArray(paramsSkusToArray(skus)) ? paramsSkusToArray(skus) : []
  return raw.map((s) => s.toLowerCase()).filter(Boolean)
}

function paramsSkusToArray(skus?: string | string[]): string[] {
  if (!skus) return []
  if (Array.isArray(skus)) return skus.map((s) => s.trim()).filter(Boolean)
  return skus
    .split(/[\n\r,;，、\t ]+/)
    .map((s) => s.trim())
    .filter(Boolean)
}

export function filterMockProducts(params: {
  category?: string
  filter?: string
  q?: string
  skus?: string | string[]
  sort?: string
  pageNum?: number
  pageSize?: number
  inStock?: boolean | number | string
  bestseller?: boolean | number | string
  freeShip?: boolean | number | string
  preorder?: boolean | number | string
  priceMin?: number
  priceMax?: number
}): { list: ProductSummary[]; total: number } {
  let list = [...MOCK_PRODUCTS]

  if (params.category) {
    list = list.filter((p) => p.categorySlug === params.category)
  }

  const skuSet = new Set(normalizeSkuList(params.skus))
  if (skuSet.size) {
    list = list.filter(
      (p) => skuSet.has((p.sku || '').toLowerCase()) || skuSet.has(p.id.toLowerCase()),
    )
  }

  if (params.q) {
    const q = params.q.toLowerCase()
    list = list.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.sku?.toLowerCase().includes(q),
    )
  }

  if (isTruthyFlag(params.inStock)) {
    list = list.filter((p) => (p.stock ?? p.stockQuantity ?? p.totalStock ?? 0) > 0)
  }
  if (isTruthyFlag(params.bestseller)) {
    list = list.filter((p) => p.isBestseller)
  }
  if (isTruthyFlag(params.preorder)) {
    list = list.filter((p) => p.isPreorder)
  }
  if (params.priceMin !== undefined) {
    list = list.filter((p) => (p.supplyPrice ?? p.minPrice ?? 0) >= params.priceMin!)
  }
  if (params.priceMax !== undefined) {
    list = list.filter((p) => (p.supplyPrice ?? p.minPrice ?? 0) <= params.priceMax!)
  }

  switch (params.filter) {
    case 'new':
      list = [...list].reverse()
      break
    case 'ranking':
      list = [...list].sort((a, b) => (b.sales ?? 0) - (a.sales ?? 0))
      break
    case 'profit':
      list = [...list].sort((a, b) => (b.profitMargin ?? 0) - (a.profitMargin ?? 0))
      break
    case 'exclusive':
      list = list.filter((p) => p.isBestseller)
      break
    case 'clearance':
      list = list.filter((p) => (p.stock ?? 0) < 500)
      break
  }

  switch (params.sort) {
    case 'price_asc':
      list.sort((a, b) => (a.supplyPrice ?? 0) - (b.supplyPrice ?? 0))
      break
    case 'price_desc':
      list.sort((a, b) => (b.supplyPrice ?? 0) - (a.supplyPrice ?? 0))
      break
    case 'sales':
      list.sort((a, b) => (b.sales ?? 0) - (a.sales ?? 0))
      break
    case 'newest':
      list.reverse()
      break
  }

  const total = list.length
  const page = params.pageNum ?? 1
  const pageSize = params.pageSize ?? 12
  const start = (page - 1) * pageSize
  list = list.slice(start, start + pageSize)

  return { list, total }
}

export function getMockProductById(id: string): ProductDetail | undefined {
  return MOCK_PRODUCTS.find((p) => p.id === id)
}

export function getMockProductBySku(skuOrId: string): ProductDetail | undefined {
  return MOCK_PRODUCTS.find((p) => p.sku === skuOrId || p.id === skuOrId)
}

/** 详情页「您可能还喜欢」：同分类优先，排除当前商品 */
export function getRelatedProducts(
  currentId: string,
  categorySlug?: string,
  limit = 6,
): ProductSummary[] {
  const others = MOCK_PRODUCTS.filter((p) => p.id !== currentId)
  const sameCat = categorySlug
    ? others.filter((p) => p.categorySlug === categorySlug)
    : []
  const rest = others.filter((p) => !sameCat.some((s) => s.id === p.id))
  return [...sameCat, ...rest].slice(0, limit)
}
