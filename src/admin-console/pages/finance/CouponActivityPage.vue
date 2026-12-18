<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { QuestionFilled } from '@element-plus/icons-vue'
import AdminPageShell from '@/admin-console/components/AdminPageShell.vue'
import JoinCouponActivityPanel from '@/admin-console/pages/finance/JoinCouponActivityPanel.vue'
import CouponHolderPanel from '@/admin-console/pages/finance/CouponHolderPanel.vue'
import DateTimeRangePicker from '@/components/DateTimeRangePicker.vue'
import request from '@/utils/request'
import { listUserIncludeAdmin, type CsManagerOption } from '@/admin-console/api/user'
import { formatOrderPrice } from '@/utils/orderPrice'

const FINANCE_ROLE = 'ROLE_FINANCE_SPECIALIST'
const ADMIN_ROLE = 'ROLE_SUPER_ADMIN'
const view = ref<'config' | 'coupons' | 'join' | 'history' | 'holders'>('config')
const joinPanel = ref<{
  reload: () => void
  createActivity: () => void
  backToList: () => void
  save: () => void
  voidUnusedCoupons: () => void
  reissueCoupons: () => void
  editing: boolean
  saving: boolean
  voiding: boolean
  reissuing: boolean
  availableCount: number
  voidCount: number
} | null>(null)
const editing = ref(false)
const saving = ref(false)
const voiding = ref(false)
const reissuing = ref(false)
const couponVisible = ref(false)
const historyVisible = ref(false)
const historyRow = ref<any>(null)
const historyLoading = ref(false)
const historyPageNum = ref(1)
const historyPageSize = ref(10)
const historyTotal = ref(0)
const historyQuery = reactive({
  name: '',
  source: '',
  operator: '',
  enabled: '',
  grantMode: '',
  timeRange: [] as string[],
})
let historyRequest = 0
const activityLoading = ref(false)
const activityPageNum = ref(1)
const activityPageSize = ref(10)
const activityTotal = ref(0)
let activityRequest = 0
const templateLoading = ref(false)
const templatePageNum = ref(1)
const templatePageSize = ref(10)
const templateTotal = ref(0)
let templateRequest = 0
const templateOptions = ref<any[]>([])
const couponSaving = ref(false)
const couponDraft = reactive({
  id: null as number | null,
  name: '',
  faceMode: 'FIXED',
  faceValue: 100,
  useThreshold: 0,
  quantity: 1,
  validDays: 30,
  splitDenoms: '',
  splitThreshold: undefined as number | undefined,
})
const notifyUsers = ref<CsManagerOption[]>([])

function uniqueUsers(users: CsManagerOption[]) {
  const seen = new Set<number>()
  return users.filter((user) => {
    if (seen.has(user.userId)) return false
    seen.add(user.userId)
    return true
  })
}

const notifyGroups = computed(() => {
  const financeIds = new Set(
    notifyUsers.value.filter((user) => user.roleCode === FINANCE_ROLE).map((user) => user.userId),
  )
  return [
    {
      key: 'admin',
      label: '管理员',
      mark: '管',
      tone: 'is-admin',
      users: uniqueUsers(notifyUsers.value.filter((user) =>
        (user.adminFlag === 1 || user.roleCode === ADMIN_ROLE) && !financeIds.has(user.userId),
      )),
    },
    {
      key: 'finance',
      label: '财务专员',
      mark: '财',
      tone: 'is-finance',
      users: uniqueUsers(notifyUsers.value.filter((user) => user.roleCode === FINANCE_ROLE)),
    },
  ].filter((group) => group.users.length > 0)
})
const form = reactive<any>({
  id: null as number | null,
  site: 'AU',
  name: '',
  currency: 'AUD',
  activities: [] as any[],
  enabled: false,
  timeMode: 'RANGE',
  startTime: '',
  endTime: '',
  grantMode: 'SINGLE',
  cumulativePeriod: 'MONTH',
  financeUserIds: [] as number[],
  tiers: [] as any[],
  templates: [] as any[],
  status: '',
  stats: null as any,
  history: [] as any[],
})

const statusText = computed(() => {
  const map: Record<string, string> = {
    DISABLED: '已停用',
    UNCONFIGURED: '未配置',
    NOT_STARTED: '未开始',
    RUNNING: '进行中',
    ENDED: '已结束',
  }
  return map[form.status] || form.status || '未配置'
})

const statusTone = computed(() => {
  if (form.status === 'RUNNING') return 'is-live'
  if (form.status === 'NOT_STARTED') return 'is-soon'
  return 'is-off'
})

function tierHeadline(tier: any) {
  const face = tier.faceMode === 'PERCENT' ? `${tier.faceValue ?? 0}%` : money(tier.faceValue)
  return `满 ${money(tier.minAmount)} 送 ${face}`
}

function money(amount?: number) {
  return formatOrderPrice(Number(amount ?? 0), form.currency || 'AUD')
}

function rateText(rate?: number) {
  return `${(Number(rate ?? 0) * 100).toFixed(2)}%`
}

function timeText(value?: string) {
  if (!value) return '—'
  return String(value).replace('T', ' ').slice(0, 19)
}

function financeLabel(user: CsManagerOption) {
  const name = user.nickname || user.username || String(user.userId)
  return user.email ? `${name}（${user.email}）` : name
}

function modeText(mode?: string) {
  return mode === 'CUMULATIVE' ? '累计' : '单笔'
}

function periodText(period?: string) {
  if (period === 'MONTH') return '自然月'
  if (period === 'ACTIVITY') return '活动期'
  if (period === 'FOREVER') return '永久'
  return '—'
}

function blankActivity() {
  form.id = null
  form.name = ''
  form.enabled = false
  form.timeMode = 'RANGE'
  form.startTime = ''
  form.endTime = ''
  form.grantMode = 'SINGLE'
  form.cumulativePeriod = 'MONTH'
  form.financeUserIds = []
  form.tiers = []
  form.status = 'UNCONFIGURED'
  form.stats = null
}

function currencyOf(site?: string) {
  const map: Record<string, string> = { AU: 'AUD', US: 'USD', UK: 'GBP', EU: 'EUR' }
  return map[site || ''] || 'AUD'
}

function pagePayload(res: any) {
  const data = res?.data ?? res
  return {
    total: Number(data?.total ?? 0),
    records: (data?.records || data?.list || []) as any[],
  }
}

function applyActivity(activity: any) {
  const templates = templateOptions.value
  form.id = activity.id
  form.name = activity.name || ''
  form.enabled = !!activity.enabled
  form.timeMode = activity.timeMode === 'FOREVER' ? 'FOREVER' : 'RANGE'
  form.startTime = activity.startTime || ''
  form.endTime = activity.endTime || ''
  form.grantMode = activity.grantMode || 'SINGLE'
  form.cumulativePeriod = activity.cumulativePeriod || 'MONTH'
  form.financeUserIds = activity.financeUserIds || []
  form.status = activity.status || 'UNCONFIGURED'
  form.stats = activity.stats || null
  form.tiers = (activity.tiers || []).map((tier: any) => {
    const template = templates.find((item: any) => item.id === tier.templateId)
    return {
      ...tier,
      splitDenoms: tier.splitDenoms || '',
      couponSource: tier.templateId ? 'select' : 'create',
      templateName: template?.name || '',
    }
  })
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
    await load(form.id)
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
  const parts = [`已重新发出 ${issued} 张，涉及 ${sources} 笔`]
  if (used) parts.push(`已使用未重发 ${used} 笔`)
  if (available) parts.push(`还有可用券未重发 ${available} 笔`)
  if (rules) parts.push(`按当前规则发不出 ${rules} 笔`)
  return `${parts.join('。')}。`
}

async function reissueCoupons() {
  if (!form.id) return
  try {
    await ElMessageBox.confirm(
      '按已保存的当前规则，重新给符合当前活动规则，并且券已经作废的充值再重新发一次券。',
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
    await load(form.id)
  } finally {
    reissuing.value = false
  }
}

const couponOpsEditing = computed(() => view.value === 'join'
  ? Boolean(joinPanel.value?.editing)
  : view.value === 'config' && editing.value)
const opsVoid = computed(() => view.value === 'join'
  ? Number(joinPanel.value?.voidCount || 0)
  : Number(form.stats?.voidCount || 0))
const opsVoiding = computed(() => view.value === 'join' ? Boolean(joinPanel.value?.voiding) : voiding.value)
const opsReissuing = computed(() => view.value === 'join' ? Boolean(joinPanel.value?.reissuing) : reissuing.value)

function runVoidUnused() {
  if (view.value === 'join') {
    void joinPanel.value?.voidUnusedCoupons()
    return
  }
  void voidUnusedCoupons()
}

function runReissue() {
  if (view.value === 'join') {
    void joinPanel.value?.reissueCoupons()
    return
  }
  void reissueCoupons()
}

async function load(activityId?: number) {
  if (!activityId) {
    editing.value = false
    await loadActivities()
    return
  }
  const res: any = await request.get('/adminapi/admin/wallet/activity', {
    params: { site: form.site, id: activityId },
  })
  const data = res?.data ?? res
  form.currency = data.currency || currencyOf(form.site)
  if (!data.activity) return
  await loadTemplateOptions()
  applyActivity(data.activity)
  editing.value = true
  view.value = 'config'
}

async function loadActivities() {
  const requestId = ++activityRequest
  const site = form.site
  const pageNum = activityPageNum.value
  const pageSize = activityPageSize.value
  form.currency = currencyOf(site)
  activityLoading.value = true
  try {
    const res: any = await request.get('/adminapi/admin/wallet/activity/page', {
      params: { site, pageNum, pageSize },
    })
    if (requestId !== activityRequest) return
    const page = pagePayload(res)
    if (!page.records.length && page.total > 0 && pageNum > 1) {
      activityPageNum.value = Math.max(1, Math.ceil(page.total / pageSize))
      void loadActivities()
      return
    }
    form.activities = page.records
    activityTotal.value = page.total
  } finally {
    if (requestId === activityRequest) activityLoading.value = false
  }
}

async function loadTemplates() {
  const requestId = ++templateRequest
  const site = form.site
  const pageNum = templatePageNum.value
  const pageSize = templatePageSize.value
  form.currency = currencyOf(site)
  templateLoading.value = true
  try {
    const res: any = await request.get('/adminapi/admin/wallet/coupon-template', {
      params: { site, pageNum, pageSize },
    })
    if (requestId !== templateRequest) return
    const page = pagePayload(res)
    if (!page.records.length && page.total > 0 && pageNum > 1) {
      templatePageNum.value = Math.max(1, Math.ceil(page.total / pageSize))
      void loadTemplates()
      return
    }
    form.templates = page.records
    templateTotal.value = page.total
  } finally {
    if (requestId === templateRequest) templateLoading.value = false
  }
}

async function loadTemplateOptions() {
  const pageSize = 100
  const rows: any[] = []
  let pageNum = 1
  let total = 0
  do {
    const res: any = await request.get('/adminapi/admin/wallet/coupon-template', {
      params: { site: form.site, pageNum, pageSize },
    })
    const page = pagePayload(res)
    total = page.total
    rows.push(...page.records)
    pageNum += 1
  } while (rows.length < total && pageNum <= 20)
  templateOptions.value = rows
}

function createActivity() {
  blankActivity()
  editing.value = true
  void loadTemplateOptions()
}

function backToList() {
  editing.value = false
  activityPageNum.value = 1
  templatePageNum.value = 1
  historyPageNum.value = 1
  void loadCurrent()
}

function loadCurrent() {
  if (view.value === 'coupons') return loadTemplates()
  if (view.value === 'history') return loadHistory()
  if (view.value === 'join') return joinPanel.value?.reload()
  return loadActivities()
}

const historyFiltering = computed(() => Boolean(
  historyQuery.name.trim()
  || historyQuery.source
  || historyQuery.operator.trim()
  || historyQuery.enabled === 'true'
  || historyQuery.enabled === 'false'
  || historyQuery.grantMode
  || historyQuery.timeRange.length,
))

function searchHistory() {
  historyPageNum.value = 1
  void loadHistory()
}

function resetHistory() {
  historyQuery.name = ''
  historyQuery.source = ''
  historyQuery.operator = ''
  historyQuery.enabled = ''
  historyQuery.grantMode = ''
  historyQuery.timeRange = []
  searchHistory()
}

async function loadHistory() {
  const requestId = ++historyRequest
  const site = form.site
  const pageNum = historyPageNum.value
  const pageSize = historyPageSize.value
  form.currency = currencyOf(site)
  historyLoading.value = true
  try {
    const res: any = await request.get('/adminapi/admin/wallet/activity/history', {
      params: {
        site,
        pageNum,
        pageSize,
        name: historyQuery.name.trim() || undefined,
        source: historyQuery.source || undefined,
        operator: historyQuery.operator.trim() || undefined,
        enabled: historyQuery.enabled === 'true' ? true : historyQuery.enabled === 'false' ? false : undefined,
        grantMode: historyQuery.grantMode || undefined,
        startTime: historyQuery.timeRange[0],
        endTime: historyQuery.timeRange[1],
      },
    })
    if (requestId !== historyRequest) return
    const data = res?.data ?? res
    const total = Number(data.total ?? 0)
    const records = data.records || data.list || []
    if (!records.length && total > 0 && pageNum > 1) {
      historyPageNum.value = Math.max(1, Math.ceil(total / pageSize))
      void loadHistory()
      return
    }
    form.history = records
    historyTotal.value = total
  } finally {
    if (requestId === historyRequest) historyLoading.value = false
  }
}

function onHistoryPage(page: number) {
  historyPageNum.value = page
  void loadHistory()
}

function onHistorySize(size: number) {
  historyPageSize.value = size
  historyPageNum.value = 1
  void loadHistory()
}

function onActivityPage(page: number) {
  activityPageNum.value = page
  void loadActivities()
}

function onActivitySize(size: number) {
  activityPageSize.value = size
  activityPageNum.value = 1
  void loadActivities()
}

function onTemplatePage(page: number) {
  templatePageNum.value = page
  void loadTemplates()
}

function onTemplateSize(size: number) {
  templatePageSize.value = size
  templatePageNum.value = 1
  void loadTemplates()
}

async function removeActivity(row: any) {
  try {
    await ElMessageBox.confirm(`删除活动「${row.name}」？已经发过券的不能删。`, '删除活动', { type: 'warning' })
  } catch {
    return
  }
  await request.delete(`/adminapi/admin/wallet/activity/${row.id}`)
  ElMessage.success('已删除')
  await load()
}

function activityTimeText(row: any) {
  if (row?.timeMode === 'FOREVER') return '永久'
  return `${timeText(row?.startTime)} ~ ${timeText(row?.endTime)}`
}

function openHistory(row: any) {
  historyRow.value = row
  historyVisible.value = true
}

function editHistory() {
  const activityId = historyRow.value?.activityId
  historyVisible.value = false
  if (activityId) void load(activityId)
}

function financeNames(ids?: number[]) {
  if (!ids?.length) return '—'
  return ids.map((id) => {
    const user = notifyUsers.value.find((item) => item.userId === id)
    return user ? financeLabel(user) : String(id)
  }).join('、')
}

function historyFace(tier: any) {
  return tier?.faceMode === 'PERCENT' ? `${tier.faceValue ?? 0}%` : money(tier?.faceValue)
}

function historyLimit(tier: any) {
  if (!tier?.repeatable) return '每人一次'
  const limit = Number(tier?.perUserLimit ?? 0)
  return limit > 0 ? `最多 ${limit} 次` : '不限制'
}

function historyEffective(tier: any) {
  if (!tier?.effectiveStart && !tier?.effectiveEnd) return ''
  return `${timeText(tier?.effectiveStart)} ~ ${timeText(tier?.effectiveEnd)}`
}

function historyCards(row: any) {
  if (row?.tiers?.length) {
    return row.tiers.map((tier: any) => ({ ...tier, full: true }))
  }
  if (!row?.tierSummary) return []
  return String(row.tierSummary).split('；').map((part) => {
    const [minAmount, faceMode, faceValue] = part.split('/')
    return { minAmount, faceMode, faceValue, full: false }
  }).filter((tier) => tier.minAmount)
}

function activityStatusText(status?: string) {
  const map: Record<string, string> = {
    DISABLED: '已停用',
    UNCONFIGURED: '未配置',
    NOT_STARTED: '未开始',
    RUNNING: '进行中',
    ENDED: '已结束',
  }
  return map[status || ''] || status || '未配置'
}

function addTier() {
  form.tiers.push({
    couponSource: templateOptions.value.length ? 'select' : 'create',
    templateId: undefined,
    templateName: '',
    minAmount: 100,
    faceMode: 'PERCENT',
    faceValue: 3,
    useThreshold: 300,
    quantity: 1,
    validDays: 30,
    repeatable: true,
    perUserLimit: 0,
    splitDenoms: '',
    splitThreshold: undefined,
  })
}

function templateLabel(template: any) {
  const face = template.faceMode === 'PERCENT' ? `${template.faceValue}%` : money(template.faceValue)
  return `${template.name} · ${face}`
}

function applyTemplate(tier: any) {
  const template = templateOptions.value.find((item: any) => item.id === tier.templateId)
  if (!template) return
  tier.faceMode = template.faceMode
  tier.faceValue = template.faceValue
  tier.useThreshold = template.useThreshold
  tier.validDays = template.validDays
  tier.quantity = template.quantity
  tier.splitThreshold = template.splitThreshold
  tier.splitDenoms = template.splitDenoms || ''
  tier.templateName = template.name
}

function couponInUse(row: any) {
  return Boolean(row?.activityNames)
}

function resetCouponDraft() {
  couponDraft.id = null
  couponDraft.name = ''
  couponDraft.faceMode = 'FIXED'
  couponDraft.faceValue = 100
  couponDraft.useThreshold = 0
  couponDraft.quantity = 1
  couponDraft.validDays = 30
  couponDraft.splitDenoms = ''
  couponDraft.splitThreshold = undefined
}

function openCoupon() {
  resetCouponDraft()
  couponVisible.value = true
}

function editCoupon(row: any) {
  if (couponInUse(row)) return
  couponDraft.id = row.id
  couponDraft.name = row.name || ''
  couponDraft.faceMode = row.faceMode === 'PERCENT' ? 'PERCENT' : 'FIXED'
  couponDraft.faceValue = Number(row.faceValue ?? 0)
  couponDraft.useThreshold = Number(row.useThreshold ?? 0)
  couponDraft.quantity = Number(row.quantity ?? 1)
  couponDraft.validDays = Number(row.validDays ?? 30)
  couponDraft.splitDenoms = row.splitDenoms || ''
  couponDraft.splitThreshold = row.splitThreshold == null || row.splitThreshold === '' ? undefined : Number(row.splitThreshold)
  couponVisible.value = true
}

async function saveCoupon() {
  if (!couponDraft.name.trim()) {
    ElMessage.warning('请填写优惠券名称')
    return
  }
  couponSaving.value = true
  try {
    const editingCoupon = couponDraft.id != null
    await request.post('/adminapi/admin/wallet/coupon-template', {
      id: couponDraft.id || undefined,
      site: form.site,
      name: couponDraft.name.trim(),
      faceMode: couponDraft.faceMode,
      faceValue: couponDraft.faceValue,
      useThreshold: couponDraft.useThreshold,
      quantity: couponDraft.quantity,
      validDays: couponDraft.validDays,
      splitThreshold: couponDraft.faceMode === 'PERCENT' ? couponDraft.splitThreshold : null,
      splitDenoms: couponDraft.faceMode === 'PERCENT' ? couponDraft.splitDenoms : '',
    })
    ElMessage.success(editingCoupon ? '已保存' : '优惠券已创建')
    couponVisible.value = false
    if (!editingCoupon) templatePageNum.value = 1
    await loadTemplates()
  } finally {
    couponSaving.value = false
  }
}

async function removeCoupon(row: any) {
  if (couponInUse(row)) return
  try {
    await ElMessageBox.confirm(`删除优惠券「${row.name}」？`, '删除优惠券', { type: 'warning' })
  } catch {
    return
  }
  await request.delete(`/adminapi/admin/wallet/coupon-template/${row.id}`)
  ElMessage.success('已删除')
  await loadTemplates()
}

function setCouponSource(tier: any, source: 'select' | 'create') {
  tier.couponSource = source
  if (source === 'create') {
    tier.templateId = undefined
    tier.templateName = ''
  } else if (tier.templateId) {
    applyTemplate(tier)
  }
}

async function save() {
  for (const tier of form.tiers) {
    if (tier.couponSource === 'select' && !tier.templateId) {
      ElMessage.warning('请选择优惠券')
      return
    }
    if (tier.couponSource !== 'select' && !String(tier.templateName || '').trim()) {
      ElMessage.warning('请填写优惠券名称')
      return
    }
  }
  if (!String(form.name || '').trim()) {
    ElMessage.warning('请填写活动名称')
    return
  }
  saving.value = true
  try {
    const res: any = await request.post('/adminapi/admin/wallet/activity', {
      id: form.id,
      site: form.site,
      name: String(form.name).trim(),
      enabled: form.enabled,
      timeMode: form.timeMode === 'FOREVER' ? 'FOREVER' : 'RANGE',
      startTime: form.timeMode === 'FOREVER' ? null : (form.startTime || null),
      endTime: form.timeMode === 'FOREVER' ? null : (form.endTime || null),
      grantMode: form.grantMode,
      cumulativePeriod: form.cumulativePeriod,
      financeUserIds: form.financeUserIds,
      tiers: form.tiers.map((tier: any) => ({
        ...tier,
        templateId: tier.couponSource === 'select' ? tier.templateId : null,
        templateName: tier.couponSource === 'select' ? null : String(tier.templateName || '').trim(),
      })),
    })
    ElMessage.success('已保存')
    const data = res?.data ?? res
    form.currency = data.currency || currencyOf(form.site)
    if (data.activity) {
      await loadTemplateOptions()
      applyActivity(data.activity)
    }
  } finally {
    saving.value = false
  }
}

watch(view, (name) => {
  if (name === 'history') void loadHistory()
  else if (name === 'coupons') void loadTemplates()
  else if (name === 'join') void nextTick(() => joinPanel.value?.reload())
  else if (!editing.value) void loadActivities()
})

onMounted(() => {
  void listUserIncludeAdmin([ADMIN_ROLE, FINANCE_ROLE]).then((rows) => {
    notifyUsers.value = rows || []
  }).catch(() => {
    notifyUsers.value = []
  })
  void loadActivities()
})
</script>

<template>
  <AdminPageShell>
    <div class="coupon-config">
      <div class="view-bar">
      <el-tabs v-model="view" class="view-tabs">
        <el-tab-pane label="活动配置" name="config">
          <section v-if="!editing" class="sheet sheet--history">
            <el-table v-loading="activityLoading" :data="form.activities" stripe>
              <el-table-column prop="name" label="活动名称" min-width="220" />
              <el-table-column label="状态" width="100" align="center">
                <template #default="{ row }">
                  <span class="chip" :class="row.status === 'RUNNING' ? 'is-live' : row.status === 'NOT_STARTED' ? 'is-soon' : 'is-off'">{{ activityStatusText(row.status) }}</span>
                </template>
              </el-table-column>
              <el-table-column label="活动时间" min-width="320">
                <template #default="{ row }">{{ activityTimeText(row) }}</template>
              </el-table-column>
              <el-table-column label="发放方式" width="140">
                <template #default="{ row }">
                  {{ modeText(row.grantMode) }}
                  <span v-if="row.grantMode === 'CUMULATIVE'" class="hint"> / {{ periodText(row.cumulativePeriod) }}</span>
                </template>
              </el-table-column>
              <el-table-column label="操作" width="120" align="center">
                <template #default="{ row }">
                  <button type="button" class="link-text" @click="load(row.id)">编辑</button>
                  <button type="button" class="link-danger" @click="removeActivity(row)">删除</button>
                </template>
              </el-table-column>
              <template #empty>
                <div class="tier-empty">
                  <strong>还没有活动</strong>
                  <p>可以先建好几场，只要启用后的时间不重叠。没到开始时间的场次会到点再生效。</p>
                  <el-button type="primary" @click="createActivity">新建活动</el-button>
                </div>
              </template>
            </el-table>
            <div v-if="activityTotal > 0" class="sheet-pager">
              <el-pagination
                layout="total, sizes, prev, pager, next"
                :current-page="activityPageNum"
                :page-size="activityPageSize"
                :total="activityTotal"
                :page-sizes="[10, 20, 50]"
                @current-change="onActivityPage"
                @size-change="onActivitySize"
              />
            </div>
          </section>
          <div v-else class="tab-body">
        <section class="metrics">
          <article class="is-green">
            <span>已发放</span>
            <div>
              <b>{{ form.stats?.issuedCount ?? 0 }}</b>
              <em>面额 {{ money(form.stats?.issuedFace) }}</em>
            </div>
          </article>
          <article class="is-blue">
            <span>活动期内发券</span>
            <div>
              <b>{{ form.stats?.grantedRechargeCount ?? 0 }}</b>
              <em>只入账 {{ form.stats?.creditOnlyCount ?? 0 }} 笔</em>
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
        </section>

        <div class="editor">
          <aside class="rules">
              <div class="enable">
                <span>当前活动状态</span>
                <span class="chip" :class="statusTone">{{ statusText }}</span>
              </div>

            <section class="block">
            <div class="enable">
              <div>
                <strong>{{ form.enabled ? '活动启用中' : '活动已停用' }}</strong>
              </div>
              <el-switch v-model="form.enabled" />
            </div>
            <p class="hint">同一站点可以备多场。启用且时间重叠时不能保存。停用后，这场活动不发券。</p>
            </section>

            <section class="block">
              <h3>活动名称</h3>
              <label class="field">
                <el-input v-model="form.name" maxlength="40" placeholder="例如 3月充值赠券" />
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
              <template v-if="form.timeMode !== 'FOREVER'">
                <label class="field">
                  <span>开始</span>
                  <el-date-picker v-model="form.startTime" type="datetime" value-format="YYYY-MM-DDTHH:mm:ss" placeholder="选择开始时间" />
                </label>
                <label class="field">
                  <span>结束</span>
                  <el-date-picker v-model="form.endTime" type="datetime" value-format="YYYY-MM-DDTHH:mm:ss" placeholder="选择结束时间" />
                </label>
              </template>
              <p v-else class="hint">启用后一直有效，直到停用。启用中的永久活动不能和另一场已启用的活动同时存在。</p>
            </section>

            <section class="block">
              <h3>发放方式</h3>
              <button type="button" class="choice" :class="{ 'is-on': form.grantMode === 'SINGLE' }" @click="form.grantMode = 'SINGLE'">
                <strong>单笔</strong>
                <span>每次充值只发达到的最高一档</span>
              </button>
              <button type="button" class="choice" :class="{ 'is-on': form.grantMode === 'CUMULATIVE' }" @click="form.grantMode = 'CUMULATIVE'">
                <strong>累计</strong>
                <span>同一周期内，每档只发一次</span>
              </button>
              <label v-if="form.grantMode === 'CUMULATIVE'" class="field field--period">
                <span>累计周期</span>
                <el-select v-model="form.cumulativePeriod">
                  <el-option label="自然月" value="MONTH" />
                  <el-option label="活动期" value="ACTIVITY" />
                  <el-option label="永久" value="FOREVER" />
                </el-select>
              </label>
            </section>

            <section class="block">
              <h3>财务通知</h3>
              <label class="field">
                <el-select
                  v-model="form.financeUserIds"
                  multiple
                  filterable
                  collapse-tags
                  collapse-tags-tooltip
                  placeholder="选择管理员或财务专员"
                >
                  <el-option-group v-for="group in notifyGroups" :key="group.key" :label="group.label">
                    <el-option v-for="user in group.users" :key="user.userId" :label="financeLabel(user)" :value="user.userId">
                      <span class="role-option">
                        <span class="role-mark" :class="group.tone">{{ group.mark }}</span>
                        <span class="role-option__name">{{ financeLabel(user) }}</span>
                      </span>
                    </el-option>
                  </el-option-group>
                </el-select>
              </label>
              <p class="hint">有新的充值或提现申请时，发到所选用户的邮箱。</p>
            </section>
          </aside>

          <section class="tiers">
            <div class="tiers__bar">
              <div>
                <h3>档位</h3>
                <p>可以先在「优惠券」里建好，再选到档位上。也可以在这一档直接新建。最低充值额和领取次数按这一档单独填。</p>
              </div>
              <el-button class="btn-lime" @click="addTier">增加档位</el-button>
            </div>

            <div v-if="!form.tiers.length" class="tier-empty">
              <strong>还没有档位</strong>
              <p>选择已有优惠券，或在这一档新建。保存后才会按这套规则发券。</p>
              <el-button class="btn-lime" @click="addTier">增加档位</el-button>
            </div>

            <article v-for="(tier, index) in form.tiers" :key="index" class="tier-card">
              <header class="tier-card__head">
                <span class="tier-no">{{ index + 1 }}</span>
                <div class="tier-card__title">
                  <strong>{{ tierHeadline(tier) }}</strong>
                  <span>{{ tier.repeatable ? '可重复获得' : '每人一次' }} · {{ tier.validDays || 0 }} 天内有效</span>
                </div>
                <button type="button" class="link-danger" @click="form.tiers.splice(index, 1)">删除</button>
              </header>

              <div class="fields">
                <label class="field">
                  <span>优惠券</span>
                  <el-radio-group :model-value="tier.couponSource" @change="setCouponSource(tier, $event)">
                    <el-radio value="select">选择已有</el-radio>
                    <el-radio value="create">新建</el-radio>
                  </el-radio-group>
                </label>
                <label v-if="tier.couponSource === 'select'" class="field">
                  <span>选择</span>
                  <el-select v-model="tier.templateId" placeholder="选择本站点的优惠券" @change="applyTemplate(tier)">
                    <el-option v-for="item in templateOptions" :key="item.id" :label="templateLabel(item)" :value="item.id" />
                  </el-select>
                </label>
                <label v-else class="field">
                  <span>券名称</span>
                  <el-input v-model="tier.templateName" maxlength="40" placeholder="例如 充值满减100" />
                </label>
                <label class="field">
                  <span>最低充值额</span>
                  <el-input-number v-model="tier.minAmount" :min="0.01" :precision="2" controls-position="right" />
                </label>
                <label class="field">
                  <span>
                    面值算法
                    <el-tooltip content="固定金额按填写的面值发券。百分比按充值金额计算赠送总额，10 表示 10%。" placement="top" :show-after="200">
                      <el-icon class="field-tip"><QuestionFilled /></el-icon>
                    </el-tooltip>
                  </span>
                  <el-select v-model="tier.faceMode" :disabled="tier.couponSource === 'select'">
                    <el-option label="固定金额" value="FIXED" />
                    <el-option label="百分比" value="PERCENT" />
                  </el-select>
                </label>
                <label class="field">
                  <span>使用门槛</span>
                  <el-input-number v-model="tier.useThreshold" :min="0" :precision="2" :disabled="tier.couponSource === 'select'" controls-position="right" />
                </label>
                <label class="field">
                  <span>{{ tier.faceMode === 'PERCENT' ? '面值百分比' : '面值金额' }}</span>
                  <el-input-number v-model="tier.faceValue" :min="0.01" :precision="2" :disabled="tier.couponSource === 'select'" controls-position="right" />
                </label>
                <label class="field">
                  <span>有效天数</span>
                  <el-input-number v-model="tier.validDays" :min="1" :disabled="tier.couponSource === 'select'" controls-position="right" />
                </label>
                <label class="field">
                  <span>张数</span>
                  <el-input-number v-model="tier.quantity" :min="1" :disabled="tier.couponSource === 'select' || (tier.faceMode === 'PERCENT' && tier.splitThreshold > 0)" controls-position="right" />
                </label>
                <label class="field">
                  <span>
                    每人上限
                    <el-tooltip content="只在「可再次获得」打开时生效。同一用户这一档最多领几次，填 0 表示不限制。" placement="top" :show-after="200">
                      <el-icon class="field-tip"><QuestionFilled /></el-icon>
                    </el-tooltip>
                  </span>
                  <el-input-number v-model="tier.perUserLimit" :min="0" :disabled="!tier.repeatable" controls-position="right" />
                </label>
                <label class="field field--switch">
                  <span>
                    可再次获得
                    <el-tooltip content="打开后，达到条件可以再次领这一档，次数看每人上限。关闭后，每个用户这一档只发一次。" placement="top" :show-after="200">
                      <el-icon class="field-tip"><QuestionFilled /></el-icon>
                    </el-tooltip>
                  </span>
                  <el-switch v-model="tier.repeatable" />
                </label>
              </div>

              <div v-if="tier.faceMode === 'PERCENT'" class="split">
                <p class="hint">当赠送的总金额达到拆分门槛后忽略张数，并将赠送的总金额按面额从大到小拆开，余数单独成券。</p>
                <label class="field">
                  <span>拆分门槛</span>
                  <el-input-number v-model="tier.splitThreshold" :min="0" :precision="2" :disabled="tier.couponSource === 'select'" controls-position="right" />
                </label>
                <label class="field">
                  <span>拆分面额</span>
                  <el-input v-model="tier.splitDenoms" :disabled="tier.couponSource === 'select'" placeholder="100,500,30" />
                </label>
              </div>
            </article>
          </section>
        </div>
          </div>
        </el-tab-pane>

        <el-tab-pane label="入驻赠券" name="join">
          <JoinCouponActivityPanel ref="joinPanel" :site="form.site" />
        </el-tab-pane>

        <el-tab-pane label="优惠券管理" name="coupons">
          <section class="sheet sheet--history">
            <el-table v-loading="templateLoading" :data="form.templates" stripe>
              <el-table-column prop="name" label="名称" min-width="160" show-overflow-tooltip />
              <el-table-column label="面值算法" width="110">
                <template #default="{ row }">{{ row.faceMode === 'PERCENT' ? '百分比' : '固定金额' }}</template>
              </el-table-column>
              <el-table-column label="面值" min-width="120">
                <template #default="{ row }">{{ row.faceMode === 'PERCENT' ? `${row.faceValue}%` : money(row.faceValue) }}</template>
              </el-table-column>
              <el-table-column label="使用门槛" min-width="120">
                <template #default="{ row }">{{ money(row.useThreshold) }}</template>
              </el-table-column>
              <el-table-column prop="validDays" label="有效天数" width="100" />
              <el-table-column prop="quantity" label="张数" width="80" />
              <el-table-column label="拆分门槛" min-width="120">
                <template #default="{ row }">{{ row.faceMode === 'PERCENT' && row.splitThreshold ? money(row.splitThreshold) : '—' }}</template>
              </el-table-column>
              <el-table-column label="拆分面额" min-width="160" show-overflow-tooltip>
                <template #default="{ row }">{{ row.faceMode === 'PERCENT' && row.splitDenoms ? row.splitDenoms : '—' }}</template>
              </el-table-column>
              <el-table-column label="使用活动" min-width="180" show-overflow-tooltip>
                <template #default="{ row }">{{ row.activityNames || '未使用' }}</template>
              </el-table-column>
              <el-table-column label="创建时间" width="168">
                <template #default="{ row }">{{ timeText(row.createTime) }}</template>
              </el-table-column>
              <el-table-column label="操作" width="120" align="center" fixed="right">
                <template #default="{ row }">
                  <el-tooltip :disabled="!couponInUse(row)" content="已用在活动里，不能编辑或删除" placement="top">
                    <span class="row-actions">
                      <button type="button" class="link-text" :disabled="couponInUse(row)" @click="editCoupon(row)">编辑</button>
                      <button type="button" class="link-danger" :disabled="couponInUse(row)" @click="removeCoupon(row)">删除</button>
                    </span>
                  </el-tooltip>
                </template>
              </el-table-column>
              <template #empty>
                <div class="tier-empty">
                  <strong>还没有优惠券</strong>
                  <p>先在这里建好，再到活动配置里选到档位上。</p>
                  <el-button class="btn-lime" @click="openCoupon">新建优惠券</el-button>
                </div>
              </template>
            </el-table>
            <div v-if="templateTotal > 0" class="sheet-pager">
              <el-pagination
                layout="total, sizes, prev, pager, next"
                :current-page="templatePageNum"
                :page-size="templatePageSize"
                :total="templateTotal"
                :page-sizes="[10, 20, 50]"
                @current-change="onTemplatePage"
                @size-change="onTemplateSize"
              />
            </div>
          </section>
        </el-tab-pane>

        <el-tab-pane label="持券明细" name="holders">
          <CouponHolderPanel :site="form.site" />
        </el-tab-pane>

        <el-tab-pane label="活动历史记录" name="history">
          <section class="sheet sheet--history">
        <div class="history-filters">
          <el-input v-model="historyQuery.name" clearable placeholder="活动名称" @keyup.enter="searchHistory" />
          <el-select v-model="historyQuery.source" clearable placeholder="类型">
            <el-option label="已归档" value="ARCHIVE" />
            <el-option label="已结束" value="ENDED" />
          </el-select>
          <el-input v-model="historyQuery.operator" clearable placeholder="操作人" @keyup.enter="searchHistory" />
          <el-select v-model="historyQuery.enabled" clearable placeholder="启停">
            <el-option label="启用" value="true" />
            <el-option label="停用" value="false" />
          </el-select>
          <el-select v-model="historyQuery.grantMode" clearable placeholder="发放方式">
            <el-option label="单笔" value="SINGLE" />
            <el-option label="累计" value="CUMULATIVE" />
          </el-select>
          <DateTimeRangePicker
            v-model="historyQuery.timeRange"
            locale="zh-CN"
            start-placeholder="归档开始时间"
            end-placeholder="归档结束时间"
          />
          <el-button type="primary" @click="searchHistory">查询</el-button>
          <el-button @click="resetHistory">重置</el-button>
        </div>
        <el-table v-loading="historyLoading" :data="form.history" stripe>
          <el-table-column label="名称" min-width="160">
            <template #default="{ row }">{{ row.name || '未命名活动' }}</template>
          </el-table-column>
          <el-table-column label="类型" width="75">
            <template #default="{ row }">{{ row.source === 'ENDED' ? '已结束' : '已归档' }}</template>
          </el-table-column>
          <el-table-column label="操作人" min-width="140" show-overflow-tooltip>
            <template #default="{ row }">{{ row.updateUserName || '—' }}</template>
          </el-table-column>
          <el-table-column label="归档时间" width="168">
            <template #default="{ row }">{{ timeText(row.archiveTime) }}</template>
          </el-table-column>
          <el-table-column label="活动时间" min-width="280">
            <template #default="{ row }">{{ activityTimeText(row) }}</template>
          </el-table-column>
          <el-table-column label="启停" width="80" align="center">
            <template #default="{ row }">
              <span class="chip" :class="row.enabled ? 'is-live' : 'is-off'">{{ row.enabled ? '启用' : '停用' }}</span>
            </template>
          </el-table-column>
          <el-table-column label="发放方式" width="90">
            <template #default="{ row }">
              {{ modeText(row.grantMode) }}
              <span v-if="row.grantMode === 'CUMULATIVE'" class="hint"> / {{ periodText(row.cumulativePeriod) }}</span>
            </template>
          </el-table-column>
          <el-table-column prop="tierSummary" label="档位" min-width="220" show-overflow-tooltip />
          <el-table-column prop="issuedCount" label="已发放" width="90" />
          <el-table-column label="已发面额" min-width="120">
            <template #default="{ row }">{{ money(row.issuedFace) }}</template>
          </el-table-column>
          <el-table-column label="使用率" width="100">
            <template #default="{ row }">{{ rateText(row.usageRate) }}</template>
          </el-table-column>
          <el-table-column label="操作" width="80" align="center">
            <template #default="{ row }">
              <button type="button" class="link-text" @click="openHistory(row)">查看</button>
              <button v-if="row.source === 'ENDED'" type="button" class="link-text" @click="load(row.activityId)">编辑</button>
            </template>
          </el-table-column>
          <template #empty>
            <div class="tier-empty">
              <strong>{{ historyFiltering ? '没有符合条件的记录' : '还没有历史记录' }}</strong>
              <p v-if="!historyFiltering">保存已有活动时会留下上一版。已经结束的活动也会出现在这里。</p>
            </div>
          </template>
        </el-table>
        <div v-if="historyTotal > 0" class="sheet-pager">
          <el-pagination
            layout="total, sizes, prev, pager, next"
            :current-page="historyPageNum"
            :page-size="historyPageSize"
            :total="historyTotal"
            :page-sizes="[10, 20, 50]"
            @current-change="onHistoryPage"
            @size-change="onHistorySize"
          />
        </div>
      </section>
        </el-tab-pane>
      </el-tabs>
        <div class="view-bar__tools">
          <el-select v-model="form.site" class="site-select" @change="backToList">
            <el-option label="AU / AUD" value="AU" />
            <el-option label="US / USD" value="US" />
            <el-option label="UK / GBP" value="UK" />
            <el-option label="EU / EUR" value="EU" />
          </el-select>
          <el-button v-if="view === 'join' && joinPanel?.editing" @click="joinPanel?.backToList()">返回列表</el-button>
          <el-button v-if="view === 'join' && !joinPanel?.editing" type="primary" @click="joinPanel?.createActivity()">新建入驻活动</el-button>
          <el-button v-if="view === 'config' && editing" @click="backToList">返回列表</el-button>
          <el-button v-if="view === 'config' && !editing" type="primary" @click="createActivity">新建活动</el-button>
          <el-button v-if="view === 'coupons'" class="btn-lime" @click="openCoupon">新建优惠券</el-button>
          <el-button
            v-if="couponOpsEditing"
            type="danger"
            plain
            :loading="opsVoiding"
            @click="runVoidUnused"
          >作废未使用的券</el-button>
          <el-button
            v-if="couponOpsEditing && opsVoid > 0"
            type="success"
            plain
            :loading="opsReissuing"
            @click="runReissue"
          >重新发放</el-button>
          <el-button v-if="view === 'join' && joinPanel?.editing" type="primary" :loading="joinPanel?.saving" @click="joinPanel?.save()">保存</el-button>
          <el-button v-if="view === 'config' && editing" type="primary" :loading="saving" @click="save">保存配置</el-button>
        </div>
      </div>
    </div>
    <el-dialog
      v-model="historyVisible"
      width="760px"
      :append-to-body="false"
      align-center
      class="history-detail-dialog"
    >
      <template #header>
        <div v-if="historyRow" class="history-head">
          <div class="history-head__main">
            <p>活动历史</p>
            <strong>{{ historyRow.name || '未命名活动' }}</strong>
          </div>
          <div class="history-head__tags">
            <span class="chip" :class="historyRow.source === 'ENDED' ? 'is-soon' : 'is-off'">
              {{ historyRow.source === 'ENDED' ? '已结束' : '已归档' }}
            </span>
            <span class="chip" :class="historyRow.enabled ? 'is-live' : 'is-off'">
              {{ historyRow.enabled ? '启用' : '停用' }}
            </span>
          </div>
        </div>
      </template>
      <div v-if="historyRow" class="history-detail">
        <div class="history-metrics">
          <article>
            <span>已发放</span>
            <b>{{ historyRow.issuedCount ?? 0 }}</b>
            <em>张</em>
          </article>
          <article class="is-green">
            <span>已发面额</span>
            <b>{{ money(historyRow.issuedFace) }}</b>
            <em>归档当时</em>
          </article>
          <article class="is-indigo">
            <span>使用率</span>
            <b>{{ rateText(historyRow.usageRate) }}</b>
            <em>已用 / 已发</em>
          </article>
        </div>

        <section class="history-panel">
          <h3>活动规则</h3>
          <div class="history-facts">
            <div>
              <span>记录时间</span>
              <strong>{{ timeText(historyRow.archiveTime) }}</strong>
            </div>
            <div>
              <span>操作人</span>
              <strong>{{ historyRow.updateUserName || '—' }}</strong>
            </div>
            <div>
              <span>活动时间</span>
              <strong>{{ activityTimeText(historyRow) }}</strong>
            </div>
            <div>
              <span>发放方式</span>
              <strong>
                {{ modeText(historyRow.grantMode) }}
                <template v-if="historyRow.grantMode === 'CUMULATIVE'"> · {{ periodText(historyRow.cumulativePeriod) }}</template>
              </strong>
            </div>
            <div>
              <span>通知人</span>
              <strong>{{ financeNames(historyRow.financeUserIds) }}</strong>
            </div>
          </div>
        </section>

        <section class="history-panel">
          <h3>档位</h3>
          <div v-if="historyCards(historyRow).length" class="history-tiers">
            <article v-for="(tier, index) in historyCards(historyRow)" :key="index" class="history-tier">
              <header>
                <span class="tier-no">{{ index + 1 }}</span>
                <div>
                  <strong>满 {{ money(tier.minAmount) }} 送 {{ historyFace(tier) }}</strong>
                  <span v-if="tier.full">
                    {{ tier.templateName || (tier.faceMode === 'PERCENT' ? '百分比' : '固定金额') }}
                    · {{ historyLimit(tier) }}
                    · {{ tier.validDays || 0 }} 天内有效
                  </span>
                  <span v-else>这一版只留下了最低充值额和面值</span>
                </div>
              </header>
              <div v-if="tier.full" class="history-tier__grid">
                <div><span>最低充值额</span><strong>{{ money(tier.minAmount) }}</strong></div>
                <div><span>面值</span><strong>{{ historyFace(tier) }}</strong></div>
                <div><span>使用门槛</span><strong>{{ money(tier.useThreshold) }}</strong></div>
                <div><span>张数</span><strong>{{ tier.quantity || 0 }}</strong></div>
                <div><span>有效天数</span><strong>{{ tier.validDays || 0 }}</strong></div>
                <div><span>领取</span><strong>{{ historyLimit(tier) }}</strong></div>
                <div v-if="tier.faceMode === 'PERCENT'">
                  <span>拆分门槛</span>
                  <strong>{{ Number(tier.splitThreshold) > 0 ? money(tier.splitThreshold) : '不拆' }}</strong>
                </div>
                <div v-if="tier.faceMode === 'PERCENT' && tier.splitDenoms">
                  <span>拆分面额</span>
                  <strong>{{ tier.splitDenoms }}</strong>
                </div>
                <div v-if="historyEffective(tier)" class="is-wide">
                  <span>档位生效</span>
                  <strong>{{ historyEffective(tier) }}</strong>
                </div>
              </div>
            </article>
          </div>
          <p v-else class="history-empty">这一版没有档位。</p>
        </section>
      </div>
      <template #footer>
        <el-button v-if="historyRow?.source === 'ENDED'" type="primary" @click="editHistory">编辑</el-button>
        <el-button @click="historyVisible = false">关闭</el-button>
      </template>
    </el-dialog>
    <el-dialog v-model="couponVisible" :title="couponDraft.id ? '编辑优惠券' : '新建优惠券'" width="560px" :append-to-body="false" align-center>
      <div class="coupon-form">
        <label class="field"><span>券名称</span><el-input v-model="couponDraft.name" maxlength="40" placeholder="例如 充值满减100" /></label>
        <label class="field">
          <span>
            面值算法
            <el-tooltip content="固定金额按填写的面值发券。百分比按充值金额计算赠送总额，10 表示 10%。" placement="top" :show-after="200">
              <el-icon class="field-tip"><QuestionFilled /></el-icon>
            </el-tooltip>
          </span>
          <el-select v-model="couponDraft.faceMode">
            <el-option label="固定金额" value="FIXED" />
            <el-option label="百分比" value="PERCENT" />
          </el-select>
        </label>
        <label class="field">
          <span>{{ couponDraft.faceMode === 'PERCENT' ? '面值百分比' : '面值金额' }}</span>
          <el-input-number v-model="couponDraft.faceValue" :min="0.01" :precision="2" controls-position="right" />
        </label>
        <label class="field">
          <span>
            使用门槛
            <el-tooltip content="支付时应付金额达到这个门槛才能用。和面值无关，固定填写。" placement="top" :show-after="200">
              <el-icon class="field-tip"><QuestionFilled /></el-icon>
            </el-tooltip>
          </span>
          <el-input-number v-model="couponDraft.useThreshold" :min="0" :precision="2" controls-position="right" />
        </label>
        <label class="field">
          <span>
            有效天数
            <el-tooltip content="从审核通过、实际发券那天算起，到第 N 天 23:59:59。" placement="top" :show-after="200">
              <el-icon class="field-tip"><QuestionFilled /></el-icon>
            </el-tooltip>
          </span>
          <el-input-number v-model="couponDraft.validDays" :min="1" controls-position="right" />
        </label>
        <label class="field">
          <span>
            张数
            <el-tooltip content="未配置拆分时，一次发几张相同面额的券。配置了拆分门槛后，张数不生效。" placement="top" :show-after="200">
              <el-icon class="field-tip"><QuestionFilled /></el-icon>
            </el-tooltip>
          </span>
          <el-input-number v-model="couponDraft.quantity" :min="1" :disabled="couponDraft.faceMode === 'PERCENT' && Number(couponDraft.splitThreshold) > 0" controls-position="right" />
        </label>
        <template v-if="couponDraft.faceMode === 'PERCENT'">
          <label class="field">
            <span>拆分门槛
              <el-tooltip content="当赠送的总金额达到【拆分门槛】后忽略张数，并将赠送的总金额按面额从大到小拆开，余数单独成券。【拆分面额】用逗号分隔，例如 200,100,50。" placement="top" :show-after="200">
              <el-icon class="field-tip"><QuestionFilled /></el-icon>
            </el-tooltip>
            </span>
            <el-input-number v-model="couponDraft.splitThreshold" :min="0" :precision="2" controls-position="right" />
          </label>
          <label class="field">
            <span>拆分面额</span>
            <el-input v-model="couponDraft.splitDenoms" placeholder="500,200,100" />
          </label>
        </template>
      </div>
      <template #footer>
        <el-button @click="couponVisible = false">取消</el-button>
        <el-button type="primary" :loading="couponSaving" @click="saveCoupon">{{ couponDraft.id ? '保存' : '创建' }}</el-button>
      </template>
    </el-dialog>
  </AdminPageShell>
</template>

<style scoped lang="scss">
.coupon-config {
  display: flex;
  flex-direction: column;
  gap: 16px;
  margin-top: -14px;
}

.tier-card,
.tier-empty,
.sheet {
  background: #fff;
  border: 1px solid #e6ebf5;
  border-radius: 12px;
}

.view-bar {
  position: relative;
}

.view-bar__tools {
  position: absolute;
  top: 0;
  right: 16px;
  z-index: 1;
  display: flex;
  align-items: center;
  gap: 10px;
  height: 40px;
}

.view-tabs {
  :deep(.el-tabs__header) {
    margin: 0;
    padding: 0 420px 0 16px;
    background: #fff;
    border: 1px solid #e6ebf5;
    border-radius: 12px;
  }

  :deep(.el-tabs__nav-wrap::after) {
    height: 0;
  }

  :deep(.el-tabs__item) {
    height: 40px;
    font-size: 14px;
    font-weight: 500;
    color: var(--el-text-color-regular);

    &.is-active {
      color: var(--el-color-primary);
      font-weight: 500;
    }
  }

  :deep(.el-tabs__active-bar) {
    height: 2px;
  }

  :deep(.el-tabs__content) {
    overflow: visible;
  }
}

.tab-body {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-top: 6px;
}

.site-select {
  width: 140px;
}

.coupon-form {
  display: flex;
  flex-direction: column;
  gap: 12px;

  .field + .field {
    margin-top: 0;
  }

  .field > span {
    display: inline-flex;
    align-items: center;
    justify-content: flex-end;
    gap: 4px;
  }
}

.field-tip {
  color: #94a3b8;
  font-size: 14px;
  cursor: help;
}

.coupon-split-tip {
  margin: 0;
  padding: 10px 12px;
  border-radius: 8px;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  font-size: 13px;
  line-height: 1.55;
  color: #475569;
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
  padding: 0;
  background: transparent;
  border: 0;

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

  .choice {
    padding: 8px 12px;

    & + & {
      margin-top: 6px;
    }

    span {
      margin-top: 2px;
    }
  }

  .field + .field,
  .field--period {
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
    display: block;
    font-size: 14px;
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  p {
    margin: 4px 0 0;
    font-size: 13px;
    line-height: 1.45;
    color: #64748b;
  }
}

.status-line {
  margin-top: 14px;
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

.block {
  margin-top: 20px;
  padding-top: 20px;
  border-top: 1px solid #eef1f6;

  h3 {
    margin: 0 0 12px;
    font-size: 14px;
    font-weight: 600;
    color: var(--el-text-color-primary);
  }
}

.choice {
  display: block;
  width: 100%;
  padding: 12px 14px;
  border: 1px solid #e6ebf5;
  border-radius: 10px;
  background: #fff;
  text-align: left;
  cursor: pointer;

  & + & {
    margin-top: 8px;
  }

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
    margin-top: 4px;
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

  & + & {
    margin-top: 12px;
  }

  > span:first-child {
    width: 78px;
    flex-shrink: 0;
    font-size: 14px;
    line-height: 1.4;
    text-align: right;
    color: var(--el-text-color-regular);
  }
}

.field--period {
  margin-top: 12px;
}

.fields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px 16px;

  .field + .field {
    margin-top: 0;
  }

  .field > span:first-child {
    display: inline-flex;
    align-items: center;
    justify-content: flex-end;
    gap: 4px;
    width: 108px;
  }
}

.field--switch :deep(.el-switch) {
  height: 32px;
}

.field :deep(.el-radio-group) {
  flex: 1;
}

.field :deep(.el-input-number),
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

.role-option {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.role-option__name {
  min-width: 0;
}

.role-mark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  font-size: 11px;
  font-weight: 600;
  line-height: 1;
  flex-shrink: 0;
}

.role-mark.is-admin {
  color: #409eff;
  background: #ecf5ff;
}

.role-mark.is-finance {
  color: #e6a23c;
  background: #fdf6ec;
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
    line-height: 1.45;
    color: #64748b;
  }
}

.tier-card {
  padding: 12px 16px 14px;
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

.row-actions {
  display: inline-flex;
  align-items: center;
}

.link-text,
.link-danger {
  border: 0;
  background: transparent;
  font-size: 14px;
  cursor: pointer;
}

.link-text:disabled,
.link-danger:disabled {
  color: #cbd5e1;
  cursor: not-allowed;
}

.link-text {
  margin-right: 8px;
  color: var(--el-color-primary);
}

.link-danger {
  color: #be123c;
}

.split {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px 16px;
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px dashed #e6ebf5;

  .hint {
    grid-column: 1 / -1;
    margin: 0;
  }

  .field + .field {
    margin-top: 0;
  }

  .field > span:first-child {
    display: inline-flex;
    align-items: center;
    justify-content: flex-end;
    gap: 4px;
    width: 108px;
  }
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

.sheet {
  padding: 8px 8px 4px;
}

.sheet--history {
  margin-top: 12px;
}

.history-filters {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 12px;
}

.history-filters .el-input {
  width: 180px;
}

.history-filters .el-select {
  width: 120px;
}

.history-filters :deep(.el-button) {
  margin-left: 0;
}

.sheet-pager {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.history-detail {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.history-metrics {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

.history-metrics article {
  padding: 14px 16px;
  border: 1px solid #e6ebf5;
  border-radius: 12px;
  background: #fff;
}

.history-metrics span,
.history-metrics em {
  display: block;
  font-size: 12px;
  font-style: normal;
  color: #64748b;
}

.history-metrics b {
  display: block;
  margin: 6px 0 2px;
  font-size: 22px;
  font-weight: 600;
  line-height: 1.2;
  font-variant-numeric: tabular-nums;
  color: #1a1a1a;
}

.history-metrics .is-green {
  background: #f0fdf4;
  border-color: #86efac;
}

.history-metrics .is-green b {
  color: #15803d;
}

.history-metrics .is-indigo {
  background: #eef2ff;
  border-color: #a5b4fc;
}

.history-metrics .is-indigo b {
  color: #4338ca;
}

.history-panel h3 {
  margin: 0 0 10px;
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.history-facts {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px 16px;
  padding: 14px 16px;
  border: 1px solid #e6ebf5;
  border-radius: 12px;
  background: #f8fafc;
}

.history-facts div,
.history-tier__grid div {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.history-facts span,
.history-tier__grid span {
  font-size: 12px;
  color: #64748b;
}

.history-facts strong,
.history-tier__grid strong {
  font-size: 13px;
  font-weight: 600;
  color: #1a1a1a;
  word-break: break-word;
}

.history-tiers {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.history-tier {
  padding: 14px 16px;
  border: 1px solid #e6ebf5;
  border-radius: 12px;
  background: #fff;
}

.history-tier header {
  display: flex;
  align-items: center;
  gap: 10px;
}

.history-tier header div {
  min-width: 0;
}

.history-tier header strong,
.history-tier header span:not(.tier-no) {
  display: block;
}

.history-tier header strong {
  font-size: 14px;
  font-weight: 600;
  color: #1a1a1a;
}

.history-tier header span:not(.tier-no) {
  margin-top: 2px;
  font-size: 13px;
  color: #64748b;
}

.history-tier__grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px 16px;
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px dashed #e6ebf5;
}

.history-tier__grid .is-wide {
  grid-column: 1 / -1;
}

.history-empty {
  margin: 0;
  padding: 28px 16px;
  border: 1px dashed #e6ebf5;
  border-radius: 12px;
  text-align: center;
  font-size: 13px;
  color: #64748b;
}

.btn-lime {
  --el-button-bg-color: #d2ff40;
  --el-button-border-color: #d2ff40;
  --el-button-text-color: #141b2e;
  --el-button-hover-bg-color: #c6f230;
  --el-button-hover-border-color: #c6f230;
  --el-button-hover-text-color: #141b2e;
  --el-button-active-bg-color: #b6e220;
  --el-button-active-border-color: #b6e220;
}

@media (max-width: 1200px) {
  .metrics {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .editor {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 768px) {
  .view-bar__tools {
    position: static;
    height: auto;
    margin-top: 10px;
  }

  .view-tabs :deep(.el-tabs__header) {
    padding-right: 16px;
  }

  .tiers__bar {
    flex-direction: column;
    align-items: stretch;
  }

  .metrics,
  .fields,
  .split,
  .history-metrics,
  .history-facts,
  .history-tier__grid {
    grid-template-columns: 1fr;
  }
}
</style>

<style lang="scss">
.history-detail-dialog.el-dialog {
  border-radius: 16px;
  padding: 0;
}

.history-detail-dialog .el-dialog__header {
  padding: 20px 24px 0;
  margin: 0;
}

.history-detail-dialog .el-dialog__body {
  padding: 16px 24px 8px;
}

.history-detail-dialog .el-dialog__footer {
  padding: 8px 24px 20px;
}

.history-detail-dialog .history-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding-right: 28px;
}

.history-detail-dialog .history-head__main p {
  margin: 0;
  font-size: 12px;
  color: #64748b;
}

.history-detail-dialog .history-head__main strong {
  display: block;
  margin-top: 4px;
  font-size: 18px;
  font-weight: 600;
  line-height: 1.3;
  color: #1a1a1a;
}

.history-detail-dialog .history-head__tags {
  display: flex;
  flex-shrink: 0;
  gap: 8px;
}
</style>
