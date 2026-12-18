import {applySeoTemplate} from '@/types/seo'

export const HOME_PAGE_TITLE = 'Australia Dropship Supplier | 10,000+ Products | AusDropship'

/** 与产品列表页无筛选时的 H1 一致 */
export const CATALOG_PAGE_HEADING = 'Browse 10,000+ Dropship Products in Australia'

export const HELP_PAGE_TITLE = 'Dropshipping Help Center & Guides | AusDropship'

export function formatTitleAmount(value: unknown) {
  const amount = Number(value)
  if (!Number.isFinite(amount) || amount <= 0) return ''
  return amount.toFixed(2)
}

export function pricingPageTitle(amount: unknown) {
  const price = formatTitleAmount(amount) || '19.90'
  return `Dropship Pricing Plans from AUD ${price} | AusDropship`
}

const CATEGORY_TITLE_TEMPLATE = '{categoryName} | Wholesale {categoryName} | AusDropship'
const CATEGORY_HEADING_TEMPLATE = '{categoryName}'

export function categoryPageTitle(
  categoryName: string,
  template?: string,
  titleSuffix = '| AusDropship',
) {
  const category = categoryName.trim() || 'Products'
  const fallback = applySeoTemplate(CATEGORY_TITLE_TEMPLATE, {categoryName: category})
  const source = template?.trim() || ''
  if (!source.includes('{categoryName}')) return fallback

  const suffix = titleSuffix.trim() || '| AusDropship'
  const spacedSuffix = suffix.startsWith('|') ? ` ${suffix}` : suffix
  const filled = applySeoTemplate(source, {
    categoryName: category,
    titleSuffix: spacedSuffix,
  })
    .replace(/\s*\|\s*/g, ' | ')
    .replace(/\s{2,}/g, ' ')
    .trim()

  if (!filled || /\{[a-zA-Z]+\}/.test(filled) || !filled.toLowerCase().includes(category.toLowerCase())) {
    return fallback
  }
  // 后台旧模板只有「品类名 + 品牌」时，仍用带搜索词的标题，避免 Google 收到过短标题。
  const body = filled.replace(/\s*\|\s*ausdropship\s*$/i, '').trim()
  if (body.toLowerCase() === category.toLowerCase()) return fallback
  return filled
}

/** 分类页 H1 只显示品类名。 */
export function categoryPageHeading(categoryName: string) {
  const category = categoryName.trim()
  if (!category) return ''
  return applySeoTemplate(CATEGORY_HEADING_TEMPLATE, {categoryName: category})
}

export function productPageTitle(productName: string, price?: unknown) {
  const name = productName.trim() || 'Product'
  const amount = formatTitleAmount(price)
  if (!amount) return `${name} | AusDropship`
  return `${name} | Dropship Price AUD ${amount} | AusDropship`
}

/** 产品页 H1：只展示商品名，价格单独显示 */
export function productPageHeading(productName: string) {
  return productName.trim() || 'Product'
}

const AU_COVERAGE = 'Sydney, Melbourne, Perth and Brisbane'

export const HOME_PAGE_DESCRIPTION =
  'Australia dropship supplier with 10,000+ wholesale products. Orders ship from warehouses in Sydney, Melbourne, Perth and Brisbane.'

export const ABOUT_PAGE_DESCRIPTION =
  'AusDropship, operated by AUSSIE UNION GROUP, ships 10,000+ wholesale products from warehouses in Sydney, Melbourne, Perth and Brisbane.'

export function pricingPageDescription(amount: unknown) {
  const price = formatTitleAmount(amount) || '19.90'
  return `Dropship pricing plans from AUD ${price}. Access 10,000+ wholesale products fulfilled from ${AU_COVERAGE}.`
}

export function helpPageDescription(amount: unknown) {
  const price = formatTitleAmount(amount) || '19.90'
  return `Dropshipping help center and guides for AusDropship sellers. Covers orders, products, plans from AUD ${price}, and fulfilment from ${AU_COVERAGE}.`
}

export function helpTopicPageDescription(topic: string) {
  const raw = topic.trim()
  const name = raw && !/[\u4e00-\u9fff]/.test(raw) ? raw : 'Dropshipping help'
  return `${name} guide for AusDropship sellers. Australia dropshipping help for orders fulfilled from ${AU_COVERAGE}.`
}

export function categoryPageDescription(categoryName: string) {
  const category = categoryName.trim() || 'Products'
  return `Wholesale ${category} dropshipping across Australia. Browse ${category} stock fulfilled from ${AU_COVERAGE} warehouses.`
}

export function productPageDescription(productName: string, price?: unknown) {
  const name = productName.trim() || 'Product'
  const amount = formatTitleAmount(price)
  const coverage = `Fulfilled from AusDropship warehouses in ${AU_COVERAGE}.`
  if (!amount) return `Dropship ${name} across Australia. ${coverage}`
  return `Dropship ${name} across Australia at AUD ${amount}. ${coverage}`
}

export function productsListPageDescription(listTitle?: string) {
  const title = listTitle?.trim()
  const generic = !title || /[\u4e00-\u9fff]/.test(title) || /^(all products|browse by category|products)$/i.test(title)
  if (generic) {
    return `Browse 10,000+ wholesale products for Australia dropshipping. Stock is fulfilled from warehouses in ${AU_COVERAGE}.`
  }
  return `Browse ${title} for Australia dropshipping. Part of 10,000+ wholesale products fulfilled from ${AU_COVERAGE}.`
}

export function legalPolicyPageDescription(policyTitle: string) {
  const title = policyTitle.trim() || 'Legal terms'
  return `${title} for AusDropship sellers and customers. Orders are fulfilled from warehouses in ${AU_COVERAGE}.`
}

export function orderPageDescription(orderNo: string, amount?: unknown, currency = 'AUD') {
  const id = orderNo.trim() || 'Order'
  const price = formatTitleAmount(amount)
  const unit = currency.trim() || 'AUD'
  if (!price) {
    return `Order ${id} on AusDropship. Fulfilled across Australia from ${AU_COVERAGE}.`
  }
  return `Order ${id} on AusDropship, total ${unit} ${price}. Fulfilled across Australia from ${AU_COVERAGE}.`
}

export function namedPageDescription(pageName: string) {
  const name = pageName.trim() || 'AusDropship'
  return `${name} at AusDropship. 10,000+ wholesale products fulfilled across Australia from ${AU_COVERAGE}.`
}
