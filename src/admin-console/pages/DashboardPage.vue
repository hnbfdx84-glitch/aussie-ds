<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import FinanceTrendBoard from '@/components/dashboard/FinanceTrendBoard.vue'
import RangeFilterBar from '@/components/dashboard/RangeFilterBar.vue'
import {
  fetchAdminFinanceDistributors,
  fetchAdminFinanceSummary,
  type AdminFinanceDistributorStat,
  type AdminFinanceRange,
  type AdminFinanceSummary,
} from '@/admin-console/api/finance'
import { fetchAdminDashboardTodos, type AdminDashboardTodos } from '@/admin-console/api/dashboard'
import { formatOrderPrice } from '@/utils/orderPrice'
import { useUserStore } from '@/stores/user'

const router = useRouter()
const userStore = useUserStore()

const todoLoading = ref(false)
const summaryLoading = ref(false)
const rankingLoading = ref(false)
const chartLightboxVisible = ref(false)

const todos = ref<AdminDashboardTodos | null>(null)
const summary = ref<AdminFinanceSummary | null>(null)
const distributors = ref<AdminFinanceDistributorStat[]>([])

const overviewRange = ref<AdminFinanceRange>('7d')
const overviewCustomRange = ref<string[]>([])

const periodText = computed(() => {
  if (!summary.value?.startTime || !summary.value?.endTime) return ''
  return `${summary.value.startTime} ~ ${summary.value.endTime}`
})

const avgOrderAmount = computed(() => {
  const paidAmount = summary.value?.paidAmount ?? 0
  const paidCount = summary.value?.paidCount ?? 0
  if (paidCount <= 0) return 0
  return paidAmount / paidCount
})

const refundRateText = computed(() => {
  const paidCount = summary.value?.paidCount ?? 0
  const refundCount = summary.value?.refundCount ?? 0
  if (paidCount <= 0) return '0.0%'
  return `${((refundCount / paidCount) * 100).toFixed(1)}%`
})

const topDistributors = computed(() => distributors.value.slice(0, 5))
const maxPaid = computed(() => Math.max(1, ...topDistributors.value.map((d) => d.paidAmount || 0)))

const chartLightboxWidth = computed(() => {
  const n = Math.max(1, summary.value?.trend?.length ?? 1)
  const ideal = 560 + n * 28
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1200
  return `${Math.min(Math.max(ideal, 720), Math.floor(vw * 0.92))}px`
})

type AdminMenuLike = {
  path?: string
  component?: string
  componentKey?: string
  children?: AdminMenuLike[]
}

function findMenuPath(
  menus: AdminMenuLike[],
  matcher: (menu: AdminMenuLike, path: string) => boolean,
  fallback: string,
): string {
  for (const menu of menus) {
    const menuPath = typeof menu.path === 'string' ? menu.path.trim() : ''
    if (matcher(menu, menuPath)) return menuPath || fallback
    if (menu.children?.length) {
      const childPath: string = findMenuPath(menu.children, matcher, '')
      if (childPath) return childPath
    }
  }
  return fallback
}

function goOrWarn(path: string, query?: Record<string, string>) {
  if (!userStore.canAccessAdminPath(path)) {
    ElMessage.warning('暂无该页面权限')
    return
  }
  void router.push({ path, query })
}

function goOrders(status: 'PENDING' | 'UNSHIPPED') {
  const path = findMenuPath(
    userStore.adminMenus as unknown as AdminMenuLike[],
    (menu, menuPath) =>
      menu.componentKey === 'AdminOrdersList' ||
      menu.component === 'AdminOrdersList' ||
      menuPath === '/admin/orders/list',
    '/admin/orders/list',
  )
  goOrWarn(path, { status })
}

function goAfterSale() {
  const path = findMenuPath(
    userStore.adminMenus as unknown as AdminMenuLike[],
    (menu, menuPath) =>
      menu.componentKey === 'AdminOrdersAfterSale' ||
      menu.component === 'AdminOrdersAfterSale' ||
      menuPath.includes('/admin/orders/after-sale'),
    '/admin/orders/after-sale',
  )
  goOrWarn(path)
}

function goCancellation() {
  const path = findMenuPath(
    userStore.adminMenus as unknown as AdminMenuLike[],
    (menu, menuPath) =>
      menu.componentKey === 'AdminOrdersCancellation' ||
      menu.component === 'AdminOrdersCancellation' ||
      (menuPath.includes('/admin/orders') && menuPath.toLowerCase().includes('cancellation')),
    '/admin/orders/cancellation',
  )
  goOrWarn(path, { tab: '1' })
}

function goDistributorAudit() {
  const path = findMenuPath(
    userStore.adminMenus as unknown as AdminMenuLike[],
    (menu, menuPath) =>
      menu.componentKey === 'AdminMembersDistributorAudit' ||
      menu.component === 'AdminMembersDistributorAudit' ||
      menuPath.includes('/admin/members/distributor-audit'),
    '/admin/members/distributor-audit',
  )
  goOrWarn(path)
}

function goFinanceOverview() {
  const path = findMenuPath(
    userStore.adminMenus as unknown as AdminMenuLike[],
    (menu, menuPath) =>
      menu.componentKey === 'AdminFinanceOverview' ||
      menu.component === 'AdminFinanceOverview' ||
      menuPath.includes('/admin/finance/overview'),
    '/admin/finance/overview',
  )
  goOrWarn(path)
}

function hasCompleteCustomRange(value: string[] | null | undefined) {
  return Boolean(value?.[0] && value?.[1])
}

function buildQuery() {
  if (overviewRange.value !== 'custom') {
    return { range: overviewRange.value }
  }
  if (!hasCompleteCustomRange(overviewCustomRange.value)) return null
  return {
    range: 'custom' as const,
    startDate: overviewCustomRange.value[0],
    endDate: overviewCustomRange.value[1],
  }
}

async function loadTodos() {
  todoLoading.value = true
  try {
    todos.value = await fetchAdminDashboardTodos()
  } catch (e: any) {
    todos.value = null
    ElMessage.error(e?.message || '加载待办失败')
  } finally {
    todoLoading.value = false
  }
}

async function loadSummary() {
  const params = buildQuery()
  if (!params) return
  summaryLoading.value = true
  try {
    summary.value = await fetchAdminFinanceSummary(params)
  } catch (e: any) {
    summary.value = null
    ElMessage.error(e?.message || '加载经营数据失败')
  } finally {
    summaryLoading.value = false
  }
}

async function loadRanking() {
  const params = buildQuery()
  if (!params) return
  rankingLoading.value = true
  try {
    distributors.value = await fetchAdminFinanceDistributors(params)
  } catch (e: any) {
    distributors.value = []
    ElMessage.error(e?.message || '加载分销商排行失败')
  } finally {
    rankingLoading.value = false
  }
}

function loadFinance() {
  void loadSummary()
  void loadRanking()
}

watch(overviewRange, (range) => {
  if (range === 'custom') {
    overviewCustomRange.value = []
    return
  }
  loadFinance()
})

watch(overviewCustomRange, (range) => {
  if (overviewRange.value !== 'custom') return
  if (!hasCompleteCustomRange(range)) return
  loadFinance()
})

onMounted(() => {
  void loadTodos()
  loadFinance()
})
</script>

<template>
  <div class="admin-dashboard">
    <section v-loading="todoLoading" class="admin-dashboard__todo">
      <el-card shadow="never" class="todo-card" role="button" tabindex="0" @click="goOrders('PENDING')" @keydown.enter.prevent="goOrders('PENDING')">
        <p>待付款订单</p>
        <h3>{{ todos?.pendingPaymentCount ?? 0 }}</h3>
      </el-card>
      <el-card shadow="never" class="todo-card" role="button" tabindex="0" @click="goOrders('UNSHIPPED')" @keydown.enter.prevent="goOrders('UNSHIPPED')">
        <p>待发货订单</p>
        <h3>{{ todos?.pendingShipmentCount ?? 0 }}</h3>
      </el-card>
      <el-card shadow="never" class="todo-card" role="button" tabindex="0" @click="goAfterSale" @keydown.enter.prevent="goAfterSale">
        <p>待处理售后</p>
        <h3>{{ todos?.pendingAfterSaleCount ?? 0 }}</h3>
      </el-card>
      <el-card shadow="never" class="todo-card" role="button" tabindex="0" @click="goCancellation" @keydown.enter.prevent="goCancellation">
        <p>待审核订单取消</p>
        <h3>{{ todos?.pendingCancellationCount ?? 0 }}</h3>
      </el-card>
      <el-card shadow="never" class="todo-card" role="button" tabindex="0" @click="goDistributorAudit" @keydown.enter.prevent="goDistributorAudit">
        <p>待审核分销商入驻</p>
        <h3>{{ todos?.pendingDistributorAuditCount ?? 0 }}</h3>
      </el-card>
    </section>

    <div class="admin-dashboard__toolbar">
      <div class="admin-dashboard__toolbar-copy">
        <h4>经营概况</h4>
        <p v-if="periodText">{{ periodText }}</p>
      </div>
      <RangeFilterBar
        v-model:range="overviewRange"
        v-model:custom-range="overviewCustomRange"
        locale="zh-CN"
      />
    </div>

    <section v-loading="summaryLoading" class="admin-dashboard__realtime">
      <el-card shadow="never">
        <p>支付金额</p>
        <h3>{{ formatOrderPrice(summary?.paidAmount ?? 0, 'AUD') }}</h3>
      </el-card>
      <el-card shadow="never">
        <p>支付订单数</p>
        <h3>{{ summary?.paidCount ?? 0 }}</h3>
      </el-card>
      <el-card shadow="never">
        <p>退款金额</p>
        <h3>{{ formatOrderPrice(summary?.refundAmount ?? 0, 'AUD') }}</h3>
        <small>{{ summary?.refundCount ?? 0 }} 笔</small>
      </el-card>
      <el-card shadow="never">
        <p>净收入金额</p>
        <h3>{{ formatOrderPrice(summary?.netAmount ?? 0, 'AUD') }}</h3>
        <small>支付金额 - 退款金额</small>
      </el-card>
      <el-card shadow="never">
        <p>客单价</p>
        <h3>{{ formatOrderPrice(avgOrderAmount, 'AUD') }}</h3>
      </el-card>
      <el-card shadow="never">
        <p>退款率</p>
        <h3>{{ refundRateText }}</h3>
        <small>按笔数</small>
      </el-card>
    </section>

    <section class="admin-dashboard__charts">
      <el-card v-loading="rankingLoading" shadow="never" class="distributor-card">
        <div class="chart-head">
          <h4>分销商支付排行</h4>
          <el-button link type="primary" @click="goFinanceOverview">查看全部</el-button>
        </div>
        <div v-if="!topDistributors.length" class="empty-tip">暂无分销商数据</div>
        <div v-else class="distributor-list">
          <div v-for="(item, index) in topDistributors" :key="item.userId" class="distributor-row">
            <div class="distributor-row__meta">
              <em :class="{ 'is-top': index < 3 }">{{ index + 1 }}</em>
              <div>
                <strong>{{ item.buyerId ? `${item.buyerId}（${item.distributorName}）` : item.distributorName }}</strong>
                <small>{{ item.paidCount }} 笔支付 · {{ item.refundCount }} 笔退款</small>
              </div>
              <b>{{ formatOrderPrice(item.paidAmount, 'AUD') }}</b>
            </div>
            <div class="distributor-row__bar">
              <i :style="{ width: `${(item.paidAmount / maxPaid) * 100}%` }" />
            </div>
          </div>
        </div>
      </el-card>

      <FinanceTrendBoard
        title="交易趋势"
        :period-text="periodText"
        :trend="summary?.trend ?? []"
        :loading="summaryLoading"
        :height="320"
        :show-expand="true"
        paid-label="已支付"
        refund-label="退款"
        @expand="chartLightboxVisible = true"
      />
    </section>

    <el-dialog
      v-model="chartLightboxVisible"
      :width="chartLightboxWidth"
      top="4vh"
      append-to-body
      destroy-on-close
    >
      <FinanceTrendBoard
        title="交易趋势"
        :period-text="periodText"
        :trend="summary?.trend ?? []"
        :loading="summaryLoading"
        :height="420"
        :show-expand="false"
        paid-label="已支付"
        refund-label="退款"
      />
    </el-dialog>
  </div>
</template>

<style scoped lang="scss">
.admin-dashboard {
  display: flex;
  flex-direction: column;
  gap: 16px;

  &__todo {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 16px;
  }

  &__realtime {
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
    gap: 12px;
  }

  &__charts {
    display: grid;
    grid-template-columns: minmax(280px, 0.9fr) minmax(0, 1.1fr);
    gap: 16px;
    align-items: stretch;
  }

  &__toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px 16px;
    flex-wrap: wrap;
  }

  &__toolbar-copy {
    min-width: 0;

    h4 {
      margin: 0;
      font-size: 16px;
      font-weight: 600;
      color: #0f172a;
      line-height: 1.3;
    }

    p {
      margin: 4px 0 0;
      font-size: 12px;
      color: #94a3b8;
    }
  }
}

.todo-card {
  cursor: pointer;

  &:hover {
    border-color: #93c5fd;
  }
}

.admin-dashboard__todo p,
.admin-dashboard__realtime p {
  margin: 0 0 8px;
  color: #64748b;
  font-size: 13px;
}

.admin-dashboard h3 {
  margin: 0;
  color: #0f172a;
  font-size: 24px;
  font-weight: 700;
}

.admin-dashboard small {
  display: block;
  margin-top: 6px;
  color: #94a3b8;
  font-size: 12px;
}

.chart-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;

  h4 {
    margin: 0;
    font-size: 16px;
    color: #0f172a;
  }
}

.distributor-card {
  min-height: 100%;
}

.empty-tip {
  padding: 48px 0;
  text-align: center;
  color: #94a3b8;
  font-size: 14px;
}

.distributor-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.distributor-row {
  padding: 8px 10px;
  border: 1px solid #eef2f7;
  border-radius: 12px;
  background: #f8fafc;

  &__meta {
    display: grid;
    grid-template-columns: 28px minmax(0, 1fr) auto;
    gap: 10px;
    align-items: center;

    em {
      width: 24px;
      height: 24px;
      border-radius: 8px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      background: #f1f5f9;
      color: #64748b;
      font-style: normal;
      font-size: 12px;
      font-weight: 700;

      &.is-top {
        background: #fff7ed;
        color: #ea580c;
      }
    }

    strong {
      display: block;
      font-size: 14px;
      color: #0f172a;
      line-height: 1.3;
    }

    small {
      display: block;
      margin-top: 2px;
      color: #94a3b8;
      font-size: 12px;
    }

    b {
      font-size: 14px;
      color: #15803d;
      white-space: nowrap;
    }
  }

  &__bar {
    margin-top: 8px;
    height: 6px;
    border-radius: 999px;
    background: #f1f5f9;
    overflow: hidden;

    i {
      display: block;
      height: 100%;
      border-radius: inherit;
      background: #16a34a;
    }
  }
}

@media (max-width: 1280px) {
  .admin-dashboard {
    &__todo,
    &__realtime {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }

    &__charts {
      grid-template-columns: 1fr;
    }
  }
}

@media (max-width: 720px) {
  .admin-dashboard {
    &__todo,
    &__realtime {
      grid-template-columns: 1fr;
    }
  }
}
</style>
