import type { ImageItem, ProductDetail, ProductDescriptionDetail, ProductShippingDetail, ProductSpecItem } from '@/types/catalog'
import { getDemoGalleryForProduct } from '@/data/demoProductGallery'
import { enrichProductVariants } from '@/data/productVariants'
import { resolveProductStock } from '@/utils/productCard'

const DEFAULT_TECH: ProductSpecItem[] = [
  { label: '产品材质', value: 'ABS / 硅胶复合' },
  { label: '工作温度', value: '-10℃ ~ 45℃' },
  { label: '认证标准', value: 'CE / FCC / RCM' },
  { label: '质保期限', value: '12 个月（非人为损坏）' },
]

const DEFAULT_BOX: ProductSpecItem[] = [
  { label: '单件尺寸', value: '18 × 12 × 6 cm' },
  { label: '单件毛重', value: '0.42 kg' },
  { label: '外箱尺寸', value: '52 × 38 × 28 cm' },
  { label: '外箱毛重', value: '8.6 kg' },
  { label: '装箱数量', value: '20 pcs / 箱' },
  { label: '托盘装载', value: '48 箱 / 托盘（标准澳规）' },
]

const CATEGORY_TECH: Record<string, ProductSpecItem[]> = {
  electronics: [
    { label: '连接方式', value: '蓝牙 5.3 / USB-C' },
    { label: '电池容量', value: '500 mAh 锂电' },
    { label: '充电时间', value: '约 1.5 小时' },
    { label: '待机时长', value: '≥ 30 天' },
    { label: '防水等级', value: 'IPX5' },
    { label: '兼容系统', value: 'iOS 12+ / Android 8+' },
  ],
  sports: [
    { label: '传感器', value: '光学心率 + 三轴加速度' },
    { label: '防水等级', value: '5 ATM 游泳级' },
    { label: '续航时间', value: '典型使用 7 天' },
    { label: '屏幕尺寸', value: '1.47 英寸 AMOLED' },
    { label: '表带材质', value: '硅胶（可更换 20mm）' },
    { label: '同步方式', value: '蓝牙 5.2 + App' },
  ],
  home: [
    { label: '承重能力', value: '≤ 120 kg' },
    { label: '调节方式', value: '气压升降 / 多角度' },
    { label: '框架材质', value: '加厚钢架 + 尼龙网面' },
    { label: '安装方式', value: '简易组装（含工具包）' },
  ],
}

const CATEGORY_BOX: Record<string, ProductSpecItem[]> = {
  electronics: [
    { label: '单件尺寸', value: '22 × 18 × 8 cm' },
    { label: '单件毛重', value: '0.38 kg' },
    { label: '外箱尺寸', value: '46 × 36 × 32 cm' },
    { label: '外箱毛重', value: '9.2 kg' },
    { label: '装箱数量', value: '24 pcs / 箱' },
  ],
  sports: [
    { label: '单件尺寸', value: '12 × 8 × 4 cm' },
    { label: '单件毛重', value: '0.05 kg（含包装 0.12 kg）' },
    { label: '外箱尺寸', value: '40 × 30 × 25 cm' },
    { label: '外箱毛重', value: '6.8 kg' },
    { label: '装箱数量', value: '50 pcs / 箱' },
  ],
}

function buildDescription(product: ProductDetail): ProductDescriptionDetail {
  const name = product.name
  const summary =
    product.description ??
    `${name} 为 AusDropship 澳新仓现货分销款，支持一件代发与批量采购，适合独立站、亚马逊及本地电商渠道快速上架。`

  const highlights = [
    '澳新本地仓现货，下单后 24 小时内出库',
    '支持分销商专属 SKU 与条码对接',
    '提供高清主图、场景图及多语言卖点文案',
    '7 天无理由退换（未拆封）+ 12 个月质保',
  ]

  if (product.categorySlug === 'sports') {
    highlights.unshift('全天候健康监测，App 生态成熟，复购率高')
  }
  if (product.isBestseller) {
    highlights.unshift('平台热销爆款，近 90 天销量领先同品类')
  }

  return {
    summary,
    highlights,
    paragraphs: [
      `${name} 采用供应链直采模式，从工厂 QC 到入仓全程可追溯。产品通过澳新市场常见合规检测，包装符合跨境运输防损标准。`,
      '适合追求稳定供货与毛利空间的跨境卖家：支持小批量测款，也支持整柜补货。刊登时可使用平台提供的标准描述模板，亦可按店铺风格二次编辑。',
      '如需定制 Logo 包装、说明书语言或捆绑销售组合，请联系客户经理获取 MOQ 与报价方案。',
    ],
    includes: [
      '主机 × 1',
      '充电线 / 配件（视品类）',
      '中英文快速入门指南',
      '合规认证复印件（电子版可下载）',
    ],
  }
}

function buildShipping(product: ProductDetail): ProductShippingDetail {
  const warehouse = product.shippingFrom ?? '悉尼, 澳大利亚'
  return {
    warehouse: `${warehouse} · AusDropship 合作仓`,
    processingTime: '工作日 24 小时内拣货打包',
    deliveryTime: '澳新本地 2–5 个工作日 · 偏远地区 +1–2 天',
    carriers: ['Australia Post', 'StarTrack', 'Aramex', 'AusDropship Economy'],
    regions: [
      { region: '悉尼 / 墨尔本大都会区', time: '2–3 工作日', note: '默认经济渠道' },
      { region: '布里斯班 / 珀斯 / 阿德莱德', time: '3–5 工作日' },
      { region: '新西兰北岛主要城市', time: '4–7 工作日', note: '需国际段转运' },
      { region: '偏远邮编（Remote）', time: '5–8 工作日', note: '可能产生附加费' },
    ],
    notes: [
      '支持一件代发至终端客户地址，系统自动回传物流单号。',
      '大件或超规商品请使用详情页「运费试算」预估，实际以出库称重为准。',
      '节假日及极端天气可能导致时效顺延，以承运商官网为准。',
    ],
  }
}

/** 统一图册结构；无图时使用演示图册 */
export function normalizeProductImages(product: ProductDetail): ImageItem[] {
  const raw = product.images as Array<ImageItem | string> | undefined
  if (raw?.length) {
    return raw.map((item, index) => {
      if (typeof item === 'string') {
        return { id: index + 1, url: item, defaultFlag: index === 0 ? 1 : 0 }
      }
      return {
        id: item.id ?? index + 1,
        url: item.url,
        defaultFlag: item.defaultFlag ?? (index === 0 ? 1 : 0),
      }
    })
  }
  return getDemoGalleryForProduct(product.sku, product.imageUrl)
}

/** 为详情 Tab 补全展示数据（mock / 后端字段缺失时） */
export function enrichProductDetail(product: ProductDetail): ProductDetail {
  const withVariants = enrichProductVariants(product)
  const cat = withVariants.categorySlug ?? 'electronics'
  const techSpecs =
      withVariants.techSpecs?.length
          ? withVariants.techSpecs
          : withVariants.specs?.length
              ? withVariants.specs
              : CATEGORY_TECH[cat] ?? DEFAULT_TECH

  const boxSpecs = withVariants.boxSpecs?.length ? withVariants.boxSpecs : CATEGORY_BOX[cat] ?? DEFAULT_BOX

  const images = normalizeProductImages(withVariants)

  const similarSkus = (product.similarSkus ?? []).map(item => ({
    ...item,
    stock: resolveProductStock(item) ?? item.stock,
  }))

  return {
    ...withVariants,
    similarSkus,
    imageUrl: images.find((img) => img.defaultFlag === 1)?.url ?? images[0]?.url ?? withVariants.imageUrl,
    images,
    descriptionDetail: withVariants.descriptionDetail ?? buildDescription(withVariants),
    techSpecs,
    boxSpecs,
    shippingDetail: withVariants.shippingDetail ?? buildShipping(withVariants),
  }
}