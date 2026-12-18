import {computed} from 'vue'
import {useI18n} from 'vue-i18n'
import {useRoute} from 'vue-router'
import {fetchSeoSettings, getCachedSeoSettings} from '@/api/seo'
import {fetchJoinFee} from '@/api/joinFee'
import {
  ABOUT_PAGE_DESCRIPTION,
  categoryPageDescription,
  categoryPageTitle,
  helpPageDescription,
  HELP_PAGE_TITLE,
  HOME_PAGE_DESCRIPTION,
  HOME_PAGE_TITLE,
  legalPolicyPageDescription,
  namedPageDescription,
  pricingPageDescription,
  pricingPageTitle,
  productPageDescription,
  productPageTitle,
  productsListPageDescription,
} from '@/utils/pageTitles'
import {
  canonicalUrl,
  hreflangUrls,
  isAdminPath,
  resolvePublicPath,
} from '@/utils/hreflang'
import {
  applySeoTemplate,
  type SeoLocaleConfig,
  type SeoSettings,
} from '@/types/seo'
import {applyJsonLd, buildHomeJsonLd, buildProductJsonLd, type ProductJsonLdInput} from '@/utils/jsonLd'

function ensureMeta(name: string, attr: 'name' | 'property' = 'name') {
  const selector = attr === 'property' ? `meta[property="${name}"]` : `meta[name="${name}"]`
  let el = document.head.querySelector(selector) as HTMLMetaElement | null
  if (!el) {
    el = document.createElement('meta')
    el.setAttribute(attr, name)
    document.head.appendChild(el)
  }
  return el
}

function setMetaContent(name: string, content: string, attr: 'name' | 'property' = 'name') {
  const value = content?.trim()
  const el = ensureMeta(name, attr)
  if (!value) {
    el.remove()
    return
  }
  el.setAttribute('content', value)
}

function ensureLink(rel: string) {
  let el = document.head.querySelector(`link[rel="${rel}"]`) as HTMLLinkElement | null
  if (!el) {
    el = document.createElement('link')
    el.rel = rel
    document.head.appendChild(el)
  }
  return el
}

function ensureHreflang(hreflang: string) {
  const selector = `link[rel="alternate"][hreflang="${hreflang}"]`
  let el = document.head.querySelector(selector) as HTMLLinkElement | null
  if (!el) {
    el = document.createElement('link')
    el.rel = 'alternate'
    el.hreflang = hreflang
    document.head.appendChild(el)
  }
  return el
}

function clearHreflang() {
  document.head.querySelectorAll('link[rel="alternate"][hreflang]').forEach((el) => el.remove())
}

export function applyCanonicalAndHreflang(explicitPath?: string, withHreflang = true) {
  const href = canonicalUrl(explicitPath)
  ensureLink('canonical').href = href
  setMetaContent('og:url', href, 'property')
  const path = resolvePublicPath(explicitPath)
  if (!withHreflang || isAdminPath(path)) {
    clearHreflang()
    return
  }
  const links = hreflangUrls(explicitPath)
  for (const [lang, url] of Object.entries(links)) {
    ensureHreflang(lang).href = url
  }
}

export function setDocumentSeo(options: {
  title?: string
  description?: string
  keywords?: string
  robots?: string
  siteName?: string
  canonicalPath?: string
  ogType?: string
}) {
  if (options.title) {
    document.title = options.title
  }

  if (options.description !== undefined) {
    setMetaContent('description', options.description)
    setMetaContent('og:description', options.description, 'property')
  }
  if (options.keywords !== undefined) {
    setMetaContent('keywords', options.keywords)
  }
  if (options.robots !== undefined) {
    setMetaContent('robots', options.robots)
  }
  if (options.siteName !== undefined) {
    setMetaContent('og:site_name', options.siteName, 'property')
  }
  if (options.title) {
    setMetaContent('og:title', options.title, 'property')
  }
  setMetaContent('og:type', options.ogType || 'website', 'property')

  applyCanonicalAndHreflang(options.canonicalPath)
}

export function pickSeoLocale(settings: SeoSettings, locale: string): SeoLocaleConfig {
  const exact = settings.locales[locale]
  if (exact) return exact
  const short = locale.split('-')[0]
  const fuzzy = Object.entries(settings.locales).find(([code]) => code.startsWith(short))
  if (fuzzy) return fuzzy[1]
  return settings.locales['en-US'] || Object.values(settings.locales)[0]
}

export function buildPageTitle(pageTitle: string, localeConfig: SeoLocaleConfig) {
  const suffix = localeConfig.titleSuffix || ''
  const base = pageTitle.trim()
  if (!base) return suffix.replace(/^\s*[|·\-–—]\s*/, '').trim() || document.title
  if (!suffix) return base
  const trimmedSuffix = suffix.trim()
  if (base.endsWith(trimmedSuffix) || base.includes(trimmedSuffix)) return base
  const spacedSuffix = suffix.startsWith('|') ? ` ${suffix}` : suffix
  return `${base}${spacedSuffix.startsWith(' ') || spacedSuffix.startsWith('|') ? spacedSuffix : ` ${spacedSuffix}`}`
}

export function applyStandalonePageTitle(pageTitle: string, locale = 'en-US') {
  const settings = getCachedSeoSettings()
  const localeConfig = pickSeoLocale(settings, locale)
  const title = buildPageTitle(pageTitle.trim() || settings.siteName, localeConfig)
  if (title) document.title = title
}

export async function refreshStandalonePageTitle(pageTitle: string, locale = 'en-US') {
  await fetchSeoSettings()
  applyStandalonePageTitle(pageTitle, locale)
}

/** 路由级默认 SEO（首页 / 商品列表等） */
export async function applyRouteSeo(
  routeName?: string | symbol | null,
  locale = 'en-US',
  routeQuery?: Record<string, unknown>,
  baseTitle = '',
  publicPath = '',
) {
  if (routeName === 'Home') applyJsonLd(buildHomeJsonLd())
  else if (routeName !== 'ProductDetail') applyJsonLd(null)

  const settings = await fetchSeoSettings()
  const localeConfig = pickSeoLocale(settings, locale)
  const path = publicPath || window.location.pathname
  const filter = typeof routeQuery?.filter === 'string' ? routeQuery.filter.trim() : ''

  if (routeName === 'Home') {
    setDocumentSeo({
      title: HOME_PAGE_TITLE,
      description: HOME_PAGE_DESCRIPTION,
      keywords: localeConfig.homeKeywords,
      robots: settings.robots,
      siteName: settings.siteName,
      canonicalPath: path,
      ogType: 'website',
    })
    return settings
  }

  if (routeName === 'Products' || routeName === 'Category') {
    // 列表/类目标题由页面按营销分类、侧边栏类目动态写入。
    // 路由守卫若在此处写入「全部商品」，会在异步完成后覆盖页面标题（切换 Tab 后需 F5 才正确）。
    if (filter || routeName === 'Category') {
      setDocumentSeo({
        keywords: localeConfig.productsKeywords,
        robots: settings.robots,
        siteName: settings.siteName,
        canonicalPath: path,
      })
      return settings
    }
    setDocumentSeo({
      title: buildPageTitle(localeConfig.productsTitle, localeConfig),
      description: productsListPageDescription(localeConfig.productsTitle),
      keywords: localeConfig.productsKeywords,
      robots: settings.robots,
      siteName: settings.siteName,
      canonicalPath: path,
    })
    return settings
  }

  // 详情页标题由 ProductDetail 在商品加载后写入，守卫不得覆盖
  if (routeName === 'ProductDetail') {
    setDocumentSeo({
      robots: settings.robots,
      siteName: settings.siteName,
      canonicalPath: path,
      ogType: 'product',
    })
    return settings
  }

  if (routeName === 'Pricing') {
    const amount = await fetchJoinFee()
    setDocumentSeo({
      title: pricingPageTitle(amount),
      description: pricingPageDescription(amount),
      robots: settings.robots,
      siteName: settings.siteName,
      canonicalPath: path,
    })
    return settings
  }

  if (routeName === 'HelpCenter') {
    const amount = await fetchJoinFee()
    setDocumentSeo({
      title: HELP_PAGE_TITLE,
      description: helpPageDescription(amount),
      robots: settings.robots,
      siteName: settings.siteName,
      canonicalPath: path,
    })
    return settings
  }

  if (routeName === 'About') {
    setDocumentSeo({
      title: buildPageTitle(baseTitle, localeConfig),
      description: ABOUT_PAGE_DESCRIPTION,
      robots: settings.robots,
      siteName: settings.siteName,
      canonicalPath: path,
    })
    return settings
  }

  // 帮助分类/文章、订单详情的描述由页面在数据返回后写入，守卫不得覆盖
  if (routeName === 'HelpCategory' || routeName === 'HelpArticleDetail' || routeName === 'OrderDetail') {
    setDocumentSeo({
      title: buildPageTitle(baseTitle, localeConfig),
      robots: settings.robots,
      siteName: settings.siteName,
      canonicalPath: path,
    })
    return settings
  }

  // 法律条款标题由 PolicyDetail 在条款加载后写入，守卫不得覆盖
  if (routeName === 'LegalPolicy') {
    setDocumentSeo({
      robots: settings.robots,
      siteName: settings.siteName,
      canonicalPath: path,
    })
    return settings
  }

  const current = baseTitle.trim()
  setDocumentSeo({
    title: buildPageTitle(current || settings.siteName, localeConfig),
    description: namedPageDescription(current || settings.siteName),
    robots: settings.robots,
    siteName: settings.siteName,
    canonicalPath: path,
  })
  return settings
}

export function applyCategoryPageSeo(options: {
  categoryName: string
  locale: string
  canonicalPath?: string
}) {
  const settings = getCachedSeoSettings()
  const localeConfig = pickSeoLocale(settings, options.locale)
  setDocumentSeo({
    title: categoryPageTitle(
      options.categoryName,
      localeConfig.categoryTitleTemplate,
      localeConfig.titleSuffix,
    ),
    description: categoryPageDescription(options.categoryName),
    keywords: applySeoTemplate(localeConfig.categoryKeywordsTemplate, {
      categoryName: options.categoryName,
    }),
    robots: settings.robots,
    siteName: settings.siteName,
    canonicalPath: options.canonicalPath || window.location.pathname,
  })
}

/** 商品列表页 SEO：标题可按顶部营销分类动态覆盖 */
export function applyProductsListSeo(options: {
  listTitle?: string
  locale: string
  canonicalPath?: string
}) {
  const settings = getCachedSeoSettings()
  const localeConfig = pickSeoLocale(settings, options.locale)
  const listTitle = (options.listTitle || localeConfig.productsTitle || settings.siteName).trim()
  setDocumentSeo({
    title: buildPageTitle(listTitle, localeConfig),
    description: productsListPageDescription(listTitle),
    keywords: localeConfig.productsKeywords,
    robots: settings.robots,
    siteName: settings.siteName,
    canonicalPath: options.canonicalPath || window.location.pathname,
  })
}

export function applyLegalPolicyPageSeo(options: {
  policyTitle: string
  locale: string
  canonicalPath?: string
}) {
  const settings = getCachedSeoSettings()
  const localeConfig = pickSeoLocale(settings, options.locale)
  const pageTitle = options.policyTitle.trim()
  setDocumentSeo({
    title: buildPageTitle(pageTitle || settings.siteName, localeConfig),
    description: legalPolicyPageDescription(pageTitle),
    robots: settings.robots,
    siteName: settings.siteName,
    canonicalPath: options.canonicalPath || window.location.pathname,
  })
}

export function applyProductPageSeo(options: {
  productName: string
  summary?: string
  price?: unknown
  locale: string
  canonicalPath?: string
  sku?: string | null
  images?: ProductJsonLdInput['image']
  brand?: string | null
  stock?: unknown
  stockMark?: string | null
}) {
  const settings = getCachedSeoSettings()
  const localeConfig = pickSeoLocale(settings, options.locale)
  const description = productPageDescription(options.productName, options.price)
  const canonicalPath = options.canonicalPath || window.location.pathname
  setDocumentSeo({
    title: productPageTitle(options.productName, options.price),
    description,
    keywords: applySeoTemplate(localeConfig.productKeywordsTemplate, {
      productName: options.productName,
    }),
    robots: settings.robots,
    siteName: settings.siteName,
    canonicalPath,
    ogType: 'product',
  })
  const summary = options.summary?.trim()
  applyJsonLd(buildProductJsonLd({
    name: options.productName,
    description: summary && summary !== options.productName.trim() ? summary : description,
    url: canonicalUrl(canonicalPath),
    sku: options.sku,
    image: options.images,
    brand: options.brand,
    price: options.price,
    stock: options.stock,
    stockMark: options.stockMark,
  }))
}

/** 页面内使用：按当前语言取 SEO 文案 */
export function useSeo() {
  const {locale} = useI18n()
  const route = useRoute()

  const settings = computed(() => getCachedSeoSettings())
  const localeConfig = computed(() => pickSeoLocale(settings.value, locale.value))

  return {
    settings,
    localeConfig,
    ensureLoaded: () => fetchSeoSettings(),
    applyCategorySeo: (categoryName: string, canonicalPath?: string) => {
      applyCategoryPageSeo({
        categoryName,
        locale: locale.value,
        canonicalPath: canonicalPath || route.fullPath,
      })
    },
    applyProductsListSeo: (listTitle?: string, canonicalPath?: string) => {
      applyProductsListSeo({
        listTitle,
        locale: locale.value,
        canonicalPath: canonicalPath || route.fullPath,
      })
    },
    applyProductSeo: (
      productName: string,
      summary?: string,
      canonicalPath?: string,
      price?: unknown,
      product?: Pick<ProductJsonLdInput, 'sku' | 'image' | 'brand' | 'stock' | 'stockMark'>,
    ) => {
      applyProductPageSeo({
        productName,
        summary,
        price,
        sku: product?.sku,
        images: product?.image,
        brand: product?.brand,
        stock: product?.stock,
        stockMark: product?.stockMark,
        locale: locale.value,
        canonicalPath: canonicalPath || route.fullPath,
      })
    },
    applyLegalPolicySeo: (policyTitle: string, canonicalPath?: string) => {
      applyLegalPolicyPageSeo({
        policyTitle,
        locale: locale.value,
        canonicalPath: canonicalPath || route.fullPath,
      })
    },
    applyContentDescription: (description: string, canonicalPath?: string) => {
      const current = getCachedSeoSettings()
      setDocumentSeo({
        description,
        robots: current.robots,
        siteName: current.siteName,
        canonicalPath: canonicalPath || route.fullPath,
      })
    },
  }
}
