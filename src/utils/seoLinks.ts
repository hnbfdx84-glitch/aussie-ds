import type {RouteLocationRaw} from 'vue-router'
import {fetchSeoSettings, getCachedSeoSettings} from '@/api/seo'
import {
  buildSeoPath,
  resolveProductUrlPattern,
  type SeoSettings,
} from '@/types/seo'

export type SeoProductRef = {
  id?: string | number | null
  sku?: string | null
  slug?: string | null
  name?: string | null
  mid?: string | null
}

export type SeoCategoryRef = {
  id?: string | number | null
  slug?: string | null
  cateCode?: string | null
  name?: string | null
  cateName?: string | null
}

const GENERIC_CATEGORY_LABELS = new Set([
  'browse by category',
  'all products',
  'products',
  'category',
  '按分类浏览',
  '全部商品',
  '全部产品',
  '分类',
  '分类产品',
  'category products',
])

/** 分类标题不能用「按分类浏览」这类兜底文案充当品类名 */
export function isGenericCategoryLabel(name?: string | null): boolean {
  const value = name?.trim().toLowerCase() || ''
  return !value || GENERIC_CATEGORY_LABELS.has(value)
}

/**
 * 类目树尚未返回时，用 URL slug 还原可读品类名。
 * 纯数字 id 无法还原名称，交给类目树匹配。
 */
export function humanizeCategorySlug(slug?: string | null): string {
  const raw = String(slug || '').trim()
  if (!raw) return ''
  let decoded = raw
  try {
    decoded = decodeURIComponent(raw)
  } catch {
    decoded = raw
  }
  const slugPart = decoded.includes('--') ? decoded.slice(decoded.lastIndexOf('--') + 2) : decoded
  if (!slugPart || /^\d+$/.test(slugPart)) return ''
  return slugPart
    .split(/[-_]+/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
}

/** 生成 URL 友好 slug（支持中英文） */
export function toSeoSlug(input?: string | null): string {
  if (!input?.trim()) return ''
  return input
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, '-')
    .replace(/[^\w\u4e00-\u9fff-]+/g, '')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
}

function resolveProductId(product: SeoProductRef): string {
  return String(product.sku || product.id || product.mid || '').trim()
}

function resolvePrettyProductSlug(product: SeoProductRef): string {
  return (
    product.slug?.trim() ||
    toSeoSlug(product.name) ||
    resolveProductId(product) ||
    'item'
  )
}

function resolveCategoryId(category: SeoCategoryRef): string {
  return String(category.id ?? '').trim()
}

function isNumericId(value?: string | null): boolean {
  return Boolean(value && /^\d+$/.test(value.trim()))
}

/**
 * 类目 URL slug 优先用类目名，避免 cateCode/id 造成 /category/37--37 这类无语义链接。
 * 显式 slug、cateCode 仅在不等于数字 id 时作为回退。
 */
function resolveCategorySlug(category: SeoCategoryRef): string {
  const id = resolveCategoryId(category)
  const nameSlug = toSeoSlug(category.name || category.cateName)
  if (nameSlug && nameSlug !== id) return nameSlug

  const candidates = [category.slug, category.cateCode]
  for (const raw of candidates) {
    const value = raw?.trim()
    if (value && value !== id && !isNumericId(value)) return value
  }

  return nameSlug || id || 'category'
}

export function categoryMatchesSeoKey(category: SeoCategoryRef, key?: string | null): boolean {
  const raw = String(key || '').trim()
  if (!raw) return false
  let decoded = raw
  try {
    decoded = decodeURIComponent(raw)
  } catch {
    decoded = raw
  }
  const candidates = new Set(
    [
      resolveCategoryId(category),
      category.slug?.trim(),
      category.cateCode?.trim(),
      toSeoSlug(category.name || category.cateName),
    ].filter((value): value is string => Boolean(value)),
  )
  return candidates.has(raw) || candidates.has(decoded) || candidates.has(toSeoSlug(decoded))
}

export function findCategoryBySeoKey<T extends SeoCategoryRef & {childrenList?: T[]}>(
  nodes: T[] | undefined,
  key?: string | null,
): T | undefined {
  if (!nodes?.length || !key) return undefined
  for (const node of nodes) {
    if (categoryMatchesSeoKey(node, key)) return node
    const child = findCategoryBySeoKey(node.childrenList, key)
    if (child) return child
  }
  return undefined
}

/**
 * 用公开类目树把 slug、营销分类文案还原成正式品类名。
 * “office chair”“Home Garden” 会回到 “Office Chair”“Home & Garden”。
 */
export function canonicalCategoryLabel<T extends SeoCategoryRef & {childrenList?: T[]}>(
  label: string | undefined | null,
  nodes: T[] | undefined,
): string {
  const raw = label?.trim() || ''
  if (!raw || isGenericCategoryLabel(raw) || /\{[a-zA-Z]+\}/.test(raw)) return ''
  const node = findCategoryBySeoKey(nodes, raw)
  const official = (node?.cateName || node?.name || '').trim()
  if (official && !isGenericCategoryLabel(official)) return official
  return raw
}

function resolveCategoryName(category: SeoCategoryRef): string {
  return (category.name || category.cateName || resolveCategorySlug(category)).trim()
}

/** id-slug 统一用 -- 分隔，避免 id/slug 自身含 - 时解析歧义 */
function joinIdSlug(id: string, slug: string): string {
  if (!slug) return id
  if (!id) return slug
  return `${id}--${slug}`
}

function applyPattern(pattern: string, vars: {id: string; slug: string; name: string}): string {
  let next = pattern
  // 历史模板 {id}-{slug} 也按 -- 生成
  if (next.includes('{id}-{slug}') && !next.includes('{id}--{slug}')) {
    next = next.replaceAll('{id}-{slug}', '{id}--{slug}')
  }
  if (next.includes('{id}--{slug}')) {
    next = next.replaceAll('{id}--{slug}', joinIdSlug(vars.id, vars.slug))
  }
  return buildSeoPath(next, vars)
}

export function buildProductSeoPath(product: SeoProductRef, settings?: SeoSettings): string {
  const cfg = settings || getCachedSeoSettings()
  const id = resolveProductId(product)
  // slug 模式路径段必须可回查详情接口，因此使用 sku/id
  const slug =
    cfg.productUrlMode === 'slug'
      ? (id || resolvePrettyProductSlug(product))
      : resolvePrettyProductSlug(product)
  const name = (product.name || slug).trim()
  return applyPattern(resolveProductUrlPattern(cfg), {id, slug, name})
}

export function buildCategorySeoPath(category: SeoCategoryRef, _settings?: SeoSettings): string {
  const slug = resolveCategorySlug(category)
  const name = resolveCategoryName(category)
  const id = resolveCategoryId(category)
  // 类目链接固定为 /category/{类目名}，不再拼接 37-- 这类 id 前缀
  return applyPattern('/category/{slug}', {id, slug, name})
}

/** 供 router.push / navigate 使用 */
export function productSeoLocation(product: SeoProductRef, settings?: SeoSettings): RouteLocationRaw {
  const path = buildProductSeoPath(product, settings)
  return {path}
}

export function categorySeoLocation(category: SeoCategoryRef, settings?: SeoSettings): RouteLocationRaw {
  const path = buildCategorySeoPath(category, settings)
  return {path}
}

function stripProductPrefix(key: string): string {
  return key.replace(/^\/?product\//i, '').replace(/^\/+/, '')
}

function stripCategoryPrefix(key: string): string {
  return key.replace(/^\/?category\//i, '').replace(/^\/+/, '')
}

/**
 * 从 SEO 路径参数解析商品查询键（sku/id）
 * id-slug 统一按 -- 分隔；兼容历史单 -（仅当 id 为纯数字）
 */
export function parseProductSeoKey(key: string, settings?: SeoSettings): string {
  const cfg = settings || getCachedSeoSettings()
  const raw = decodeURIComponent(stripProductPrefix(String(key || '').trim()))
  if (!raw) return ''

  if (cfg.productUrlMode === 'id' || cfg.productUrlMode === 'slug') {
    return raw
  }

  const dd = raw.indexOf('--')
  if (dd > 0) return raw.slice(0, dd)

  const numeric = raw.match(/^(\d+)(?:-|$)/)
  if (numeric) return numeric[1]

  return raw
}

/**
 * 从 SEO 路径参数解析类目查询键。
 * 新链接为类目名 slug；同时兼容历史 /category/{id}--{slug} 与纯 id。
 */
export function parseCategorySeoKey(key: string, _settings?: SeoSettings): string {
  const raw = decodeURIComponent(stripCategoryPrefix(String(key || '').trim()))
  if (!raw) return ''

  const dd = raw.indexOf('--')
  if (dd > 0) {
    const idPart = raw.slice(0, dd).trim()
    const slugPart = raw.slice(dd + 2).trim()
    if (slugPart && !isNumericId(slugPart)) return slugPart
    if (isNumericId(idPart)) return idPart
    return slugPart || idPart
  }

  return raw
}

/** 确保 SEO 配置已加载（链接生成 / 解析前必须调用） */
export async function ensureSeoLinksReady(): Promise<SeoSettings> {
  return fetchSeoSettings()
}
