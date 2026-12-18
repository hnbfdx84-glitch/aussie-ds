import type { TicketEmailContext, TicketEmailScene, TicketEmailTemplate } from '@/api/support'
import {
  BUILTIN_TICKET_PROBLEM_CATEGORIES,
  findProblemCategory,
  getProblemCategories,
} from '@/admin-console/utils/ticket-problem-category'

const STORAGE_KEY = 'support_email_templates_v2'

export const TICKET_EMAIL_VARIABLES = [
  'name',
  'email',
  'company',
  'ticketNo',
  'question',
  'description',
  'title',
  'orderNo',
  'typeName',
] as const

export const TICKET_TEMPLATE_CATEGORIES = BUILTIN_TICKET_PROBLEM_CATEGORIES

export type TicketTemplateCategory = string

export function resolveTemplateCategory(value?: string): string {
  const raw = String(value || '').trim()
  if (!raw) return 'GENERAL'
  const matched = findProblemCategory(raw)
  if (matched) return matched.value
  return raw
}

export function templateCategoryLabel(value?: string) {
  const resolved = resolveTemplateCategory(value)
  return findProblemCategory(resolved)?.label || findProblemCategory(value)?.label || resolved || '通用回复'
}

export function templateKey(item: TicketEmailTemplate) {
  const id = String(item.id ?? '').trim()
  if (id && id !== 'undefined' && id !== 'null') return id
  return `local-${resolveTemplateCategory(item.category)}-${item.name}-${item.subject}`
}

export function interpolateTicketEmail(text: string, ctx: TicketEmailContext): string {
  const map: Record<string, string> = {
    name: ctx.name || '',
    email: ctx.email || '',
    company: ctx.company || '',
    ticketNo: ctx.ticketNo || '',
    question: ctx.description || '',
    description: ctx.description || '',
    title: ctx.title || '',
    orderNo: ctx.orderNo || '',
    typeName: ctx.typeName || '',
  }
  return text.replace(/\{\{\s*(\w+)\s*\}\}/g, (matched, key: string) =>
    Object.prototype.hasOwnProperty.call(map, key) ? map[key] : matched,
  )
}

function signOff() {
  return `Best regards,
AusDropship Customer Support`
}

function builtinTemplates(): TicketEmailTemplate[] {
  return [
    {
      id: 'builtin-ack',
      name: '确认收到问题',
      category: 'GENERAL',
      builtin: true,
      scene: 'ALL',
      subject: 'Re: Ticket {{ticketNo}} — we have received your request',
      content: `Dear {{name}},

Thank you for contacting AusDropship support.

We have received your ticket ({{ticketNo}}) with the following request:

{{question}}

Our team is reviewing it and will get back to you as soon as possible.

${signOff()}`,
    },
    {
      id: 'builtin-progress',
      name: '处理中通知',
      category: 'GENERAL',
      builtin: true,
      scene: 'ALL',
      subject: 'Update on ticket {{ticketNo}}',
      content: `Dear {{name}},

This is an update regarding your ticket {{ticketNo}}.

Your request:
{{question}}

We are currently working on it and will share the next update once there is further progress.

${signOff()}`,
    },
    {
      id: 'builtin-account',
      name: '账号注册说明',
      category: 'ACCOUNT',
      builtin: true,
      scene: 'ALL',
      subject: 'Account / registration update for ticket {{ticketNo}}',
      content: `Dear {{name}},

Thank you for contacting us about your account or registration (ticket {{ticketNo}}).

Your request:
{{question}}

Please find our reply below. If you still cannot sign in or complete registration, reply to this email with screenshots so we can assist further.

${signOff()}`,
    },
    {
      id: 'builtin-product',
      name: '选品咨询答复',
      category: 'PRODUCT',
      builtin: true,
      scene: 'ALL',
      subject: 'Product enquiry reply for ticket {{ticketNo}}',
      content: `Dear {{name}},

Thank you for your product enquiry (ticket {{ticketNo}}).

Your question:
{{question}}

Please see our reply below regarding assortment, pricing or listing. Let us know if you need more SKU details.

${signOff()}`,
    },
    {
      id: 'builtin-order',
      name: '订单问题说明',
      category: 'ORDER',
      builtin: true,
      scene: 'ALL',
      subject: 'Order update for ticket {{ticketNo}}',
      content: `Dear {{name}},

Thank you for contacting us about your order (ticket {{ticketNo}}).

Your request:
{{question}}

We are checking the order status and will keep you updated by email.

${signOff()}`,
    },
    {
      id: 'builtin-shipping',
      name: '物流配送说明',
      category: 'SHIPPING',
      builtin: true,
      scene: 'ALL',
      subject: 'Shipping update for ticket {{ticketNo}}',
      content: `Dear {{name}},

Thank you for your shipping enquiry (ticket {{ticketNo}}).

Your request:
{{question}}

We are reviewing the tracking and delivery details, and will share the latest logistics update shortly.

${signOff()}`,
    },
    {
      id: 'builtin-payment',
      name: '费用支付说明',
      category: 'PAYMENT',
      builtin: true,
      scene: 'ALL',
      subject: 'Billing update for ticket {{ticketNo}}',
      content: `Dear {{name}},

Thank you for contacting us about fees or payment (ticket {{ticketNo}}).

Your request:
{{question}}

Please see our explanation below. If a payment adjustment is needed, we will confirm the next step in this email thread.

${signOff()}`,
    },
    {
      id: 'builtin-after-sale',
      name: '售后处理说明',
      category: 'AFTER_SALE',
      builtin: true,
      scene: 'ALL',
      subject: 'After-sale update for ticket {{ticketNo}}',
      content: `Dear {{name}},

Thank you for submitting the after-sale ticket {{ticketNo}}.
Related order: {{orderNo}}

Issue description:
{{question}}

We are reviewing the related order and will update you with the handling result by email.

${signOff()}`,
    },
    {
      id: 'builtin-business',
      name: '业务咨询答复',
      category: 'BUSINESS',
      builtin: true,
      scene: 'ALL',
      subject: 'Re: Business enquiry {{ticketNo}}',
      content: `Dear {{name}},

Thank you for your business enquiry (ticket {{ticketNo}}).

Your question:
{{question}}

Please find our reply below, and feel free to email us if you need further clarification.

${signOff()}`,
    },
    {
      id: 'builtin-need-info',
      name: '需要补充信息',
      category: 'NEED_INFO',
      builtin: true,
      scene: 'ALL',
      subject: 'Need more information for ticket {{ticketNo}}',
      content: `Dear {{name}},

Thank you for submitting ticket {{ticketNo}}. To continue processing your request, we need a little more information.

Your original message:
{{question}}

Please reply to this email with the additional details so we can assist you faster.

${signOff()}`,
    },
    {
      id: 'builtin-resolved',
      name: '问题已处理',
      category: 'RESOLVED',
      builtin: true,
      scene: 'ALL',
      subject: 'Ticket {{ticketNo}} has been resolved',
      content: `Dear {{name}},

Your ticket {{ticketNo}} has been processed.

Original request:
{{question}}

If everything looks good, no further action is needed. If you still need help, just reply to this email and we will follow up.

${signOff()}`,
    },
  ]
}

function matchesScene(template: TicketEmailTemplate, scene: TicketEmailScene) {
  const value = String(template.scene || 'ALL').toUpperCase()
  return value === 'ALL' || value === scene || value === ''
}

function readTemplateText(item: Record<string, unknown>, keys: string[]) {
  for (const key of keys) {
    const value = item[key]
    if (value !== undefined && value !== null && String(value).trim()) {
      return String(value).trim()
    }
  }
  return ''
}

export function coerceTicketEmailTemplate(item: unknown): TicketEmailTemplate | null {
  if (!item || typeof item !== 'object') return null
  const raw = item as Record<string, unknown>
  const name = readTemplateText(raw, ['name', 'title', 'templateName'])
  const content = readTemplateText(raw, ['content', 'body', 'templateContent'])
  if (!name || !content) return null
  return {
    id: (raw.id as string | number) ?? '',
    name,
    subject: readTemplateText(raw, ['subject', 'emailSubject']) || name,
    content,
    category: readTemplateText(raw, ['category', 'categoryCode', 'problemCategory', 'categoryName']) || 'GENERAL',
    scene: (raw.scene as TicketEmailTemplate['scene']) || 'ALL',
    builtin: Boolean(raw.builtin),
  }
}

export function normalizeTicketEmailTemplate(item: TicketEmailTemplate): TicketEmailTemplate {
  const id = templateKey(item)
  return {
    ...item,
    id,
    category: resolveTemplateCategory(item.category),
    builtin: Boolean(item.builtin) || id.startsWith('builtin-'),
  }
}

function readLocalTemplates(scene: TicketEmailScene): TicketEmailTemplate[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem('support_email_templates_v1')
    if (!raw) return []
    const parsed = JSON.parse(raw) as Record<string, TicketEmailTemplate[]>
    const list = [...(parsed[scene] || []), ...(parsed.ALL || [])]
    return list.filter((item) => item?.name && item?.content).map(normalizeTicketEmailTemplate)
  } catch {
    return []
  }
}

export function writeLocalTemplate(scene: TicketEmailScene, template: TicketEmailTemplate) {
  const raw = localStorage.getItem(STORAGE_KEY)
  let parsed: Record<string, TicketEmailTemplate[]> = {}
  try {
    parsed = raw ? (JSON.parse(raw) as Record<string, TicketEmailTemplate[]>) : {}
  } catch {
    parsed = {}
  }
  const next = normalizeTicketEmailTemplate(template)
  const list = parsed[scene] || []
  const index = list.findIndex((item) => String(item.id) === String(next.id))
  if (index >= 0) list[index] = next
  else list.unshift(next)
  parsed[scene] = list
  localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed))
}

export function removeLocalTemplate(scene: TicketEmailScene, id: string | number) {
  const raw = localStorage.getItem(STORAGE_KEY)
  if (!raw) return
  try {
    const parsed = JSON.parse(raw) as Record<string, TicketEmailTemplate[]>
    parsed[scene] = (parsed[scene] || []).filter((item) => String(item.id) !== String(id))
    localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed))
  } catch {
    // ignore broken cache
  }
}

export function mergeTicketEmailTemplates(
  scene: TicketEmailScene,
  remote: TicketEmailTemplate[] = [],
): TicketEmailTemplate[] {
  const result: TicketEmailTemplate[] = []
  const seen = new Set<string>()

  const push = (item: TicketEmailTemplate | null) => {
    if (!item) return
    if (!matchesScene(item, scene)) return
    const next = normalizeTicketEmailTemplate(item)
    const key = templateKey(next)
    if (!key || seen.has(key)) return
    seen.add(key)
    result.push(next)
  }

  builtinTemplates().forEach(push)
  remote.forEach((item) => push(coerceTicketEmailTemplate(item) || item))
  readLocalTemplates(scene).forEach(push)
  return sortTemplatesForSelect(result)
}

export function sortTemplatesForSelect(list: TicketEmailTemplate[]) {
  return [...list].sort((a, b) => {
    if (!!a.builtin !== !!b.builtin) return a.builtin ? 1 : -1
    const categoryCompare = resolveTemplateCategory(a.category).localeCompare(
      resolveTemplateCategory(b.category),
    )
    if (categoryCompare !== 0) return categoryCompare
    return String(a.name || '').localeCompare(String(b.name || ''), 'zh-CN')
  })
}

export function filterTemplatesByCategory(list: TicketEmailTemplate[], category?: string) {
  if (!category) return list
  const resolved = resolveTemplateCategory(category)
  return list.filter((item) => resolveTemplateCategory(item.category) === resolved)
}

export function groupTemplatesByCategory(list: TicketEmailTemplate[]) {
  return getProblemCategories().map((category) => ({
    ...category,
    templates: list.filter((item) => resolveTemplateCategory(item.category) === category.value),
  })).filter((group) => group.templates.length > 0)
}

export function inferTemplateCategory(ticket: TicketEmailContext | null): TicketTemplateCategory | '' {
  const raw = `${ticket?.type || ''} ${ticket?.typeName || ''} ${ticket?.title || ''}`
  if (!raw.trim()) return ''
  const upper = raw.toUpperCase()
  if (upper.includes('AFTER') || raw.includes('售后')) return 'AFTER_SALE'
  if (upper.includes('BUSINESS') || raw.includes('咨询')) return 'BUSINESS'
  if (upper.includes('SHIP') || raw.includes('物流') || raw.includes('配送')) return 'SHIPPING'
  if (upper.includes('ORDER') || raw.includes('订单')) return 'ORDER'
  if (upper.includes('PAY') || raw.includes('费用') || raw.includes('支付')) return 'PAYMENT'
  if (upper.includes('ACCOUNT') || raw.includes('注册') || raw.includes('账号')) return 'ACCOUNT'
  if (upper.includes('PRODUCT') || raw.includes('选品') || raw.includes('商品')) return 'PRODUCT'
  const matched = getProblemCategories().find(
    (item) => raw.includes(item.label) || upper.includes(item.value.toUpperCase()),
  )
  return matched?.value || ''
}

export function isValidEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
}

export function buildMailtoUrl(to: string, subject: string, body: string) {
  const MAILTO_BODY_MAX_LENGTH = 1800
  let nextBody = body
  if (nextBody.length > MAILTO_BODY_MAX_LENGTH) {
    nextBody = `${nextBody.slice(0, MAILTO_BODY_MAX_LENGTH)}...(详见后台)`
  }
  return `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(nextBody)}`
}
