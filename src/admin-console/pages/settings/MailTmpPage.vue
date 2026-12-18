<script setup lang="ts">
import { nextTick, onMounted, reactive, ref } from 'vue'
import { Plus, RefreshRight, Search, View } from '@element-plus/icons-vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'
import AdminPageShell from '@/admin-console/components/AdminPageShell.vue'
import AdminFilterCard from '@/admin-console/components/AdminFilterCard.vue'
import AdminActionButton from '@/admin-console/components/AdminActionButton.vue'
import AdminTableActions from '@/admin-console/components/AdminTableActions.vue'
import AdminTableCard from '@/admin-console/components/AdminTableCard.vue'
import {
  deleteMailTemplate,
  editMailTemplate,
  listMailTemplates,
  type MailTemplateForm,
  type MailTemplateRecord,
} from '@/admin-console/api/mailTemplate'
import { ADMIN_DEFAULT_PAGE_SIZE } from '@/admin-console/composables/useAdminPagination'
import { normalizePageResult } from '@/utils/page'

const loading = ref(false)
const saving = ref(false)
const dialogVisible = ref(false)
const dialogMode = ref<'add' | 'edit'>('add')
const previewVisible = ref(false)
const previewRow = ref<MailTemplateRecord | null>(null)
const formRef = ref<FormInstance>()
const rows = ref<MailTemplateRecord[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: ADMIN_DEFAULT_PAGE_SIZE,
  mailTmpName: '',
  mailTmpCode: '',
  mailTmpContent: '',
})

const emptyForm = (): MailTemplateForm => ({
  id: undefined,
  mailTmpName: '',
  mailTmpCode: '',
  mailTmpTitle: '',
  mailTmpContent: '',
})

const form = reactive<MailTemplateForm>(emptyForm())

const formRules: FormRules = {
  mailTmpName: [{ required: true, message: '请输入模板名称', trigger: 'blur' }],
  mailTmpCode: [{ required: true, message: '请输入模板编码', trigger: 'blur' }],
  mailTmpTitle: [{ required: true, message: '请输入邮件标题', trigger: 'blur' }],
  mailTmpContent: [{ required: true, message: '请输入模板内容', trigger: 'blur' }],
}

function resetForm() {
  Object.assign(form, emptyForm())
  formRef.value?.clearValidate()
}

async function loadList() {
  loading.value = true
  try {
    const res = await listMailTemplates({
      ...query,
      mailTmpName: query.mailTmpName?.trim() || undefined,
      mailTmpCode: query.mailTmpCode?.trim() || undefined,
      mailTmpContent: query.mailTmpContent?.trim() || undefined,
    })
    const page = normalizePageResult<MailTemplateRecord>((res as { data?: unknown })?.data ?? res)
    rows.value = page.list
    total.value = page.total
    query.pageNum = page.pageNum || query.pageNum || 1
    query.pageSize = page.pageSize || query.pageSize || ADMIN_DEFAULT_PAGE_SIZE
  } finally {
    loading.value = false
  }
}

function onSearch() {
  query.pageNum = 1
  void loadList()
}

function onReset() {
  query.pageNum = 1
  query.mailTmpName = ''
  query.mailTmpCode = ''
  query.mailTmpContent = ''
  void loadList()
}

function openAddDialog() {
  dialogMode.value = 'add'
  resetForm()
  dialogVisible.value = true
  void nextTick(() => formRef.value?.clearValidate())
}

function openEditDialog(row: MailTemplateRecord) {
  dialogMode.value = 'edit'
  resetForm()
  Object.assign(form, {
    id: row.id,
    mailTmpName: row.mailTmpName || '',
    mailTmpCode: row.mailTmpCode || '',
    mailTmpTitle: row.mailTmpTitle || '',
    mailTmpContent: row.mailTmpContent || '',
  })
  dialogVisible.value = true
  void nextTick(() => formRef.value?.clearValidate())
}

function openPreview(row: MailTemplateRecord) {
  previewRow.value = row
  previewVisible.value = true
}

// 预览编辑弹窗中当前正在编辑的内容（未保存也可预览）
function previewCurrentForm() {
  if (!form.mailTmpContent?.trim()) {
    ElMessage.warning('请先输入模板内容')
    return
  }
  previewRow.value = {
    id: form.id ?? 0,
    mailTmpName: form.mailTmpName,
    mailTmpCode: form.mailTmpCode,
    mailTmpTitle: form.mailTmpTitle,
    mailTmpContent: form.mailTmpContent,
  }
  previewVisible.value = true
}

async function submitForm() {
  await formRef.value?.validate()
  saving.value = true
  try {
    const payload: MailTemplateForm = {
      ...form,
      mailTmpName: form.mailTmpName?.trim(),
      mailTmpCode: form.mailTmpCode?.trim(),
      mailTmpTitle: form.mailTmpTitle?.trim(),
      mailTmpContent: form.mailTmpContent?.trim(),
    }
    await editMailTemplate(payload)
    ElMessage.success(dialogMode.value === 'add' ? '新增模板成功' : '更新模板成功')
    dialogVisible.value = false
    await loadList()
  } finally {
    saving.value = false
  }
}

async function handleDelete(row: MailTemplateRecord) {
  try {
    await ElMessageBox.confirm(`确认删除模板「${row.mailTmpName || row.mailTmpCode}」吗？`, '删除确认', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning',
    })
    const shouldFallback = rows.value.length === 1 && (query.pageNum || 1) > 1
    await deleteMailTemplate(row.id)
    ElMessage.success('删除成功')
    if (shouldFallback) {
      query.pageNum = (query.pageNum || 1) - 1
    }
    await loadList()
  } catch {
    // 用户取消或接口失败时，错误提示由 request 拦截器处理
  }
}

function onPageChange(page: number) {
  query.pageNum = page
  void loadList()
}

function onPageSizeChange(size: number) {
  query.pageSize = size
  query.pageNum = 1
  void loadList()
}

onMounted(() => {
  void loadList()
})
</script>

<template>
  <AdminPageShell>
    <AdminFilterCard>
      <el-form :inline="true" class="mail-tmp-filter" @submit.prevent>
        <el-form-item label="模板名称">
          <el-input
            v-model="query.mailTmpName"
            placeholder="输入模板名称"
            clearable
            style="width: 180px"
            @keyup.enter="onSearch"
          />
        </el-form-item>
        <el-form-item label="模板编码">
          <el-input
            v-model="query.mailTmpCode"
            placeholder="输入模板编码"
            clearable
            style="width: 180px"
            @keyup.enter="onSearch"
          />
        </el-form-item>
        <el-form-item label="模板内容">
          <el-input
            v-model="query.mailTmpContent"
            placeholder="输入模板内容"
            clearable
            style="width: 200px"
            @keyup.enter="onSearch"
          />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :icon="Search" @click="onSearch">搜索</el-button>
          <el-button :icon="RefreshRight" @click="onReset">重置</el-button>
          <el-button type="primary" :icon="Plus" @click="openAddDialog">新增模板</el-button>
        </el-form-item>
      </el-form>
    </AdminFilterCard>

    <AdminTableCard
      :total="total"
      :current-page="query.pageNum"
      :page-size="query.pageSize"
      @page-change="onPageChange"
      @page-size-change="onPageSizeChange"
    >
      <el-table
        v-loading="loading"
        :data="rows"
        row-key="id"
        stripe
        style="width: 100%"
      >
        <el-table-column prop="id" label="ID" width="90" align="center" />
        <el-table-column prop="mailTmpName" label="模板名称" min-width="140" show-overflow-tooltip />
        <el-table-column prop="mailTmpCode" label="模板编码" min-width="140" show-overflow-tooltip>
          <template #default="{ row }">
            <span class="mail-tmp-code">{{ row.mailTmpCode || '—' }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="mailTmpTitle" label="邮件标题" min-width="150" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.mailTmpTitle || '—' }}
          </template>
        </el-table-column>
        <el-table-column prop="mailTmpContent" label="模板内容" min-width="220" show-overflow-tooltip>
          <template #default="{ row }">
            <div class="mail-tmp-content-cell">
              <span class="mail-tmp-content-text">{{ row.mailTmpContent || '—' }}</span>
              <el-icon
                v-if="row.mailTmpContent"
                class="mail-tmp-preview-icon"
                title="预览"
                @click.stop="openPreview(row)"
              >
                <View />
              </el-icon>
            </div>
          </template>
        </el-table-column>
        <el-table-column prop="createTime" label="创建时间" width="170" align="center">
          <template #default="{ row }">
            {{ row.createTime || '—' }}
          </template>
        </el-table-column>
        <el-table-column prop="updateTime" label="更新时间" width="170" align="center">
          <template #default="{ row }">
            {{ row.updateTime || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="140" align="center" fixed="right">
          <template #default="{ row }">
            <AdminTableActions>
              <AdminActionButton @click="openEditDialog(row)">编辑</AdminActionButton>
              <AdminActionButton variant="danger" @click="handleDelete(row)">删除</AdminActionButton>
            </AdminTableActions>
          </template>
        </el-table-column>
      </el-table>
    </AdminTableCard>

    <el-dialog
      v-model="dialogVisible"
      :title="dialogMode === 'add' ? '新增邮件模板' : '编辑邮件模板'"
      width="600px"
      destroy-on-close
      :close-on-click-modal="false"
    >
      <el-form ref="formRef" :model="form" :rules="formRules" label-width="96px">
        <el-form-item label="模板名称" prop="mailTmpName">
          <el-input v-model="form.mailTmpName" placeholder="请输入模板名称" />
        </el-form-item>
        <el-form-item label="模板编码" prop="mailTmpCode">
          <el-input v-model="form.mailTmpCode" :disabled="dialogMode === 'edit'" placeholder="请输入模板编码" />
        </el-form-item>
        <el-form-item label="邮件标题" prop="mailTmpTitle">
          <el-input v-model="form.mailTmpTitle" placeholder="请输入邮件标题" />
        </el-form-item>
        <el-form-item label="模板内容" prop="mailTmpContent">
          <div class="mail-tmp-edit-content">
            <el-input
              v-model="form.mailTmpContent"
              type="textarea"
              :rows="8"
              placeholder="请输入邮件模板内容"
            />
          </div>
        </el-form-item>
        <el-form-item label="预览模板">
          <span style="margin-top: 3px;font-size: 20px">
            <el-icon class="mail-tmp-preview-icon" title="预览" @click="previewCurrentForm">
              <View />
            </el-icon>
          </span>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="submitForm">保存</el-button>
      </template>
    </el-dialog>

    <el-dialog
      v-model="previewVisible"
      :title="`模板预览 - ${previewRow?.mailTmpName || ''}`"
      width="800px"
      destroy-on-close
    >
      <iframe
        class="mail-preview-frame"
        :srcdoc="previewRow?.mailTmpContent || ''"
        sandbox=""
      />
    </el-dialog>
  </AdminPageShell>
</template>

<style scoped lang="scss">
.mail-tmp-filter {
  display: flex;
  flex-wrap: wrap;
  gap: 12px 16px;

  :deep(.el-form-item) {
    margin-bottom: 0;
  }
}

.mail-tmp-code {
  font-family: Consolas, Monaco, 'Courier New', monospace;
  font-size: 13px;
  word-break: break-all;
}

.mail-tmp-content-cell {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: 100%;
}

.mail-tmp-edit-content {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  width: 100%;

  .el-textarea {
    flex: 1;
  }

  .mail-tmp-preview-icon {
    margin-top: 13px;
  }
}

.mail-tmp-content-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mail-tmp-preview-icon {
  color: var(--el-color-primary);
  cursor: pointer;
  flex-shrink: 0;

  &:hover {
    color: var(--el-color-primary-light-3);
  }
}

.mail-preview-frame {
  width: 100%;
  height: 60vh;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;
  background: #fff;
}
</style>
