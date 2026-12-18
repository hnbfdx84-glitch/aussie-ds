<template>
  <AdminPageShell>
    <AdminFilterCard>
      <el-form :inline="true">
        <el-form-item label="标题">
          <el-input v-model="filters.title" placeholder="输入文章标题" clearable @keyup.enter="onSearch"/>
        </el-form-item>
        <el-form-item label="分类">
          <el-select v-model="filters.categoryId" placeholder="请选择" clearable style="width: 160px" @change="onSearch">
            <el-option label="全部" value=""/>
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
          <el-button type="primary" @click="openEditor()">新增文章</el-button>
          <CustomButton type="success" :disabled="!canPublish" @click="batchPublish">发布</CustomButton>
          <CustomButton type="danger" :disabled="!canDelete" @click="batchDelete">删除</CustomButton>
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
          ref="tableRef"
          :data="pager.records.value"
          v-loading="pager.loading?.value ?? false"
          row-key="id"
          border
          style="width: 100%"
          max-height="520"
          v-model:selection="selectedRecords"
          @selection-change="(val) => selectedRecords = val"
      >
        <el-table-column type="selection" width="55"/>
        <el-table-column prop="title" label="标题" min-width="220"/>
        <el-table-column label="分类" width="120" align="center">
          <template #default="{ row }">
            {{ row.categoryName || categoryMap[row.categoryId] || row.categoryCode || '-' }}
          </template>
        </el-table-column>
        <el-table-column prop="views" label="阅读量" width="100" align="center"/>
        <el-table-column prop="sort" label="排序" width="100" align="center"/>
        <el-table-column prop="local" label="语言" width="100" align="center"/>
        <el-table-column label="更新状态" width="110" align="center">
          <template #default="{ row }">
            <AdminStatusTag :text="row.publishStatus === 'published' ? '已发布' : '草稿'"/>
          </template>
        </el-table-column>
        <el-table-column label="发布时间" min-width="100" align="center">
          <template #default="{ row }">
            {{ formatDateTime(row.publishedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作人" width="120" align="center">
          <template #default="{ row }">
            {{ row.updateBy || '-' }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="180" align="center">
          <template #default="{ row }">
            <AdminTableActions>
              <AdminActionButton variant="primary" @click="openEditor(row)">编辑
              </AdminActionButton>
              <AdminActionButton variant="warning" @click="openPreview(row)">预览</AdminActionButton>
            </AdminTableActions>
          </template>
        </el-table-column>
      </el-table>
    </AdminTableCard>

    <!-- 新增文章对话框，分类标签已改为“发布模块” -->
    <AdminRichTextDialog
        v-model="editorVisible"
        :title="editorTitle"
        :initial-content="currentRecord?.content || ''"
        @save="onSave"
    >
      <el-form ref="formRef" :model="currentRecord!" :rules="rules" style="padding: 0 4px">
        <el-form-item label="标题" prop="title">
          <el-input v-model="currentRecord!.title" placeholder="请输入文章标题"/>
        </el-form-item>
        <el-form-item label="发布模块" prop="categoryId">
          <el-select v-model="currentRecord!.categoryId" style="width: 100%"
                     @change="(id: number) => { const selected = categoryOptions.find((item) => item.id === id); currentRecord!.categoryName = selected?.name; currentRecord!.categoryCode = selected?.code }">
            <el-option
                v-for="opt in categoryOptions"
                :key="opt.id"
                :label="opt.name"
                :value="opt.id"
            />
          </el-select>
        </el-form-item>
        <el-row :gutter="20">
          <el-col :span="8">
            <el-form-item label="是否需要登录才可见" prop="needLogin">
              <el-select v-model="currentRecord!.needLogin" style="width: 100%">
                <el-option :key="0" label="否" :value="0"/>
                <el-option :key="1" label="是" :value="1"/>
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="排序" prop="sort">
              <el-input-number v-model="currentRecord!.sort" :min="1" step-strictly style="width: 100%"/>
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="语言" prop="local" required>
              <el-select v-model="currentRecord!.local" style="width: 100%">
                <el-option v-for="opt in localOptions" :key="opt.key" :label="opt.value" :value="opt.key"/>
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>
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
import {computed, nextTick, onMounted, reactive, ref} from 'vue'
import {ElMessage, ElMessageBox} from 'element-plus'
import AdminPageShell from '@/admin-console/components/AdminPageShell.vue'
import AdminFilterCard from '@/admin-console/components/AdminFilterCard.vue'
import AdminTableCard from '@/admin-console/components/AdminTableCard.vue'
import AdminRichTextDialog from '@/admin-console/components/AdminRichTextDialog.vue'
import AdminStatusTag from '@/admin-console/components/AdminStatusTag.vue'
import {adminServerPagination} from '@/admin-console/composables/useAdminPagination'
import {
  addArticle,
  type ArticleQuery,
  type ArticleRecord,
  deleteArticle,
  listArticles,
  publishArticle,
  updateArticle,
} from '@/admin-console/api/article'
import {type ContentCategoryOption, listContentCategoryOptions} from '@/admin-console/api/contentCategory'
import AdminActionButton from "@/admin-console/components/AdminActionButton.vue";
import AdminTableActions from "@/admin-console/components/AdminTableActions.vue";
import CustomButton from "@/admin-console/components/CustomButton.vue"
import AdminRichTextPreviewDialog from '@/admin-console/components/AdminRichTextPreviewDialog.vue'
import type {DictItemOption} from "@/admin-console/api/dict.ts";
import {getDictOptions} from "@/admin-console/utils/dict.ts";

const filters = reactive<ArticleQuery>({
  title: '',
  categoryId: undefined,
})

const pager = adminServerPagination(
    (pageNum: number, pageSize: number) =>
        listArticles({ ...filters, pageNum, pageSize }),
    { pageSize: 10 },
)

const editorVisible = ref(false)
const previewVisible = ref(false)
const previewTitle = ref('')
const previewContent = ref('')
const currentRecord = ref<ArticleRecord | null>(null)
const editorTitle = ref('编辑文章')
const isNew = ref(false)

const localOptions = ref<DictItemOption[]>([])

const selectedRecords = ref<ArticleRecord[]>([])
const tableRef = ref()
const batchLoading = ref(false)

// 表单校验规则
const formRef = ref()
const rules = {
  title: [{ required: true, message: '请输入文章标题', trigger: 'blur' }],
  categoryId: [{required: true, message: '请选择分类', trigger: 'change'}],
  needLogin: [{required: true, message: '请选择是否需要登录才可见', trigger: 'change'}],
}

const categoryOptions = ref<ContentCategoryOption[]>([])

async function loadCategoryOptions() {
  categoryOptions.value = await listContentCategoryOptions({contentType: 'article'})
}

async function loadLocalOptions() {
  localOptions.value = await getDictOptions('aus_drop_language_code')
}

const categoryMap = computed(() => Object.fromEntries(categoryOptions.value.map((item) => [item.id, item.name])))

function openPreview(record: ArticleRecord) {
  previewTitle.value = `文章预览：${record.title}`
  previewContent.value = record.content || ''
  previewVisible.value = true
}

function clearPreview() {
  if (previewVisible.value) return
  previewTitle.value = ''
  previewContent.value = ''
}

const hasDraftSelected = computed(() =>
    selectedRecords.value.some(r => r.publishStatus === 'draft')
)

const canPublish = computed(() =>
    selectedRecords.value.length > 0 && hasDraftSelected.value && !batchLoading.value
)

const canDelete = computed(() =>
    selectedRecords.value.length > 0 && !batchLoading.value
)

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

onMounted(async () => {
  await loadCategoryOptions()
  await loadLocalOptions()
  pager.load()
})


function openEditor(record?: ArticleRecord) {
  if (record) {
    currentRecord.value = { ...record }
    editorTitle.value = `编辑：${record.title}`
    isNew.value = false
  } else {
    if (categoryOptions.value.length === 0) {
      ElMessage.warning('请先维护并启用文章分类')
      return
    }
    currentRecord.value = {
      id: 0,
      title: '',
      categoryId: categoryOptions.value[0]?.id ?? 0,
      categoryName: categoryOptions.value[0]?.name,
      categoryCode: categoryOptions.value[0]?.code,
      content: '',
      views: 0,
      publishStatus: 'draft',
      publishedAt: '',
      createTime: '',
      needLogin: 0,
      sort: 1,
      local: 'en-US',
      updateTime: '',
      updateBy: 0,
    }
    editorTitle.value = '新增文章'
    isNew.value = true
  }
  nextTick(() => {
    formRef.value?.clearValidate()
  })
  editorVisible.value = true
}

async function onSave(content: string) {
  if (!currentRecord.value) return
  if (categoryOptions.value.length === 0) {
    ElMessage.warning('请先维护并启用文章分类')
    return
  }

  try {
    await formRef.value?.validate()
  } catch {
    return
  }

  const payload: Record<string, unknown> = {
    title: currentRecord.value.title,
    categoryId: currentRecord.value.categoryId,
    categoryName: currentRecord.value.categoryName,
    categoryCode: currentRecord.value.categoryCode,
    needLogin: currentRecord.value.needLogin,
    sort: currentRecord.value.sort,
    local: currentRecord.value.local,
    content,
    publishStatus: currentRecord.value.publishStatus || 'draft',
  }
  if (!isNew.value) payload.id = currentRecord.value.id

  try {
    if (isNew.value) {
      await addArticle(payload)
      ElMessage.success('文章已创建')
    } else {
      await updateArticle(payload)
      ElMessage.success('文章已更新')
    }
    editorVisible.value = false
    pager.load()
  } catch (e) {
    ElMessage.error('保存失败：' + (e as Error).message)
  }
}

async function batchPublish() {
  if (!canPublish.value) return

  const draftList = selectedRecords.value.filter(r => r.publishStatus === 'draft')
  if (draftList.length === 0) {
    ElMessage.warning('选中的文章中没有草稿')
    return
  }

  try {
    await ElMessageBox.confirm(`确认发布 ${draftList.length} 篇草稿？（已发布文章将跳过）`, '批量发布', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'info',
    })
  } catch {
    return
  }

  batchLoading.value = true
  let successCount = 0
  let failCount = 0
  const errors: string[] = []

  try {
    for (const record of draftList) {
      try {
        await publishArticle(record.id)
        successCount++
      } catch (e) {
        failCount++
        const msg = (e as Error).message || '未知错误'
        errors.push(`《${record.title}》：${msg}`)
        console.error(`发布文章 ${record.id} 失败：`, e)
      }
    }

    if (failCount === 0) {
      ElMessage.success(`全部 ${successCount} 篇文章发布成功`)
    } else {
      ElMessage.warning(`成功 ${successCount} 篇，失败 ${failCount} 篇，请查看控制台或重试`)
      if (errors.length) console.error('失败详情：', errors.join('；'))
    }

    await reloadAfterBatch()
    clearSelection()
  } finally {
    batchLoading.value = false
  }
}

async function batchDelete() {
  if (!canDelete.value) return

  try {
    await ElMessageBox.confirm(`确认删除选中的 ${selectedRecords.value.length} 篇文章？`, '批量删除', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning',
    })
  } catch {
    return
  }

  batchLoading.value = true
  let successCount = 0
  let failCount = 0
  const errors: string[] = []

  const toDelete = [...selectedRecords.value]

  try {
    for (const record of toDelete) {
      try {
        await deleteArticle(record.id)
        successCount++
      } catch (e) {
        failCount++
        const msg = (e as Error).message || '未知错误'
        errors.push(`《${record.title}》：${msg}`)
        console.error(`删除文章 ${record.id} 失败：`, e)
      }
    }

    if (failCount === 0) {
      ElMessage.success(`全部 ${successCount} 篇文章删除成功`)
    } else {
      ElMessage.warning(`成功 ${successCount} 篇，失败 ${failCount} 篇，请检查`)
      if (errors.length) console.error('失败详情：', errors.join('；'))
    }

    await reloadAfterBatch()
    clearSelection()
  } finally {
    batchLoading.value = false
  }
}

async function reloadAfterBatch() {
  await pager.load()
  if (pager.records.value.length === 0 && pager.pageNum.value > 1) {
    pager.pageNum.value--
    await pager.load()
  }
}

function clearSelection() {
  nextTick(() => {
    if (tableRef.value) {
      tableRef.value.clearSelection()
    }
  })
  selectedRecords.value = []
}

function onSearch() {
  pager.resetPage()
}

function onReset() {
  filters.title = ''
  filters.categoryId = undefined
  pager.resetPage()
}
</script>

<style scoped>
.btn-blue,
.btn-red {
  border: none !important;
  border-radius: 999px !important;
  padding: 3px 14px;
  font-size: 14px;
  color: #fff !important;
  cursor: pointer;
  transition: opacity 0.2s;
  margin-right: 6px;
  max-height: 30px;
}

.btn-blue {
  background: linear-gradient(135deg, #4f7cff 0%, #365dff 100%) !important;
}

.btn-red {
  background: linear-gradient(135deg, rgb(255, 107, 122) 0%, rgb(239, 68, 68) 100%) !important;
}

.btn-blue:hover,
.btn-red:hover {
  opacity: 0.85;
}

.btn-blue:disabled,
.btn-red:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
</style>