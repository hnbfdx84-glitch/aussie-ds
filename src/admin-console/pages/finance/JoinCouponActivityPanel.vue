<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { QuestionFilled } from '@element-plus/icons-vue'
import request from '@/utils/request'
import { formatOrderPrice } from '@/utils/orderPrice'

const loading = ref(false)
const saving = ref(false)
const voiding = ref(false)
const reissuing = ref(false)
const editing = ref(false)
const props = defineProps<{ site: string }>()
const pageNum = ref(1)
const pageSize = ref(10)
const total = ref(0)
const rows = ref<any[]>([])
const templates = ref<any[]>([])
const form = reactive<any>({
  id: null as number | null,
  name: '',
  enabled: false,
  timeMode: 'FOREVER',
  startTime: '',
  endTime: '',
  tiers: [] as any[],
  status: '',
  stats: null as any,
})

const statusText: Record<string, string> = {
  DISABLED: '已停用',
  UNCONFIGURED: '未配置',
  NOT_STARTED: '未开始',
  RUNNING: '进行中',
  ENDED: '已结束',
}

const statusLabel = computed(() => statusText[form.status] || form.status || '未配置')
const statusTone = computed(() => {
  if (form.status === 'RUNNING') return 'is-live'
  if (form.status === 'NOT_STARTED') return 'is-soon'
  return 'is-off'
})
const availableCount = computed(() => Number(form.stats?.availableCount || 0))
const voidCount = computed(() => Number(form.stats?.voidCount || 0))

function rateText(rate?: number) {
  return `${(Number(rate ?? 0) * 100).toFixed(2)}%`
}

function pageOf(res: any) {
  const data = res?.data ?? res
  return {
    total: Number(data?.total ?? 0),
    records: (data?.records || data?.list || []) as any[],
  }
}

function currencyOf(value?: string) {
  const map: Record<string, string> = { AU: 'AUD', US: 'USD', UK: 'GBP', EU: 'EUR' }
  return map[value || ''] || 'AUD'
}

function money(amount?: number, currency?: string) {
  return formatOrderPrice(amount ?? 0, currency || currencyOf(props.site))
}

function timeText(value?: string) {
  if (!value) return '—'
  return String(value).replace('T', ' ').slice(0, 19)
}

function activityTime(row: any) {
  if (row?.timeMode === 'FOREVER') return '永久'
  return `${timeText(row?.startTime)} ~ ${timeText(row?.endTime)}`
}

function thresholdText(amount?: number, currency?: string) {
  if (!amount || Number(amount) <= 0) return '无门槛'
  return `满 ${money(amount, currency)}`
}

function templateLabel(template: any) {
  if (!template) return ''
  return `${template.name} · ${money(template.faceValue, currencyOf(template.site || props.site))}`
}

function blankTier() {
  return {
    couponSource: templates.value.length ? 'select' : 'create',
    templateId: undefined,
    templateName: '',
    faceMode: 'FIXED',
    faceValue: 19.9,
    useThreshold: 0,
    quantity: 1,
    perUserLimit: 1,
    validDays: 365,
  }
}

function applyTemplate(tier: any) {
  const template = templates.value.find((item) => item.id === tier.templateId)
  if (!template) return
  tier.faceMode = 'FIXED'
  tier.faceValue = template.faceValue
  tier.useThreshold = template.useThreshold
  tier.validDays = template.validDays
  tier.quantity = 1
  tier.perUserLimit = 1
  tier.templateName = template.name
}

function setCouponSource(tier: any, source: 'select' | 'create') {
  tier.couponSource = source
  if (source === 'create') {
    tier.templateId = undefined
    tier.templateName = ''
    tier.faceMode = 'FIXED'
  } else if (tier.templateId) {
    applyTemplate(tier)
  }
}

function applyActivity(activity: any) {
  form.id = activity?.id ?? null
  form.name = activity?.name || ''
  form.enabled = !!activity?.enabled
  form.timeMode = activity?.timeMode === 'RANGE' ? 'RANGE' : 'FOREVER'
  form.startTime = activity?.startTime || ''
  form.endTime = activity?.endTime || ''
  form.status = activity?.status || ''
  form.stats = activity?.stats || null
  const saved = (activity?.tiers || []).slice(0, 1).map((tier: any) => ({
    ...tier,
    faceMode: 'FIXED',
    quantity: 1,
    perUserLimit: 1,
    couponSource: tier.templateId ? 'select' : 'create',
    templateName: tier.templateName || '',
  }))
  form.tiers = saved.length ? saved : [blankTier()]
}

async function loadTemplates() {
  const res: any = await request.get('/adminapi/admin/wallet/join-activity/templates', {
    params: { site: props.site },
  })
  const data = res?.data ?? res
  templates.value = Array.isArray(data) ? data : (data?.records || [])
}

async function loadPage() {
  const res: any = await request.get('/adminapi/admin/wallet/join-activity/page', {
    params: { site: props.site, pageNum: pageNum.value, pageSize: pageSize.value },
  })
  const page = pageOf(res)
  if (!page.records.length && page.total > 0 && pageNum.value > 1) {
    pageNum.value = Math.max(1, Math.ceil(page.total / pageSize.value))
    return loadPage()
  }
  rows.value = page.records
  total.value = page.total
}

async function reload() {
  loading.value = true
  try {
    await Promise.all([loadPage(), loadTemplates()])
  } finally {
    loading.value = false
  }
}

watch(() => props.site, () => {
  editing.value = false
  pageNum.value = 1
})

function createActivity() {
  applyActivity(null)
  form.enabled = false
  form.timeMode = 'FOREVER'
  form.tiers = [blankTier()]
  editing.value = true
}

async function voidUnusedCoupons() {
  if (!form.id) {
    ElMessage.warning('请先保存活动')
    return
  }
  try {
    await ElMessageBox.confirm(
      '将作废这场活动已发出、尚未使用的券。已使用的券不受影响。作废后不能再支付，也不能恢复。',
      '作废未使用的券',
      { type: 'warning', confirmButtonText: '确认作废', cancelButtonText: '取消' },
    )
  } catch {
    return
  }
  voiding.value = true
  try {
    const res: any = await request.post(`/adminapi/admin/wallet/activity/${form.id}/invalidate-unused`)
    const data = res?.data ?? res
    const voided = Number(data?.voided ?? 0)
    ElMessage.success(voided > 0 ? `已作废 ${voided} 张` : '没有未使用的券')
    await editActivity(form.id)
  } finally {
    voiding.value = false
  }
}

function reissueText(data: any) {
  const issued = Number(data?.issuedCount ?? 0)
  const sources = Number(data?.reissuedCount ?? 0)
  const used = Number(data?.skippedUsed ?? 0)
  const available = Number(data?.skippedAvailable ?? 0)
  const rules = Number(data?.skippedRules ?? 0)
  const parts = [`已重新发出 ${issued} 张，涉及 ${sources} 人`]
  if (used) parts.push(`已使用未重发 ${used} 人`)
  if (available) parts.push(`还有可用券未重发 ${available} 人`)
  if (rules) parts.push(`按当前规则发不出 ${rules} 人`)
  return `${parts.join('。')}。`
}

async function reissueCoupons() {
  if (!form.id) return
  try {
    await ElMessageBox.confirm(
      '按已保存的当前券，给券已经全部作废的分销商再发一次。这一步不会作废还可用的券，已使用的不重发。',
      '重新发放',
      { type: 'warning', confirmButtonText: '确认发放', cancelButtonText: '取消' },
    )
  } catch {
    return
  }
  reissuing.value = true
  try {
    const res: any = await request.post(`/adminapi/admin/wallet/activity/${form.id}/reissue`)
    ElMessage.success(reissueText(res?.data ?? res))
    await editActivity(form.id)
  } finally {
    reissuing.value = false
  }
}

async function editActivity(id: number) {
  const res: any = await request.get('/adminapi/admin/wallet/join-activity', { params: { site: props.site, id } })
  const data = res?.data ?? res
  if (Array.isArray(data?.templates)) templates.value = data.templates
  applyActivity(data?.activity)
  editing.value = true
}

function backToList() {
  editing.value = false
  void reload()
}

async function save() {
  if (!String(form.name || '').trim()) {
    ElMessage.warning('请填写活动名称')
    return
  }
  if (form.enabled && form.timeMode === 'RANGE' && (!form.startTime || !form.endTime)) {
    ElMessage.warning('启用时间段活动时，请填写开始和结束时间')
    return
  }
  if (!form.tiers.length) {
    form.tiers = [blankTier()]
  }
  const tier = form.tiers[0]
  if (tier.couponSource === 'select' && !tier.templateId) {
    ElMessage.warning('请选择优惠券')
    return
  }
  if (tier.couponSource !== 'select' && !String(tier.templateName || '').trim()) {
    ElMessage.warning('请填写优惠券名称')
    return
  }
  saving.value = true
  try {
    const res: any = await request.post('/adminapi/admin/wallet/join-activity', {
      id: form.id,
      site: props.site,
      name: String(form.name).trim(),
      enabled: form.enabled,
      timeMode: form.timeMode,
      startTime: form.timeMode === 'FOREVER' ? null : (form.startTime || null),
      endTime: form.timeMode === 'FOREVER' ? null : (form.endTime || null),
      tiers: [{
        id: tier.id,
        templateId: tier.couponSource === 'select' ? tier.templateId : null,
        templateName: tier.couponSource === 'select' ? null : String(tier.templateName || '').trim(),
        faceMode: 'FIXED',
        faceValue: tier.faceValue,
        useThreshold: tier.useThreshold,
        quantity: 1,
        perUserLimit: 1,
        validDays: tier.validDays,
      }],
    })
    const data = res?.data ?? res
    if (Array.isArray(data?.templates)) templates.value = data.templates
    applyActivity(data?.activity)
    ElMessage.success('已保存')
  } finally {
    saving.value = false
  }
}

async function removeActivity(row: any) {
  try {
    await ElMessageBox.confirm(`删除入驻活动「${row.name}」？已经发过券的不能删。`, '删除活动', { type: 'warning' })
  } catch {
    return
  }
  await request.delete(`/adminapi/admin/wallet/activity/${row.id}`)
  ElMessage.success('已删除')
  await reload()
}

defineExpose({
  reload,
  createActivity,
  editing,
  backToList,
  save,
  voidUnusedCoupons,
  reissueCoupons,
  saving,
  voiding,
  reissuing,
  availableCount,
  voidCount,
})
</script>

<template>
  <section v-if="!editing" class="sheet">
    <el-table v-loading="loading" :data="rows" stripe>
      <el-table-column prop="name" label="活动名称" min-width="160" />
      <el-table-column label="状态" width="100" align="center">
        <template #default="{ row }">
          <span class="chip" :class="row.status === 'RUNNING' ? 'is-live' : row.status === 'NOT_STARTED' ? 'is-soon' : 'is-off'">{{ statusText[row.status] || row.status || '未配置' }}</span>
        </template>
      </el-table-column>
      <el-table-column label="活动时间" min-width="320">
        <template #default="{ row }">{{ activityTime(row) }}</template>
      </el-table-column>
      <el-table-column label="发放方式" width="140">
        <template #default>单笔</template>
      </el-table-column>
      <el-table-column label="操作" width="120" align="center">
        <template #default="{ row }">
          <button type="button" class="link-text" @click="editActivity(row.id)">编辑</button>
          <button type="button" class="link-danger" @click="removeActivity(row)">删除</button>
        </template>
      </el-table-column>
      <template #empty>
        <div class="join-empty">
          <strong>还没有入驻活动</strong>
          <p>可以先建好几场，只要启用后的时间不重叠。券在活动里一起配，每个用户只发一次。</p>
          <el-button type="primary" @click="createActivity">新建入驻活动</el-button>
        </div>
      </template>
    </el-table>
    <div v-if="total > 0" class="sheet-pager">
      <el-pagination
        layout="total, sizes, prev, pager, next"
        :current-page="pageNum"
        :page-size="pageSize"
        :total="total"
        :page-sizes="[10, 20, 50]"
        @current-change="(page: number) => { pageNum = page; void reload() }"
        @size-change="(size: number) => { pageSize = size; pageNum = 1; void reload() }"
      />
    </div>
  </section>

  <div v-else class="tab-body" v-loading="saving">
    <section class="metrics">
      <article class="is-green">
        <span>已发放</span>
        <div>
          <b>{{ form.stats?.issuedCount ?? 0 }}</b>
          <em>面额 {{ money(form.stats?.issuedFace) }}</em>
        </div>
      </article>
      <article class="is-indigo">
        <span>使用率</span>
        <div>
          <b>{{ rateText(form.stats?.usageRate) }}</b>
          <em>已用 {{ form.stats?.usedCount ?? 0 }} · 可用 {{ form.stats?.availableCount ?? 0 }} · 作废 {{ form.stats?.voidCount ?? 0 }}</em>
        </div>
      </article>
      <article class="is-amber">
        <span>实际抵扣</span>
        <div>
          <b>{{ money(form.stats?.deductAmount) }}</b>
          <em>已核销 {{ money(form.stats?.usedFace) }} · 仍可用 {{ money(form.stats?.availableFace) }}</em>
        </div>
      </article>
      <article class="is-blue">
        <span>仍可用</span>
        <div>
          <b>{{ form.stats?.availableCount ?? 0 }}</b>
          <em>面额 {{ money(form.stats?.availableFace) }}</em>
        </div>
      </article>
    </section>

    <div class="editor">
      <aside class="rules">
        <div class="enable">
          <span>当前活动状态</span>
          <span class="chip" :class="statusTone">{{ statusLabel }}</span>
        </div>
        <section class="block">
          <div class="enable">
            <strong>{{ form.enabled ? '活动启用中' : '活动已停用' }}</strong>
            <el-switch v-model="form.enabled" />
          </div>
          <p class="hint">同一站点可以备多场。启用且时间重叠时不能保存。停用后，新支付的入驻费只开通，不发券。</p>
        </section>
        <section class="block">
          <h3>活动名称</h3>
          <label class="field">
            <el-input v-model="form.name" maxlength="40" placeholder="例如 入驻抵扣券" />
          </label>
        </section>
        <section class="block">
          <h3>活动时间类型</h3>
          <label class="field">
            <el-radio-group v-model="form.timeMode">
              <el-radio value="RANGE">时间段</el-radio>
              <el-radio value="FOREVER">永久</el-radio>
            </el-radio-group>
          </label>
          <template v-if="form.timeMode === 'RANGE'">
            <label class="field">
              <span>开始</span>
              <el-date-picker v-model="form.startTime" type="datetime" value-format="YYYY-MM-DDTHH:mm:ss" placeholder="选择开始时间" />
            </label>
            <label class="field">
              <span>结束</span>
              <el-date-picker v-model="form.endTime" type="datetime" value-format="YYYY-MM-DDTHH:mm:ss" placeholder="选择结束时间" />
            </label>
          </template>
          <p v-else class="hint">启用后一直有效，直到停用。启用中的永久活动不能和另一场已启用的入驻活动同时存在。</p>
        </section>
        <section class="block">
          <h3>发放方式</h3>
          <div class="choice is-on">
            <strong>单笔</strong>
            <span>支付入驻费成功后发放这张券，每个用户只发一次</span>
          </div>
        </section>
      </aside>

      <section class="tiers">
        <div class="tiers__bar">
          <div>
            <h3>优惠券</h3>
            <p>可以选已有的固定金额券，也可以在这里新建。面额按填写的金额发放，不跟实付入驻费走。</p>
          </div>
        </div>
        <article v-if="form.tiers[0]" class="tier-card">
          <div class="fields">
            <label class="field">
              <span>优惠券</span>
              <el-radio-group :model-value="form.tiers[0].couponSource" @change="setCouponSource(form.tiers[0], $event)">
                <el-radio value="select">选择已有</el-radio>
                <el-radio value="create">新建</el-radio>
              </el-radio-group>
            </label>
            <label v-if="form.tiers[0].couponSource === 'select'" class="field">
              <span>选择</span>
              <el-select v-model="form.tiers[0].templateId" placeholder="选择本站点的固定金额券" filterable @change="applyTemplate(form.tiers[0])">
                <el-option v-for="item in templates" :key="item.id" :label="templateLabel(item)" :value="item.id" />
              </el-select>
            </label>
            <label v-else class="field">
              <span>券名称</span>
              <el-input v-model="form.tiers[0].templateName" maxlength="40" placeholder="例如 入驻抵扣券" />
            </label>
            <label class="field">
              <span>
                面值算法
                <el-tooltip content="入驻赠券只按固定金额发放。面额就是填写的金额。" placement="top" :show-after="200">
                  <el-icon class="field-tip"><QuestionFilled /></el-icon>
                </el-tooltip>
              </span>
              <el-select model-value="FIXED" disabled>
                <el-option label="固定金额" value="FIXED" />
              </el-select>
            </label>
            <label class="field">
              <span>面值金额</span>
              <el-input-number v-model="form.tiers[0].faceValue" :min="0.01" :precision="2" :disabled="form.tiers[0].couponSource === 'select'" controls-position="right" />
            </label>
            <label class="field">
              <span>使用门槛</span>
              <el-input-number v-model="form.tiers[0].useThreshold" :min="0" :precision="2" :disabled="form.tiers[0].couponSource === 'select'" controls-position="right" />
            </label>
            <label class="field">
              <span>张数</span>
              <el-input-number v-model="form.tiers[0].quantity" :min="1" :max="1" disabled controls-position="right" />
            </label>
            <label class="field">
              <span>有效天数</span>
              <el-input-number v-model="form.tiers[0].validDays" :min="1" :disabled="form.tiers[0].couponSource === 'select'" controls-position="right" />
            </label>
            <label class="field">
              <span>
                每人上限
                <el-tooltip content="每个用户在这场入驻活动里最多获得 1 次，固定为 1，不支持修改。" placement="top" :show-after="200">
                  <el-icon class="field-tip"><QuestionFilled /></el-icon>
                </el-tooltip>
              </span>
              <el-input-number v-model="form.tiers[0].perUserLimit" :min="1" :max="1" disabled controls-position="right" />
            </label>
          </div>
        </article>
      </section>
    </div>
  </div>
</template>

<style scoped>
.sheet,
.tier-card,
.tier-empty,
.join-empty {
  background: #fff;
  border: 1px solid #e6ebf5;
  border-radius: 12px;
}

.sheet {
  margin-top: 12px;
  padding: 8px 8px 4px;
}

.sheet-pager {
  display: flex;
  justify-content: flex-end;
  padding: 12px 8px;
}

.join-empty {
  padding: 36px 20px;
  text-align: center;

  strong {
    display: block;
    font-size: 14px;
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  p {
    margin: 6px 0 16px;
    font-size: 13px;
    color: #64748b;
  }
}

.tab-body {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-top: 6px;
}

.metrics {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 16px;
}

.metrics article {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 18px 20px;
  background: #fff;
  border: 1px solid #e6ebf5;
  border-radius: 12px;

  > span {
    flex-shrink: 0;
    font-size: 14px;
    color: #64748b;
  }

  > div {
    min-width: 0;
    text-align: right;
  }

  b {
    display: block;
    font-size: 24px;
    font-weight: 600;
    line-height: 1.2;
    font-variant-numeric: tabular-nums;
    color: #1a1a1a;
  }

  em {
    display: block;
    margin-top: 4px;
    font-size: 13px;
    font-style: normal;
    line-height: 1.45;
    color: #94a3b8;
  }

  &.is-green {
    background: #f0fdf4;
    border-color: #86efac;

    > span,
    b { color: #15803d; }
  }

  &.is-blue {
    background: #f0f9ff;
    border-color: #7dd3fc;

    > span,
    b { color: #0369a1; }
  }

  &.is-indigo {
    background: #eef2ff;
    border-color: #a5b4fc;

    > span,
    b { color: #4338ca; }
  }

  &.is-amber {
    background: #fffbeb;
    border-color: #fcd34d;

    > span,
    b { color: #b45309; }
  }
}

.editor {
  display: grid;
  grid-template-columns: 340px minmax(0, 1fr);
  gap: 16px;
  align-items: start;
}

.rules {
  display: flex;
  flex-direction: column;
  gap: 1px;

  > .enable,
  .block {
    margin: 0;
    padding: 12px 14px;
    background: #fff;
    border: 1px solid #e6ebf5;
    border-radius: 12px;
  }

  .block h3 {
    margin-bottom: 8px;
  }

  .choice + .choice {
    margin-top: 6px;
  }

  .field + .field {
    margin-top: 8px;
  }

  .hint {
    margin-top: 4px;
  }
}

.enable {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;

  strong {
    font-size: 14px;
    font-weight: 600;
    color: var(--el-text-color-primary);
  }
}

.chip {
  display: inline-flex;
  align-items: center;
  height: 28px;
  padding: 0 10px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 500;

  &.is-live {
    background: #e8f8ef;
    color: #047857;
  }

  &.is-soon {
    background: #fff4e5;
    color: #c2410c;
  }

  &.is-off {
    background: #eef1f6;
    color: #64748b;
  }
}

.block h3 {
  margin: 0 0 12px;
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.choice {
  display: block;
  width: 100%;
  padding: 8px 12px;
  border: 1px solid #e6ebf5;
  border-radius: 10px;
  background: #fff;
  text-align: left;

  strong,
  span {
    display: block;
  }

  strong {
    font-size: 14px;
    font-weight: 500;
    color: var(--el-text-color-primary);
  }

  span {
    margin-top: 2px;
    font-size: 13px;
    line-height: 1.45;
    color: #64748b;
  }

  &.is-on {
    border-color: #2826c7;
    background: #f4f4fc;

    strong {
      color: #2826c7;
    }
  }
}

.field {
  display: flex;
  align-items: center;
  gap: 12px;

  > span:first-child {
    width: 78px;
    flex-shrink: 0;
    font-size: 14px;
    line-height: 1.4;
    text-align: right;
    color: var(--el-text-color-regular);
  }
}

.field :deep(.el-radio-group),
.field :deep(.el-select),
.field :deep(.el-date-editor),
.field :deep(.el-input) {
  flex: 1;
  width: auto;
  min-width: 0;
}

.hint {
  margin: 8px 0 0;
  font-size: 14px;
  line-height: 1.45;
  color: #c70230;
}

.tiers {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.tiers__bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 2px 2px 4px;

  h3 {
    margin: 0;
    font-size: 14px;
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  p {
    margin: 4px 0 0;
    font-size: 13px;
    line-height: 1.5;
    color: #64748b;
  }
}

.tier-card {
  padding: 20px 24px 22px;
}

.tier-card .fields {
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px 40px;
}

.tier-card .field {
  display: grid;
  grid-template-columns: 96px minmax(0, 1fr);
  align-items: center;
  column-gap: 12px;
  min-width: 0;
}

.tier-card .field > span:first-child {
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  gap: 4px;
  width: 96px;
}

.field-tip {
  color: #94a3b8;
  font-size: 14px;
  cursor: help;
}

.tier-card .field :deep(.el-select),
.tier-card .field :deep(.el-input),
.tier-card .field :deep(.el-input-number) {
  width: 100%;
  max-width: 100%;
  min-width: 0;
}

.tier-card .field :deep(.el-input-number .el-input) {
  width: 100%;
}

.tier-card .field :deep(.el-radio-group) {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 16px;
  min-width: 0;
}

.tier-empty {
  padding: 36px 20px;
  text-align: center;

  strong {
    display: block;
    font-size: 14px;
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  p {
    margin: 6px 0 16px;
    font-size: 13px;
    color: #64748b;
  }
}

.tier-card__head {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 8px;
}

.tier-no {
  display: grid;
  width: 36px;
  height: 36px;
  place-items: center;
  flex-shrink: 0;
  border-radius: 10px;
  background: #d2ff40;
  color: #141b2e;
  font-size: 14px;
  font-weight: 600;
}

.tier-card__title {
  min-width: 0;
  flex: 1;

  strong,
  span {
    display: block;
  }

  strong {
    font-size: 14px;
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  span {
    margin-top: 2px;
    font-size: 13px;
    color: #64748b;
  }
}

.fields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px 16px;
}

.btn-lime {
  --el-button-bg-color: #d2ff40;
  --el-button-border-color: #d2ff40;
  --el-button-text-color: #141b2e;
  --el-button-hover-bg-color: #c6f230;
  --el-button-hover-border-color: #c6f230;
  --el-button-hover-text-color: #141b2e;
}

.link-text,
.link-danger {
  border: 0;
  background: transparent;
  font-size: 14px;
  cursor: pointer;
}

.link-text {
  margin-right: 8px;
  color: var(--el-color-primary);
}

.link-danger {
  color: #be123c;
}

@media (max-width: 1100px) {
  .metrics,
  .editor,
  .tier-card .fields {
    grid-template-columns: 1fr;
  }
}
</style>
