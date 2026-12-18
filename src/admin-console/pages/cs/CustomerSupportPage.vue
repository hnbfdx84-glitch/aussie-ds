<script setup lang="ts">
import { ref, onMounted, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import AdminPageShell from '@/admin-console/components/AdminPageShell.vue'
import AdminFilterCard from '@/admin-console/components/AdminFilterCard.vue'
import AdminActionButton from '@/admin-console/components/AdminActionButton.vue'
import AdminTableActions from '@/admin-console/components/AdminTableActions.vue'
import AdminTableCard from '@/admin-console/components/AdminTableCard.vue'
import AdminStatusTag from '@/admin-console/components/AdminStatusTag.vue'
import TicketEmailReplyDialog from '@/admin-console/components/TicketEmailReplyDialog.vue'
import TicketEmailTemplateManager from '@/admin-console/components/TicketEmailTemplateManager.vue'
import TicketProblemCategoryManager from '@/admin-console/components/TicketProblemCategoryManager.vue'
import { updateSupportTickets, type TicketEmailContext } from '@/api/support.ts'
import {
  type QueryParams,
  useAdminServerPagination
} from '@/admin-console/composables/useAdminPagination'
type SupportStatus = 1 | 2 | 3

interface SupportTicketRow {
  id: string | number
  userId?: number
  ticketNo: string
  name: string
  email: string
  company: string
  description: string
  submittedAt: string
  createdAt?: string
  updatedAt?: string
  status: SupportStatus
  statusName: string
  handler: string
  assignedTo?: string
  internalNote: string
  processedAt: string
  lastReplyAt?: string
}

const statusOptions = [
  { label: '待处理', value: 1 },
  { label: '处理中', value: 2 },
  { label: '已完结', value: 3 },
] as const

const activeStatus = ref<(typeof statusOptions)[number]['value']>('all')




const query = ref<QueryParams>({
  name: '',
  email: '',
  status: null,
  company: '',
  pageNum: 1,
  pageSize: 10,
  dateRange: []
})







const { loading, pageNum, pageSize, total, records, load, onPageChange, onSizeChange, resetPage } = useAdminServerPagination<SupportTicketRow>(query.value)
const selectedRows = ref<SupportTicketRow[]>([])

const detailVisible = ref(false)
const currentRow = ref<SupportTicketRow | null>(null)
const emailDialogVisible = ref(false)
const emailTicket = ref<TicketEmailContext | null>(null)
const templateManagerVisible = ref(false)
const categoryManagerVisible = ref(false)

const processDialogVisible = ref(false)
const processForm = ref({
  status: currentRow.value?.status as SupportStatus | undefined,
  internalNote: '',
})

// const pendingCount = computed(() => records.value.filter((row) => row.status === '待处理').length)

function onSelectionChange(selection: SupportTicketRow[]) {
  selectedRows.value = selection
}

async function onSearch() {
  pageNum.value = 1
  await load()
  ElMessage.success(`查询完成，共找到 ${total.value} 条工单`)
}

function onReset() {
  query.value = { name: '', email: '', company: '', dateRange: [] }
  activeStatus.value = 'all'
  selectedRows.value = []
  resetPage()
  ElMessage.success('筛选条件已重置')
}

// 切换处理状态时自动重新查询
watch(activeStatus, () => {
  resetPage()
})

function openDetail(row: SupportTicketRow) {
  currentRow.value = row
  detailVisible.value = true
}

function toEmailContext(row: SupportTicketRow): TicketEmailContext {
  return {
    id: row.id,
    ticketNo: row.ticketNo,
    name: row.name,
    email: row.email === '—' ? '' : row.email,
    company: row.company === '—' ? '' : row.company,
    description: row.description,
  }
}

function openEmailReply(row: SupportTicketRow) {
  emailTicket.value = toEmailContext(row)
  emailDialogVisible.value = true
}

async function onEmailSent() {
  await load()
}

function openProcessDialog(row: SupportTicketRow) {
  currentRow.value = row
  processForm.value = {
    status: currentRow.value?.status as SupportStatus | undefined,
    internalNote: row.internalNote || '',
  }
  processDialogVisible.value = true
}

function submitProcess() {
  if (!currentRow.value) return

  // if (!processForm.value.handler.trim()) {
  //   ElMessage.warning('请填写处理人')
  //   return
  // }


  const originalStatus = currentRow.value.status
  const newStatus = processForm.value.status
  // 禁止从“处理中”回退到“待处理”
  if (originalStatus === 2 && newStatus === 1) {
    ElMessage.warning('工单已进入处理流程，不允许回退至待处理状态')
    return
  }
  const index = records.value.findIndex((row) => row.id === currentRow.value!.id)
  if (index === -1) return
  records.value[index] = {
    ...records.value[index],
    status: newStatus,
    internalNote: processForm.value.internalNote.trim()
  }
  ElMessage.success('工单处理信息已保存')
  processDialogVisible.value = false

  // 保存后自动关闭详情弹窗
  if (detailVisible.value) {
    detailVisible.value = false
  }
  updateSupportTickets(records.value[index]).then(async res=>{
    currentRow.value = null
    await load()
  })


}

function batchResolve() {
  const operableRows = selectedRows.value.filter((row) => row.status !== '已完结')
  if (!operableRows.length) {
    ElMessage.warning('请选择未完结的工单')
    return
  }

  ElMessageBox.confirm(
      `确定将选中的 ${operableRows.length} 条工单标记为「已完结」吗？`,
      '批量完结确认',
      {
        type: 'warning',
        confirmButtonText: '确定',
        cancelButtonText: '取消',
      },
  )
      .then(() => {
        const ids = new Set(operableRows.map((item) => item.id))
        const now = formatNow()
        records.value = records.value.map((row) => {
          if (!ids.has(row.id)) return row
          return {
            ...row,
            status: '已完结',
            handler: row.handler || '客服小王',
            processedAt: now,
          }
        })
        selectedRows.value = []
        ElMessage.success(`已批量完结 ${operableRows.length} 条工单`)
      })
      .catch(() => {})
}



function truncateMessage(text: string, max = 36) {
  if (!text || text.length <= max) return text
  return `${text.slice(0, max)}...`
}

function formatNow() {
  const date = new Date()
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  return `${year}-${month}-${day} ${hours}:${minutes}`
}

onMounted(() => {
  void load()
})
</script>

<template>
  <AdminPageShell>
    <AdminFilterCard>
      <el-form :inline="true" class="filter-form">
        <el-form-item label="处理状态" class="status-select">
          <el-select v-model="query.status" placeholder="全部" clearable>
            <el-option
                v-for="item in statusOptions"
                :key="item.value"
                :label="item.label"
                :value="item.value"
            />
          </el-select>
        </el-form-item>

        <el-form-item label="姓名">
          <el-input v-model="query.name" placeholder="请输入联系人姓名" clearable />
        </el-form-item>

        <el-form-item label="邮箱">
          <el-input v-model="query.email" placeholder="请输入邮箱" clearable />
        </el-form-item>

        <el-form-item label="公司">
          <el-input v-model="query.company" placeholder="请输入公司名称" clearable />
        </el-form-item>

        <el-form-item label="提交时间">
          <el-date-picker
              v-model="query.dateRange"
              type="daterange"
              range-separator="至"
              start-placeholder="开始日期"
              end-placeholder="结束日期"
              value-format="YYYY-MM-DD"
              clearable
          />
        </el-form-item>

        <el-form-item>
          <el-button type="primary" @click="onSearch">查询</el-button>
          <el-button @click="onReset">重置</el-button>
          <el-button type="success" :disabled="!selectedRows.length" @click="batchResolve">
            批量完结
          </el-button>
          <el-button @click="templateManagerVisible = true">回复模板</el-button>
          <el-button @click="categoryManagerVisible = true">问题分类</el-button>
        </el-form-item>
      </el-form>
    </AdminFilterCard>

    <AdminTableCard
        :total="total"
        :current-page="pageNum"
        :page-size="pageSize"
        @page-change="onPageChange"
        @page-size-change="onSizeChange"
    >
<!--      <template #toolbar>-->
<!--        <div class="toolbar-summary">-->
<!--          <span class="summary-item">-->
<!--            待处理工单-->
<!--            <strong>{{ pendingCount }}</strong>-->
<!--            条-->
<!--          </span>-->
<!--          <span class="summary-tip">数据来自「客户支持」表单提交，修改筛选条件后点击查询刷新列表</span>-->
<!--          <el-button type="text" size="small" @click="openSettingDialog" class="setting-btn">-->
<!--            <el-icon><Setting /></el-icon> 设置回复邮箱-->
<!--          </el-button>-->
<!--        </div>-->
<!--      </template>-->

      <el-table
          :data="records"
          v-loading="loading"
          style="width: 100%"
          class="support-table"
          max-height="520"
          :header-cell-style="{ textAlign: 'center' }"
          :cell-style="{ textAlign: 'center' }"
          @selection-change="onSelectionChange"
      >
        <el-table-column type="selection" width="48" align="center" />
        <el-table-column prop="ticketNo" label="工单编号" min-width="150" align="center" />
        <el-table-column prop="statusName" label="状态" min-width="150" align="center" />
        <el-table-column prop="name" label="姓名" min-width="100" align="center" />
        <!-- 邮箱列：客户端（mailto） + 网页版备选图标 -->
        <el-table-column label="邮箱" min-width="200" align="center">
          <template #default="{ row }">
            <div class="email-wrapper">
            {{row.email}}
            </div>
          </template>
        </el-table-column>
        <el-table-column prop="company" label="公司" min-width="160" align="center" />
        <el-table-column prop="description" label="问题描述" min-width="220" align="left">
          <template #default="{ row }">
            <span class="message-preview"  :title="row.description">
              {{ truncateMessage(row.description,100) }}
            </span>
          </template>
        </el-table-column>
        <el-table-column prop="createdAt" label="提交时间" min-width="160" align="center" />
        <!-- 内部备注列 -->
        <el-table-column prop="internalNote" label="内部备注" min-width="140" align="center">
          <template #default="{ row }">
            <span :title="row.internalNote || ''">
              {{ row.internalNote ? truncateMessage(row.internalNote, 20) : '—' }}
            </span>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="260" fixed="right" align="center">
          <template #default="{ row }">
            <AdminTableActions>
<!--              <AdminActionButton @click="openDetail(row)">详情</AdminActionButton>-->
              <AdminActionButton variant="warning" @click.stop="openEmailReply(row)">邮件回复</AdminActionButton>
              <AdminActionButton
                  v-if="row.status !== 3"
                  variant="success"
                  @click="openProcessDialog(row)"
              >
                处理
              </AdminActionButton>
<!--              <AdminActionButton variant="danger" @click="deleteTicket(row)">删除</AdminActionButton>-->
            </AdminTableActions>
          </template>
        </el-table-column>
      </el-table>
    </AdminTableCard>

    <!-- 详情弹窗 -->
    <el-dialog
        v-model="detailVisible"
        title="客户支持工单详情"
        width="640px"
        :close-on-click-modal="false"
        class="support-detail-dialog"
    >
      <div v-if="currentRow" class="detail-wrapper">
        <div class="detail-header">
          <div>
            <h3 class="detail-title">{{ currentRow.ticketNo }}</h3>
            <p class="detail-subtitle">提交于 {{ currentRow.createdAt }}</p>
          </div>
          <AdminStatusTag :text="currentRow.statusName" />
        </div>

        <div class="info-card">
          <div class="card-header">
            <span class="card-icon">👤</span>
            <span class="card-title">联系人信息</span>
          </div>
          <div class="card-body">
            <div class="info-grid">
              <div class="info-item">
                <span class="item-label">姓名</span>
                <span class="item-value">{{ currentRow.name }}</span>
              </div>
              <div class="info-item">
                <span class="item-label">邮箱</span>
                <span class="item-value">{{ currentRow.email }}</span>
              </div>
              <div class="info-item full-width">
                <span class="item-label">公司</span>
                <span class="item-value">{{ currentRow.company }}</span>
              </div>
            </div>
          </div>
        </div>

        <div class="info-card">
          <div class="card-header">
            <span class="card-icon">💬</span>
            <span class="card-title">问题描述</span>
          </div>
          <div class="card-body">
            <p class="message-content">{{ currentRow.description }}</p>
          </div>
        </div>

        <div class="info-card">
          <div class="card-header">
            <span class="card-icon">📝</span>
            <span class="card-title">处理记录</span>
          </div>
          <div class="card-body">
            <div class="info-grid">
              <div class="info-item">
                <span class="item-label">处理时间</span>
                <span class="item-value">{{ currentRow.updatedAt || '—' }}</span>
              </div>
              <div class="info-item full-width note-item">
                <span class="item-label">内部备注</span>
                <span class="item-value">{{ currentRow.internalNote || '暂无备注' }}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <template #footer>
        <el-button @click="detailVisible = false">关闭</el-button>
        <el-button
            v-if="currentRow"
            type="warning"
            @click="openEmailReply(currentRow)"
        >
          邮件回复
        </el-button>
        <el-button
            v-if="currentRow && currentRow.status !== '已完结'"
            type="primary"
            @click="openProcessDialog(currentRow)"
        >
          处理工单
        </el-button>
      </template>
    </el-dialog>

    <!-- 处理弹窗 -->
    <el-dialog
        v-model="processDialogVisible"
        title="处理客户支持工单"
        width="520px"
        :close-on-click-modal="false"
        class="support-process-dialog"
    >
      <div v-if="currentRow" class="process-wrapper">
        <div class="process-target">
          <p class="target-label">工单编号</p>
          <p class="target-value">{{ currentRow.ticketNo }}</p>
          <p class="target-meta">{{ currentRow.name }} · {{ currentRow.company }}</p>
        </div>

        <el-form label-position="top" class="process-form">
          <el-form-item label="处理状态">
            <el-radio-group v-model="processForm.status">
              <el-radio :value="1" >待处理</el-radio>
              <el-radio :value="2" >处理中</el-radio>
              <el-radio :value="3" >已完结</el-radio>
            </el-radio-group>
          </el-form-item>

<!--          <el-form-item label="处理人">-->
<!--            <el-input v-model="processForm.handler" placeholder="请输入处理人姓名" />-->
<!--          </el-form-item>-->

          <el-form-item label="内部备注">
            <el-input
                v-model="processForm.internalNote"
                type="textarea"
                :rows="4"
                placeholder="记录处理进展，仅后台可见"
            />
          </el-form-item>
        </el-form>
      </div>

      <template #footer>
        <el-button @click="processDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="submitProcess">保存</el-button>
      </template>
    </el-dialog>

    <TicketEmailReplyDialog
      v-model="emailDialogVisible"
      scene="CUSTOMER_SUPPORT"
      :ticket="emailTicket"
      @sent="onEmailSent"
    />
    <TicketEmailTemplateManager v-model="templateManagerVisible" scene="CUSTOMER_SUPPORT" />
    <TicketProblemCategoryManager v-model="categoryManagerVisible" />
  </AdminPageShell>
</template>

<style scoped lang="scss">
.filter-form {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 0;
}
.status-select {
  min-width: 160px;
}
.toolbar-summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}
.summary-item {
  font-size: 14px;
  color: #475569;
  strong {
    color: #ea580c;
    font-size: 16px;
    margin: 0 4px;
  }
}
.summary-tip {
  font-size: 13px;
  color: #94a3b8;
}
.message-preview {
  display: inline-block;
  max-width: 100%;
  color: #334155;
  text-align: left;
}
.email-wrapper {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.detail-wrapper,
.process-wrapper {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.detail-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding-bottom: 4px;
}
.detail-title {
  margin: 0;
  font-size: 16px;
  color: #0f172a;
}
.detail-subtitle {
  margin: 6px 0 0;
  font-size: 13px;
  color: #64748b;
}
.info-card {
  background: #fff;
  border: 1px solid #e2e8f0;
  border-radius: 12px;
  overflow: hidden;
}
.card-header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 14px 18px;
  background: #f8fafc;
  border-bottom: 1px solid #e2e8f0;
  font-weight: 600;
  color: #334155;
}
.card-body {
  padding: 18px;
}
.info-grid {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.info-item {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
}
.info-item.full-width {
  flex-direction: column;
  align-items: stretch;
  gap: 8px;
}
.item-label {
  flex-shrink: 0;
  font-size: 13px;
  color: #64748b;
}
.item-value {
  font-size: 14px;
  color: #1e293b;
  text-align: right;
  word-break: break-word;
}
.note-item .item-value {
  text-align: left;
  line-height: 1.6;
  background: #f8fafc;
  border-radius: 8px;
  padding: 12px;
}
.message-content {
  margin: 0;
  line-height: 1.7;
  color: #334155;
  white-space: pre-wrap;
  word-break: break-word;
}
.process-target {
  padding: 14px 16px;
  border-radius: 10px;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
}
.target-label {
  margin: 0;
  font-size: 13px;
  color: #64748b;
}
.target-value {
  margin: 6px 0 0;
  font-size: 16px;
  font-weight: 600;
  color: #0f172a;
}
.target-meta {
  margin: 4px 0 0;
  font-size: 13px;
  color: #64748b;
}
.process-form {
  :deep(.el-form-item) {
    margin-bottom: 18px;
  }
}
</style>