import type { TicketProblemCategory } from '@/api/support'

const STORAGE_KEY = 'support_problem_categories_v1'

export const BUILTIN_TICKET_PROBLEM_CATEGORIES: TicketProblemCategory[] = [
  { value: 'GENERAL', label: '通用回复', builtin: true, sort: 1 },
  { value: 'ACCOUNT', label: '账号注册', builtin: true, sort: 2 },
  { value: 'PRODUCT', label: '选品咨询', builtin: true, sort: 3 },
  { value: 'ORDER', label: '订单问题', builtin: true, sort: 4 },
  { value: 'SHIPPING', label: '物流配送', builtin: true, sort: 5 },
  { value: 'PAYMENT', label: '费用支付', builtin: true, sort: 6 },
  { value: 'AFTER_SALE', label: '售后处理', builtin: true, sort: 7 },
  { value: 'BUSINESS', label: '业务咨询', builtin: true, sort: 8 },
  { value: 'NEED_INFO', label: '补充资料', builtin: true, sort: 9 },
  { value: 'RESOLVED', label: '完结通知', builtin: true, sort: 10 },
]

let categoryCache: TicketProblemCategory[] = [...BUILTIN_TICKET_PROBLEM_CATEGORIES]

export function getProblemCategories() {
  return categoryCache
}

export function setProblemCategoryCache(list: TicketProblemCategory[]) {
  categoryCache = list.length ? list : [...BUILTIN_TICKET_PROBLEM_CATEGORIES]
}

export function createCategoryValue(label: string) {
  const compact = label.replace(/\s+/g, '')
  return `CAT_${Date.now()}_${compact.slice(0, 12)}`
}

function readText(item: Record<string, unknown>, keys: string[]) {
  for (const key of keys) {
    const value = item[key]
    if (value !== undefined && value !== null && String(value).trim()) {
      return String(value).trim()
    }
  }
  return ''
}

export function coerceProblemCategory(item: unknown): TicketProblemCategory | null {
  if (!item || typeof item !== 'object') return null
  const raw = item as Record<string, unknown>
  const label = readText(raw, ['label', 'name', 'categoryName', 'title'])
  const value = readText(raw, ['value', 'code', 'categoryCode', 'category', 'id'])
  if (!label && !value) return null
  return normalizeCategory({
    value: value || createCategoryValue(label),
    label: label || value,
    builtin: Boolean(raw.builtin),
    sort: typeof raw.sort === 'number' ? raw.sort : undefined,
  })
}

function normalizeCategory(item: TicketProblemCategory): TicketProblemCategory {
  const value = String(item.value || '').trim() || createCategoryValue(item.label)
  const builtin = Boolean(item.builtin) || BUILTIN_TICKET_PROBLEM_CATEGORIES.some((cat) => cat.value === value)
  return {
    value,
    label: String(item.label || '').trim() || value,
    builtin,
    sort: item.sort ?? (builtin ? BUILTIN_TICKET_PROBLEM_CATEGORIES.find((cat) => cat.value === value)?.sort : 100),
  }
}

function readLocalCategories(): TicketProblemCategory[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as TicketProblemCategory[]
    return Array.isArray(parsed) ? parsed.filter((item) => item?.label).map(normalizeCategory) : []
  } catch {
    return []
  }
}

export function writeLocalProblemCategory(category: TicketProblemCategory) {
  const next = normalizeCategory(category)
  const list = readLocalCategories()
  const index = list.findIndex((item) => item.value === next.value)
  if (index >= 0) list[index] = next
  else list.push(next)
  localStorage.setItem(STORAGE_KEY, JSON.stringify(list))
  return next
}

export function removeLocalProblemCategory(value: string) {
  const list = readLocalCategories().filter((item) => item.value !== value)
  localStorage.setItem(STORAGE_KEY, JSON.stringify(list))
}

export function mergeProblemCategories(remote: TicketProblemCategory[] = []): TicketProblemCategory[] {
  const result: TicketProblemCategory[] = []
  const seen = new Set<string>()

  const push = (item: TicketProblemCategory | null) => {
    if (!item) return
    const next = normalizeCategory(item)
    if (!next.value || seen.has(next.value)) return
    seen.add(next.value)
    result.push(next)
  }

  BUILTIN_TICKET_PROBLEM_CATEGORIES.forEach(push)
  remote.forEach((item) => push(coerceProblemCategory(item)))
  readLocalCategories().forEach(push)
  result.sort((a, b) => (a.sort ?? 100) - (b.sort ?? 100) || a.label.localeCompare(b.label, 'zh-CN'))
  setProblemCategoryCache(result)
  return result
}

export function findProblemCategory(value?: string) {
  const raw = String(value || '').trim()
  if (!raw) return undefined
  const list = getProblemCategories()
  return (
    list.find((item) => item.value === raw || item.value === raw.toUpperCase()) ||
    list.find((item) => item.label === raw)
  )
}

mergeProblemCategories()

