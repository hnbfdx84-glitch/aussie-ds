/** 单语种 SEO 文案配置 */
export interface SeoLocaleConfig {
  /** SEO 标题后缀，如 `| AusDropship` */
  titleSuffix: string
  /** 首页 SEO 标题 */
  homeTitle: string
  /** 首页 SEO 关键词及长尾词（逗号分隔） */
  homeKeywords: string
  /** 首页 SEO 描述 */
  homeDescription: string
  /** 商品列表页标题 */
  productsTitle: string
  /** 商品列表页关键词 */
  productsKeywords: string
  /** 商品列表页描述 */
  productsDescription: string
  /**
   * 类目页标题模板
   * 可用变量：{categoryName} {titleSuffix}
   */
  categoryTitleTemplate: string
  /**
   * 类目页关键词模板
   * 可用变量：{categoryName}
   */
  categoryKeywordsTemplate: string
  /**
   * 类目页描述模板
   * 可用变量：{categoryName}
   */
  categoryDescriptionTemplate: string
  /**
   * 商品详情页标题模板
   * 可用变量：{productName} {titleSuffix}
   */
  productTitleTemplate: string
  /**
   * 商品详情页关键词模板
   * 可用变量：{productName}
   */
  productKeywordsTemplate: string
  /**
   * 商品详情页描述模板
   * 可用变量：{productName} {summary}
   */
  productDescriptionTemplate: string
}

/** URL 模式预设（适配主流搜索引擎友好链接） */
export type SeoCategoryUrlMode = 'slug' | 'id' | 'id-slug'
export type SeoProductUrlMode = 'id' | 'slug' | 'id-slug'

export interface SeoSettings {
  /** 站点名称（Open Graph / 结构化数据） */
  siteName: string
  /** 默认 robots 指令 */
  robots: string
  /** 商品类目 SEO 链接使用方式 */
  categoryUrlMode: SeoCategoryUrlMode
  /** 商品详情 SEO 链接使用方式 */
  productUrlMode: SeoProductUrlMode
  /**
   * 自定义类目 URL 模板（可选，优先于 mode）
   * 变量：{slug} {id} {name}
   */
  categoryUrlPattern: string
  /**
   * 自定义详情 URL 模板（可选，优先于 mode）
   * 变量：{id} {slug} {name}
   */
  productUrlPattern: string
  /** 按语言代码存储的 SEO 文案，如 zh-CN / en-US */
  locales: Record<string, SeoLocaleConfig>
}

export const SEO_SYSTEM_CONFIG_KEY = 'seo.site'

export const DEFAULT_CATEGORY_URL_PATTERNS: Record<SeoCategoryUrlMode, string> = {
  slug: '/category/{slug}',
  id: '/category/{id}',
  'id-slug': '/category/{id}--{slug}',
}

export const DEFAULT_PRODUCT_URL_PATTERNS: Record<SeoProductUrlMode, string> = {
  id: '/product/{id}',
  slug: '/product/{slug}',
  'id-slug': '/product/{id}--{slug}',
}

/** 按 mode 强制同步 pattern，避免配置漂移 */
export function syncSeoUrlPatternsFromMode(settings: SeoSettings): SeoSettings {
  const categoryUrlMode = settings.categoryUrlMode
  const productUrlMode = settings.productUrlMode
  return {
    ...settings,
    categoryUrlMode,
    productUrlMode,
    categoryUrlPattern:
      DEFAULT_CATEGORY_URL_PATTERNS[categoryUrlMode] || DEFAULT_CATEGORY_URL_PATTERNS.slug,
    productUrlPattern:
      DEFAULT_PRODUCT_URL_PATTERNS[productUrlMode] || DEFAULT_PRODUCT_URL_PATTERNS.id,
  }
}

export function isAllowedCategoryUrlPattern(pattern: string): boolean {
  return pattern.trim().startsWith('/category/')
}

export function isAllowedProductUrlPattern(pattern: string): boolean {
  return pattern.trim().startsWith('/product/')
}

export function createDefaultSeoLocale(locale: string): SeoLocaleConfig {
  const isZh = locale.toLowerCase().startsWith('zh')
  if (isZh) {
    return {
      titleSuffix: ' | AusDropship',
      homeTitle: 'Australia Dropship Supplier | 10,000+ Products | AusDropship',
      homeKeywords: '澳洲一件代发,dropshipping,分销平台,澳洲仓储,跨境电商,AusDropship',
      homeDescription:
        'Australia dropship supplier with 10,000+ wholesale products. Orders ship from warehouses in Sydney, Melbourne, Perth and Brisbane.',
      productsTitle: '全部商品',
      productsKeywords: '澳洲商品,一件代发商品,分销选品,AusDropship 商品库',
      productsDescription:
        'Browse 10,000+ wholesale products for Australia dropshipping. Stock is fulfilled from warehouses in Sydney, Melbourne, Perth and Brisbane.',
      categoryTitleTemplate: '{categoryName} | Wholesale {categoryName} | AusDropship',
      categoryKeywordsTemplate: '{categoryName},澳洲一件代发,{categoryName}分销',
      categoryDescriptionTemplate:
        'Wholesale {categoryName} dropshipping across Australia. Browse {categoryName} stock fulfilled from Sydney, Melbourne, Perth and Brisbane warehouses.',
      productTitleTemplate: '{productName} | Dropship Price AUD {price} | AusDropship',
      productKeywordsTemplate: '{productName},澳洲一件代发,商品详情',
      productDescriptionTemplate:
        'Dropship {productName} across Australia at AUD {price}. Fulfilled from AusDropship warehouses in Sydney, Melbourne, Perth and Brisbane.',
    }
  }
  return {
    titleSuffix: ' | AusDropship',
    homeTitle: 'Australia Dropship Supplier | 10,000+ Products | AusDropship',
    homeKeywords:
      'Australia dropshipping,dropship products,AU warehouse,wholesale,AusDropship',
    homeDescription:
      'Australia dropship supplier with 10,000+ wholesale products. Orders ship from warehouses in Sydney, Melbourne, Perth and Brisbane.',
    productsTitle: 'All Products',
    productsKeywords: 'Australian products,dropship catalog,product sourcing,AusDropship',
    productsDescription:
      'Browse 10,000+ wholesale products for Australia dropshipping. Stock is fulfilled from warehouses in Sydney, Melbourne, Perth and Brisbane.',
    categoryTitleTemplate: '{categoryName} | Wholesale {categoryName} | AusDropship',
    categoryKeywordsTemplate: '{categoryName},Australia dropshipping,{categoryName} wholesale',
    categoryDescriptionTemplate:
      'Wholesale {categoryName} dropshipping across Australia. Browse {categoryName} stock fulfilled from Sydney, Melbourne, Perth and Brisbane warehouses.',
    productTitleTemplate: '{productName} | Dropship Price AUD {price} | AusDropship',
    productKeywordsTemplate: '{productName},Australia dropshipping,product detail',
    productDescriptionTemplate:
      'Dropship {productName} across Australia at AUD {price}. Fulfilled from AusDropship warehouses in Sydney, Melbourne, Perth and Brisbane.',
  }
}

export function createDefaultSeoSettings(localeCodes: string[] = ['zh-CN', 'en-US']): SeoSettings {
  const locales: Record<string, SeoLocaleConfig> = {}
  localeCodes.forEach((code) => {
    locales[code] = createDefaultSeoLocale(code)
  })
  return {
    siteName: 'AusDropship',
    robots: 'index,follow',
    categoryUrlMode: 'id-slug',
    productUrlMode: 'id-slug',
    categoryUrlPattern: DEFAULT_CATEGORY_URL_PATTERNS['id-slug'],
    productUrlPattern: DEFAULT_PRODUCT_URL_PATTERNS['id-slug'],
    locales,
  }
}

export function applySeoTemplate(
  template: string,
  vars: Record<string, string | number | undefined | null>,
): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => {
    const value = vars[key]
    return value == null ? '' : String(value)
  }).replace(/\s+/g, ' ').trim()
}

export function resolveCategoryUrlPattern(settings: SeoSettings): string {
  return (
    DEFAULT_CATEGORY_URL_PATTERNS[settings.categoryUrlMode] ||
    settings.categoryUrlPattern?.trim() ||
    DEFAULT_CATEGORY_URL_PATTERNS.slug
  )
}

export function resolveProductUrlPattern(settings: SeoSettings): string {
  return (
    DEFAULT_PRODUCT_URL_PATTERNS[settings.productUrlMode] ||
    settings.productUrlPattern?.trim() ||
    DEFAULT_PRODUCT_URL_PATTERNS.id
  )
}

export function buildSeoPath(
  pattern: string,
  vars: { id?: string | number; slug?: string; name?: string },
): string {
  const path = applySeoTemplate(pattern, vars)
  return path.startsWith('/') ? path : `/${path}`
}

export function normalizeSeoSettings(raw: unknown, localeCodes: string[] = ['zh-CN', 'en-US']): SeoSettings {
  const defaults = createDefaultSeoSettings(localeCodes)
  if (!raw || typeof raw !== 'object') return defaults

  const data = raw as Partial<SeoSettings> & { locales?: Record<string, Partial<SeoLocaleConfig>> }
  const locales: Record<string, SeoLocaleConfig> = { ...defaults.locales }

  const incomingLocales = data.locales && typeof data.locales === 'object' ? data.locales : {}
  const codes = new Set([...Object.keys(locales), ...Object.keys(incomingLocales), ...localeCodes])
  codes.forEach((code) => {
    locales[code] = {
      ...createDefaultSeoLocale(code),
      ...(locales[code] || {}),
      ...(incomingLocales[code] || {}),
    }
  })

  const categoryUrlMode =
    (data.categoryUrlMode as SeoCategoryUrlMode) || defaults.categoryUrlMode
  const productUrlMode = (data.productUrlMode as SeoProductUrlMode) || defaults.productUrlMode

  return syncSeoUrlPatternsFromMode({
    siteName: String(data.siteName ?? defaults.siteName),
    robots: String(data.robots ?? defaults.robots),
    categoryUrlMode,
    productUrlMode,
    categoryUrlPattern: String(data.categoryUrlPattern ?? defaults.categoryUrlPattern),
    productUrlPattern: String(data.productUrlPattern ?? defaults.productUrlPattern),
    locales,
  })
}
