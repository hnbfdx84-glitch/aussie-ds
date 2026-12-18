<template>
  <AdminPageShell>
    <AdminFilterCard>
      <el-form :inline="true">
        <el-form-item label="标题">
          <el-input v-model="filters.title" placeholder="输入标题" clearable @keyup.enter="onSearch"/>
        </el-form-item>
        <el-form-item label="发布状态">
          <el-select v-model="filters.status" placeholder="请选择" style="width: 160px" @change="onSearch">
            <el-option label="全部" value="" />
            <el-option label="已发布" value="published" />
            <el-option label="草稿" value="draft" />
            <el-option label="已归档" value="archived" />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="onSearch">搜索</el-button>
          <el-button @click="onReset">重置</el-button>
          <el-button type="primary" @click="openEditor()">新增隐私政策</el-button>

          <!-- 批量操作按钮 -->
          <CustomButton type="success" :disabled="!canPublish()" @click="batchPublish">发布</CustomButton>
          <CustomButton type="warning" :disabled="!canArchive()" @click="batchArchive">归档</CustomButton>
          <CustomButton type="danger" :disabled="!canDelete()" @click="batchDelete">删除</CustomButton>
        </el-form-item>
      </el-form>
    </AdminFilterCard>

    <AdminTableCard
        :total="pager.total.value"
        :current-page="pager.pageNum.value"
        :page-size="pager.pageSize.value"
        @page-change="pager.onPageChange"
        @page-size-change="pager.onSizeChange"
    >
      <el-table
          :data="pager.records.value"
          v-loading="pager.loading?.value ?? false"
          border
          style="width: 100%"
          max-height="520"
          @selection-change="(val) => selectedRows = val"
      >
        <el-table-column type="selection" width="55" align="center" />
        <el-table-column prop="title" label="标题" min-width="200" />
        <el-table-column prop="version" label="版本号" width="100" align="center" />
        <el-table-column prop="sort" label="排序" width="60" align="center"/>
        <el-table-column label="状态" width="100" align="center">
          <template #default="{ row }">
            <AdminStatusTag :text="statusText(row.status)" />
          </template>
        </el-table-column>
        <el-table-column label="更新日期" min-width="100" align="center">
          <template #default="{ row }">
            {{ formatDateTime(row.updateTime) }}
          </template>
        </el-table-column>
        <el-table-column label="操作人" width="120" align="center">
          <template #default="{ row }">
            {{ row.updateBy || '-' }}
          </template>
        </el-table-column>
        <el-table-column label="操作" min-width="180" align="center">
          <template #default="{ row }">
            <AdminTableActions>
              <AdminActionButton variant="primary" @click="openEditor(row)">编辑</AdminActionButton>
              <AdminActionButton variant="warning" @click="openPreview(row)">预览</AdminActionButton>
            </AdminTableActions>
          </template>
        </el-table-column>
      </el-table>
    </AdminTableCard>

    <AdminRichTextDialog
        v-model="editorVisible"
        :title="editorTitle"
        :initial-content="currentRecord?.content || ''"
        @save="onSave"
    >
      <el-form :model="currentRecord!" label-width="80px" style="padding: 0 4px">
        <el-form-item label="标题" required>
          <el-input v-model="currentRecord!.title" placeholder="请输入政策标题" />
        </el-form-item>
        <el-form-item label="版本号">
          <el-input v-model="currentRecord!.version" placeholder="如 v1.0" />
        </el-form-item>
        <el-form-item label="排序">
          <el-input-number v-model="currentRecord!.sort" min="1" :step="1"/>
        </el-form-item>
      </el-form>
    </AdminRichTextDialog>

    <AdminRichTextPreviewDialog
        v-model="previewVisible"
        :title="previewTitle"
        :content="previewContent"
        @closed="clearPreview"
    />
  </AdminPageShell>
</template>

<script setup lang="ts">
import {onMounted, reactive, ref} from 'vue'
import {ElMessage, ElMessageBox} from 'element-plus'
import AdminPageShell from '@/admin-console/components/AdminPageShell.vue'
import AdminTableCard from '@/admin-console/components/AdminTableCard.vue'
import AdminRichTextDialog from '@/admin-console/components/AdminRichTextDialog.vue'
import AdminStatusTag from '@/admin-console/components/AdminStatusTag.vue'
import AdminFilterCard from '@/admin-console/components/AdminFilterCard.vue'
import {adminServerPagination} from '@/admin-console/composables/useAdminPagination'
import {
  addPrivacyPolicy,
  archivePrivacyPolicy,
  deletePrivacyPolicy,
  listPrivacyPolicies,
  type PrivacyPolicyQuery,
  type PrivacyPolicyRecord,
  publishPrivacyPolicy,
  updatePrivacyPolicy,
} from '@/admin-console/api/privacyPolicy'
import AdminActionButton from "@/admin-console/components/AdminActionButton.vue"
import AdminTableActions from "@/admin-console/components/AdminTableActions.vue"
import CustomButton from "@/admin-console/components/CustomButton.vue"
import AdminRichTextPreviewDialog from '@/admin-console/components/AdminRichTextPreviewDialog.vue'

// ---------- 工具函数：提取后端错误详情 ----------
function getErrorMessage(error: unknown): string {
  if (typeof error === 'object' && error !== null) {
    const err = error as any
    if (err.response?.data?.msg) return err.response.data.msg
    if (err.response?.data?.message) return err.response.data.message
    if (err.message) return err.message
  }
  return '操作失败，请稍后重试'
}

const filters = reactive<PrivacyPolicyQuery>({
  title: '',
  status: '',
})

const pager = adminServerPagination(
    (pageNum: number, pageSize: number) =>
        listPrivacyPolicies({...filters, pageNum, pageSize}),
    {pageSize: 10},
)

const editorVisible = ref(false)
const previewVisible = ref(false)
const previewTitle = ref('')
const previewContent = ref('')
const currentRecord = ref<PrivacyPolicyRecord | null>(null)
const editorTitle = ref('编辑隐私政策')
const isNew = ref(false)

// 当前勾选的行（多选）
const selectedRows = ref<PrivacyPolicyRecord[]>([])

// ---------- 格式化时间到分钟 ----------
function formatDateTime(dateStr: string) {
  if (!dateStr) return ''
  const date = new Date(dateStr)
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  return `${year}-${month}-${day} ${hours}:${minutes}`
}

onMounted(() => {
  pager.load()
})

function onSearch() {
  pager.resetPage()
}

function onReset() {
  filters.title = ''
  filters.status = ''
  pager.resetPage()
}

function openPreview(record: PrivacyPolicyRecord) {
  previewTitle.value = `隐私政策预览：${record.title}`
  previewContent.value = record.content || ''
  previewVisible.value = true
}

function clearPreview() {
  if (previewVisible.value) return
  previewTitle.value = ''
  previewContent.value = ''
}

function openEditor(record?: PrivacyPolicyRecord) {
  if (record) {
    currentRecord.value = {...record}
    editorTitle.value = `编辑：${record.title}`
    isNew.value = false
  } else {
    currentRecord.value = {
      id: 0,
      title: '',
      version: 'v1.0',
      sort: 1,
      content: '<h2>隐私政策</h2><p>请在此输入内容...</p>',
      status: 'draft',
      createTime: '',
      updateTime: '',
      createBy: 0,
      updateBy: 0,
    }
    editorTitle.value = '新增隐私政策'
    isNew.value = true
  }
  editorVisible.value = true
}

async function onSave(content: string) {
  if (!currentRecord.value) return
  const payload = {
    ...(isNew.value ? {} : {id: currentRecord.value.id}),
    title: currentRecord.value.title,
    version: currentRecord.value.version || `v1.0`,
    sort: currentRecord.value.sort || 1,
    content,
    status: currentRecord.value.status || 'draft',
  }

  try {
    if (isNew.value) {
      await addPrivacyPolicy(payload)
      ElMessage.success('隐私政策已创建')
    } else {
      await updatePrivacyPolicy(payload)
      ElMessage.success('隐私政策已更新')
    }
    editorVisible.value = false
    pager.load()
    selectedRows.value = []
  } catch (error) {
    ElMessage.error(getErrorMessage(error))
  }
}

// ----- 单个操作（供内部批量调用） -----
async function publishRecord(id: number) {
  await publishPrivacyPolicy(id)
}

async function archiveRecord(id: number) {
  await archivePrivacyPolicy(id)
}

async function deleteRecord(id: number) {
  await deletePrivacyPolicy(id)
}

// ----- 批量操作（基于勾选） -----
async function batchPublish() {
  const ids = selectedRows.value.map(r => r.id)
  if (ids.length === 0) return
  try {
    await ElMessageBox.confirm(`确认发布选中的 ${ids.length} 条隐私政策？`, '提示', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'info',
    })
    for (const id of ids) {
      await publishRecord(id)
    }
    ElMessage.success(`成功发布 ${ids.length} 条`)
    pager.load()
    selectedRows.value = []
  } catch (error) {
    if (error !== 'cancel') {
      ElMessage.error(getErrorMessage(error))
    }
  }
}

async function batchArchive() {
  const ids = selectedRows.value.map(r => r.id)
  if (ids.length === 0) return
  try {
    await ElMessageBox.confirm(`确认归档选中的 ${ids.length} 条隐私政策？`, '提示', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'info',
    })
    for (const id of ids) {
      await archiveRecord(id)
    }
    ElMessage.success(`成功归档 ${ids.length} 条`)
    pager.load()
    selectedRows.value = []
  } catch (error) {
    if (error !== 'cancel') {
      ElMessage.error(getErrorMessage(error))
    }
  }
}

async function batchDelete() {
  const ids = selectedRows.value.map(r => r.id)
  if (ids.length === 0) return
  try {
    await ElMessageBox.confirm(`确认删除选中的 ${ids.length} 条隐私政策？此操作不可恢复！`, '警告', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning',
    })
    for (const id of ids) {
      await deleteRecord(id)
    }
    ElMessage.success(`成功删除 ${ids.length} 条`)
    pager.load()
    selectedRows.value = []
  } catch (error) {
    if (error !== 'cancel') {
      ElMessage.error(getErrorMessage(error))
    }
  }
}

// ---------- 状态映射 ----------
const statusMap: Record<string, string> = {
  draft: '草稿',
  published: '已发布',
  archived: '已归档',
}

function statusText(status: string) {
  return statusMap[status] || status
}

// 判断按钮可用性
// ✅ 修改：允许草稿和已归档的政策发布（归档政策可重新发布）
const canPublish = () => {
  if (selectedRows.value.length === 0) return false
  return selectedRows.value.every(row => row.status === 'draft' || row.status === 'archived')
}
const canArchive = () => {
  if (selectedRows.value.length === 0) return false
  return selectedRows.value.every(row => row.status === 'published')
}
const canDelete = () => {
  return selectedRows.value.length > 0
}
</script>

<style scoped>
.btn-blue,
.btn-red {
  border: none !important;
  border-radius: 999px !important;
  padding: 6px 14px;
  font-size: 14px;
  color: #fff !important;
  cursor: pointer;
  transition: opacity 0.2s;
  margin-right: 6px;
  max-height: 30px;
}

.btn-blue:hover:not(:disabled),
.btn-red:hover:not(:disabled) {
  opacity: 0.85;
}

.btn-blue:disabled,
.btn-red:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
</style>