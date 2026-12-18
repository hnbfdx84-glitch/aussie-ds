import type { RealtimeStats, TodoStats } from '@/admin-console/types/entities'

export const dashboardTodoMock: TodoStats = {
  pendingPayment: 12,
  pendingShipment: 45,
  pendingAfterSale: 8,
}

export const dashboardRealtimeMock: RealtimeStats = {
  paidAmount: 24580,
  visitors: 3420,
  paidBuyers: 156,
  views: 12840,
  paidOrders: 182,
}

export const visitorTrendMock = [1200, 1900, 1500, 2800, 2200, 3100, 2400]
export const orderTrendMock = [85, 120, 95, 156, 110, 190, 145]
