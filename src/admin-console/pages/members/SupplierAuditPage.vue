<script setup lang="ts">
import { computed, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import AdminPageShell from '@/admin-console/components/AdminPageShell.vue'
import AdminHeaderCard from '@/admin-console/components/AdminHeaderCard.vue'
import AdminFilterCard from '@/admin-console/components/AdminFilterCard.vue'
import AdminActionButton from '@/admin-console/components/AdminActionButton.vue'
import AdminTableActions from '@/admin-console/components/AdminTableActions.vue'
import AdminTableCard from '@/admin-console/components/AdminTableCard.vue'
import { useAdminPagination } from '@/admin-console/composables/useAdminPagination'

/* ===== 状态定义 ===== */
const activeStatus = ref<'all' | 'pending' | 'approved' | 'rejected'>('all')

const statusOptions = [
  { label: '全部', value: 'all' },
  { label: '待审核', value: 'pending' },
  { label: '已通过', value: 'approved' },
  { label: '已驳回', value: 'rejected' },
] as const

/* ===== 查询条件 ===== */
const query = ref({
  email: '',
  phone: '',
  company: '',
})

/* ===== 表格数据类型定义 ===== */
interface SupplierRow {
  id: string
  account: string
  email: string
  company: string
  taxNumber: string
  legalPerson: string
  attachment: string
  attachmentUrl: string
  submittedAt: string
  status: '待审核' | '已通过' | '已驳回'
  auditRemark: string
  remark: string
}

/* ===== 表格数据 ===== */
const sourceRows = ref<SupplierRow[]>([
  {
    id: '1',
    account: 'supp_001',
    email: 'supp001@demo.com',
    company: '南洋供应链有限公司',
    taxNumber: '91440300MA5F8X9Y7R',
    legalPerson: '张伟',
    attachment: '营业执照.jpg',
    attachmentUrl: '/images/business_license_1.jpg',
    submittedAt: '2026-05-27 17:20',
    status: '待审核',
    auditRemark: '',
    remark: '',
  },
  {
    id: '2',
    account: 'supp_002',
    email: 'supp002@demo.com',
    company: '新南威尔士贸易',
    taxNumber: '91110108MA01G7QK5N',
    legalPerson: '李娜',
    attachment: '营业执照.png',
    attachmentUrl: '/images/business_license_2.png',
    submittedAt: '2026-05-26 13:15',
    status: '已通过',
    auditRemark: '资质齐全，符合要求',
    remark: '优质供应商，长期合作',
  },
])

const selectedRows = ref<SupplierRow[]>([])

/* ===== 审核对话框 ===== */
const auditDialogVisible = ref(false)
const currentAuditRow = ref<SupplierRow | null>(null)
const auditForm = ref({
  action: 'approve' as 'approve' | 'reject',
  auditRemark: '',
  internalRemark: '',
})

/* ===== 详情弹窗 ===== */
const detailVisible = ref(false)
const currentRow = ref<SupplierRow | null>(null)

/* ===== 计算属性 ===== */
const rows = computed(() => {
  const statusMap: Record<string, string> = {
    pending: '待审核',
    approved: '已通过',
    rejected: '已驳回',
  }

  return sourceRows.value.filter((item) => {
    // 状态筛选
    const matchStatus =
        activeStatus.value === 'all' ||
        item.status === statusMap[activeStatus.value]

    // 邮箱筛选
    const matchEmail = !query.value.email ||
        item.email.toLowerCase().includes(query.value.email.trim().toLowerCase())

    // 账号/手机筛选
    const matchPhone = !query.value.phone ||
        item.account.includes(query.value.phone.trim())

    // 企业名称筛选
    const matchCompany = !query.value.company ||
        item.company.toLowerCase().includes(query.value.company.trim().toLowerCase())

    return matchStatus && matchEmail && matchPhone && matchCompany
  })
})

const { pageNum, pageSize, total, pageRows, onPageChange, onSizeChange, resetPage } =
    useAdminPagination(rows)

/* ===== 事件处理函数 ===== */
function onSelectionChange(selection: SupplierRow[]) {
  selectedRows.value = selection
}

function onSearch() {
  resetPage()
  ElMessage.success(`查询完成，共找到 ${rows.value.length} 条记录`)
}

function onReset() {
  query.value = { email: '', phone: '', company: '' }
  activeStatus.value = 'all'
  selectedRows.value = []
  resetPage()
  ElMessage.success('筛选条件已重置')
}

function batchApprove() {
  // 过滤出可操作的数据（非已通过状态）
  const operableRows = selectedRows.value.filter(row => row.status !== '已通过')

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
  const operableRows = selectedRows.value.filter(row => row.status !== '已通过')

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

function updateSelectedStatus(status: '已通过' | '已驳回', rowsToUpdate: SupplierRow[] = selectedRows.value) {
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
    const ids = new Set(rowsToUpdate.map(item => item.id))

    sourceRows.value = sourceRows.value.map((row) => {
      if (ids.has(row.id) && row.status !== '已通过') {
        return {
          ...row,
          status,
          auditRemark: status === '已通过' ? '批量通过审核' : '批量驳回审核'
        }
      }
      return row
    })

    ElMessage.success(`已批量${actionText} ${rowsToUpdate.length} 条记录`)
    selectedRows.value = []
  }).catch(() => {
    // 用户取消操作
  })
}

/* ===== 审核功能 ===== */
function openAuditDialog(row: SupplierRow) {
  if (row.status !== '待审核') {
    ElMessage.warning('只能对待审核状态的记录进行审核')
    return
  }

  currentAuditRow.value = row
  auditForm.value.action = 'approve'
  auditForm.value.auditRemark = row.auditRemark || ''
  auditForm.value.internalRemark = row.remark || ''
  auditDialogVisible.value = true
}

function submitAudit() {
  if (!currentAuditRow.value) return

  const statusMap = {
    approve: '已通过' as const,
    reject: '已驳回' as const,
  }

  const newStatus = statusMap[auditForm.value.action]

  // 更新数据
  const index = sourceRows.value.findIndex(row => row.id === currentAuditRow.value!.id)
  if (index !== -1) {
    sourceRows.value[index] = {
      ...sourceRows.value[index],
      status: newStatus,
      auditRemark: auditForm.value.auditRemark,
      remark: auditForm.value.internalRemark
    }
  }

  ElMessage.success(`审核完成：${newStatus}`)
  auditDialogVisible.value = false

  // 重置表单
  auditForm.value.auditRemark = ''
  auditForm.value.internalRemark = ''
  currentAuditRow.value = null
}

/* ===== 详情弹窗 ===== */
function openDetail(row: SupplierRow) {
  currentRow.value = row
  detailVisible.value = true
}

/* ===== 附件预览 ===== */
function previewAttachment(url: string) {
  if (!url) {
    ElMessage.warning('附件地址不存在')
    return
  }
  window.open(url, '_blank')
}
</script>

<template>
  <AdminPageShell>
    <!-- 筛选区 -->
    <AdminFilterCard>
      <el-form :inline="true" class="filter-form">
        <!-- 状态下拉 -->
        <el-form-item label="审核状态" class="status-select">
          <el-select v-model="activeStatus" placeholder="全部">
            <el-option
                v-for="item in statusOptions"
                :key="item.value"
                :label="item.label"
                :value="item.value"
            />
          </el-select>
        </el-form-item>

        <el-form-item label="企业名称">
          <el-input v-model="query.company" placeholder="请输入企业名称" clearable />
        </el-form-item>

        <el-form-item label="邮箱">
          <el-input v-model="query.email" placeholder="请输入邮箱" clearable />
        </el-form-item>

        <el-form-item label="手机">
          <el-input v-model="query.phone" placeholder="请输入手机号" clearable />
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
        @page-change="onPageChange"
        @page-size-change="onSizeChange"
    >
      <el-table
          :data="pageRows"
          style="width: 100%"
          max-height="520"
          @selection-change="onSelectionChange"
          class="audit-table"
          :header-cell-style="{ textAlign: 'center' }"
          :cell-style="{ textAlign: 'center' }"
      >
        <el-table-column type="selection" width="48" align="center" />
        <el-table-column prop="account" label="账号" min-width="120" align="center" />
        <el-table-column prop="company" label="企业名称" min-width="180" align="center" />

        <!-- 税号字段 -->
        <el-table-column prop="taxNumber" label="税号" min-width="160" align="center">
          <template #default="{ row }">
            <span class="tax-number">{{ row.taxNumber }}</span>
          </template>
        </el-table-column>

        <!-- 法人字段 -->
        <el-table-column prop="legalPerson" label="法人" min-width="100" align="center">
          <template #default="{ row }">
            <span class="legal-person">{{ row.legalPerson }}</span>
          </template>
        </el-table-column>

        <el-table-column prop="email" label="邮箱" min-width="180" align="center" />

        <!-- 附件（图片格式） -->
        <el-table-column prop="attachment" label="附件" min-width="140" align="center">
          <template #default="{ row }">
            <el-link
                type="primary"
                class="attachment-link"
                @click="previewAttachment(row.attachmentUrl)"
            >
              <span class="image-icon">🖼️</span>
              {{ row.attachment }}
            </el-link>
          </template>
        </el-table-column>

        <el-table-column prop="status" label="状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag
                :type="
                row.status === '已通过'
                  ? 'success'
                  : row.status === '待审核'
                  ? 'warning'
                  : 'danger'
              "
                size="small"
                class="status-tag"
            >
              {{ row.status }}
            </el-tag>
          </template>
        </el-table-column>

        <el-table-column prop="submittedAt" label="提交时间" min-width="160" align="center" />

        <!-- 备注列（只读显示） -->
        <el-table-column prop="remark" label="备注" min-width="200" align="center">
          <template #default="{ row }">
            <div class="remark-display">
              <span v-if="row.remark" class="remark-text">{{ row.remark }}</span>
              <span v-else class="no-remark">暂无备注</span>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="操作" width="180" fixed="right" align="center">
          <template #default="{ row }">
            <AdminTableActions>
              <AdminActionButton @click="openDetail(row)">详情</AdminActionButton>
              <AdminActionButton
                v-if="row.status === '待审核'"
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

    <!-- 审核弹窗 -->
    <el-dialog
        v-model="auditDialogVisible"
        title="供应商入驻审核"
        width="540px"
        :close-on-click-modal="false"
        class="audit-dialog"
    >
      <div class="audit-wrapper" v-if="currentAuditRow">
        <!-- 审核对象信息 -->
        <div class="audit-target">
          <div class="target-header">
            <div class="company-info">
              <h3 class="company-name">{{ currentAuditRow.company }}</h3>
              <p class="account-info">账号：{{ currentAuditRow.account }}</p>
            </div>
            <el-tag
                :type="
                currentAuditRow.status === '已通过'
                  ? 'success'
                  : currentAuditRow.status === '待审核'
                  ? 'warning'
                  : 'danger'
              "
                size="large"
                class="status-tag"
            >
              {{ currentAuditRow.status }}
            </el-tag>
          </div>

          <div class="target-meta">
            <div class="meta-item">
              <span class="meta-icon">📧</span>
              <span class="meta-text">{{ currentAuditRow.email }}</span>
            </div>
            <div class="meta-item">
              <span class="meta-icon">👤</span>
              <span class="meta-text">法人：{{ currentAuditRow.legalPerson }}</span>
            </div>
            <div class="meta-item">
              <span class="meta-icon">🖼️</span>
              <el-link
                  type="primary"
                  class="file-link"
                  @click="previewAttachment(currentAuditRow.attachmentUrl)"
              >
                {{ currentAuditRow.attachment }}
              </el-link>
            </div>
          </div>
        </div>

        <!-- 审核表单 -->
        <div class="audit-form">
          <!-- 审核结果 -->
          <div class="form-section">
            <div class="section-label">审核结果</div>
            <el-radio-group v-model="auditForm.action" class="result-radio">
              <el-radio value="approve" class="approve-radio">
                <span class="radio-icon success">✓</span>
                通过
              </el-radio>
              <el-radio value="reject" class="reject-radio">
                <span class="radio-icon danger">✗</span>
                驳回
              </el-radio>
            </el-radio-group>
          </div>

          <!-- 审核意见 -->
          <div class="form-section">
            <div class="section-label">审核意见（对外）</div>
            <el-input
                v-model="auditForm.auditRemark"
                type="textarea"
                :rows="3"
                placeholder="请输入给供应商的审核意见"
                maxlength="200"
                show-word-limit
                class="remark-input"
            />
          </div>

          <!-- 内部备注 -->
          <div class="form-section">
            <div class="section-label">内部备注（同步到列表）</div>
            <el-input
                v-model="auditForm.internalRemark"
                type="textarea"
                :rows="3"
                placeholder="请输入内部备注，将同步显示在列表备注列"
                maxlength="200"
                show-word-limit
                class="remark-input"
            />
          </div>
        </div>
      </div>

      <template #footer>
        <el-button @click="auditDialogVisible = false" class="cancel-btn">取消</el-button>
        <el-button type="primary" @click="submitAudit" class="submit-btn">
          确认提交
        </el-button>
      </template>
    </el-dialog>

    <!-- 详情弹窗 -->
    <el-dialog
        v-model="detailVisible"
        title="供应商入驻详情"
        width="600px"
        class="detail-dialog"
    >
      <div class="detail-wrapper" v-if="currentRow">
        <!-- 头部信息 -->
        <div class="detail-header">
          <div class="header-main">
            <h2 class="company-title">{{ currentRow.company }}</h2>
            <div class="account-badge">
              <span class="badge-label">账号</span>
              <span class="badge-value">{{ currentRow.account }}</span>
            </div>
          </div>
          <el-tag
              :type="
              currentRow.status === '已通过'
                ? 'success'
                : currentRow.status === '待审核'
                ? 'warning'
                : 'danger'
            "
              size="large"
              class="status-badge"
          >
            {{ currentRow.status }}
          </el-tag>
        </div>

        <!-- 信息卡片 -->
        <div class="info-cards">
          <!-- 基础信息卡 -->
          <div class="info-card">
            <div class="card-header">
              <span class="card-icon">📋</span>
              <span class="card-title">基础信息</span>
            </div>
            <div class="card-body">
              <div class="info-grid">
                <!-- 第一行：邮箱 + 税号 -->
                <div class="info-row">
                  <div class="info-item">
                    <span class="item-label">邮箱</span>
                    <span class="item-value">{{ currentRow.email }}</span>
                  </div>
                  <div class="info-item">
                    <span class="item-label">税号</span>
                    <span class="item-value tax-number">{{ currentRow.taxNumber }}</span>
                  </div>
                </div>
                <!-- 第二行：法人 + 提交时间 -->
                <div class="info-row">
                  <div class="info-item">
                    <span class="item-label">法人</span>
                    <span class="item-value legal-person">{{ currentRow.legalPerson }}</span>
                  </div>
                  <div class="info-item">
                    <span class="item-label">提交时间</span>
                    <span class="item-value">{{ currentRow.submittedAt }}</span>
                  </div>
                </div>
                <!-- 第三行：资质附件 -->
                <div class="info-item full-width">
                  <span class="item-label">资质附件</span>
                  <div class="attachment-field">
                    <el-link
                        type="primary"
                        class="attachment-link"
                        @click="previewAttachment(currentRow.attachmentUrl)"
                    >
                      <span class="image-icon">🖼️</span>
                      {{ currentRow.attachment }}
                    </el-link>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- 审核信息卡 -->
          <div class="info-card">
            <div class="card-header">
              <span class="card-icon">📝</span>
              <span class="card-title">审核信息</span>
            </div>
            <div class="card-body">
              <div class="audit-info">
                <div class="audit-item">
                  <div class="audit-label">审核意见（对外）</div>
                  <div class="audit-content-box">
                    {{ currentRow.auditRemark || '暂无审核意见' }}
                  </div>
                </div>
                <div class="audit-item">
                  <div class="audit-label">内部备注</div>
                  <div class="audit-content-box highlight">
                    {{ currentRow.remark || '暂无备注' }}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <template #footer>
        <el-button @click="detailVisible = false" class="close-btn">关闭</el-button>
      </template>
    </el-dialog>
  </AdminPageShell>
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

/* 审核弹窗样式 */
.audit-dialog :deep(.el-dialog__body) {
  padding: 0;
}

.audit-wrapper {
  padding: 24px;
}

.audit-target {
  background: linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%);
  border-radius: 12px;
  padding: 20px;
  margin-bottom: 24px;
  border: 1px solid #e2e8f0;
}

.target-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 16px;
}

.company-info {
  flex: 1;
}

.company-name {
  font-size: 16px;
  font-weight: 700;
  color: #1e293b;
  margin: 0 0 6px 0;
  text-align: left;
}

.account-info {
  font-size: 13px;
  color: #64748b;
  margin: 0;
  text-align: left;
}

.status-tag {
  font-size: 13px;
  padding: 6px 12px;
  font-weight: 600;
}

.target-meta {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.meta-item {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: #475569;
  justify-content: center;
}

.file-link {
  font-size: 13px;
  cursor: pointer;
}

.audit-form {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.form-section {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.section-label {
  font-size: 14px;
  font-weight: 600;
  color: #334155;
  text-align: left;
}

.result-radio {
  display: flex;
  gap: 12px;
}

.result-radio :deep(.el-radio) {
  flex: 1;
  height: 44px;
  border: 2px solid #e2e8f0;
  border-radius: 8px;
  padding: 0 16px;
  margin-right: 0;
  display: flex;
  align-items: center;
  transition: all 0.2s;
  background: white;
}

.result-radio :deep(.el-radio.is-checked) {
  border-color: #3b82f6;
  background-color: #eff6ff;
}

.radio-icon {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  margin-right: 8px;
  font-weight: bold;
}

.radio-icon.success {
  background-color: #dcfce7;
  color: #16a34a;
}

.radio-icon.danger {
  background-color: #fee2e2;
  color: #dc2626;
}

.remark-input :deep(.el-textarea__inner) {
  resize: none;
  border-radius: 8px;
  border: 1px solid #d1d5db;
  padding: 12px;
  font-size: 14px;
}

.cancel-btn {
  width: 100px;
}

.submit-btn {
  width: 120px;
  font-weight: 600;
}

/* 详情弹窗样式 */
.detail-dialog :deep(.el-dialog__body) {
  padding: 0;
}

.detail-dialog :deep(.el-dialog__header) {
  padding: 20px 24px;
  border-bottom: 1px solid #eef2f7;
  margin: 0;
}

.detail-dialog :deep(.el-dialog__footer) {
  padding: 16px 24px;
  border-top: 1px solid #eef2f7;
}

.detail-wrapper {
  padding: 24px;
}

.detail-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  padding-bottom: 20px;
}

.header-main {
  flex: 1;
}

.company-title {
  font-size: 24px;
  font-weight: 700;
  color: #1e293b;
  margin: 0 0 12px 0;
  text-align: left;
}

.account-badge {
  display: inline-flex;
  align-items: center;
  background: #f1f5f9;
  border-radius: 6px;
  padding: 6px 12px;
  gap: 8px;
}

.badge-label {
  font-size: 13px;
  color: #64748b;
  font-weight: 500;
}

.badge-value {
  font-size: 14px;
  color: #1e293b;
  font-weight: 600;
}

.status-badge {
  font-size: 14px;
  padding: 8px 16px;
  font-weight: 600;
}

.info-cards {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.info-card {
  background: white;
  border: 1px solid #e2e8f0;
  border-radius: 12px;
  overflow: hidden;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.02);
}

.card-header {
  background: #f8fafc;
  padding: 16px 20px;
  border-bottom: 1px solid #e2e8f0;
  display: flex;
  align-items: center;
  gap: 10px;
  font-weight: 600;
  color: #334155;
}

.card-icon {
  font-size: 16px;
}

.card-title {
  font-size: 14px;
}

.card-body {
  padding: 20px;
}

/* 基础信息网格布局 */
.info-grid {
  display: flex;
  flex-direction: column;
  gap: 0;
}

.info-row {
  display: flex;
}

.info-row .info-item {
  flex: 1;
  padding: 8px 0;
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.info-row .info-item:first-child {
  padding-right: 16px;
}

.info-row .info-item:last-child {
  padding-left: 16px;
}

.info-item.full-width {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 0 0 0;
}

.item-label {
  font-size: 14px;
  color: #64748b;
  font-weight: 500;
  max-width: 100px;
  flex-shrink: 0;
  text-align: left;
}

.item-value {
  font-size: 14px;
  color: #1e293b;
  font-weight: 500;
  text-align: right;
  flex: 1;
  margin-left: 16px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.attachment-field {
  margin-top: 0;
  margin-left: 10px;
  display: flex;
  justify-content: flex-end;
}

.audit-info {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.audit-item {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.audit-label {
  font-size: 13px;
  color: #64748b;
  font-weight: 500;
  text-align: left;
}

.audit-content-box {
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  padding: 14px;
  font-size: 14px;
  color: #334155;
  line-height: 1.6;
  min-height: 48px;
  text-align: left;
}

.audit-content-box.highlight {
  background: #fffbeb;
  border-color: #fde68a;
  color: #92400e;
}

.close-btn {
  width: 100px;
}
</style>