import type { Order, OrderStatus } from '@/types/order'

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  PENDING: '待支付',
  UNSHIPPED: '待发货',
  SHIPPED: '已发货',
  CANCELLED: '已取消',
}

export const ORDER_STATUS_TYPE: Record<
  OrderStatus,
  'info' | 'warning' | 'primary' | 'success' | 'danger'
> = {
  PENDING: 'warning',
  UNSHIPPED: 'info',
  SHIPPED: 'primary',
  CANCELLED: 'danger',
}

export const MOCK_ORDERS: Order[] = [
  {
    id: '1',
    orderNo: 'ORD-20260501001',
    status: 'SHIPPED',
    payStatus: 'SUCCESS',
    refundStatus: 'NONE',
    currency: 'AUD',
    totalAmount: 91.98,
    shippingAddress: {
      name: 'Demo User',
      email: 'demo1@example.com',
      phone: '0400000001',
      country: 'Australia',
      province: 'New South Wales',
      provinceCode: 'NSW',
      city: 'Sydney',
      cityCode: 'C000001',
      street1: '123 George St',
      company: 'Aussie Trade Pty Ltd',
      zipcode: '2000',
    },
    trackingNo: 'AU1234567890',
    buyerMessage: '请工作日白天配送。',
    createdAt: '2026-05-01T10:30:00Z',
    items: [
      {
        productId: '1',
        name: '高级无线降噪耳机',
        sku: 'WH-2024-001',
        imageUrl: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=200',
        quantity: 2,
        unitPrice: 45.99,
        subtotal: 91.98,
      },
    ],
  },
  {
    id: '2',
    orderNo: 'ORD-20260428002',
    status: 'SHIPPED',
    payStatus: 'SUCCESS',
    refundStatus: 'NONE',
    currency: 'AUD',
    totalAmount: 110,
    shippingAddress: {
      name: 'Demo User',
      email: 'demo2@example.com',
      phone: '0400000002',
      country: 'Australia',
      province: 'Victoria',
      provinceCode: 'VIC',
      city: 'Melbourne',
      cityCode: 'C000002',
      street1: '45 Collins St',
      company: 'Southern Retail Group',
      zipcode: '3000',
    },
    createdAt: '2026-04-28T14:20:00Z',
    buyerMessage: '到货请电话联系。',
    items: [
      {
        productId: '3',
        name: '便携式蓝牙音箱',
        sku: 'SP-2024-089',
        imageUrl: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=200',
        quantity: 5,
        unitPrice: 22,
        subtotal: 110,
      },
    ],
  },
  {
    id: '3',
    orderNo: 'ORD-20260425003',
    status: 'UNSHIPPED',
    payStatus: 'SUCCESS',
    refundStatus: 'NONE',
    currency: 'AUD',
    totalAmount: 28.5,
    shippingAddress: {
      name: 'Demo User',
      email: 'demo3@example.com',
      phone: '0400000003',
      country: 'Australia',
      province: 'Queensland',
      provinceCode: 'QLD',
      city: 'Brisbane',
      cityCode: 'C000003',
      street1: '78 Queen St',
      company: 'Queensland Home Supplies',
      zipcode: '4000',
    },
    createdAt: '2026-04-25T09:15:00Z',
    buyerMessage: '可放前台。',
    items: [
      {
        productId: '2',
        name: '智能健身追踪器',
        sku: 'FT-2024-045',
        imageUrl: 'https://images.unsplash.com/photo-1572635196237-14b3f281503f?w=200',
        quantity: 1,
        unitPrice: 28.5,
        subtotal: 28.5,
      },
    ],
  },
  {
    id: '4',
    orderNo: 'ORD-20260420004',
    status: 'PENDING',
    payStatus: 'UNPAID',
    refundStatus: 'NONE',
    currency: 'AUD',
    totalAmount: 55,
    shippingAddress: {
      name: 'Demo User',
      email: 'demo4@example.com',
      phone: '0400000004',
      country: 'Australia',
      province: 'South Australia',
      provinceCode: 'SA',
      city: 'Adelaide',
      cityCode: 'C000004',
      street1: '12 King William St',
      company: 'Adelaide Commerce Co.',
      zipcode: '5000',
    },
    createdAt: '2026-04-20T16:45:00Z',
    buyerMessage: '尽量避免周末派送。',
    items: [
      {
        productId: '4',
        name: '设计师运动鞋',
        sku: 'SN-2024-112',
        imageUrl: 'https://images.unsplash.com/photo-1491553895911-0055eca6402d?w=200',
        quantity: 1,
        unitPrice: 55,
        subtotal: 55,
      },
    ],
  },
]

export function filterMockOrders(params: {
  page?: number
  pageSize?: number
  status?: OrderStatus | string
}): { list: Order[]; total: number } {
  let list = [...MOCK_ORDERS]
  if (params.status) {
    list = list.filter((o) => o.status === params.status)
  }
  list.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  )
  const total = list.length
  const page = params.page ?? 1
  const pageSize = params.pageSize ?? 10
  const start = (page - 1) * pageSize
  return { list: list.slice(start, start + pageSize), total }
}

export function getMockOrderById(id: string): Order | undefined {
  return MOCK_ORDERS.find((o) => o.id === id || o.orderNo === id)
}
