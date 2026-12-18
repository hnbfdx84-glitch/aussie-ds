import { describe, expect, it } from 'vitest'
import {
  interpolateTicketEmail,
  isValidEmail,
  mergeTicketEmailTemplates,
  filterTemplatesByCategory,
  inferTemplateCategory,
  templateCategoryLabel,
} from '@/admin-console/utils/ticket-email'
import type { TicketEmailContext } from '@/api/support'

const ticket: TicketEmailContext = {
  id: 1,
  ticketNo: 'ST-1001',
  name: 'Alice',
  email: 'alice@example.com',
  company: 'Acme',
  description: 'Need shipping update',
  orderNo: 'OD-9',
  title: 'Delay',
  typeName: '售后工单',
}

describe('ticket email templates', () => {
  it('replaces ticket variables in subject and body', () => {
    const text = interpolateTicketEmail(
      'Hi {{name}}, ticket {{ticketNo}}: {{question}} / {{orderNo}}',
      ticket,
    )
    expect(text).toBe('Hi Alice, ticket ST-1001: Need shipping update / OD-9')
  })

  it('keeps unknown template variables intact', () => {
    expect(interpolateTicketEmail('Keep {{unknown}} for {{name}}', ticket)).toBe(
      'Keep {{unknown}} for Alice',
    )
  })

  it('validates recipient email', () => {
    expect(isValidEmail('alice@example.com')).toBe(true)
    expect(isValidEmail('not-an-email')).toBe(false)
  })

  it('merges builtin templates for distributor scene', () => {
    const list = mergeTicketEmailTemplates('DISTRIBUTOR', [
      {
        id: 'remote-1',
        name: '自定义物流说明',
        subject: 'Shipping',
        content: 'Hello',
        scene: 'DISTRIBUTOR',
      },
    ])
    expect(list.some((item) => item.id === 'builtin-ack')).toBe(true)
    expect(list.some((item) => item.id === 'builtin-after-sale')).toBe(true)
    expect(list.some((item) => item.id === 'remote-1')).toBe(true)
    expect(list.find((item) => item.id === 'builtin-after-sale')?.category).toBe('AFTER_SALE')
  })

  it('filters templates by problem category', () => {
    const list = mergeTicketEmailTemplates('CUSTOMER_SUPPORT')
    const shipping = filterTemplatesByCategory(list, 'SHIPPING')
    expect(shipping.length).toBeGreaterThan(0)
    expect(shipping.every((item) => item.category === 'SHIPPING')).toBe(true)
    expect(templateCategoryLabel('SHIPPING')).toBe('物流配送')
  })

  it('infers category from distributor ticket type', () => {
    expect(inferTemplateCategory(ticket)).toBe('AFTER_SALE')
    expect(
      inferTemplateCategory({
        ...ticket,
        type: 'BUSINESS',
        typeName: '业务咨询',
      }),
    ).toBe('BUSINESS')
  })

  it('keeps custom templates selectable after merge', () => {
    const list = mergeTicketEmailTemplates('CUSTOMER_SUPPORT', [
      {
        id: 88,
        name: '物流延误说明',
        subject: 'Shipping delay',
        content: 'Hello',
        category: '物流配送',
        scene: 'CUSTOMER_SUPPORT',
      },
    ])
    const shipping = filterTemplatesByCategory(list, 'SHIPPING')
    expect(shipping.some((item) => String(item.id) === '88')).toBe(true)
    expect(shipping.find((item) => String(item.id) === '88')?.builtin).toBe(false)
  })

  it('maps remote template aliases into the reply dropdown', () => {
    const list = mergeTicketEmailTemplates('CUSTOMER_SUPPORT', [
      {
        id: 101,
        title: '退货进度说明',
        body: '您好，退货正在处理',
        categoryName: '售后处理',
        scene: 'CUSTOMER_SUPPORT',
      } as never,
    ])
    expect(list.some((item) => String(item.id) === '101' && item.name === '退货进度说明')).toBe(true)
  })
})
