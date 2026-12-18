<script setup lang="ts">
import { reactive, ref } from 'vue'
import type { UploadProps } from 'element-plus'
import { ElMessage, ElMessageBox } from 'element-plus'
import { UploadFilled } from '@element-plus/icons-vue'
import AdminPageShell from '@/admin-console/components/AdminPageShell.vue'
import AdminFilterCard from '@/admin-console/components/AdminFilterCard.vue'
import AdminTableCard from '@/admin-console/components/AdminTableCard.vue'
import AdminDistributorSelect from '@/admin-console/components/AdminDistributorSelect.vue'
import AdminActionButton from '@/admin-console/components/AdminActionButton.vue'
import AdminTableActions from '@/admin-console/components/AdminTableActions.vue'
import DateTimeRangePicker from '@/components/DateTimeRangePicker.vue'
import FileViewer from '@/components/file/FileViewer.vue'
import request from '@/utils/request'
import { formatOrderPrice } from '@/utils/orderPrice'

const rows = ref<any[]>([])
const loading = ref(false)
const acting = ref(false)
const pageNum = ref(1)
const pageSize = ref(20)
const total = ref(0)
const activeTab = ref('PENDING')
const current = ref<any>(null)
const reason = ref('')
const refundVoucherUrls = ref<string[]>([])
const refundUploading = ref(0)
const visible = ref(false)
const decided = ref(false)
const previewVisible = ref(false)
const previewIndex = ref(0)
const previewFiles = ref<string[]>([])
const filters = reactive({
  applyNo: '',
  userId: undefined as number | undefined,
  applyDateRange: [] as string[],
})

const rejectReasonOptions = [
  '未收到该笔款项',
  '付款金额与申请金额不符',
  '付款账户与入驻资料不符',
  '流水号与付款凭证不符',
  '付款凭证无法辨认',
  '重复提交',
  '款项已原路退回',
]

function money(amount?: number, currency?: string) {
  return formatOrderPrice(amount ?? 0, currency || 'AUD')
}

function timeText(value?: string) {
  if (!value) return '—'
  return String(value).replace('T', ' ').slice(0, 19)
}

function statusLabel(value?: string) {
  if (value === 'PENDING') return '待审核'
  if (value === 'APPROVED') return '已通过'
  if (value === 'REJECTED') return '已驳回'
  return value || '—'
}

function distributorLabel(row: any) {
  const name = String(row?.distributorName || '').trim()
  const buyerId = String(row?.buyerId || '').trim()
  if (name && buyerId) return `${buyerId}（${name}）`
  return name || buyerId || '—'
}

async function load() {
  loading.value = true
  try {
    const res: any = await request.post('/adminapi/admin/wallet/recharge', {
      status: activeTab.value === 'ALL' ? undefined : activeTab.value,
      applyNo: filters.applyNo.trim() || undefined,
      userId: filters.userId,
      startTime: filters.applyDateRange?.[0],
      endTime: filters.applyDateRange?.[1],
      pageNum: pageNum.value,
      pageSize: pageSize.value,
    })
    const page = res?.data ?? res
    rows.value = page.records || []
    total.value = Number(page.total || 0)
  } finally {
    loading.value = false
  }
}

function onSearch() {
  pageNum.value = 1
  void load()
}

function onReset() {
  filters.applyNo = ''
  filters.userId = undefined
  filters.applyDateRange = []
  onSearch()
}

function onTabChange() {
  onSearch()
}

async function open(row: any) {
  try {
    const res: any = await request.post('/adminapi/admin/wallet/recharge/lock', { id: row.id })
    current.value = res?.data ?? res
    reason.value = ''
    refundVoucherUrls.value = []
    refundUploading.value = 0
    decided.value = false
    visible.value = true
  } catch {
    await load()
  }
}

async function close() {
  const id = !decided.value ? current.value?.id : undefined
  decided.value = true
  current.value = null
  visible.value = false
  if (id) {
    await request.post('/adminapi/admin/wallet/recharge/release', { id }).catch(() => undefined)
  }
}

function decisionSummary() {
  const row = current.value
  return `${row.applyNo}，${distributorLabel(row)}，${money(row.amount, row.currency)}`
}

async function approve() {
  const row = current.value
  if (!row) return
  try {
    await ElMessageBox.confirm(
      `确认通过 ${decisionSummary()} 充值申请，并立即入账？若符合活动的会同时发券。`,
      '通过并入账',
      { type: 'warning', confirmButtonText: '确认入账', cancelButtonText: '取消' },
    )
  } catch {
    return
  }
  acting.value = true
  try {
    await request.post('/adminapi/admin/wallet/recharge/approve', { id: row.id })
    decided.value = true
    ElMessage.success('已通过')
    visible.value = false
    current.value = null
    await load()
  } finally {
    acting.value = false
  }
}

function isPdf(url: string) {
  return /\.pdf(?:$|[?#])/i.test(url)
}

const beforeRefundVoucher: UploadProps['beforeUpload'] = (file) => {
  if (refundVoucherUrls.value.length >= 9) {
    ElMessage.warning('退款凭证最多 9 张')
    return false
  }
  const pdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name)
  if (!file.type.startsWith('image/') && !pdf) {
    ElMessage.warning('请上传图片或PDF')
    return false
  }
  refundUploading.value += 1
  return true
}

const onRefundVoucherSuccess: UploadProps['onSuccess'] = (response: any) => {
  refundUploading.value = Math.max(0, refundUploading.value - 1)
  const url = typeof response?.data === 'string' ? response.data : response?.data?.url || response?.url
  if (!url || typeof url !== 'string') {
    ElMessage.error('上传失败')
    return
  }
  if (refundVoucherUrls.value.length >= 9) {
    ElMessage.warning('退款凭证最多 9 张')
    return
  }
  if (!refundVoucherUrls.value.includes(url)) {
    refundVoucherUrls.value.push(url)
  }
}

const onRefundVoucherError: UploadProps['onError'] = () => {
  refundUploading.value = Math.max(0, refundUploading.value - 1)
  ElMessage.error('上传失败')
}

function removeRefundVoucher(index: number) {
  refundVoucherUrls.value.splice(index, 1)
}

function reasonParts(value: string) {
  return value.split(/[；;]/).map((item) => item.trim()).filter(Boolean)
}

function reasonSelected(text: string) {
  return reasonParts(reason.value).includes(text)
}

function pickReason(text: string) {
  const parts = reasonParts(reason.value)
  const index = parts.indexOf(text)
  if (index >= 0) {
    parts.splice(index, 1)
  } else {
    parts.push(text)
  }
  const next = parts.join('；')
  if (next.length > 200) {
    ElMessage.warning('驳回原因最多 200 字')
    return
  }
  reason.value = next
}

async function reject() {
  if (refundUploading.value > 0) {
    ElMessage.warning('凭证还在上传，请稍候')
    return
  }
  if (!reason.value.trim()) {
    ElMessage.warning('请填写驳回原因')
    return
  }
  const row = current.value
  if (!row) return
  const rejectReason = reason.value.trim()
  const voucherNote = refundVoucherUrls.value.length
    ? `已上传 ${refundVoucherUrls.value.length} 张退款凭证。`
    : '当前未上传任何退款凭证。'
  try {
    await ElMessageBox.confirm(
      `确认驳回 ${decisionSummary()} 充值申请？原因：${rejectReason}。${voucherNote}驳回后不入账、不发券。`,
      '驳回充值',
      {
        type: 'warning',
        confirmButtonText: '确认驳回',
        cancelButtonText: '取消',
        confirmButtonClass: 'el-button--danger',
      },
    )
  } catch {
    return
  }
  acting.value = true
  try {
    await request.post('/adminapi/admin/wallet/recharge/reject', {
      id: row.id,
      rejectReason,
      refundVoucherUrls: refundVoucherUrls.value,
    })
    decided.value = true
    ElMessage.success('已驳回')
    visible.value = false
    current.value = null
    await load()
  } finally {
    acting.value = false
  }
}

function urlList(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((item) => String(item || '').trim()).filter(Boolean)
  if (typeof value === 'string' && value.trim()) {
    try {
      const parsed = JSON.parse(value)
      if (Array.isArray(parsed)) return parsed.map((item) => String(item || '').trim()).filter(Boolean)
    } catch {
      return [value.trim()]
    }
  }
  return []
}

function voucherList(row: any): string[] {
  return urlList(row?.voucherUrls ?? row?.voucherUrl)
}

function refundVoucherList(row: any): string[] {
  return urlList(row?.refundVoucherUrls)
}

function openVoucher(urls: string[], index = 0) {
  if (!urls.length) return
  previewFiles.value = urls
  previewIndex.value = index
  previewVisible.value = true
}

void load()
</script>

<template>
  <AdminPageShell>
    <div class="audit-page">
      <AdminFilterCard>
        <el-tabs v-model="activeTab" class="status-tabs" @tab-change="onTabChange">
          <el-tab-pane label="待审核" name="PENDING" />
          <el-tab-pane label="已通过" name="APPROVED" />
          <el-tab-pane label="已驳回" name="REJECTED" />
          <el-tab-pane label="全部" name="ALL" />
        </el-tabs>
        <el-form :inline="true" class="search-form" @submit.prevent="onSearch">
          <el-form-item label="单号">
            <el-input v-model="filters.applyNo" placeholder="请输入单号" clearable style="width: 200px" />
          </el-form-item>
          <el-form-item label="分销商">
            <AdminDistributorSelect v-model="filters.userId" />
          </el-form-item>
          <el-form-item label="申请时间">
            <DateTimeRangePicker v-model="filters.applyDateRange" />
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
        @page-change="(page) => { pageNum = page; load() }"
        @page-size-change="(size) => { pageSize = size; pageNum = 1; load() }"
      >
        <el-table :data="rows" stripe border v-loading="loading">
          <el-table-column prop="applyNo" label="单号" min-width="180" align="center" />
          <el-table-column label="分销商" min-width="200" align="center" show-overflow-tooltip>
            <template #default="{ row }">{{ distributorLabel(row) }}</template>
          </el-table-column>
          <el-table-column label="金额" min-width="140" align="center">
            <template #default="{ row }">{{ money(row.amount, row.currency) }}</template>
          </el-table-column>
          <el-table-column prop="payerName" label="付款人" min-width="120" align="center" show-overflow-tooltip />
          <el-table-column prop="payerAccount" label="付款账号" min-width="180" align="center" show-overflow-tooltip />
          <el-table-column prop="serialNo" label="流水号" min-width="150" align="center" show-overflow-tooltip />
          <el-table-column label="状态" width="80" align="center">
            <template #default="{ row }">
              <span class="status-pill" :class="`status-pill--${String(row.status || '').toLowerCase()}`">{{ statusLabel(row.status) }}</span>
            </template>
          </el-table-column>
          <el-table-column label="审核人" min-width="170" align="center" show-overflow-tooltip>
            <template #default="{ row }">
              <span v-if="row.lockUserName">{{ row.lockUserName }} · {{ timeText(row.lockTime) }}</span>
              <span v-else class="muted-dash">—</span>
            </template>
          </el-table-column>
          <el-table-column label="申请时间" width="168" align="center">
            <template #default="{ row }"><span class="time-cell">{{ timeText(row.submitTime) }}</span></template>
          </el-table-column>
          <el-table-column label="操作" width="190" fixed="right" align="center">
            <template #default="{ row }">
              <AdminTableActions>
                <AdminActionButton v-if="row.status === 'PENDING'" @click="open(row)">审核</AdminActionButton>
                <AdminActionButton v-if="voucherList(row).length" variant="info" @click="openVoucher(voucherList(row))">付款凭证</AdminActionButton>
                <AdminActionButton v-if="refundVoucherList(row).length" variant="danger" @click="openVoucher(refundVoucherList(row))">退款凭证</AdminActionButton>
              </AdminTableActions>
            </template>
          </el-table-column>
        </el-table>
      </AdminTableCard>
    </div>

    <el-dialog :model-value="visible" title="审核充值" width="650px" @close="close">
      <template v-if="current">
        <el-descriptions :column="1" border>
          <el-descriptions-item label="单号">{{ current.applyNo }}</el-descriptions-item>
          <el-descriptions-item label="分销商">{{ distributorLabel(current) }}</el-descriptions-item>
          <el-descriptions-item label="金额">{{ money(current.amount, current.currency) }}</el-descriptions-item>
          <el-descriptions-item label="付款人">{{ current.payerName }}</el-descriptions-item>
          <el-descriptions-item label="付款账号">{{ current.payerAccount }}</el-descriptions-item>
          <el-descriptions-item label="流水号">{{ current.serialNo }}</el-descriptions-item>
          <el-descriptions-item label="付款凭证">
            <div v-if="voucherList(current).length" class="voucher-preview-list">
              <button
                v-for="(url, index) in voucherList(current)"
                :key="`${url}-${index}`"
                type="button"
                class="voucher-preview"
                @click="openVoucher(voucherList(current), index)"
              >
                <img v-if="!isPdf(url)" :src="url" alt="" />
                <span v-else>PDF</span>
              </button>
            </div>
            <span v-else>—</span>
          </el-descriptions-item>
        </el-descriptions>
        <div class="voucher-field">
          <div class="voucher-field__head">
            <div class="voucher-field__label">退款凭证</div>
            <p class="voucher-field__hint">若客户已经打款，驳回后要把钱退回时，请上传退款回单。图片或PDF，最多 9 张。没收到款可以不传。</p>
          </div>
          <div class="voucher-list">
            <button
              v-for="(url, index) in refundVoucherUrls"
              :key="`${url}-${index}`"
              type="button"
              class="voucher-thumb"
              @click="openVoucher(refundVoucherUrls, index)"
            >
              <img v-if="!isPdf(url)" :src="url" alt="" />
              <span v-else>PDF</span>
              <span class="voucher-thumb__remove" @click.stop="removeRefundVoucher(index)">×</span>
            </button>
            <el-upload
              v-if="refundVoucherUrls.length < 9"
              multiple
              accept="image/*,.pdf,application/pdf"
              action="/ds/mallapi/common/uploadFile/upload"
              :show-file-list="false"
              :before-upload="beforeRefundVoucher"
              :on-success="onRefundVoucherSuccess"
              :on-error="onRefundVoucherError"
            >
              <div class="voucher-add">
                <el-icon><UploadFilled /></el-icon>
                <span>上传</span>
              </div>
            </el-upload>
          </div>
        </div>
        <el-input v-model="reason" class="reason" type="textarea" :rows="3" maxlength="200" show-word-limit placeholder="驳回时填写原因" />
        <div class="reason-options">
          <button
            v-for="item in rejectReasonOptions"
            :key="item"
            type="button"
            class="reason-option"
            :class="{ 'is-active': reasonSelected(item) }"
            @click="pickReason(item)"
          >
            {{ item }}
          </button>
        </div>
      </template>
      <template #footer>
        <el-button @click="close">退出</el-button>
        <el-button type="danger" plain :loading="acting || refundUploading > 0" @click="reject">驳回</el-button>
        <el-button type="primary" :loading="acting" @click="approve">通过并入账</el-button>
      </template>
    </el-dialog>

    <FileViewer
      v-model="previewVisible"
      :file-array="previewFiles"
      :initial-index="previewIndex"
      @close="previewVisible = false"
    />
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
  min-width: 50px;
  height: 24px;
  font-size: 12px;
  font-weight: 600;
}

.status-pill--pending { color: #0055ff; }
.status-pill--approved { color: #047857; }
.status-pill--rejected { color: #be123c; }

.time-cell { color: #334155; }
.muted-dash { color: #94a3b8; }
.reason { margin-top: 16px; }

.reason-options {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 8px;
}

.reason-option {
  padding: 4px 10px;
  border: 1px solid #e2e8f0;
  border-radius: 999px;
  background: #f8fafc;
  color: #334155;
  font-size: 12px;
  line-height: 18px;
  cursor: pointer;

  &.is-active {
    border-color: #be123c;
    background: #fff1f2;
    color: #be123c;
  }
}

.voucher-field {
  margin-top: 16px;
}

.voucher-field__head {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin-bottom: 8px;
}

.voucher-field__label {
  flex: none;
  color: #0f172a;
  font-size: 13px;
  font-weight: 600;
  line-height: 1.5;
}

.voucher-field__hint {
  margin: 0;
  color: #64748b;
  font-size: 12px;
  line-height: 1.5;
}

.voucher-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.voucher-thumb,
.voucher-add {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 72px;
  height: 72px;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  background: #f8fafc;
  overflow: hidden;
}

.voucher-thumb {
  padding: 0;
  cursor: pointer;
  color: #be123c;
  font-size: 14px;
  font-weight: 600;

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
}

.voucher-thumb__remove {
  position: absolute;
  top: 2px;
  right: 2px;
  width: 18px;
  height: 18px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.72);
  color: #fff;
  font-size: 14px;
  line-height: 18px;
}

.voucher-add {
  flex-direction: column;
  gap: 4px;
  color: #64748b;
  font-size: 12px;
  cursor: pointer;
}

.voucher-preview-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.voucher-preview {
  width: 72px;
  height: 72px;
  padding: 0;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  background: #f8fafc;
  overflow: hidden;
  cursor: pointer;

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  span {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    height: 100%;
    color: #be123c;
    font-size: 14px;
    font-weight: 600;
  }
}
</style>
