import request from '@/utils/request'

export interface AdminDashboardTodos {
  pendingPaymentCount: number
  pendingShipmentCount: number
  pendingAfterSaleCount: number
  pendingCancellationCount: number
  pendingDistributorAuditCount: number
}

function num(v: unknown, fallback = 0): number {
  const n = Number(v)
  return Number.isFinite(n) ? n : fallback
}

export function fetchAdminDashboardTodos() {
  return request
    .get<unknown, any>('/adminapi/admin/dashboard/todos')
    .then((res: any) => {
      const raw = res?.data ?? res ?? {}
      return {
        pendingPaymentCount: num(raw.pendingPaymentCount),
        pendingShipmentCount: num(raw.pendingShipmentCount),
        pendingAfterSaleCount: num(raw.pendingAfterSaleCount),
        pendingCancellationCount: num(raw.pendingCancellationCount),
        pendingDistributorAuditCount: num(raw.pendingDistributorAuditCount),
      } satisfies AdminDashboardTodos
    })
}
