<script setup lang="ts">
import {computed, nextTick, onMounted, reactive, ref} from 'vue'
import {ElMessage, ElMessageBox, type FormInstance, type FormRules} from 'element-plus'
import {Plus, RefreshRight, Search} from '@element-plus/icons-vue'
import AdminActionButton from '@/admin-console/components/AdminActionButton.vue'
import AdminFilterCard from '@/admin-console/components/AdminFilterCard.vue'
import AdminPageShell from '@/admin-console/components/AdminPageShell.vue'
import AdminTableActions from '@/admin-console/components/AdminTableActions.vue'
import AdminTableCard from '@/admin-console/components/AdminTableCard.vue'
import {
  type AdminSystemConfigForm,
  type AdminSystemConfigQuery,
  type AdminSystemConfigRecord,
  createSystemConfig,
  deleteSystemConfig,
  getSystemConfig,
  listSystemConfigs,
  updateSystemConfig,
  updateSystemConfigStatus,
} from '@/admin-console/api/systemConfig'
import {ADMIN_DEFAULT_PAGE_SIZE} from '@/admin-console/composables/useAdminPagination'
import {normalizePageResult} from '@/utils/page'

const loading = ref(false)
const saving = ref(false)
const dialogVisible = ref(false)
const dialogMode = ref<'add' | 'edit'>('add')
const formRef = ref<FormInstance>()
const rows = ref<AdminSystemConfigRecord[]>([])
const total = ref(0)
const pendingStatusIds = ref(new Set<number>())

const query = reactive<AdminSystemConfigQuery>({
  pageNum: 1,
  pageSize: ADMIN_DEFAULT_PAGE_SIZE,
  keyName: '',
  status: undefined,
})

const emptyForm = (): AdminSystemConfigForm => ({
  id: undefined,
  keyName: '',
  valueName: '',
  remark: '',
  status: 1,
})

const form = reactive<AdminSystemConfigForm>(emptyForm())

const jsonState = computed(() => {
  const value = form.valueName?.trim()
  if (!value) {
    return {error: '', formatted: ''}
  }

  try {
    return {error: '', formatted: JSON.stringify(JSON.parse(value), null, 2)}
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : 'JSON 格式不正确',
      formatted: '',
    }
  }
})

const formRules: FormRules = {
  keyName: [
    {required: true, message: '请输入配置键', trigger: 'blur'},
    {max: 128, message: '配置键不能超过 128 个字符', trigger: 'blur'},
  ],
  valueName: [
    {required: true, message: '请输入 JSON 配置值', trigger: 'blur'},
    {
      validator: (_rule, _value, callback) => {
        callback(jsonState.value.error ? new Error('请输入合法的 JSON 字符串') : undefined)
      },
      trigger: 'blur',
    },
  ],
  remark: [{max: 500, message: '备注不能超过 500 个字符', trigger: 'blur'}],
}

function resetForm() {
  Object.assign(form, emptyForm())
  formRef.value?.clearValidate()
}

function formatJsonForEditor(valueName?: string) {
  if (!valueName) return ''
  try {
    return JSON.stringify(JSON.parse(valueName), null, 2)
  } catch {
    return valueName
  }
}

async function loadConfigs() {
  loading.value = true
  try {
    const result = await listSystemConfigs(query)
    const page = normalizePageResult<AdminSystemConfigRecord>(result)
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
  void loadConfigs()
}

function onReset() {
  query.pageNum = 1
  query.keyName = ''
  query.status = undefined
  void loadConfigs()
}

function openAddDialog() {
  dialogMode.value = 'add'
  resetForm()
  dialogVisible.value = true
  void nextTick(() => formRef.value?.clearValidate())
}

async function openEditDialog(row: AdminSystemConfigRecord) {
  dialogMode.value = 'edit'
  resetForm()
  const detail = await getSystemConfig(row.id)
  Object.assign(form, {
    id: detail.id,
    keyName: detail.keyName || '',
    valueName: formatJsonForEditor(detail.valueName),
    remark: detail.remark || '',
    status: detail.status === 0 ? 0 : 1,
  })
  dialogVisible.value = true
  void nextTick(() => formRef.value?.clearValidate())
}

async function submitForm() {
  if (jsonState.value.error) {
    await formRef.value?.validateField('valueName')
    return
  }

  await formRef.value?.validate()
  saving.value = true
  try {
    const payload: AdminSystemConfigForm = {
      ...form,
      keyName: form.keyName.trim(),
      valueName: JSON.stringify(JSON.parse(form.valueName), null, 2),
      remark: form.remark?.trim() || undefined,
      status: form.status === 0 ? 0 : 1,
    }

    if (dialogMode.value === 'add') {
      await createSystemConfig(payload)
      ElMessage.success('新增配置成功')
    } else {
      await updateSystemConfig(payload)
      ElMessage.success('更新配置成功')
    }

    dialogVisible.value = false
    await loadConfigs()
  } finally {
    saving.value = false
  }
}

async function handleStatusChange(row: AdminSystemConfigRecord, nextStatus: 0 | 1) {
  if (pendingStatusIds.value.has(row.id)) return

  const previousStatus: 0 | 1 = nextStatus === 1 ? 0 : 1
  const pending = new Set(pendingStatusIds.value)
  pending.add(row.id)
  pendingStatusIds.value = pending

  try {
    await updateSystemConfigStatus(row.id, nextStatus)
    row.status = nextStatus
    ElMessage.success(nextStatus === 1 ? '已启用' : '已停用')
  } catch {
    row.status = previousStatus
  } finally {
    const completed = new Set(pendingStatusIds.value)
    completed.delete(row.id)
    pendingStatusIds.value = completed
  }
}

async function handleDelete(row: AdminSystemConfigRecord) {
  try {
    await ElMessageBox.confirm(`确认删除配置「${row.keyName}」吗？`, '删除确认', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning',
    })

    const shouldFallback = rows.value.length === 1 && (query.pageNum || 1) > 1
    await deleteSystemConfig(row.id)
    ElMessage.success('删除配置成功')

    if (shouldFallback) {
      query.pageNum = (query.pageNum || 1) - 1
    }
    await loadConfigs()
  } catch {
    // 用户取消或接口请求失败时不进行额外提示，request 拦截器会显示接口消息。
  }
}

function onPageChange(page: number) {
  query.pageNum = page
  void loadConfigs()
}

function onPageSizeChange(size: number) {
  query.pageSize = size
  query.pageNum = 1
  void loadConfigs()
}

onMounted(() => {
  void loadConfigs()
})
</script>

<template>
  <AdminPageShell>
    <AdminFilterCard>
      <el-form :inline="true" class="system-config-filter">
        <el-form-item label="配置键">
          <el-input v-model="query.keyName" placeholder="输入 keyName 搜索" clearable style="width: 240px"
                    @keyup.enter="onSearch"/>
        </el-form-item>
        <el-form-item label="是否启用">
          <el-select v-model="query.status" placeholder="全部状态" clearable style="width: 150px">
            <el-option label="启用" :value="1"/>
            <el-option label="停用" :value="0"/>
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :icon="Search" @click="onSearch">查询</el-button>
          <el-button :icon="RefreshRight" @click="onReset">重置</el-button>
          <el-button type="primary" :icon="Plus" @click="openAddDialog">新增配置</el-button>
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
      <el-table v-loading="loading" :data="rows" stripe border class="system-config-table" max-height="520">
        <el-table-column prop="keyName" label="keyName" min-width="180"/>
        <el-table-column label="valueName" min-width="280">
          <template #default="{ row }">
            <el-tooltip :content="row.valueName" placement="top-start" popper-class="system-config-value-tooltip">
              <span class="system-config-table__ellipsis">{{ row.valueName }}</span>
            </el-tooltip>
          </template>
        </el-table-column>
        <el-table-column prop="remark" label="remark" min-width="180" show-overflow-tooltip/>
        <el-table-column label="是否启用" width="170" align="center">
          <template #default="{ row }">
            <div class="system-config-status">
              <el-tag :type="row.status === 1 ? 'success' : 'info'" size="small">
                {{ row.status === 1 ? '启用' : '停用' }}
              </el-tag>
              <el-switch
                  :model-value="row.status"
                  :active-value="1"
                  :inactive-value="0"
                  :disabled="pendingStatusIds.has(row.id)"
                  @update:model-value="handleStatusChange(row, $event as 0 | 1)"
              />
            </div>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="150" align="center" fixed="right">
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
        :title="dialogMode === 'add' ? '新增系统配置' : '编辑系统配置'"
        width="860px"
        destroy-on-close
        :close-on-click-modal="false"
    >
      <el-form ref="formRef" :model="form" :rules="formRules" label-width="96px" class="system-config-form">
        <el-form-item label="keyName" prop="keyName">
          <el-input v-model="form.keyName" maxlength="128" show-word-limit placeholder="请输入全局唯一的配置键"/>
        </el-form-item>
        <el-form-item label="valueName" prop="valueName">
          <el-input
              v-model="form.valueName"
              type="textarea"
              :rows="9"
              placeholder="请输入合法的 JSON 字符串"
              class="system-config-form__json-input"
          />
          <div v-if="jsonState.error" class="system-config-form__json-error">JSON 格式错误：{{ jsonState.error }}</div>
        </el-form-item>
        <el-form-item label="JSON 预览">
          <div v-if="jsonState.formatted" class="system-config-form__json-preview">
            <pre>{{ jsonState.formatted }}</pre>
          </div>
          <span v-else class="system-config-form__json-placeholder">
            {{ form.valueName ? 'JSON 格式正确后将在此显示美化预览' : '请输入 JSON 配置值' }}
          </span>
        </el-form-item>
        <el-form-item label="remark" prop="remark">
          <el-input v-model="form.remark" type="textarea" :rows="3" maxlength="500" show-word-limit
                    placeholder="请输入备注（可选）"/>
        </el-form-item>
        <el-form-item label="是否启用">
          <el-switch v-model="form.status" :active-value="1" :inactive-value="0" active-text="启用"
                     inactive-text="停用"/>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" :disabled="Boolean(jsonState.error)" @click="submitForm">确定
        </el-button>
      </template>
    </el-dialog>
  </AdminPageShell>
</template>

<style scoped lang="scss">
.system-config-filter {
  display: flex;
  flex-wrap: wrap;
  gap: 12px 16px;

  :deep(.el-form-item) {
    margin-bottom: 0;
  }
}

.system-config-table__ellipsis {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.system-config-status {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
}

.system-config-form__json-error {
  width: 100%;
  margin-top: 6px;
  color: var(--el-color-danger);
  font-size: 13px;
  line-height: 1.5;
}

.system-config-form__json-preview {
  width: 100%;
  max-height: 260px;
  overflow: auto;
  border: 1px solid var(--el-border-color);
  border-radius: 4px;
  background: var(--el-fill-color-lighter);

  pre {
    margin: 0;
    padding: 12px;
    font-family: Consolas, Monaco, 'Courier New', monospace;
    font-size: 13px;
    line-height: 1.6;
    white-space: pre-wrap;
    word-break: break-word;
  }
}

.system-config-form__json-placeholder {
  color: var(--el-text-color-secondary);
  font-size: 13px;
}

:global(.system-config-value-tooltip) {
  max-width: 480px;
  max-height: 320px;
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-word;
  line-height: 1.6;
}

@media (max-width: 768px) {
  :deep(.el-dialog) {
    width: calc(100vw - 32px) !important;
  }
}
</style>
