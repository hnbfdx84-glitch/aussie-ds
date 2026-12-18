<script setup lang="ts">
import { reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import AdminPageShell from '@/admin-console/components/AdminPageShell.vue'
import AdminFilterCard from '@/admin-console/components/AdminFilterCard.vue'
import AdminTableCard from '@/admin-console/components/AdminTableCard.vue'
import AdminActionButton from '@/admin-console/components/AdminActionButton.vue'
import AdminTableActions from '@/admin-console/components/AdminTableActions.vue'
import AdminDistributorSelect from '@/admin-console/components/AdminDistributorSelect.vue'
import DateTimeRangePicker from '@/components/DateTimeRangePicker.vue'
import request from '@/utils/request'
import { formatOrderPrice } from '@/utils/orderPrice'
import { useUserStore } from '@/stores/user'

const userStore = useUserStore()

const rows = ref<any[]>([])
const loading = ref(false)
const acting = ref(false)
const pageNum = ref(1)
const pageSize = ref(20)
const total = ref(0)
const activeTab = ref('PENDING')
const detail = ref<any>(null)
const detailVisible = ref(false)
const reviewMode = ref<'view' | 'audit'>('view')
const reason = ref('')
const filters = reactive({
  site: 'AU',
  applyNo: '',
  userId: undefined as number | undefined,
  applyDateRange: [] as string[],
})

function money(amount?: number, currency?: string) {
  return formatOrderPrice(Number(amount ?? 0), currency || 'AUD')
}

function timeText(value?: string) {
  if (!value) return '—'
  return String(value).replace('T', ' ').slice(0, 19)
}

function allowed(code: string) {
  return userStore.hasAdminPermission(code)
}

function distributorLabel(row: any) {
  const name = String(row?.distributorName || '').trim()
  const buyerId = String(row?.buyerId || '').trim()
  if (name && buyerId) return `${buyerId}（${name}）`
  return name || buyerId || '—'
}

function statusLabel(value?: string) {
  if (value === 'PENDING') return '待审核'
  if (value === 'APPROVED') return '已发放'
  if (value === 'REJECTED') return '已驳回'
  return value || '—'
}

async function load() {
  loading.value = true
  try {
    const res: any = await request.post('/adminapi/admin/wallet/coupons/grant-applies', {
      site: filters.site,
      status: activeTab.value,
      applyNo: filters.applyNo.trim() || undefined,
      userId: filters.userId,
      startTime: filters.applyDateRange?.[0],
      endTime: filters.applyDateRange?.[1],
      pageNum: pageNum.value,
      pageSize: pageSize.value,
    })
    const page = res?.data ?? res
    rows.value = page?.records || page?.list || []
    total.value = Number(page?.total ?? 0)
  } finally {
    loading.value = false
  }
}

function onSearch() {
  pageNum.value = 1
  void load()
}

function openDetail(row: any, audit = false) {
  detail.value = row
  reviewMode.value = audit ? 'audit' : 'view'
  reason.value = ''
  detailVisible.value = true
}

function onReset() {
  filters.applyNo = ''
  filters.userId = undefined
  filters.applyDateRange = []
  onSearch()
}

async function approveCurrent() {
  if (!detail.value) return
  acting.value = true
  try {
    await request.post('/adminapi/admin/wallet/coupons/grant-applies/approve', { id: detail.value.id })
    ElMessage.success('已发放')
    detailVisible.value = false
    await load()
  } finally {
    acting.value = false
  }
}

async function rejectCurrent() {
  const text = reason.value.trim()
  if (!text) {
    ElMessage.warning('请填写驳回原因')
    return
  }
  if (text.length > 200) {
    ElMessage.warning('原因不能超过 200 个字')
    return
  }
  if (!detail.value) return
  acting.value = true
  try {
    await request.post('/adminapi/admin/wallet/coupons/grant-applies/reject', { id: detail.value.id, reason: text })
    ElMessage.success('已驳回')
    detailVisible.value = false
    await load()
  } finally {
    acting.value = false
  }
}

async function voidUnused(row: any) {
  let result: { value: string }
  try {
    result = await ElMessageBox.prompt('请填写作废原因', '作废未使用的券', {
      inputType: 'textarea',
      inputValidator: (value) => {
        const text = String(value || '').trim()
        if (!text) return '请填写作废原因'
        if (text.length > 200) return '原因不能超过 200 个字'
        return true
      },
    })
  } catch {
    return
  }
  acting.value = true
  try {
    const res: any = await request.post('/adminapi/admin/wallet/coupons/grant-applies/void', {
      id: row.id,
      reason: String(result.value || '').trim(),
    })
    const data = res?.data ?? res
    ElMessage.success(`已作废 ${data?.voided ?? ''} 张未使用的券`)
    await load()
  } finally {
    acting.value = false
  }
}

void load()
</script>

<template>
  <AdminPageShell>
    <div class="audit-page">
      <AdminFilterCard>
        <el-tabs v-model="activeTab" class="status-tabs" @tab-change="onSearch">
          <el-tab-pane label="待审核" name="PENDING" />
          <el-tab-pane label="已发放" name="APPROVED" />
          <el-tab-pane label="已驳回" name="REJECTED" />
          <el-tab-pane label="全部" name="ALL" />
        </el-tabs>
        <el-form :inline="true" class="search-form" @submit.prevent="onSearch">
          <el-form-item label="站点">
            <el-select v-model="filters.site" style="width: 140px" @change="onSearch">
              <el-option label="AU / AUD" value="AU" />
              <el-option label="US / USD" value="US" />
              <el-option label="UK / GBP" value="UK" />
              <el-option label="EU / EUR" value="EU" />
            </el-select>
          </el-form-item>
          <el-form-item label="单号">
            <el-input v-model="filters.applyNo" placeholder="请输入单号" clearable style="width: 200px" />
          </el-form-item>
          <el-form-item label="分销商">
            <AdminDistributorSelect v-model="filters.userId" />
          </el-form-item>
          <el-form-item label="申请时间">
            <DateTimeRangePicker v-model="filters.applyDateRange" locale="zh-CN" />
          </el-form-item>
          <el-form-item class="search-actions">
            <el-button type="primary" @click="onSearch">搜索</el-button>
            <el-button @click="onReset">重置</el-button>
          </el-form-item>
        </el-form>
      </AdminFilterCard>

      <AdminTableCard
        :total="total"
        :current-page="pageNum"
        :page-size="pageSize"
        @page-change="(page: number) => { pageNum = page; void load() }"
        @page-size-change="(size: number) => { pageSize = size; pageNum = 1; void load() }"
      >
        <el-table v-loading="loading" :data="rows" stripe border>
          <el-table-column prop="applyNo" label="单号" min-width="180" align="center" show-overflow-tooltip />
          <el-table-column label="状态" width="100" align="center">
            <template #default="{ row }">
              <span class="status-pill" :class="`status-pill--${String(row.status || '').toLowerCase()}`">{{ statusLabel(row.status) }}</span>
            </template>
          </el-table-column>
          <el-table-column label="合计" min-width="120" align="center">
            <template #default="{ row }">{{ money(row.totalFace, row.currency) }}</template>
          </el-table-column>
          <el-table-column label="人数 / 张数" width="120" align="center">
            <template #default="{ row }">{{ row.userCount }} / {{ row.couponCount }}</template>
          </el-table-column>
          <el-table-column prop="reason" label="原因" min-width="160" align="center" show-overflow-tooltip />
          <el-table-column label="发起" min-width="160" align="center" show-overflow-tooltip>
            <template #default="{ row }">
              <div>{{ row.submitUserName || '—' }}</div>
              <div class="sub">{{ timeText(row.submitTime) }}</div>
            </template>
          </el-table-column>
          <el-table-column label="审核" min-width="160" align="center" show-overflow-tooltip>
            <template #default="{ row }">
              <div>{{ row.auditUserName || '—' }}</div>
              <div class="sub">{{ row.autoApproved ? '小额直接发放' : timeText(row.auditTime) }}</div>
              <div v-if="row.rejectReason" class="sub">{{ row.rejectReason }}</div>
            </template>
          </el-table-column>
          <el-table-column label="作废" min-width="160" align="center" show-overflow-tooltip>
            <template #default="{ row }">
              <template v-if="row.voidUserName || row.voidTime">
                <div>{{ row.voidUserName || '—' }}</div>
                <div class="sub">{{ timeText(row.voidTime) }}</div>
                <div v-if="row.voidReason" class="sub">{{ row.voidReason }}</div>
              </template>
              <span v-else class="muted-dash">—</span>
            </template>
          </el-table-column>
          <el-table-column label="未使用" width="100" align="center">
            <template #default="{ row }">
              <span v-if="row.status === 'APPROVED'">{{ row.availableCount ?? 0 }}</span>
              <span v-else class="muted-dash">—</span>
              <div v-if="row.voidCount" class="sub">已作废 {{ row.voidCount }}</div>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="180" fixed="right" align="center">
            <template #default="{ row }">
              <AdminTableActions>
                <AdminActionButton variant="info" @click="openDetail(row)">详情</AdminActionButton>
                <AdminActionButton
                  v-if="row.canApprove && allowed('coupon:grant:audit')"
                  :disabled="acting"
                  @click="openDetail(row, true)"
                >审核</AdminActionButton>
                <AdminActionButton
                  v-if="row.status === 'APPROVED' && Number(row.availableCount) > 0 && allowed('coupon:grant:void')"
                  variant="warning"
                  :disabled="acting"
                  @click="voidUnused(row)"
                >作废未使用</AdminActionButton>
              </AdminTableActions>
            </template>
          </el-table-column>
          <template #empty>
            <div class="empty">还没有发券审核</div>
          </template>
        </el-table>
      </AdminTableCard>
    </div>

    <el-dialog v-model="detailVisible" :title="reviewMode === 'audit' ? '发券审核' : '发券详情'" width="860px" align-center>
      <template v-if="detail">
        <el-descriptions :column="2" border>
          <el-descriptions-item label="单号">{{ detail.applyNo }}</el-descriptions-item>
          <el-descriptions-item label="状态">{{ statusLabel(detail.status) }}</el-descriptions-item>
          <el-descriptions-item label="合计">{{ money(detail.totalFace, detail.currency) }}</el-descriptions-item>
          <el-descriptions-item label="人数 / 张数">{{ detail.userCount }} / {{ detail.couponCount }}</el-descriptions-item>
          <el-descriptions-item label="原因" :span="2">{{ detail.reason || '—' }}</el-descriptions-item>
          <el-descriptions-item label="提交人">{{ detail.submitUserName || '—' }} · {{ timeText(detail.submitTime) }}</el-descriptions-item>
          <el-descriptions-item label="审核">
            {{ detail.auditUserName || '—' }}
            <span v-if="detail.autoApproved"> · 小额直接发放</span>
            <span v-else-if="detail.auditTime"> · {{ timeText(detail.auditTime) }}</span>
          </el-descriptions-item>
          <el-descriptions-item v-if="detail.rejectReason" label="驳回原因" :span="2">{{ detail.rejectReason }}</el-descriptions-item>
          <el-descriptions-item v-if="detail.voidCount" label="作废">
            {{ detail.voidUserName || '—' }} · {{ timeText(detail.voidTime) }} · {{ detail.voidCount }} 张
          </el-descriptions-item>
          <el-descriptions-item v-if="detail.voidReason" label="作废原因">{{ detail.voidReason }}</el-descriptions-item>
        </el-descriptions>
        <el-table :data="detail.lines || []" stripe border class="detail-lines">
          <el-table-column label="分销商" min-width="180" show-overflow-tooltip>
            <template #default="{ row }">{{ distributorLabel(row) }}</template>
          </el-table-column>
          <el-table-column prop="templateName" label="优惠券" min-width="140" show-overflow-tooltip />
          <el-table-column label="面值" min-width="110">
            <template #default="{ row }">{{ money(row.faceValue, detail.currency) }}</template>
          </el-table-column>
          <el-table-column label="使用门槛" min-width="110">
            <template #default="{ row }">{{ money(row.useThreshold, detail.currency) }}</template>
          </el-table-column>
          <el-table-column prop="quantity" label="张数" width="70" align="center" />
          <el-table-column label="有效天数" width="90" align="center">
            <template #default="{ row }">{{ row.validDays }} 天</template>
          </el-table-column>
        </el-table>
        <template v-if="reviewMode === 'audit'">
          <p class="audit-summary">通过后会发放 {{ money(detail.totalFace, detail.currency) }}，共 {{ detail.couponCount }} 张。</p>
          <el-input v-model="reason" class="reason" type="textarea" :rows="3" maxlength="200" show-word-limit placeholder="驳回时填写原因" />
        </template>
      </template>
      <template v-if="reviewMode === 'audit'" #footer>
        <el-button @click="detailVisible = false">取消</el-button>
        <el-button type="danger" plain :loading="acting" @click="rejectCurrent">驳回</el-button>
        <el-button type="primary" :loading="acting" @click="approveCurrent">通过并发放</el-button>
      </template>
    </el-dialog>
  </AdminPageShell>
</template>

<style scoped lang="scss">
.audit-page {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.status-tabs {
  margin-bottom: 8px;
}

.search-form {
  padding-top: 6px;
}

.search-actions {
  margin-left: auto;
}

.status-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 72px;
  height: 24px;
  font-size: 12px;
  font-weight: 600;
}

.status-pill--pending { color: #0055ff; }
.status-pill--approved { color: #047857; }
.status-pill--rejected { color: #be123c; }

.sub,
.muted-dash {
  color: #98a2b3;
  font-size: 12px;
  line-height: 1.4;
}

.detail-lines {
  margin-top: 16px;
}

.audit-summary {
  margin: 16px 0 0;
  color: #344054;
  font-size: 13px;
  line-height: 1.5;
}

.reason {
  margin-top: 12px;
}

.empty {
  padding: 24px 0;
  color: #667085;
}
</style>
