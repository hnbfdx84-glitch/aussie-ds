<script setup lang="ts">
import {computed, onMounted, ref, watch} from 'vue'
import {ElMessage, ElMessageBox} from 'element-plus'
import {copyToClipboard} from '@/utils/clipboard'
import {
  type AdminFinanceTransaction,
  type AdminFinanceTxnType,
  exportAdminFinanceTransactions,
  fetchAdminFinanceTransactions,
} from '@/admin-console/api/finance'
import AdminPageShell from '@/admin-console/components/AdminPageShell.vue'
import AdminFilterCard from '@/admin-console/components/AdminFilterCard.vue'
import AdminTableCard from '@/admin-console/components/AdminTableCard.vue'
import AdminActionButton from '@/admin-console/components/AdminActionButton.vue'
import AdminTableActions from '@/admin-console/components/AdminTableActions.vue'
import AdminDistributorSelect from '@/admin-console/components/AdminDistributorSelect.vue'
import DateTimeRangePicker, { lastNDaysRange } from '@/components/DateTimeRangePicker.vue'
import {formatOrderPrice} from '@/utils/orderPrice'
import {CopyDocument, Download} from "@element-plus/icons-vue";

const loading = ref(false)
const exporting = ref(false)
const rows = ref<AdminFinanceTransaction[]>([])
const total = ref(0)
const pageNum = ref(1)
const pageSize = ref(10)
const selectedRows = ref<AdminFinanceTransaction[]>([])
const detailVisible = ref(false)
const currentDetail = ref<AdminFinanceTransaction | null>(null)


const dateRange = ref<string[]>(lastNDaysRange(7))

const filters = ref({
  serialNo: '',
  orderNo: '',
  type: '' as AdminFinanceTxnType,
  userId: undefined as number | undefined,
})

const typeOptions: { label: string; value: AdminFinanceTxnType }[] = [
  {label: '全部类型', value: ''},
  {label: '订单支付', value: 'ORDER_PAY'},
  {label: '入驻费', value: 'ENTRY_FEE'},
  {label: '全额退款', value: 'FULL_REFUND'},
  {label: '部分退款', value: 'PARTIAL_REFUND'},
]

const displayRows = computed(() =>
    rows.value.map((item) => ({
      ...item,
      typeText: formatTxnType(item.type),
      statusText: formatTxnStatus(item.status),
      signedAmountText: `${isPlatformInflow(item.direction) ? '+' : '-'}${formatOrderPrice(item.amount ?? 0, 'AUD')}`,
    })),
)

const detailAmountTone = computed(() => {
  if (!currentDetail.value) return 'in'
  return isPlatformInflow(currentDetail.value.direction) ? 'in' : 'out'
})

/** 流水 direction 是分销商视角；管理端入账/支出需对调 */
function isPlatformInflow(direction?: string) {
  return direction !== 'IN'
}

function formatTxnType(type: string) {
  const map: Record<string, string> = {
    ORDER_PAY: '订单支付',
    ENTRY_FEE: '入驻费',
    FULL_REFUND: '全额退款',
    PARTIAL_REFUND: '部分退款',
  }
  return map[type] || type
}

function formatTxnStatus(status: string) {
  const map: Record<string, string> = {
    SUCCESS: '成功',
    PENDING: '处理中',
    FAILED: '失败',
    CLOSED: '已关闭',
    UNPAID: '未支付',
  }
  return map[status] || status
}

function txnStatusTagType(status: string): 'success' | 'warning' | 'danger' | 'info' {
  if (status === 'SUCCESS') return 'success'
  if (status === 'PENDING' || status === 'UNPAID') return 'warning'
  if (status === 'FAILED') return 'danger'
  return 'info'
}

function txnTypeTagType(type: string): 'success' | 'warning' | 'danger' | 'info' | 'primary' {
  if (type === 'FULL_REFUND' || type === 'PARTIAL_REFUND') return 'danger'
  if (type === 'ENTRY_FEE') return 'warning'
  return 'primary'
}

async function copyText(value?: string | null, label = '内容') {
  const content = String(value ?? '').trim()
  if (!content) {
    ElMessage.warning(`${label}为空，无法复制`)
    return
  }
  try {
    await copyToClipboard(content)
    ElMessage.success(`${label}已复制`)
  } catch {
    ElMessage.error(`${label}复制失败，请手动复制`)
  }
}

function hasCompleteDateRange(value: string[] | null | undefined) {
  return Boolean(value?.[0] && value?.[1])
}

function buildQuery() {
  if (!hasCompleteDateRange(dateRange.value)) return null
  return {
    range: 'custom' as const,
    startDate: dateRange.value[0],
    endDate: dateRange.value[1],
    type: filters.value.type || undefined,
    orderId: filters.value.orderNo.trim() || undefined,
    serialNo: filters.value.serialNo.trim() || undefined,
    userId: filters.value.userId,
    pageNum: pageNum.value,
    pageSize: pageSize.value,
  }
}

async function loadRows() {
  const params = buildQuery()
  if (!params) return
  loading.value = true
  try {
    const page = await fetchAdminFinanceTransactions(params)
    rows.value = page.list
    total.value = page.total
  } catch (e: any) {
    rows.value = []
    total.value = 0
    ElMessage.error(e?.message || '加载交易流水失败')
  } finally {
    loading.value = false
  }
}

function onSearch() {
  if (!hasCompleteDateRange(dateRange.value)) {
    ElMessage.warning('请选择完整的时间范围')
    return
  }
  pageNum.value = 1
  void loadRows()
}

function onReset() {
  filters.value = {serialNo: '', orderNo: '', type: '', userId: undefined}
  dateRange.value = lastNDaysRange(7)
  pageNum.value = 1
  void loadRows()
}

function onSelectionChange(selection: AdminFinanceTransaction[]) {
  selectedRows.value = selection
}

function openDetail(row: AdminFinanceTransaction) {
  currentDetail.value = row
  detailVisible.value = true
}

function onPageChange(page: number) {
  pageNum.value = page
  void loadRows()
}

function onSizeChange(size: number) {
  pageSize.value = size
  pageNum.value = 1
  void loadRows()
}

async function handleExport() {
  const params = buildQuery()
  if (!params) {
    ElMessage.warning('请选择完整的时间范围')
    return
  }
  const selectedCount = selectedRows.value.length
  try {
    await ElMessageBox.confirm(
      selectedCount ? `导出已选 ${selectedCount} 条流水？` : '按当前筛选条件导出全部流水？',
      '提示',
      {type: 'info'},
    )
    exporting.value = true
    await exportAdminFinanceTransactions({
      ...params,
      pageNum: undefined,
      pageSize: undefined,
      ids: selectedCount ? selectedRows.value.map((item) => item.id) : undefined,
    })
    ElMessage.success('导出成功')
  } catch {
    // cancelled or interceptor already toasted
  } finally {
    exporting.value = false
  }
}

/** 选完日期后自动查询；清空则不查 */
watch(dateRange, (value) => {
  if (!hasCompleteDateRange(value)) return
  pageNum.value = 1
  void loadRows()
})

onMounted(() => {
  void loadRows()
})
</script>

<template>
  <AdminPageShell>
    <AdminFilterCard>
      <el-form :inline="true" class="txn-filter-form" @submit.prevent="onSearch">
        <el-form-item label="分销商">
          <AdminDistributorSelect v-model="filters.userId" />
        </el-form-item>
        <el-form-item label="类型">
          <el-select v-model="filters.type" placeholder="全部" clearable style="width: 140px">
            <el-option v-for="t in typeOptions" :key="t.label" :label="t.label" :value="t.value"/>
          </el-select>
        </el-form-item>
        <el-form-item label="流水号">
          <el-input v-model="filters.serialNo" placeholder="流水号" clearable style="width: 180px"/>
        </el-form-item>
        <el-form-item label="订单号">
          <el-input v-model="filters.orderNo" placeholder="订单号" clearable style="width: 180px"/>
        </el-form-item>
        <el-form-item label="时间">
          <DateTimeRangePicker v-model="dateRange" locale="zh-CN" />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="onSearch">搜索</el-button>
          <el-button @click="onReset">重置</el-button>
          <el-button :icon="Download" type="success" :loading="exporting" @click="handleExport">导出流水</el-button>
        </el-form-item>
      </el-form>
    </AdminFilterCard>

    <AdminTableCard
        :total="total"
        :current-page="pageNum"
        :page-size="pageSize"
        @page-change="onPageChange"
        @page-size-change="onSizeChange"
        @size-change="onSizeChange"
    >
      <el-table v-loading="loading" :data="displayRows" @selection-change="onSelectionChange">
        <el-table-column type="selection" width="48"/>
        <el-table-column prop="id" label="流水ID" min-width="140"/>
        <el-table-column prop="stripeRef" label="流水号" min-width="180" show-overflow-tooltip/>
        <!-- 入驻费订单号不显示 -->
        <el-table-column prop="orderId" label="订单号" min-width="160">
          <template #default="{ row }">
            <span v-if="row.orderId && row.type !== 'ENTRY_FEE'" class="order-id-cell">
              {{ row.orderId }}
              <button
                class="copy-inline-btn"
                type="button"
                title="复制订单号"
                aria-label="复制订单号"
                @click.stop="copyText(row.orderId, '订单号')"
              >
                <el-icon><CopyDocument /></el-icon>
              </button>
            </span>
            <span v-else>-</span>
          </template>
        </el-table-column>
        <el-table-column prop="typeText" label="类型" width="110"/>
        <el-table-column prop="signedAmountText" label="金额" width="140"/>
        <el-table-column prop="statusText" label="状态" width="100"/>
        <el-table-column prop="remark" label="备注" min-width="160" show-overflow-tooltip/>
        <el-table-column prop="createTime" label="创建时间" min-width="170"/>
        <el-table-column label="操作" width="100" fixed="right" align="center">
          <template #default="{ row }">
            <AdminTableActions>
              <AdminActionButton @click="openDetail(row)">详情</AdminActionButton>
            </AdminTableActions>
          </template>
        </el-table-column>
      </el-table>
    </AdminTableCard>

    <el-dialog
        v-model="detailVisible"
        title="流水详情"
        width="560px"
        class="txn-detail-dialog"
        destroy-on-close
    >
      <div v-if="currentDetail" class="txn-detail">
        <div class="txn-detail__summary" :class="`is-${detailAmountTone}`">
          <div class="txn-detail__summary-top">
            <span class="txn-detail__label">交易金额</span>
            <div class="txn-detail__tags">
              <el-tag :type="txnTypeTagType(currentDetail.type)" size="small" effect="plain">
                {{ formatTxnType(currentDetail.type) }}
              </el-tag>
              <el-tag :type="txnStatusTagType(currentDetail.status)" size="small">
                {{ formatTxnStatus(currentDetail.status) }}
              </el-tag>
            </div>
          </div>
          <div class="txn-detail__amount">
            {{ isPlatformInflow(currentDetail.direction) ? '+' : '-' }}{{ formatOrderPrice(currentDetail.amount ?? 0, 'AUD') }}
          </div>
          <div class="txn-detail__summary-meta">
            <span>{{ isPlatformInflow(currentDetail.direction) ? '入账' : '支出' }}</span>
            <span class="txn-detail__dot">·</span>
            <span>{{ currentDetail.createTime || '-' }}</span>
          </div>
        </div>

        <el-descriptions :column="1" border class="txn-detail__desc">
          <el-descriptions-item label="流水ID" label-class-name="txn-detail__desc-label">
            <div class="txn-detail__value">
              <span>{{ currentDetail.id || '-' }}</span>
            </div>
          </el-descriptions-item>
          <el-descriptions-item label="订单号" label-class-name="txn-detail__desc-label">
            <div class="txn-detail__value">
              <span>{{ currentDetail.orderId || '-' }}</span>
              <el-button
                  v-if="currentDetail.orderId && currentDetail.type !== 'ENTRY_FEE'"
                  link
                  type="primary"
                  size="small"
                  @click="copyText(currentDetail.orderId, '订单号')"
              >
              <el-icon><CopyDocument /></el-icon>
              </el-button>
            </div>
          </el-descriptions-item>
          <el-descriptions-item label="流水号" label-class-name="txn-detail__desc-label">
            <div class="txn-detail__value">
              <span class="txn-detail__mono">{{ currentDetail.stripeRef || '-' }}</span>
              <el-button
                  v-if="currentDetail.stripeRef"
                  link
                  type="primary"
                  size="small"
                  @click="copyText(currentDetail.stripeRef, '流水号')"
              >
                <el-icon><CopyDocument /></el-icon>
              </el-button>
            </div>
          </el-descriptions-item>
          <el-descriptions-item label="备注" label-class-name="txn-detail__desc-label">
            {{ currentDetail.remark || '-' }}
          </el-descriptions-item>
        </el-descriptions>
      </div>
      <template #footer>
        <el-button type="primary" @click="detailVisible = false">关闭</el-button>
      </template>
    </el-dialog>
  </AdminPageShell>
</template>

<style scoped lang="scss">
.txn-filter-form {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 0;
}

.order-id-cell {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.copy-inline-btn {
  border: none;
  background: transparent;
  color: #2563eb;
  cursor: pointer;
  font-size: 13px;
  padding: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  line-height: 1;
  flex-shrink: 0;
}

.copy-inline-btn:hover {
  color: #1d4ed8;
}

.txn-detail {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.txn-detail__summary {
  position: relative;
  padding: 16px 18px 16px 20px;
  border-radius: 10px;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  overflow: hidden;

  &::before {
    content: '';
    position: absolute;
    left: 0;
    top: 0;
    bottom: 0;
    width: 4px;
  }

  &.is-in {
    &::before {
      background: #16a34a;
    }

    .txn-detail__amount {
      color: #15803d;
    }
  }

  &.is-out {
    &::before {
      background: #dc2626;
    }

    .txn-detail__amount {
      color: #b91c1c;
    }
  }
}

.txn-detail__summary-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 8px;
}

.txn-detail__label {
  font-size: 13px;
  color: #64748b;
}

.txn-detail__tags {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  justify-content: flex-end;
}

.txn-detail__amount {
  font-size: 28px;
  font-weight: 700;
  line-height: 1.2;
  letter-spacing: 0.01em;
  font-variant-numeric: tabular-nums;
}

.txn-detail__summary-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 8px;
  font-size: 13px;
  color: #64748b;
}

.txn-detail__dot {
  opacity: 0.6;
}

.txn-detail__desc {
  margin: 0;
}

:deep(.txn-detail__desc-label) {
  width: 108px;
  font-weight: 600;
  color: #475569;
  background: #f8fafc;
}

.txn-detail__value {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  word-break: break-all;
}

.txn-detail__mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 12px;
  line-height: 1.5;
}

.txn-detail-dialog :deep(.el-dialog__header) {
  padding: 16px 20px;
  margin: 0;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.txn-detail-dialog :deep(.el-dialog__body) {
  padding: 20px;
}

.txn-detail-dialog :deep(.el-dialog__footer) {
  padding: 12px 20px 16px;
  border-top: 1px solid var(--el-border-color-lighter);
}
</style>
