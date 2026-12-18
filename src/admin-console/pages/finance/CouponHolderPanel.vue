<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { ArrowDown, Download, QuestionFilled } from '@element-plus/icons-vue'
import request from '@/utils/request'
import AdminActionButton from '@/admin-console/components/AdminActionButton.vue'
import AdminDistributorSelect from '@/admin-console/components/AdminDistributorSelect.vue'
import DateTimeRangePicker from '@/components/DateTimeRangePicker.vue'
import { formatOrderPrice } from '@/utils/orderPrice'

const props = defineProps<{ site: string }>()

const loading = ref(false)
const exporting = ref(false)
const granting = ref(false)
const grantVisible = ref(false)
const detailVisible = ref(false)
const detailRow = ref<any>(null)
const rulesOpen = ref(false)
const limits = ref<any>(null)
const userIds = ref<number[]>([])
const couponNo = ref('')
const activityName = ref('')
const applyNo = ref('')
const statuses = ref<string[]>([])
const grantSources = ref<string[]>([])
const timeType = ref('GRANT')
const timeRange = ref<string[]>([])
const advanced = ref(false)
const pageNum = ref(1)
const pageSize = ref(10)
const total = ref(0)
const rows = ref<any[]>([])
const selectedRows = ref<any[]>([])
const templates = ref<any[]>([])
const draft = reactive({
  userIds: [] as number[],
  templateIds: [] as number[],
  reason: '',
})
let requestId = 0

const pickedTemplates = computed(() => draft.templateIds
  .map((id) => templates.value.find((item) => item.id === id))
  .filter((item) => item))

const grantTotal = computed(() => {
  const each = pickedTemplates.value.reduce((sum, item) => {
    return sum + Number(item.faceValue || 0) * Number(item.quantity || 1)
  }, 0)
  return draft.userIds.length * each
})

const needsAudit = computed(() => {
  const directMax = Number(limits.value?.directMax ?? 0)
  return directMax > 0 && grantTotal.value > directMax
})

function capMoney(key: string, fallback: number) {
  return formatOrderPrice(Number(limits.value?.[key] ?? fallback), currencyOf(props.site))
}

const currencyOf = (site?: string) => {
  const map: Record<string, string> = { AU: 'AUD', US: 'USD', UK: 'GBP', EU: 'EUR' }
  return map[site || ''] || 'AUD'
}

const statusText = (value?: string) => {
  const map: Record<string, string> = {
    AVAILABLE: '可用',
    USED: '已使用',
    EXPIRED: '已过期',
    INVALID: '已作废',
  }
  return map[value || ''] || value || '—'
}

const sourceText = (value?: string) => {
  const map: Record<string, string> = {
    RECHARGE: '充值赠券',
    JOIN: '入驻赠券',
    MANUAL: '平台赠券',
  }
  return map[value || ''] || value || '—'
}

function timeText(value?: string) {
  if (!value) return '—'
  return String(value).replace('T', ' ').slice(0, 19)
}

function distributorLabel(row: any) {
  const name = String(row?.distributorName || '').trim()
  const buyerId = String(row?.buyerId || '').trim()
  if (name && buyerId) return `${buyerId}（${name}）`
  return name || buyerId || '—'
}

function queryBody() {
  return {
    site: props.site,
    userIds: userIds.value.length ? userIds.value : undefined,
    couponNo: couponNo.value.trim() || undefined,
    activityName: activityName.value.trim() || undefined,
    applyNo: applyNo.value.trim() || undefined,
    statuses: statuses.value.length ? statuses.value : undefined,
    grantSources: grantSources.value.length ? grantSources.value : undefined,
    timeType: timeRange.value?.length ? timeType.value : undefined,
    timeStart: timeRange.value?.[0],
    timeEnd: timeRange.value?.[1],
  }
}

function openDetail(row: any) {
  detailRow.value = row
  detailVisible.value = true
}

function onSelectionChange(selection: any[]) {
  selectedRows.value = selection
}

async function exportRows() {
  exporting.value = true
  const ids = selectedRows.value.map((row) => row.id).filter((id) => id != null)
  try {
    await request.post('/adminapi/admin/wallet/coupons/export', {
      ...queryBody(),
      ids: ids.length ? ids : undefined,
    }, {
      responseType: 'blob',
      timeout: 180000,
    })
    ElMessage.success('导出成功')
  } catch {
    // 失败时请求拦截器已经提示
  } finally {
    exporting.value = false
  }
}

async function load() {
  const current = ++requestId
  loading.value = true
  try {
    const res: any = await request.post('/adminapi/admin/wallet/coupons', {
      ...queryBody(),
      pageNum: pageNum.value,
      pageSize: pageSize.value,
    })
    if (current !== requestId) return
    const data = res?.data ?? res
    const records = data?.records || data?.list || []
    const nextTotal = Number(data?.total ?? 0)
    if (!records.length && nextTotal > 0 && pageNum.value > 1) {
      pageNum.value = Math.max(1, Math.ceil(nextTotal / pageSize.value))
      void load()
      return
    }
    rows.value = records
    total.value = nextTotal
    selectedRows.value = []
  } finally {
    if (current === requestId) loading.value = false
  }
}

function search() {
  pageNum.value = 1
  void load()
}

function reset() {
  userIds.value = []
  couponNo.value = ''
  activityName.value = ''
  applyNo.value = ''
  statuses.value = []
  grantSources.value = []
  timeType.value = 'GRANT'
  timeRange.value = []
  pageNum.value = 1
  void load()
}

function openGrant() {
  draft.userIds = []
  draft.templateIds = []
  draft.reason = ''
  rulesOpen.value = false
  grantVisible.value = true
  void loadTemplates()
  void loadLimits()
}

async function loadLimits() {
  const res: any = await request.get('/adminapi/admin/wallet/coupons/grant-limits', {
    params: { site: props.site },
  })
  limits.value = res?.data ?? res
}

async function loadTemplates() {
  const res: any = await request.get('/adminapi/admin/wallet/join-activity/templates', {
    params: { site: props.site },
  })
  const data = res?.data ?? res
  const records = Array.isArray(data) ? data : (data?.records || data?.list || [])
  templates.value = records.filter((item: any) => item.faceMode !== 'PERCENT')
}

function templateOptionLabel(item: any) {
  return `${item.name} · ${formatOrderPrice(Number(item.faceValue ?? 0), currencyOf(props.site))}`
}

async function grant() {
  if (!draft.userIds.length) {
    ElMessage.warning('请选择分销商')
    return
  }
  if (!draft.templateIds.length) {
    ElMessage.warning('请选择优惠券')
    return
  }
  if (!draft.reason.trim()) {
    ElMessage.warning('请填写发放原因')
    return
  }
  granting.value = true
  try {
    const res: any = await request.post('/adminapi/admin/wallet/coupons/grant', {
      site: props.site,
      userIds: draft.userIds,
      templateIds: draft.templateIds,
      reason: draft.reason.trim(),
    })
    const data = res?.data ?? res
    if (data?.status === 'PENDING') {
      ElMessage.success(`已提交 ${data?.applyNo || ''} 发券申请，请等待审核`)
    } else {
      const people = Number(data?.userCount ?? draft.userIds.length)
      ElMessage.success(people > 1
        ? `已发给 ${people} 位分销商，共 ${data?.couponCount ?? ''} 张`
        : `已发给 ${data?.distributorName || '该分销商'} ${data?.couponCount ?? ''} 张`)
    }
    grantVisible.value = false
    pageNum.value = 1
    if (data?.status !== 'PENDING') statuses.value = ['AVAILABLE']
    await load()
  } finally {
    granting.value = false
  }
}

watch(() => props.site, () => {
  pageNum.value = 1
  void load()
})

void load()
</script>

<template>
  <section class="holders">
    <div class="holders__bar">
      <AdminDistributorSelect v-model="userIds" multiple placeholder="全部分销商" class="holders__user" />
      <el-input
        v-model="couponNo"
        class="holders__coupon"
        clearable
        placeholder="请输入券号"
        @keyup.enter="search"
      />
      <el-select
        v-model="statuses"
        class="holders__status"
        multiple
        collapse-tags
        collapse-tags-tooltip
        clearable
        placeholder="全部状态"
      >
        <el-option label="可用" value="AVAILABLE" />
        <el-option label="已使用" value="USED" />
        <el-option label="已过期" value="EXPIRED" />
        <el-option label="已作废" value="INVALID" />
      </el-select>
      <button type="button" class="holders__toggle" :class="{ 'is-open': advanced }" @click="advanced = !advanced">
        <el-icon><ArrowDown /></el-icon>
        <span>{{ advanced ? '收起' : '高级搜索' }}</span>
      </button>
      <el-button type="primary" @click="search">查询</el-button>
      <el-button @click="reset">重置</el-button>
      <el-button :icon="Download" :loading="exporting" @click="exportRows">
        {{ selectedRows.length ? `导出已选 ${selectedRows.length} 条` : '导出' }}
      </el-button>
      <el-button v-hasPerm="'coupon:grant'" class="holders__grant" type="success" @click="openGrant">发放平台赠券</el-button>
    </div>
    <div v-show="advanced" class="holders__advanced">
      <el-input
        v-model="activityName"
        class="holders__coupon"
        clearable
        placeholder="请输入活动名称"
        @keyup.enter="search"
      />
      <el-input
        v-model="applyNo"
        class="holders__coupon"
        clearable
        placeholder="请输入申请单号"
        @keyup.enter="search"
      />
      <el-select
        v-model="grantSources"
        class="holders__status"
        multiple
        collapse-tags
        collapse-tags-tooltip
        clearable
        placeholder="全部来源"
      >
        <el-option label="充值赠券" value="RECHARGE" />
        <el-option label="入驻赠券" value="JOIN" />
        <el-option label="平台赠券" value="MANUAL" />
      </el-select>
      <div class="holders__time">
        <el-select v-model="timeType" class="holders__time-type">
          <el-option label="发放时间" value="GRANT" />
          <el-option label="有效时间" value="EXPIRE" />
          <el-option label="核销时间" value="USED" />
          <el-option label="作废时间" value="VOID" />
        </el-select>
        <DateTimeRangePicker v-model="timeRange" locale="zh-CN" allow-future />
      </div>
    </div>
    <el-table v-loading="loading" :data="rows" row-key="id" border stripe @selection-change="onSelectionChange">
      <el-table-column type="selection" width="48" align="center" />
      <el-table-column label="分销商" min-width="180" align="center" show-overflow-tooltip>
        <template #default="{ row }">{{ distributorLabel(row) }}</template>
      </el-table-column>
      <el-table-column label="来源" width="108" align="center">
        <template #default="{ row }">
          <span class="holders__tag" :class="`is-source-${String(row.grantSource || '').toLowerCase()}`">{{ sourceText(row.grantSource) }}</span>
        </template>
      </el-table-column>
      <el-table-column prop="couponNo" label="券号" min-width="190" align="center" show-overflow-tooltip />
      <el-table-column label="面值" min-width="120" align="center">
        <template #default="{ row }">{{ formatOrderPrice(Number(row.faceValue ?? 0), row.currency || currencyOf(site)) }}</template>
      </el-table-column>
      <el-table-column label="使用门槛" min-width="120" align="center">
        <template #default="{ row }">{{ formatOrderPrice(Number(row.useThreshold ?? 0), row.currency || currencyOf(site)) }}</template>
      </el-table-column>
      <el-table-column label="状态" width="96" align="center">
        <template #default="{ row }">
          <span class="holders__tag" :class="`is-${String(row.status || '').toLowerCase()}`">{{ statusText(row.status) }}</span>
        </template>
      </el-table-column>
      <el-table-column label="活动" min-width="150" align="center" show-overflow-tooltip>
        <template #default="{ row }">{{ row.activityName || '—' }}</template>
      </el-table-column>
      <el-table-column label="发放时间" width="168" align="center">
        <template #default="{ row }">{{ timeText(row.createTime) }}</template>
      </el-table-column>
      <el-table-column label="过期时间" width="168" align="center">
        <template #default="{ row }">{{ timeText(row.expireTime) }}</template>
      </el-table-column>
      <el-table-column label="操作" width="100" fixed="right" align="center">
        <template #default="{ row }">
          <AdminActionButton variant="info" @click="openDetail(row)">详情</AdminActionButton>
        </template>
      </el-table-column>
      <template #empty>
        <div class="holders__empty">
          <strong>还没有优惠券</strong>
          <p>这里列出本站点分销商手上的券，包括充值赠券、入驻赠券和平台赠券。</p>
        </div>
      </template>
    </el-table>
    <div v-if="total > 0" class="holders__pager">
      <el-pagination
        layout="total, sizes, prev, pager, next"
        :current-page="pageNum"
        :page-size="pageSize"
        :total="total"
        :page-sizes="[10, 20, 50]"
        @current-change="(page: number) => { pageNum = page; void load() }"
        @size-change="(size: number) => { pageSize = size; pageNum = 1; void load() }"
      />
    </div>

    <el-dialog v-model="detailVisible" title="持券详情" width="720px" align-center :append-to-body="false">
      <el-descriptions v-if="detailRow" :column="2" border>
        <el-descriptions-item label="分销商">{{ distributorLabel(detailRow) }}</el-descriptions-item>
        <el-descriptions-item label="来源">
          <span class="holders__tag" :class="`is-source-${String(detailRow.grantSource || '').toLowerCase()}`">{{ sourceText(detailRow.grantSource) }}</span>
        </el-descriptions-item>
        <el-descriptions-item label="券号">{{ detailRow.couponNo || '—' }}</el-descriptions-item>
        <el-descriptions-item label="面值">{{ formatOrderPrice(Number(detailRow.faceValue ?? 0), detailRow.currency || currencyOf(site)) }}</el-descriptions-item>
        <el-descriptions-item label="使用门槛">{{ formatOrderPrice(Number(detailRow.useThreshold ?? 0), detailRow.currency || currencyOf(site)) }}</el-descriptions-item>
        <el-descriptions-item label="状态">
          <span class="holders__tag" :class="`is-${String(detailRow.status || '').toLowerCase()}`">{{ statusText(detailRow.status) }}</span>
        </el-descriptions-item>
        <el-descriptions-item label="活动">{{ detailRow.activityName || '—' }}</el-descriptions-item>
        <el-descriptions-item label="申请单号">{{ detailRow.grantApplyNo || '—' }}</el-descriptions-item>
        <el-descriptions-item label="发放人">{{ detailRow.grantByName || '—' }}</el-descriptions-item>
        <el-descriptions-item label="发放时间">{{ timeText(detailRow.createTime) }}</el-descriptions-item>
        <el-descriptions-item label="过期时间">{{ timeText(detailRow.expireTime) }}</el-descriptions-item>
        <el-descriptions-item label="核销时间">{{ timeText(detailRow.usedTime) }}</el-descriptions-item>
        <el-descriptions-item label="作废人">{{ detailRow.voidUserName || '—' }}</el-descriptions-item>
        <el-descriptions-item label="作废时间">{{ timeText(detailRow.voidTime) }}</el-descriptions-item>
      </el-descriptions>
    </el-dialog>

    <el-dialog v-model="grantVisible" title="发放平台赠券" width="680px" align-center :append-to-body="false">
      <p class="holders__hint">只能选本站点已有的固定金额券。每人按券上的张数发放，有效期从实际发放那天算起。待审核和已发放都计入当天额度。超过上限会直接拒绝。<button type="button" class="holders__rules-link" @click="rulesOpen = !rulesOpen">{{ rulesOpen ? '收起上限说明' : '点击查看上限说明' }}</button></p>
      <div v-show="rulesOpen" class="holders__rules-wrap">
        <ul class="holders__rules">
          <li>合计不超过 <b>{{ capMoney('directMax', 50) }}</b>：提交申请后立即发放。</li>
          <li>合计超过 <b>{{ capMoney('directMax', 50) }}</b>、但不超过 <b>{{ capMoney('batchMax', 1000) }}</b>：进入财务的发券审核，由另一人审核通过后发放。提交人无法审核自己的发券申请。</li>
          <li>单张券面值不超过 <b>{{ capMoney('faceMax', 200) }}</b>。</li>
          <li>单次合计不超过 <b>{{ capMoney('batchMax', 1000) }}</b>。</li>
          <li>同一分销商当天不超过 <b>{{ capMoney('userDayMax', 500) }}</b>。</li>
          <li>同一提交人当天不超过 <b>{{ capMoney('operatorDayMax', 2000) }}</b>。</li>
        </ul>
      </div>
      <label class="holders__field">
        <span>
          分销商
          <el-tooltip content="可多选，一次最多 50 个。每人都会收到同样的券。" placement="top" :show-after="200">
            <el-icon class="holders__tip"><QuestionFilled /></el-icon>
          </el-tooltip>
        </span>
        <AdminDistributorSelect v-model="draft.userIds" multiple placeholder="请选择分销商" />
      </label>
      <label class="holders__field">
        <span>
          优惠券
          <el-tooltip content="选择本站点已有的固定金额券。百分比券要按充值金额计算，这里不能发。新券请先在优惠券管理里创建。" placement="top" :show-after="200">
            <el-icon class="holders__tip"><QuestionFilled /></el-icon>
          </el-tooltip>
        </span>
        <el-select
          v-model="draft.templateIds"
          multiple
          filterable
          collapse-tags
          collapse-tags-tooltip
          placeholder="选择本站点的优惠券"
        >
          <el-option v-for="item in templates" :key="item.id" :label="templateOptionLabel(item)" :value="item.id" />
        </el-select>
      </label>
      <p v-if="!templates.length" class="holders__hint">这个站点还没有固定金额券。请先在「优惠券管理」里创建。</p>
      <ul v-if="pickedTemplates.length" class="holders__picked">
        <li v-for="item in pickedTemplates" :key="item.id">
          <strong>{{ item.name }}</strong>
          <span>
            面值 {{ formatOrderPrice(Number(item.faceValue ?? 0), currencyOf(site)) }}
            · 满 {{ formatOrderPrice(Number(item.useThreshold ?? 0), currencyOf(site)) }} 可用
            · {{ Number(item.quantity ?? 1) }} 张
            · {{ Number(item.validDays ?? 30) }} 天
          </span>
        </li>
      </ul>
      <p v-if="pickedTemplates.length && draft.userIds.length" class="holders__total">
        合计 {{ formatOrderPrice(grantTotal, currencyOf(site)) }}。
        {{ needsAudit ? '超过直接发放额度，提交后到财务的发券审核，由另一人通过。' : '未超过直接发放额度，提交后立即发放。' }}
      </p>
      <label class="holders__field holders__field--top">
        <span class="is-required">原因</span>
        <el-input
          v-model="draft.reason"
          type="textarea"
          maxlength="200"
          show-word-limit
          :rows="3"
          placeholder="例如 补发 3 月充值漏发的券"
        />
      </label>
      <template #footer>
        <el-button @click="grantVisible = false">取消</el-button>
        <el-button type="primary" :loading="granting" @click="grant">{{ needsAudit ? '提交审核' : '发放' }}</el-button>
      </template>
    </el-dialog>
  </section>
</template>

<style scoped>
.holders {
  padding-top: 16px;
}

.holders__bar,
.holders__advanced {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
}

.holders__bar {
  margin-bottom: 12px;
}

.holders__advanced {
  margin-bottom: 16px;
}

.holders__user {
  width: 240px;
}

.holders__coupon {
  width: 220px;
}

.holders__status {
  width: 180px;
}

.holders__toggle {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 0;
  border: 0;
  background: transparent;
  color: #1f2937;
  font-size: 14px;
  line-height: 1;
  cursor: pointer;
}

.holders__toggle .el-icon {
  font-size: 14px;
  transition: transform 0.2s ease;
}

.holders__toggle.is-open .el-icon {
  transform: rotate(180deg);
}

.holders__time {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.holders__time-type {
  width: 118px;
}

.holders__bar :deep(.el-button) {
  margin-left: 0;
}

.holders__grant {
  margin-left: 4px;
}

.holders__tag {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 52px;
  height: 22px;
  padding: 0 8px;
  border-radius: 4px;
  background: #f2f4f7;
  color: #344054;
  font-size: 12px;
  line-height: 1;
  white-space: nowrap;
}

.holders__tag.is-source-recharge {
  color: #175cd3;
  background: #eff4ff;
}

.holders__tag.is-source-join {
  color: #087443;
  background: #ecfdf3;
}

.holders__tag.is-source-manual {
  color: #6941c6;
  background: #f4f3ff;
}

.holders__tag.is-available {
  color: #047857;
  background: #ecfdf3;
}

.holders__tag.is-used {
  color: #175cd3;
  background: #eff4ff;
}

.holders__tag.is-expired {
  color: #b54708;
  background: #fffaeb;
}

.holders__tag.is-invalid {
  color: #b42318;
  background: #fef3f2;
}

.holders__pager {
  display: flex;
  justify-content: flex-end;
  margin-top: 14px;
}

.holders__empty {
  padding: 28px 0;
  color: #667085;
}

.holders__empty strong {
  display: block;
  margin-bottom: 6px;
  color: #1a1a1a;
}

.holders__hint {
  margin: 0 0 8px;
  color: #667085;
  font-size: 13px;
  line-height: 1.5;
}

.holders__rules-link {
  margin: 0 0 0 4px;
  padding: 0;
  border: 0;
  background: transparent;
  color: #2563eb;
  font: inherit;
  line-height: inherit;
  cursor: pointer;
}

.holders__rules-wrap {
  margin: 8px 0 16px;
}

.holders__rules {
  margin: 0;
  padding-left: 18px;
  color: #344054;
  font-size: 13px;
  line-height: 1.7;
}

.holders__field {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 12px;
}

.holders__field--top {
  align-items: flex-start;
}

.holders__field--top > span {
  padding-top: 6px;
}

.holders__field > span.is-required::before {
  content: "*";
  margin-right: 4px;
  color: #f56c6c;
}

.holders__total {
  margin: 0 0 12px 108px;
  color: #b54708;
  font-size: 13px;
  line-height: 1.5;
}

.holders__field > span {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  gap: 4px;
  width: 96px;
  color: #344054;
  text-align: right;
}

.holders__tip {
  color: #94a3b8;
  font-size: 14px;
  cursor: help;
}

.holders__field .el-select,
.holders__field .el-input,
.holders__field .el-textarea,
.holders__field .el-input-number {
  flex: 1;
}

.holders__picked {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0 0 12px 108px;
  padding: 0;
  list-style: none;
}

.holders__picked li {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 8px 12px;
  border: 1px solid #d0d5dd;
  border-radius: 8px;
  background: #f9fafb;
}

.holders__picked strong {
  color: #1d2939;
  font-size: 13px;
  font-weight: 600;
}

.holders__picked span {
  color: #667085;
  font-size: 12px;
  line-height: 1.5;
}
</style>
