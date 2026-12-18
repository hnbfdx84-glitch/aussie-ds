<script setup lang="ts">
import { computed, onMounted, ref} from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { format } from 'date-fns/format'
import AdminPageShell from '@/admin-console/components/AdminPageShell.vue'
import AdminFilterCard from '@/admin-console/components/AdminFilterCard.vue'
import AdminActionButton from '@/admin-console/components/AdminActionButton.vue'
import AdminTableActions from '@/admin-console/components/AdminTableActions.vue'
import AdminTableCard from '@/admin-console/components/AdminTableCard.vue'
import {distributorAudit, type DistributorAuditQuery, doAudit} from '@/admin-console/api/user.ts'
import type {RegisterUserItem} from "@/types/user.ts";
import FileViewer from '@/components/file/FileViewer.vue'
import { normalizePageResult } from '@/utils/page'
import { ADMIN_DEFAULT_PAGE_SIZE } from '@/admin-console/composables/useAdminPagination'
import { MERCHANT_AUDIT_STATUS } from '@/constants/onboarding'

/* ===== 状态定义 ===== */

const statusOptions = [
  { label: '待审核', value: MERCHANT_AUDIT_STATUS.REJECTED },
  { label: '审核中', value: MERCHANT_AUDIT_STATUS.REVIEWING },
  { label: '待付款', value: MERCHANT_AUDIT_STATUS.APPROVED_UNPAID },
  { label: '审批通过', value: MERCHANT_AUDIT_STATUS.APPROVED },
] as const

/* ===== 查询条件 ===== */

const query = ref<DistributorAuditQuery>({email: '', mobile: '', companyName: '', auditStatus: null});

const data = ref<RegisterUserItem[]>([]);
const loading = ref(false)
const pageNum = ref(1)
const pageSize = ref(ADMIN_DEFAULT_PAGE_SIZE)
const total = ref(0)

const fileViewerVisible = ref<boolean>(false)

const currentFileArray = ref([] as Array<{fileUrl: string, fileName: string}>)


const SUBMIT_TIME_KEYS = [
  'submittedAt',
  'submitTime',
  'createTime',
  'createdAt',
  'gmtCreate',
  'regTime',
] as const

function toTimestamp(value: unknown): number {
  if (value == null || value === '') return Number.NaN
  if (value instanceof Date) {
    const timestamp = value.getTime()
    return Number.isFinite(timestamp) ? timestamp : Number.NaN
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value <= 0) return Number.NaN
    return value < 1e12 ? value * 1000 : value
  }
  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (!trimmed) return Number.NaN
    if (/^\d+(\.\d+)?$/.test(trimmed)) {
      const numeric = Number(trimmed)
      if (!Number.isFinite(numeric) || numeric <= 0) return Number.NaN
      return numeric < 1e12 ? numeric * 1000 : numeric
    }
    const parsed = Date.parse(trimmed.includes('T') ? trimmed : trimmed.replace(' ', 'T'))
    return Number.isFinite(parsed) ? parsed : Number.NaN
  }
  return Number.NaN
}

function pickSubmitTimeRaw(row: RegisterUserItem): unknown {
  const record = row as Record<string, unknown>
  for (const key of SUBMIT_TIME_KEYS) {
    const value = record[key]
    if (value != null && value !== '') return value
  }
  return undefined
}

function submitTimeValue(row: RegisterUserItem): number {
  return toTimestamp(pickSubmitTimeRaw(row))
}

function formatSubmitTime(row: RegisterUserItem): string {
  const timestamp = submitTimeValue(row)
  if (!Number.isFinite(timestamp)) return '—'
  return format(timestamp, 'yyyy-MM-dd HH:mm')
}

function compareNewestUsersFirst(a: RegisterUserItem, b: RegisterUserItem): number {
  const timeA = submitTimeValue(a)
  const timeB = submitTimeValue(b)
  const validA = Number.isFinite(timeA)
  const validB = Number.isFinite(timeB)
  if (validA && validB && timeB !== timeA) return timeB - timeA
  if (validA !== validB) return validA ? -1 : 1
  const idA = Number(a.id ?? a.userId ?? 0)
  const idB = Number(b.id ?? b.userId ?? 0)
  if (Number.isFinite(idA) && Number.isFinite(idB) && idB !== idA) return idB - idA
  return 0
}

async function queryDistributorAudit(){
  loading.value = true
  try {
    const page = await distributorAudit({
      ...query.value,
      pageNum: pageNum.value,
      pageSize: pageSize.value,
    })
    const normalized = normalizePageResult<RegisterUserItem>(page)
    data.value = [...normalized.records].sort(compareNewestUsersFirst)
    total.value = normalized.total || normalized.records.length
    if (normalized.pageNum) pageNum.value = normalized.pageNum
  } finally {
    loading.value = false
  }
}


function displayText(value?: string | number | null) {
  const text = value == null ? '' : String(value).trim()
  return text || '—'
}

function regionLabel(code?: string) {
  if (code === 'CN') return '中国'
  if (code === 'OVERSEAS') return '海外'
  return ''
}

function taxFieldLabel(row: RegisterUserItem) {
  if (row.taxIdType === 'ACN') return 'ACN'
  if (row.taxIdType === 'CN_LICENSE' || isChinaMerchant(row)) return '营业执照号'
  return 'ABN'
}

function licenseDocLabel(row: RegisterUserItem) {
  return row.taxIdType === 'CN_LICENSE' || row.merchantRegion === 'CN' ? '营业执照' : '公司注册文件'
}

function idDocLabel(code?: string) {
  if (code === 'cn_id_card') return '身份证'
  if (code === 'au_driver_license') return '驾驶证'
  if (code === 'passport') return '护照'
  return ''
}

function idFrontDocLabel(code?: string) {
  if (code === 'cn_id_card') return '身份证正面'
  if (code === 'au_driver_license') return '驾驶证'
  return '护照个人信息页'
}

function statusTagType(status?: number) {
  if (status === MERCHANT_AUDIT_STATUS.APPROVED) return 'success'
  if (status === MERCHANT_AUDIT_STATUS.APPROVED_UNPAID) return 'primary'
  if (status === MERCHANT_AUDIT_STATUS.REVIEWING) return 'warning'
  if (status === MERCHANT_AUDIT_STATUS.REJECTED) return 'danger'
  return 'info'
}

function canAudit(row?: RegisterUserItem | null) {
  return row?.auditStatus === MERCHANT_AUDIT_STATUS.REVIEWING
}

function formatAuditTime(row: RegisterUserItem) {
  const timestamp = toTimestamp(row.auditTime)
  if (!Number.isFinite(timestamp)) return '—'
  return format(timestamp, 'yyyy-MM-dd HH:mm')
}

function shopHref(value?: string | null) {
  const raw = value?.trim()
  if (!raw || /\s/.test(raw)) return ''
  return /^https?:\/\//i.test(raw) ? raw : `https://${raw}`
}

function formatAddress(row: RegisterUserItem) {
  const region = [row.country, row.province, row.city, row.postcode]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(' ')
  const street = row.companyAddr?.trim()
  if (region && street) return `${region} ${street}`
  return region || street || '—'
}

function isChinaMerchant(row: RegisterUserItem) {
  return row.merchantRegion === 'CN' || row.country === 'CN'
}

function documentsOf(row: RegisterUserItem): ReviewDoc[] {
  const docs: ReviewDoc[] = []
  if (row.businessLicenseUrl) {
    docs.push({ label: licenseDocLabel(row), url: row.businessLicenseUrl })
  }
  if (row.idCardFrontUrl) {
    docs.push({ label: idFrontDocLabel(row.idDocType), url: row.idCardFrontUrl })
  }
  if (row.idCardBackUrl) {
    docs.push({ label: '身份证反面', url: row.idCardBackUrl })
  }
  if (row.addressProofUrl) {
    docs.push({ label: '地址证明', url: row.addressProofUrl })
  }
  if (row.biometricUrl) {
    docs.push({ label: '生物验证', url: row.biometricUrl })
  }
  return docs
}


onMounted(()=>{
  queryDistributorAudit();
})





const selectedRows = ref<RegisterUserItem[]>([])

interface AuditFormState {
  id: number | null
  action: number | null
  userId: number | null
  remark: string
  interRemark: string
  rejectNode: number | null
}

interface ReviewDoc {
  label: string
  url: string
}

function emptyAuditForm(): AuditFormState {
  return {
    id: null,
    action: null,
    userId: null,
    remark: '',
    interRemark: '',
    rejectNode: null,
  }
}

const sheetVisible = ref(false)
const sheetMode = ref<'detail' | 'audit'>('detail')
const sheetRow = ref<RegisterUserItem | null>(null)
const auditForm = ref<AuditFormState>(emptyAuditForm())
const submitting = ref(false)
const previewIndex = ref(0)
const failedThumbs = ref<Record<string, boolean>>({})
const sheetDocs = computed(() => (sheetRow.value ? documentsOf(sheetRow.value) : []))
const sheetIsChina = computed(() => (sheetRow.value ? isChinaMerchant(sheetRow.value) : false))


/* ===== 事件处理函数 ===== */
function onSelectionChange(selection: RegisterUserItem[]) {
  selectedRows.value = selection
}

function onSearch() {
  pageNum.value = 1
  queryDistributorAudit();
}

function onReset() {
  query.value = { email: '', mobile: '', companyName: '', auditStatus: null }
  selectedRows.value = []
  pageNum.value = 1
  pageSize.value = ADMIN_DEFAULT_PAGE_SIZE
  onSearch()
  ElMessage.success('筛选条件已重置')
}

function handlePageChange(page: number) {
  pageNum.value = page
  queryDistributorAudit()
}

function handlePageSizeChange(size: number) {
  pageSize.value = size
  pageNum.value = 1
  queryDistributorAudit()
}

function batchApprove() {
  // 过滤出可操作的数据（非已通过状态）
  const operableRows = selectedRows.value.filter(row => row.infoAuditStatus !== 3)

  if (operableRows.length === 0) {
    ElMessage.warning('选中的记录均为已通过状态，无需再次通过')
    return
  }

  if (operableRows.length < selectedRows.value.length) {
    const excludedCount = selectedRows.value.length - operableRows.length
    ElMessage.info(`已自动排除 ${excludedCount} 条已通过的记录`)
  }

  updateSelectedStatus('已通过', operableRows)
}

function batchReject() {
  // 过滤出可操作的数据（非已通过状态）
  const operableRows = selectedRows.value.filter(row => row.infoAuditStatus !== 3)

  if (operableRows.length === 0) {
    ElMessage.warning('选中的记录均为已通过状态，无法驳回')
    return
  }

  if (operableRows.length < selectedRows.value.length) {
    const excludedCount = selectedRows.value.length - operableRows.length
    ElMessage.info(`已自动排除 ${excludedCount} 条已通过的记录`)
  }

  updateSelectedStatus('已驳回', operableRows)
}

function updateSelectedStatus(status: '已通过' | '已驳回', rowsToUpdate: RegisterUserItem[] = selectedRows.value) {
  if (!rowsToUpdate.length) {
    ElMessage.warning('请先选择要操作的记录')
    return
  }

  const actionText = status === '已通过' ? '通过' : '驳回'

  ElMessageBox.confirm(
      `确定要将选中的 ${rowsToUpdate.length} 条记录标记为「${status}」吗？`,
      '批量操作确认',
      {
        type: 'warning',
        confirmButtonText: '确定',
        cancelButtonText: '取消'
      },
  ).then(() => {

    ElMessage.success(`已批量${actionText} ${rowsToUpdate.length} 条记录`)
    selectedRows.value = []
  }).catch(() => {
    // 用户取消操作
  })
}

const rejectReasons = [
  { value: 2, label: '身份审核' },
  { value: 3, label: '企业审核' },
]

function openSheet(row: RegisterUserItem, mode: 'detail' | 'audit') {
  sheetRow.value = row
  sheetMode.value = mode
  sheetVisible.value = true
}

function openDetail(row: RegisterUserItem) {
  openSheet(row, 'detail')
}

function openAuditDialog(row: RegisterUserItem) {
  if (!canAudit(row)) {
    ElMessage.warning('只能对审核中的申请进行审核')
    return
  }
  auditForm.value = {
    id: row.userId ?? null,
    action: null,
    userId: row.userId ?? null,
    remark: row.remark || '',
    interRemark: row.interRemark || '',
    rejectNode: null,
  }
  openSheet(row, 'audit')
}

function continueAudit() {
  if (!sheetRow.value) return
  openAuditDialog(sheetRow.value)
}

async function submitAudit() {
  const row = sheetRow.value
  if (!row) return

  if (auditForm.value.action == null) {
    ElMessage.error('请选择通过或驳回')
    return
  }
  if (auditForm.value.action === 0) {
    if (auditForm.value.rejectNode == null) {
      ElMessage.error('请选择驳回节点')
      return
    }
    if (!auditForm.value.remark.trim()) {
      ElMessage.error('请填写驳回原因，该内容会发给分销商')
      return
    }
  }
  if (!row.userId) {
    ElMessage.error('缺少用户记录，无法提交审核')
    return
  }
  auditForm.value.userId = row.userId
  auditForm.value.id = row.userId
  submitting.value = true
  try {
    const res = await doAudit(auditForm.value) as { code?: number; message?: string }
    if (res && typeof res === 'object' && res.code != null && res.code !== 0 && res.code !== 200) {
      ElMessage.error(res.message || '审核提交失败')
      return
    }
    ElMessage.success(auditForm.value.action === 1 ? '审核已通过' : '已驳回申请')
    sheetVisible.value = false
    auditForm.value = emptyAuditForm()
    sheetRow.value = null
    await queryDistributorAudit()
  } catch {
    ElMessage.error('审核提交失败，请稍后重试')
  } finally {
    submitting.value = false
  }
}

function markThumbFailed(url: string) {
  failedThumbs.value = { ...failedThumbs.value, [url]: true }
}

function previewAttachment(url: string, fileName: string) {
  if (!url) {
    ElMessage.warning('附件地址不存在')
    return
  }
  previewIndex.value = 0
  currentFileArray.value = [{ fileUrl: url, fileName }]
  fileViewerVisible.value = true
}

function previewDocs(index: number) {
  const docs = sheetDocs.value
  if (!docs.length) return
  previewIndex.value = index
  currentFileArray.value = docs.map((doc) => ({ fileUrl: doc.url, fileName: doc.label }))
  fileViewerVisible.value = true
}
</script>

<template>
  <AdminPageShell>
    <!-- 筛选区 -->
    <AdminFilterCard>
      <el-form :inline="true" class="filter-form">
        <!-- 状态下拉 -->
        <el-form-item label="审核状态" class="status-select">
          <el-select v-model="query.auditStatus" clearable placeholder="全部">
            <el-option
                v-for="item in statusOptions"
                :key="item.value"
                :label="item.label"
                :value="item.value"
            />
          </el-select>
        </el-form-item>

        <el-form-item label="企业名称">
          <el-input v-model="query.companyName" placeholder="请输入企业名称" clearable />
        </el-form-item>

        <el-form-item label="邮箱">
          <el-input v-model="query.email" placeholder="请输入邮箱" clearable />
        </el-form-item>

        <el-form-item label="手机">
          <el-input v-model="query.mobile" placeholder="请输入手机号" clearable />
        </el-form-item>

        <el-form-item>
          <el-button type="primary" @click="onSearch">查询</el-button>
          <el-button @click="onReset">重置</el-button>
          <el-button
              type="success"
              :disabled="!selectedRows.length"
              @click="batchApprove"
          >
            批量通过
          </el-button>
          <el-button
              type="danger"
              plain
              :disabled="!selectedRows.length"
              @click="batchReject"
          >
            批量驳回
          </el-button>
        </el-form-item>
      </el-form>
    </AdminFilterCard>

    <!-- 表格 -->
    <AdminTableCard
        :total="total"
        :current-page="pageNum"
        :page-size="pageSize"
        @page-change="handlePageChange"
        @page-size-change="handlePageSizeChange"
    >
      <el-table
          :data="data"
          v-loading="loading"
          style="width: 100%"
          max-height="520"
          @selection-change="onSelectionChange"
          class="audit-table"
          :header-cell-style="{ textAlign: 'center' }"
          :cell-style="{ textAlign: 'center' }"
      >
        <el-table-column type="selection" width="48" align="center" />
        <el-table-column prop="username" label="账号" min-width="120" align="center" />
        <el-table-column prop="companyName" label="企业名称" min-width="180" align="center" />

        <!-- 税号字段 -->
        <el-table-column prop="abnCode" label="税号" min-width="160" align="center">
          <template #default="{ row }">
            <span class="tax-number">{{ row.abnCode}}</span>
          </template>
        </el-table-column>

        <!-- 法人字段 -->
        <el-table-column prop="legalPerson" label="法人" min-width="100" align="center">
          <template #default="{ row }">
            <span class="legal-person">{{ row.legalPerson }}</span>
          </template>
        </el-table-column>

        <el-table-column prop="buyerId" label="买家ID" min-width="180" align="center" />
        <el-table-column prop="email" label="邮箱" min-width="180" align="center" />

        <!-- 附件（图片格式） -->
        <el-table-column prop="attachment" label="营业执照" min-width="140" align="center">
          <template #default="{ row }">
            <el-link
                type="primary"
                class="attachment-link"
                @click="previewAttachment(row.businessLicenseUrl,'营业执照')"
            >
              <span class="image-icon">🖼️</span>
              营业执照
            </el-link>
          </template>
        </el-table-column>
        <!-- 附件（图片格式） -->
        <el-table-column prop="attachment" label="身份证-正面/驾照/护照" min-width="140" align="center">
          <template #default="{ row }">
            <el-link
                type="primary"
                class="attachment-link"
                @click="previewAttachment(row.idCardFrontUrl,'身份证-正面')"
            >
              <span class="image-icon">🖼️</span>
              身份证-正面/驾照/护照
            </el-link>
          </template>
        </el-table-column>
        <!-- 附件（图片格式） -->
        <el-table-column prop="attachment" label="身份证-反面" min-width="140" align="center">
          <template #default="{ row }">
            <el-link
                type="primary"
                class="attachment-link"
                @click="previewAttachment(row.idCardBackUrl,'身份证-反面')"
            >
              <span class="image-icon">🖼️</span>
              身份证-反面
            </el-link>
          </template>
        </el-table-column>
        <el-table-column prop="attachment" label="地址账单" min-width="140" align="center">
          <template #default="{ row }">
            <el-link
                type="primary"
                class="attachment-link"
                @click="previewAttachment(row.addressProofUrl,'地址账单')"
            >
              <span class="image-icon">🖼️</span>
              账单地址
            </el-link>
          </template>
        </el-table-column>
        <el-table-column prop="status" label="状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag v-if="row.auditStatusName">
              {{ row.auditStatusName}}
            </el-tag>
            <div v-else>
              --
            </div>
          </template>
        </el-table-column>

        <el-table-column label="提交时间" min-width="170" align="center">
          <template #default="{ row }">{{ formatSubmitTime(row) }}</template>
        </el-table-column>

        <!-- 备注列（只读显示） -->
        <el-table-column prop="remark" label="审核备注" min-width="200" align="center">
          <template #default="{ row }">
            <div class="remark-display">
              <span v-if="row.remark" class="remark-text">{{ row.remark }}</span>
              <span v-else class="no-remark">暂无备注</span>
            </div>
          </template>
        </el-table-column>
        <el-table-column prop="interRemark" label="内部备注" min-width="200" align="center">
          <template #default="{ row }">
            <div class="remark-display">
              <span v-if="row.interRemark" class="remark-text">{{ row.interRemark }}</span>
              <span v-else class="no-remark">暂无内部备注</span>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="操作" width="180" fixed="right" align="center">
          <template #default="{ row }">
            <AdminTableActions>
              <AdminActionButton @click="openDetail(row)">详情</AdminActionButton>
              <AdminActionButton
                v-if="row.auditStatus === 2"
                variant="success"
                @click="openAuditDialog(row)"
              >
                审核
              </AdminActionButton>
            </AdminTableActions>
          </template>
        </el-table-column>
      </el-table>
    </AdminTableCard>

    <el-dialog
        v-model="sheetVisible"
        :title="sheetMode === 'audit' ? '分销商入驻审核' : '分销商入驻详情'"
        width="870px"
        :close-on-click-modal="sheetMode !== 'audit'"
        class="detail-dialog"
        destroy-on-close
    >
      <div v-if="sheetRow" class="detail-container">
        <el-descriptions :column="2" border class="detail-descriptions">
          <el-descriptions-item label="企业名称" :span="2" label-align="right" label-class-name="detail-label">
            <span class="company-line">
              {{ displayText(sheetRow.companyName) }}
              <el-tag :type="statusTagType(sheetRow.auditStatus)">
                {{ sheetRow.auditStatusName || '—' }}
              </el-tag>
              <el-tag v-if="regionLabel(sheetRow.merchantRegion)" effect="plain">
                {{ regionLabel(sheetRow.merchantRegion) }}
              </el-tag>
            </span>
          </el-descriptions-item>
          <el-descriptions-item label="账号" label-align="right" label-class-name="detail-label">
            {{ displayText(sheetRow.username) }}
          </el-descriptions-item>
          <el-descriptions-item label="买家 ID" label-align="right" label-class-name="detail-label">
            {{ displayText(sheetRow.buyerId) }}
          </el-descriptions-item>
          <el-descriptions-item label="邮箱" label-align="right" label-class-name="detail-label">
            {{ displayText(sheetRow.email) }}
          </el-descriptions-item>
          <el-descriptions-item label="手机" label-align="right" label-class-name="detail-label">
            {{ displayText(sheetRow.mobile) }}
          </el-descriptions-item>
          <el-descriptions-item label="提交时间" label-align="right" label-class-name="detail-label">
            {{ formatSubmitTime(sheetRow) }}
          </el-descriptions-item>
          <el-descriptions-item label="审核时间" label-align="right" label-class-name="detail-label">
            {{ formatAuditTime(sheetRow) }}
          </el-descriptions-item>
          <el-descriptions-item :label="taxFieldLabel(sheetRow)" :span="sheetIsChina ? 2 : 1" label-align="right" label-class-name="detail-label">
            {{ displayText(sheetRow.abnCode) }}
          </el-descriptions-item>
          <el-descriptions-item v-if="!sheetIsChina" label="GST" label-align="right" label-class-name="detail-label">
            {{ displayText(sheetRow.gstCode) }}
          </el-descriptions-item>
          <el-descriptions-item label="注册地址" :span="2" label-align="right" label-class-name="detail-label">
            {{ formatAddress(sheetRow) }}
          </el-descriptions-item>
          <el-descriptions-item label="店铺链接" :span="2" label-align="right" label-class-name="detail-label">
            <a
              v-if="shopHref(sheetRow.companyWebsite)"
              class="website-link"
              :href="shopHref(sheetRow.companyWebsite)"
              target="_blank"
              rel="noopener noreferrer"
            >{{ sheetRow.companyWebsite }}</a>
            <span v-else>{{ displayText(sheetRow.companyWebsite) }}</span>
          </el-descriptions-item>
          <el-descriptions-item label="法人" label-align="right" label-class-name="detail-label">
            {{ displayText(sheetRow.legalPerson) }}
          </el-descriptions-item>
          <el-descriptions-item label="证件类型" label-align="right" label-class-name="detail-label">
            {{ displayText(idDocLabel(sheetRow.idDocType)) }}
          </el-descriptions-item>
          <el-descriptions-item label="证件号码" :span="2" label-align="right" label-class-name="detail-label">
            {{ displayText(sheetRow.legalIdNumber) }}
          </el-descriptions-item>
          <el-descriptions-item label="账户名" label-align="right" label-class-name="detail-label">
            {{ displayText(sheetRow.bankAccountName) }}
          </el-descriptions-item>
          <el-descriptions-item label="开户行" label-align="right" label-class-name="detail-label">
            {{ displayText(sheetRow.bankName) }}
          </el-descriptions-item>
          <el-descriptions-item v-if="sheetIsChina" label="开户支行" label-align="right" label-class-name="detail-label">
            {{ displayText(sheetRow.bankBranch) }}
          </el-descriptions-item>
          <template v-else>
            <el-descriptions-item label="BSB" label-align="right" label-class-name="detail-label">
              {{ displayText(sheetRow.bankBsb) }}
            </el-descriptions-item>
            <el-descriptions-item label="SWIFT" label-align="right" label-class-name="detail-label">
              {{ displayText(sheetRow.bankSwift) }}
            </el-descriptions-item>
          </template>
          <el-descriptions-item label="银行账号" :span="2" label-align="right" label-class-name="detail-label">
            {{ displayText(sheetRow.bankAccountNumber) }}
          </el-descriptions-item>
          <el-descriptions-item label="资质文件" :span="2" label-align="right" label-class-name="detail-label">
            <div v-if="sheetDocs.length" class="doc-row">
              <button
                  v-for="(doc, index) in sheetDocs"
                  :key="doc.label + doc.url"
                  type="button"
                  class="doc-link"
                  @click="previewDocs(index)"
              >
                <img
                    v-if="!failedThumbs[doc.url]"
                    :src="doc.url"
                    alt=""
                    @error="markThumbFailed(doc.url)"
                />
                <span v-else class="doc-fallback">文件</span>
                <span>{{ doc.label }}</span>
              </button>
            </div>
            <span v-else class="empty-line">未上传</span>
          </el-descriptions-item>
          <template v-if="sheetMode === 'detail'">
            <el-descriptions-item label="对外意见" :span="2" label-align="right" label-class-name="detail-label">
              {{ sheetRow.remark?.trim() || '暂无' }}
            </el-descriptions-item>
            <el-descriptions-item label="内部备注" :span="2" label-align="right" label-class-name="detail-label">
              {{ sheetRow.interRemark?.trim() || '暂无' }}
            </el-descriptions-item>
          </template>
        </el-descriptions>

        <el-form v-if="sheetMode === 'audit'" label-width="88px" class="audit-form">
          <el-form-item label="审核结果">
            <el-radio-group v-model="auditForm.action" class="result-radio">
              <el-radio :value="1">
                <span class="radio-icon success">✓</span>
                通过
              </el-radio>
              <el-radio :value="0">
                <span class="radio-icon danger">✗</span>
                驳回
              </el-radio>
            </el-radio-group>
          </el-form-item>
          <el-form-item v-if="auditForm.action === 0" label="驳回节点">
            <el-select v-model="auditForm.rejectNode" placeholder="请选择驳回节点" class="reason-select">
              <el-option
                  v-for="reason in rejectReasons"
                  :key="reason.value"
                  :label="reason.label"
                  :value="reason.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item :label="auditForm.action === 0 ? '驳回原因' : '对外意见'">
            <el-input
                v-model="auditForm.remark"
                type="textarea"
                :rows="2"
                :placeholder="auditForm.action === 0 ? '请说明需要修改的内容，将发给分销商' : '选填，将发给分销商'"
                maxlength="200"
                show-word-limit
            />
          </el-form-item>
          <el-form-item label="内部备注">
            <el-input
                v-model="auditForm.interRemark"
                type="textarea"
                :rows="2"
                placeholder="仅后台可见"
                maxlength="200"
                show-word-limit
            />
          </el-form-item>
        </el-form>
      </div>

      <template #footer>
        <el-button @click="sheetVisible = false">{{ sheetMode === 'audit' ? '取消' : '关闭' }}</el-button>
        <el-button
            v-if="sheetMode === 'detail' && canAudit(sheetRow)"
            type="primary"
            @click="continueAudit"
        >
          去审核
        </el-button>
        <el-button
            v-if="sheetMode === 'audit'"
            type="primary"
            :loading="submitting"
            @click="submitAudit"
        >
          确认提交
        </el-button>
      </template>
    </el-dialog>
  </AdminPageShell>
  <FileViewer
      v-model="fileViewerVisible"
      :file-array="currentFileArray"
      :initial-index="previewIndex"
      @close="fileViewerVisible = false"
  />

</template>

<style scoped>
.filter-form {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}

.status-select :deep(.el-select) {
  width: 140px;
}

/* 表格样式 */
.audit-table {
  --el-table-header-bg-color: #f8fafc;
  --el-table-border-color: #eef2f7;
}

.audit-table :deep(.el-table__header th) {
  font-weight: 600;
  color: #1e293b;
  text-align: center;
}

.audit-table :deep(.el-table__cell) {
  text-align: center;
}

/* 税号字体样式与其他文本保持一致 */
.tax-number {
  font-size: 14px;
  color: #1e293b;
  font-weight: 500;
  letter-spacing: normal;
}

.legal-person {
  font-weight: 500;
  color: #1e293b;
  font-size: 14px;
}

.attachment-link {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  font-size: 13px;
}

.image-icon {
  font-size: 14px;
}

.status-tag {
  font-weight: 500;
}

.remark-display {
  padding: 6px 0;
}

.remark-text {
  font-size: 13px;
  color: #1e293b;
  line-height: 1.5;
}

.no-remark {
  font-size: 13px;
  color: #94a3b8;
  font-style: italic;
}

/* 入驻详情 / 审核 */
.detail-dialog :deep(.el-dialog__header) {
  padding: 12px 16px;
  margin-right: 0;
}

.detail-dialog :deep(.el-dialog__body) {
  max-height: calc(100vh - 140px);
  overflow: auto;
  padding: 12px 16px;
}

.detail-dialog :deep(.el-dialog__footer) {
  padding: 8px 16px 12px;
}

.detail-container {
  padding: 0;
}

.detail-descriptions :deep(.el-descriptions__cell) {
  padding: 6px 10px;
  font-size: 14px;
}

:deep(.detail-label) {
  width: 96px;
  font-size: 14px;
  font-weight: 600;
  background-color: var(--el-fill-color-light);
}

.company-line {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.doc-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.doc-link {
  width: 88px;
  padding: 0;
  overflow: hidden;
  border: 1px solid var(--el-border-color);
  border-radius: 4px;
  background: #fff;
  cursor: pointer;
  text-align: center;
}

.doc-link img,
.doc-fallback {
  display: block;
  width: 100%;
  height: 52px;
  object-fit: contain;
  background: var(--el-fill-color-light);
}

.doc-fallback {
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--el-text-color-secondary);
  font-size: 14px;
}

.doc-link span:last-child {
  display: block;
  padding: 4px;
  color: var(--el-text-color-regular);
  font-size: 14px;
  line-height: 1.4;
}

.empty-line {
  color: var(--el-text-color-placeholder);
  font-size: 14px;
}

.audit-form {
  margin-top: 12px;
  padding-top: 10px;
  border-top: 1px solid var(--el-border-color-lighter);
}

.audit-form :deep(.el-form-item) {
  margin-bottom: 10px;
}

.audit-form :deep(.el-textarea__inner) {
  padding: 6px 8px;
}

.reason-select {
  width: 100%;
}

.result-radio {
  display: flex;
  gap: 8px;
  width: 100%;
}

.result-radio :deep(.el-radio) {
  flex: 1;
  height: 34px;
  margin-right: 0;
  padding: 0 10px;
  border: 2px solid #e2e8f0;
  border-radius: 8px;
  background: #fff;
}

.result-radio :deep(.el-radio.is-checked) {
  border-color: #3b82f6;
  background: #eff6ff;
}

.result-radio :deep(.el-radio__label) {
  display: inline-flex;
  align-items: center;
}

.radio-icon {
  width: 20px;
  height: 20px;
  margin-right: 8px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  font-weight: 700;
}

.radio-icon.success {
  background: #dcfce7;
  color: #16a34a;
}

.radio-icon.danger {
  background: #fee2e2;
  color: #dc2626;
}

.website-link {
  color: #2563eb;
  word-break: break-all;
}

</style>
