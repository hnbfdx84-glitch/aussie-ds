<script setup lang="ts">
import {nextTick, onMounted, reactive, ref} from 'vue'
import CryptoJS from 'crypto-js'
import {Plus, RefreshRight, Search, Upload} from '@element-plus/icons-vue'
import {ElLoading, ElMessage, ElMessageBox, type FormInstance, type FormRules, type UploadUserFile} from 'element-plus'
import AdminPageShell from '@/admin-console/components/AdminPageShell.vue'
import AdminFilterCard from '@/admin-console/components/AdminFilterCard.vue'
import AdminActionButton from '@/admin-console/components/AdminActionButton.vue'
import AdminTableActions from '@/admin-console/components/AdminTableActions.vue'
import AdminTableCard from '@/admin-console/components/AdminTableCard.vue'
import {getLanList, type LanguageItem} from '@/api/language'
import {
  createTranslate,
  deleteTranslate,
  exportTranslates,
  importTranslates,
  listTranslates,
  type TranslateForm,
  type TranslateQuery,
  type TranslateRecord,
  updateTranslate,
} from '@/admin-console/api/translate'
import {ADMIN_DEFAULT_PAGE_SIZE} from '@/admin-console/composables/useAdminPagination'
import {normalizePageResult} from '@/utils/page'

const loading = ref(false)
const saving = ref(false)
const importing = ref(false)
const dialogVisible = ref(false)
const importDialogVisible = ref(false)
const dialogMode = ref<'add' | 'edit'>('add')
const formRef = ref<FormInstance>()
const rows = ref<TranslateRecord[]>([])
const total = ref(0)
const selectedIds = ref<number[]>([])
const languageOptions = ref<LanguageItem[]>([])
const importFile = ref<File>()
const importUploadKey = ref(0)
const sourceText = ref('')

const query = reactive<TranslateQuery>({
  pageNum: 1,
  pageSize: ADMIN_DEFAULT_PAGE_SIZE,
  lanKey: '',
  lanCode: '',
  translateValue: '',
  srcValue: '',
  businessNo: '',
})

const emptyForm = (): TranslateForm => ({
  id: undefined,
  lanKey: '',
  lanCode: 'en-US',
  translateValue: '',
  businessNo: '',
  srcValue: '',
  autoFlag: 0,
})

const form = reactive<TranslateForm>(emptyForm())

const formRules: FormRules = {
  lanCode: [{required: true, message: '请选择语言代码', trigger: 'change'}],
  srcValue: [{required: true, message: '请输入原文', trigger: 'blur'}],
}

function resetForm() {
  Object.assign(form, emptyForm())
  sourceText.value = ''
  formRef.value?.clearValidate()
}

function unwrapPage<T>(res: unknown) {
  const raw = res as {data?: unknown}
  return normalizePageResult<T>(raw?.data ?? res)
}

function normalizeRecord(row: TranslateRecord & Record<string, unknown>): TranslateRecord {
  return {
    id: Number(row.id),
    lanKey: String(row.lanKey ?? row.lan_key ?? ''),
    lanCode: String(row.lanCode ?? row.lan_code ?? ''),
    translateValue: String(row.translateValue ?? row.translate_value ?? ''),
    businessNo: (row.businessNo ?? row.business_no ?? null) as string | null,
    srcValue: (row.srcValue ?? row.srcValue ?? null) as string | null,
    autoFlag: Number(row.autoFlag),
    createName: (row.createName ?? row.createName ?? null) as string | null,
    createTime: (row.createTime ?? row.createTime ?? null) as string | null,
  }
}

async function loadLanguages() {
  try {
    const res = await getLanList({pageNum: 1, pageSize: 100, enabled: 1})
    const page = unwrapPage<LanguageItem>(res)
    languageOptions.value = (page.list || []).filter((item) => item.code)
    if (!languageOptions.value.length) {
      throw new Error('empty language list')
    }
  } catch {
    languageOptions.value = [
      {name: 'English', code: 'en-US'},
      {name: '简体中文', code: 'zh-CN'},
    ]
  }
}

async function loadList() {
  loading.value = true
  try {
    const res = await listTranslates({
      ...query,
      lanKey: query.lanKey?.trim() || undefined,
      lanCode: query.lanCode || undefined,
      translateValue: query.translateValue?.trim() || undefined,
      businessNo: query.businessNo?.trim() || undefined,
    })
    const page = unwrapPage<TranslateRecord>(res)
    rows.value = page.list.map((item) => normalizeRecord(item as TranslateRecord & Record<string, unknown>))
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
  query.lanKey = ''
  query.lanCode = ''
  query.translateValue = ''
  query.businessNo = ''
  void loadList()
}

function openAddDialog() {
  dialogMode.value = 'add'
  resetForm()
  dialogVisible.value = true
  void nextTick(() => formRef.value?.clearValidate())
}

function openEditDialog(row: TranslateRecord) {
  dialogMode.value = 'edit'
  resetForm()
  Object.assign(form, {
    id: row.id,
    lanKey: row.lanKey || '',
    lanCode: row.lanCode || '',
    translateValue: row.translateValue || '',
    srcValue: row.srcValue || '',
    businessNo: row.businessNo || '',
    autoFlag: row.autoFlag
  })
  dialogVisible.value = true
  void nextTick(() => formRef.value?.clearValidate())
}

function generateLanKey() {
  const text = sourceText.value.trim()
  if (!text) {
    ElMessage.warning('请先输入原文')
    return
  }
  form.lanKey = CryptoJS.MD5(text).toString()
}

async function submitForm() {
  await formRef.value?.validate()
  saving.value = true
  try {
    const translateValue = form.translateValue.trim();
    if (!form.autoFlag && !translateValue){
      ElMessage.error('手动翻译，译文不可为空 !');
      return;
    }
    const payload: TranslateForm = {
      ...form,
      lanKey: form.lanKey.trim(),
      lanCode: form.lanCode.trim(),
      translateValue: translateValue,
      businessNo: form.businessNo?.trim() || null,
    }
    if (dialogMode.value === 'add') {
      await createTranslate(payload)
      ElMessage.success('新增译文成功')
    } else {
      await updateTranslate(payload)
      ElMessage.success('更新译文成功')
    }
    dialogVisible.value = false
    await loadList()
  } finally {
    saving.value = false
  }
}

async function handleDelete(row: TranslateRecord) {
  try {
    await ElMessageBox.confirm(`确认删除译文「${row.srcValue}」吗？`, '删除确认', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning',
    })
    const shouldFallback = rows.value.length === 1 && (query.pageNum || 1) > 1
    await deleteTranslate(row.id)
    ElMessage.success('删除成功')
    if (shouldFallback) {
      query.pageNum = (query.pageNum || 1) - 1
    }
    await loadList()
  } catch {
    // 用户取消或接口失败时，错误提示由 request 拦截器处理
  }
}

function onSelectionChange(selection: TranslateRecord[]) {
  selectedIds.value = selection.map((item) => item.id)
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

function openImportDialog() {
  importFile.value = undefined
  importUploadKey.value += 1
  importDialogVisible.value = true
}

function handleImportFileChange(file: UploadUserFile) {
  importFile.value = file.raw
}

function downloadCsvTemplate() {
  const header = 'lan_key,lan_code,translate_value,business_no\n'
  const blob = new Blob([`\uFEFF${header}`], {type: 'text/csv;charset=utf-8;'})
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = 'translate_template.csv'
  a.click()
  URL.revokeObjectURL(a.href)
}

async function executeImport() {
  if (!importFile.value) {
    ElMessage.warning('请选择要导入的文件')
    return
  }
  importing.value = true
  try {
    const formData = new FormData()
    formData.append('file', importFile.value)
    await importTranslates(formData)
    ElMessage.success('导入成功')
    importDialogVisible.value = false
    await loadList()
  } finally {
    importing.value = false
  }
}

async function executeExport() {
  const loadingService = ElLoading.service({text: '正在导出...', lock: true})
  try {
    await exportTranslates({
      lanKey: query.lanKey?.trim() || undefined,
      lanCode: query.lanCode || undefined,
      translateValue: query.translateValue?.trim() || undefined,
      businessNo: query.businessNo?.trim() || undefined,
      ids: selectedIds.value.length ? selectedIds.value : undefined,
    })
    ElMessage.success('导出成功')
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : '导出失败'
    ElMessage.error(message)
  } finally {
    loadingService.close()
  }
}

onMounted(() => {
  void loadLanguages()
  void loadList()
})
</script>

<template>
  <AdminPageShell>
    <AdminFilterCard>
      <el-form :inline="true" class="translate-filter" @submit.prevent>
        <el-form-item label="语言代码">
          <el-select v-model="query.lanCode" placeholder="全部语种" clearable filterable allow-create style="width: 160px">
            <el-option
              v-for="item in languageOptions"
              :key="item.code"
              :label="item.name ? `${item.name} (${item.code})` : item.code"
              :value="item.code"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="原文">
          <el-input
              v-model="query.srcValue"
              placeholder="原文"
              clearable
              style="width: 200px"
              @keyup.enter="onSearch"
          />
        </el-form-item>
        <el-form-item label="译文">
          <el-input
            v-model="query.translateValue"
            placeholder="输入译文"
            clearable
            style="width: 200px"
            @keyup.enter="onSearch"
          />
        </el-form-item>
        <el-form-item label="业务编号">
          <el-input
            v-model="query.businessNo"
            placeholder="输入 business_no"
            clearable
            style="width: 180px"
            @keyup.enter="onSearch"
          />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :icon="Search" @click="onSearch">搜索</el-button>
          <el-button :icon="RefreshRight" @click="onReset">重置</el-button>
          <el-button type="primary" :icon="Plus" @click="openAddDialog">新增译文</el-button>
<!--          <el-button :icon="Upload" @click="openImportDialog">导入</el-button>-->
<!--          <el-button :icon="Download" @click="executeExport">导出</el-button>-->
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
        @selection-change="onSelectionChange"
      >
        <el-table-column prop="id" label="ID" width="90" align="center" />
        <el-table-column prop="lanKey" label="翻译 Key" min-width="140" show-overflow-tooltip>
          <template #default="{ row }">
            <span class="translate-key">{{ row.lanKey }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="lanCode" label="语言代码" width="140" align="center" />
        <el-table-column prop="srcValue" label="原文" min-width="150" show-overflow-tooltip >
          <template #default="{ row }">
            {{ row.srcValue || '—' }}
          </template>
        </el-table-column>
        <el-table-column prop="translateValue" label="译文" min-width="150" show-overflow-tooltip />
        <el-table-column prop="businessNo" label="业务编号" width="100" align="center">
          <template #default="{ row }">
            {{ row.businessNo || '—' }}
          </template>
        </el-table-column>

        <el-table-column prop="createName" label="创建人" >
          <template #default="{ row }">
            {{ row.createName || '—' }}
          </template>
        </el-table-column>
        <el-table-column prop="createTime" label="创建时间" >
          <template #default="{ row }">
            {{ row.createTime || '—' }}
          </template>
        </el-table-column>

        <el-table-column label="操作" width="160" align="center" fixed="right">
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
      :title="dialogMode === 'add' ? '新增译文' : '编辑译文'"
      width="560px"
      destroy-on-close
      :close-on-click-modal="false"
    >
      <el-form ref="formRef" :model="form" :rules="formRules" label-width="96px">
        <el-form-item label="原文" prop="srcValue">
          <el-input
            v-model="form.srcValue"
            placeholder="可选，输入原文后可自动生成 lan_key"
            @keyup.enter="generateLanKey"
          >
          </el-input>
        </el-form-item>
        <el-form-item label="语言代码" prop="lanCode">
          <el-select :disabled="dialogMode === 'edit'" v-model="form.lanCode" filterable allow-create default-first-option placeholder="请选择语言代码" style="width: 100%">
            <el-option
              v-for="item in languageOptions"
              :key="item.code"
              :label="item.name ? `${item.name} (${item.code})` : item.code"
              :value="item.code"
            />
          </el-select>
        </el-form-item>
        <el-form-item  label="译文" prop="translateValue">
          <el-input
            v-model="form.translateValue"
            type="textarea"
            :rows="4"
            :disabled="form.autoFlag"
            placeholder="请输入翻译文本"
          />
        </el-form-item>
        <el-form-item label="自动翻译">
          <el-switch v-model="form.autoFlag" :active-value="1" :inactive-value="0"  />
          <span style="margin-left: 10px; color: #909399; font-size: 14px;">

            {{ form.autoFlag ? '启用' : '停用' }}
          </span>
        </el-form-item>
        <el-form-item label="业务编号">
          <el-input v-model="form.businessNo" placeholder="可选，对应 business_no" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="submitForm">保存</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="importDialogVisible" title="导入翻译" width="480px">
      <p class="import-tip">请上传 CSV / Excel 文件，列名为 lan_key、lan_code、translate_value、business_no。</p>
      <el-upload
        :key="importUploadKey"
        drag
        action="#"
        :auto-upload="false"
        :show-file-list="false"
        accept=".csv,.xls,.xlsx"
        :limit="1"
        @change="handleImportFileChange"
      >
        <el-icon class="el-icon--upload"><Upload /></el-icon>
        <div class="el-upload__text">将文件拖到此处，或<em>点击上传</em></div>
      </el-upload>
      <div v-if="importFile" class="import-file">已选择：{{ importFile.name }}</div>
      <template #footer>
        <el-button @click="downloadCsvTemplate">下载模板</el-button>
        <el-button @click="importDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="importing" @click="executeImport">开始导入</el-button>
      </template>
    </el-dialog>
  </AdminPageShell>
</template>

<style scoped lang="scss">
.translate-filter {
  display: flex;
  flex-wrap: wrap;
  gap: 12px 16px;

  :deep(.el-form-item) {
    margin-bottom: 0;
  }
}

.translate-key {
  font-family: Consolas, Monaco, 'Courier New', monospace;
  font-size: 13px;
  word-break: break-all;
}

.import-tip {
  margin: 0 0 12px;
  color: var(--el-text-color-secondary);
  font-size: 13px;
  line-height: 1.6;
}

.import-file {
  margin-top: 10px;
  color: var(--text-secondary);
  font-size: 13px;
}
</style>
