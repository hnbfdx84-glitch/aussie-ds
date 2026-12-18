<template>
  <AdminPageShell>
    <AdminFilterCard>
      <el-form :inline="true">
        <el-form-item label="标题">
          <el-input v-model="filters.title" placeholder="输入协议标题" />
        </el-form-item>
        <el-form-item label="分类">
          <el-select v-model="filters.categoryId" clearable placeholder="请选择" style="width: 160px">
            <el-option
                v-for="opt in categoryOptions"
                :key="opt.id"
                :label="opt.name"
                :value="opt.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="onSearch">搜索</el-button>
          <el-button @click="onReset">重置</el-button>
          <el-button type="primary" @click="openEditor()">新增协议</el-button>
          <CustomButton type="success" :disabled="selectedRows.length === 0" @click="batchPublish">发布</CustomButton>
          <CustomButton type="warning" :disabled="selectedRows.length === 0" @click="batchArchive">归档</CustomButton>
          <CustomButton type="danger" :disabled="selectedRows.length === 0" @click="batchDelete">删除</CustomButton>
        </el-form-item>
      </el-form>
    </AdminFilterCard>

    <AdminTableCard
        :total="pager.total.value"
        :current-page="pager.pageNum.value"
        :page-size="pager.pageSize.value"
        @page-change="onPageChange"
        @page-size-change="onSizeChange"
    >
      <el-table
          ref="tableRef"
          :data="pager.records.value"
          border
          style="width: 100%"
          max-height="520"
          v-loading="pager.loading?.value ?? false"
          @selection-change="handleSelectionChange"
      >
        <el-table-column type="selection" width="55" />
        <el-table-column prop="title" label="标题" min-width="200" />
        <el-table-column label="分类" width="160" align="center">
          <template #default="{ row }">{{
              row.categoryName || categoryMap[row.categoryId] || row.categoryCode || '-'
            }}
          </template>
        </el-table-column>
        <el-table-column prop="version" label="版本号" width="100" align="center" />
        <el-table-column label="状态" width="100" align="center">
          <template #default="{ row }">
            <AdminStatusTag :text="statusMap[row.status] || row.status" />
          </template>
        </el-table-column>
        <el-table-column prop="updateTime" label="更新时间" min-width="80" align="center">
          <template #default="{ row }">
            {{ formatDateTime(row.updateTime) }}
          </template>
        </el-table-column>
        <el-table-column label="操作人" width="120" align="center">
          <template #default="{ row }">
            {{ row.updateBy || '-' }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="200" align="center">
          <template #default="{ row }">
            <AdminTableActions>
              <AdminActionButton v-if="row.status === 'draft'" variant="primary" @click="openEditor(row)">编辑</AdminActionButton>
              <AdminActionButton variant="warning" @click="openPreview(row)">预览</AdminActionButton>
            </AdminTableActions>
          </template>
        </el-table-column>
      </el-table>
    </AdminTableCard>

    <!-- 编辑/新增对话框 -->
    <AdminRichTextDialog
        v-model="editorVisible"
        :title="editorTitle"
        :initial-content="currentRecord?.content || ''"
        @save="onSave"
    >
      <el-form
          ref="formRef"
          :model="currentRecord"
          label-width="100px"
          style="padding: 0 4px"
          :rules="formRules"
      >
        <el-form-item label="协议标题" prop="title" required>
          <el-input v-model="currentRecord!.title" placeholder="请输入协议标题" />
        </el-form-item>
        <el-form-item label="分类" prop="categoryId">
          <el-select v-model="currentRecord!.categoryId" style="width: 100%" @change="onCategoryChange">
            <el-option
                v-for="opt in categoryOptions"
                :key="opt.id"
                :label="opt.name"
                :value="opt.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="版本号" prop="version">
          <el-input v-model="currentRecord!.version" placeholder="如 v1.0" />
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
import {computed, onMounted, reactive, ref} from 'vue'
import type {FormInstance, FormRules} from 'element-plus'
import {ElMessage, ElMessageBox} from 'element-plus'
import AdminRichTextPreviewDialog from '@/admin-console/components/AdminRichTextPreviewDialog.vue'
import AdminPageShell from '@/admin-console/components/AdminPageShell.vue'
import AdminFilterCard from '@/admin-console/components/AdminFilterCard.vue'
import AdminTableCard from '@/admin-console/components/AdminTableCard.vue'
import AdminRichTextDialog from '@/admin-console/components/AdminRichTextDialog.vue'
import AdminStatusTag from '@/admin-console/components/AdminStatusTag.vue'
import {adminServerPagination} from '@/admin-console/composables/useAdminPagination'
import {
  addAgreement,
  type AgreementQuery,
  type AgreementRecord,
  archiveAgreement,
  deleteAgreement,
  listAgreements,
  publishAgreement,
  updateAgreement,
} from '@/admin-console/api/agreement'
import CustomButton from "@/admin-console/components/CustomButton.vue"
import {type ContentCategoryOption, listContentCategoryOptions} from '@/admin-console/api/contentCategory'
import AdminActionButton from "@/admin-console/components/AdminActionButton.vue";
import AdminTableActions from "@/admin-console/components/AdminTableActions.vue";

// --- 筛选条件 ---
const filters = reactive<AgreementQuery>({
  title: '',
  categoryId: undefined,
})

// --- 分页 ---
const pager = adminServerPagination(
    (pageNum: number, pageSize: number) =>
        listAgreements({ ...filters, pageNum, pageSize }),
    { pageSize: 10 }
)

// --- 表格引用（用于清除选择） ---
const tableRef = ref<{ clearSelection: () => void } | null>(null)

// --- 编辑/新增状态 ---
const editorVisible = ref(false)
const previewVisible = ref(false)
const previewTitle = ref('')
const previewContent = ref('')
const currentRecord = ref<AgreementRecord | null>(null)
const editorTitle = ref('编辑协议')
const isNew = ref(false)

// --- 选中的行 ---
const selectedRows = ref<AgreementRecord[]>([])

// --- 表单引用与校验规则 ---
const formRef = ref<FormInstance | null>(null)
const formRules: FormRules = {
  title: [{ required: true, message: '请输入协议标题', trigger: 'blur' }],
  categoryId: [{required: true, message: '请选择分类', trigger: 'change'}],
  version: [{ required: true, message: '请输入版本号', trigger: 'blur' }],
}

const categoryOptions = ref<ContentCategoryOption[]>([])
const categoryMap = computed(() => Object.fromEntries(categoryOptions.value.map((item) => [item.id, item.name])))

async function loadCategoryOptions() {
  categoryOptions.value = await listContentCategoryOptions({contentType: 'agreement'})
}

function onCategoryChange(categoryId: number) {
  const category = categoryOptions.value.find((item) => item.id === categoryId)
  if (currentRecord.value) {
    currentRecord.value.categoryName = category?.name
    currentRecord.value.categoryCode = category?.code
  }
}

// --- 常量映射 ---
const statusMap: Record<string, string> = {
  draft: '草稿',
  published: '已发布',
  archived: '已归档',
}

// --- 工具函数 ---
function formatDateTime(dateStr: string) {
  if (!dateStr) return ''
  const date = new Date(dateStr)
  if (isNaN(date.getTime())) return '' // 无效日期返回空
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  return `${year}-${month}-${day} ${hours}:${minutes}`
}

function openPreview(record: AgreementRecord) {
  previewTitle.value = `协议预览：${record.title}`
  previewContent.value = record.content || ''
  previewVisible.value = true
}

function clearPreview() {
  if (previewVisible.value) return
  previewTitle.value = ''
  previewContent.value = ''
}

// --- 辅助函数：清空选中 ---
function clearSelection() {
  selectedRows.value = []
  tableRef.value?.clearSelection()
}

// --- 生命周期 ---
onMounted(async () => {
  await loadCategoryOptions()
  pager.load()
})

// --- 分页事件（清空选中） ---
function onPageChange(page: number) {
  pager.onPageChange(page)
  clearSelection()
}

function onSizeChange(size: number) {
  pager.onSizeChange(size)
  clearSelection()
}

// --- 搜索 / 重置（清空选中） ---
function onSearch() {
  pager.resetPage()
  clearSelection()
}

function onReset() {
  filters.title = ''
  filters.categoryId = undefined
  pager.resetPage()
  clearSelection()
}

// --- 打开编辑器 ---
function openEditor(record?: AgreementRecord) {
  if (record) {
    currentRecord.value = { ...record }
    editorTitle.value = `编辑：${record.title}`
    isNew.value = false
  } else {
    if (categoryOptions.value.length === 0) {
      ElMessage.warning('请先维护并启用协议分类')
      return
    }
    currentRecord.value = {
      id: undefined as any, // 新建时 id 不赋值
      title: '',
      categoryId: categoryOptions.value[0].id,
      categoryName: categoryOptions.value[0].name,
      categoryCode: categoryOptions.value[0].code,
      version: 'v1.0',
      content: '',
      status: 'draft',
      createTime: '',
      updateTime: '',
      createBy: 0,
      updateBy: 0,
    }
    editorTitle.value = '新增协议'
    isNew.value = true
  }
  editorVisible.value = true
}

// --- 保存（含表单校验） ---
async function onSave(content: string) {
  if (!currentRecord.value) return
  if (categoryOptions.value.length === 0) {
    ElMessage.warning('请先维护并启用协议分类')
    return
  }
  // 表单校验
  try {
    await formRef.value?.validate()
  } catch {
    return // 校验不通过，终止
  }

  const payload: Record<string, unknown> = {
    title: currentRecord.value.title,
    categoryId: currentRecord.value.categoryId,
    categoryName: currentRecord.value.categoryName,
    categoryCode: currentRecord.value.categoryCode,
    version: currentRecord.value.version,
    content,
    status: currentRecord.value.status || 'draft',
  }
  if (!isNew.value) payload.id = currentRecord.value.id

  try {
    if (isNew.value) {
      await addAgreement(payload)
      ElMessage.success('协议已创建')
    } else {
      await updateAgreement(payload)
      ElMessage.success('协议已更新')
    }
    editorVisible.value = false
    pager.load()
    clearSelection() // 保存后清空选中（因为列表刷新）
  } catch {
    ElMessage.error('操作失败')
  }
}

// --- 单个操作（增加状态校验与确认） ---
async function publishRecord(id: number) {
  // 检查当前记录状态（从列表中查找最新状态）
  const record = pager.records.value.find(r => r.id === id)
  if (record && record.status === 'published') {
    ElMessage.warning('该协议已发布，无需重复发布')
    return
  }
  try {
    await ElMessageBox.confirm('确认发布该协议？', '提示', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'info',
    })
    await publishAgreement(id)
    ElMessage.success('已发布')
    pager.load()
    clearSelection()
  } catch (e) {
    if (e !== 'cancel') {
      ElMessage.error('发布失败')
    }
  }
}

async function archiveRecord(id: number) {
  const record = pager.records.value.find(r => r.id === id)
  if (record && record.status !== 'published') {
    ElMessage.warning('只有已发布的协议才能归档')
    return
  }
  try {
    await ElMessageBox.confirm('确认归档该协议？', '提示', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'info',
    })
    await archiveAgreement(id)
    ElMessage.success('已归档')
    pager.load()
    clearSelection()
  } catch (e) {
    if (e !== 'cancel') {
      ElMessage.error('归档失败')
    }
  }
}

async function deleteRecord(id: number) {
  try {
    await ElMessageBox.confirm('确认删除该协议？删除后不可恢复', '提示', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning',
    })
    await deleteAgreement(id)
    ElMessage.success('已删除')
    pager.load()
    clearSelection()
  } catch (e) {
    if (e !== 'cancel') {
      ElMessage.error('删除失败')
    }
  }
}

// --- 批量操作（执行后清空选中） ---
async function batchPublish() {
  if (selectedRows.value.length === 0) {
    ElMessage.warning('请至少选择一个协议')
    return
  }
  const toPublish = selectedRows.value.filter(row => row.status !== 'published')
  if (toPublish.length === 0) {
    ElMessage.warning('所选协议均已发布，无需再次发布')
    return
  }
  try {
    await ElMessageBox.confirm(`确认发布选中的 ${toPublish.length} 个协议？`, '提示', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'info',
    })
    let successCount = 0
    let failCount = 0
    for (const row of toPublish) {
      try {
        await publishAgreement(row.id)
        successCount++
      } catch {
        failCount++
      }
    }
    if (failCount === 0) {
      ElMessage.success(`成功发布 ${successCount} 个协议`)
    } else {
      ElMessage.warning(`成功发布 ${successCount} 个，失败 ${failCount} 个`)
    }
    pager.load()
    clearSelection()
  } catch (e) {
    if (e !== 'cancel') {
      ElMessage.error('批量发布失败')
    }
  }
}

async function batchArchive() {
  if (selectedRows.value.length === 0) {
    ElMessage.warning('请至少选择一个协议')
    return
  }
  const toArchive = selectedRows.value.filter(row => row.status === 'published')
  if (toArchive.length === 0) {
    ElMessage.warning('所选协议中没有已发布的协议，无需归档')
    return
  }
  try {
    await ElMessageBox.confirm(`确认归档选中的 ${toArchive.length} 个协议？`, '提示', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'info',
    })
    let successCount = 0
    let failCount = 0
    for (const row of toArchive) {
      try {
        await archiveAgreement(row.id)
        successCount++
      } catch {
        failCount++
      }
    }
    if (failCount === 0) {
      ElMessage.success(`成功归档 ${successCount} 个协议`)
    } else {
      ElMessage.warning(`成功归档 ${successCount} 个，失败 ${failCount} 个`)
    }
    pager.load()
    clearSelection()
  } catch (e) {
    if (e !== 'cancel') {
      ElMessage.error('批量归档失败')
    }
  }
}

async function batchDelete() {
  if (selectedRows.value.length === 0) {
    ElMessage.warning('请至少选择一个协议')
    return
  }
  try {
    await ElMessageBox.confirm(`确认删除选中的 ${selectedRows.value.length} 个协议？删除后不可恢复`, '提示', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning',
    })
    let successCount = 0
    let failCount = 0
    for (const row of selectedRows.value) {
      try {
        await deleteAgreement(row.id)
        successCount++
      } catch {
        failCount++
      }
    }
    if (failCount === 0) {
      ElMessage.success(`成功删除 ${successCount} 个协议`)
    } else {
      ElMessage.warning(`成功删除 ${successCount} 个，失败 ${failCount} 个`)
    }
    pager.load()
    clearSelection()
  } catch (e) {
    if (e !== 'cancel') {
      ElMessage.error('批量删除失败')
    }
  }
}

// --- 表格选中事件 ---
function handleSelectionChange(selection: AgreementRecord[]) {
  selectedRows.value = selection
}
</script>

<style scoped>
/* ===== 预览内容样式优化（保持不变） ===== */
.preview-content {
  min-height: 120px;
  max-height: 72vh;
  overflow-y: auto;
  padding: 28px 32px;
  background: #f9fafb;
  border-radius: 12px;
  font-size: 14px;
  line-height: 1.75;
  color: #1e293b;
  letter-spacing: 0.2px;
}

.preview-content :deep(h1),
.preview-content :deep(h2),
.preview-content :deep(h3),
.preview-content :deep(h4) {
  margin-top: 1.2em;
  margin-bottom: 0.6em;
  font-weight: 600;
  line-height: 1.3;
  color: #0f172a;
}

.preview-content :deep(h1) { font-size: 1.8em; }
.preview-content :deep(h2) { font-size: 1.5em; }
.preview-content :deep(h3) { font-size: 1.25em; }
.preview-content :deep(h4) { font-size: 1.1em; }

.preview-content :deep(p) {
  margin: 0.8em 0;
}

.preview-content :deep(ul),
.preview-content :deep(ol) {
  padding-left: 1.6em;
  margin: 0.6em 0;
}

.preview-content :deep(li) {
  margin: 0.3em 0;
}

.preview-content :deep(blockquote) {
  margin: 1em 0;
  padding: 0.5em 1.2em;
  border-left: 4px solid #4f7cff;
  background: #eef2ff;
  border-radius: 0 8px 8px 0;
  color: #1e293b;
}

.preview-content :deep(code) {
  padding: 0.2em 0.4em;
  background: #e2e8f0;
  border-radius: 4px;
  font-size: 0.9em;
  font-family: 'JetBrains Mono', 'Fira Code', monospace;
}

.preview-content :deep(pre) {
  background: #1e293b;
  color: #e2e8f0;
  padding: 1em 1.2em;
  border-radius: 8px;
  overflow-x: auto;
  font-size: 0.9em;
  line-height: 1.6;
}

.preview-content :deep(a) {
  color: #4f7cff;
  text-decoration: none;
  border-bottom: 1px solid transparent;
  transition: border-color 0.2s;
}

.preview-content :deep(a:hover) {
  border-bottom-color: #4f7cff;
}

.preview-content :deep(img) {
  max-width: 100%;
  border-radius: 8px;
  box-shadow: 0 2px 8px rgba(0,0,0,0.06);
}

.preview-content :deep(table) {
  width: 100%;
  border-collapse: collapse;
  margin: 1em 0;
}

.preview-content :deep(th),
.preview-content :deep(td) {
  border: 1px solid #d1d5db;
  padding: 0.5em 0.8em;
  text-align: left;
}

.preview-content :deep(th) {
  background: #eef2ff;
  font-weight: 600;
}

:deep(.preview-dialog .el-dialog__header) {
  border-bottom: 1px solid #e5e7eb;
  padding: 18px 24px;
}

:deep(.preview-dialog .el-dialog__title) {
  font-size: 16px;
  font-weight: 600;
  color: #0f172a;
}

:deep(.preview-dialog .el-dialog__body) {
  padding: 20px 24px 24px;
}


.btn-blue:hover,
.btn-red:hover {
  opacity: 0.85;
}
</style>