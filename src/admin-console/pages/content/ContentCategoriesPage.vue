<script setup lang="ts">
import type {Component} from 'vue'
import {nextTick, onMounted, reactive, ref} from 'vue'
import {ElMessage, ElMessageBox, type FormInstance, type FormRules} from 'element-plus'
import * as ElIcons from '@element-plus/icons-vue'
import {MoreFilled, Plus, RefreshRight, Search} from '@element-plus/icons-vue'
import AdminPageShell from '@/admin-console/components/AdminPageShell.vue'
import AdminFilterCard from '@/admin-console/components/AdminFilterCard.vue'
import AdminTableCard from '@/admin-console/components/AdminTableCard.vue'
import AdminActionButton from '@/admin-console/components/AdminActionButton.vue'
import AdminTableActions from '@/admin-console/components/AdminTableActions.vue'
import {ADMIN_DEFAULT_PAGE_SIZE} from '@/admin-console/composables/useAdminPagination'
import {
  type ContentCategoryForm,
  type ContentCategoryRecord,
  createContentCategory,
  deleteContentCategory,
  getContentCategory,
  listContentCategories,
  updateContentCategory,
} from '@/admin-console/api/contentCategory'
import {normalizePageResult} from '@/utils/page'

const loading = ref(false)
const saving = ref(false)
const dialogVisible = ref(false)
const mode = ref<'create' | 'edit'>('create')
const formRef = ref<FormInstance>()
const rows = ref<ContentCategoryRecord[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: ADMIN_DEFAULT_PAGE_SIZE,
  contentType: undefined as ContentCategoryForm['contentType'] | undefined,
  name: '',
  status: undefined as ContentCategoryForm['status'] | undefined,
})

const iconMap = ElIcons as Record<string, Component>
const iconNames = Object.keys(ElIcons)
    .filter((name) => /^[A-Z][A-Za-z0-9]+$/.test(name))
    .sort((a, b) => a.localeCompare(b))
const iconOptions = iconNames.map((name) => ({label: name, value: name}))
const defaultIcon = 'Document'
const defaultIconColor = '#409EFF'
const hexColorPattern = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/

const emptyForm = (): ContentCategoryForm => ({
  contentType: 'article',
  code: '',
  name: '',
  subCategoryName: '',
  icon: defaultIcon,
  iconColor: defaultIconColor,
  description: '',
  status: 1,
  sortOrder: 0,
})

const form = reactive<ContentCategoryForm>(emptyForm())

const rules: FormRules = {
  contentType: [{required: true, message: '请选择内容类型', trigger: 'change'}],
  name: [{required: true, message: '请输入分类名称', trigger: 'blur'}],
  code: [{required: true, message: '请输入分类编码', trigger: 'blur'}],
  icon: [{required: true, message: '请选择图标', trigger: 'change'}],
  iconColor: [
    {required: true, message: '请输入图标颜色', trigger: 'blur'},
    {pattern: hexColorPattern, message: '请输入合法的 hex 颜色值，例如 #409EFF', trigger: ['blur', 'change']},
  ],
  status: [{required: true, message: '请选择状态', trigger: 'change'}],
}

const typeLabel = (value: string) => ({
  article: '文章',
  agreement: '协议',
  notice: '公告',
  privacy: '隐私政策',
}[value] || value)

const statusLabel = (value: number) => value === 1 ? '启用' : '停用'

function resolveIconComponent(name?: string) {
  return name && iconMap[name] ? iconMap[name] : iconMap[defaultIcon]
}

function normalizeIconColor(value?: string) {
  const color = value?.trim() || defaultIconColor
  return hexColorPattern.test(color) ? color : defaultIconColor
}

async function load() {
  loading.value = true
  try {
    const page = normalizePageResult<ContentCategoryRecord>(await listContentCategories(query))
    rows.value = page.list
    total.value = page.total
  } finally {
    loading.value = false
  }
}

function resetForm() {
  Object.assign(form, emptyForm())
  formRef.value?.clearValidate()
}

function openCreate() {
  mode.value = 'create'
  resetForm()
  dialogVisible.value = true
  void nextTick(() => formRef.value?.clearValidate())
}

async function openEdit(row: ContentCategoryRecord) {
  mode.value = 'edit'
  resetForm()
  const detail = await getContentCategory(row.id)
  Object.assign(form, {
    ...detail,
    subCategoryName: detail.subCategoryName || '',
    icon: detail.icon || defaultIcon,
    iconColor: normalizeIconColor(detail.iconColor),
  })
  dialogVisible.value = true
}

async function submit() {
  await formRef.value?.validate()
  saving.value = true

  try {
    const payload: ContentCategoryForm = {
      ...form,
      name: form.name.trim(),
      subCategoryName: form.subCategoryName.trim(),
      code: form.code.trim(),
      icon: form.icon.trim() || defaultIcon,
      iconColor: normalizeIconColor(form.iconColor),
      description: form.description?.trim(),
      sortOrder: Number(form.sortOrder),
    }

    if (mode.value === 'create') {
      await createContentCategory(payload)
    } else {
      await updateContentCategory(payload)
    }

    ElMessage.success(mode.value === 'create' ? '分类已创建' : '分类已更新')
    dialogVisible.value = false
    await load()
  } finally {
    saving.value = false
  }
}

async function remove(row: ContentCategoryRecord) {
  try {
    await ElMessageBox.confirm(`确认删除分类「${row.name}」吗？`, '删除确认', {type: 'warning'})
    await deleteContentCategory(row.id)

    if (rows.value.length === 1 && query.pageNum > 1) {
      query.pageNum--
    }

    await load()
    ElMessage.success('分类已删除')
  } catch {
    // 用户取消或请求失败时保持当前页面状态。
  }
}

function search() {
  query.pageNum = 1
  void load()
}

function reset() {
  query.pageNum = 1
  query.contentType = undefined
  query.name = ''
  query.status = undefined
  void load()
}

function pageChange(page: number) {
  query.pageNum = page
  void load()
}

function pageSizeChange(size: number) {
  query.pageSize = size
  query.pageNum = 1
  void load()
}

// ========== 新增辅助函数：格式化时间到“分” ==========
function formatDateToMinute(dateStr?: string | number | Date): string {
  if (!dateStr) return '-'
  const date = new Date(dateStr)
  if (isNaN(date.getTime())) return '-'
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  return `${year}-${month}-${day} ${hours}:${minutes}`
}

onMounted(() => void load())
</script>

<template>
  <AdminPageShell>
    <AdminFilterCard>
      <el-form :inline="true" class="content-categories-filter">
        <el-form-item label="内容类型">
          <el-select v-model="query.contentType" clearable placeholder="全部类型" @change="search">
            <el-option label="文章" value="article"/>
            <el-option label="协议" value="agreement"/>
            <el-option label="公告" value="notice"/>
            <el-option label="隐私政策" value="privacy"/>
          </el-select>
        </el-form-item>

        <el-form-item label="名称/编码/子分类">
          <el-input v-model="query.name" clearable placeholder="输入分类名称、编码或子分类" @keyup.enter="search"/>
        </el-form-item>

        <el-form-item label="状态">
          <el-select v-model="query.status" clearable placeholder="全部状态" @change="search">
            <el-option label="启用" :value="1"/>
            <el-option label="停用" :value="0"/>
          </el-select>
        </el-form-item>

        <el-form-item class="content-categories-filter__actions">
          <el-button type="primary" :icon="Search" @click="search">搜索</el-button>
          <el-button :icon="RefreshRight" @click="reset">重置</el-button>
          <el-button type="primary" :icon="Plus" @click="openCreate">新增分类</el-button>
        </el-form-item>
      </el-form>
    </AdminFilterCard>

    <AdminTableCard
        :total="total"
        :current-page="query.pageNum"
        :page-size="query.pageSize"
        @page-change="pageChange"
        @page-size-change="pageSizeChange"
    >
      <el-table v-loading="loading" :data="rows" class="content-categories-table" max-height="520">
        <el-table-column label="内容类型" min-width="100" align="center">
          <template #default="{ row }">
            {{ typeLabel(row.contentType) }}
          </template>
        </el-table-column>
        <el-table-column prop="name" label="分类名称" min-width="150"/>
        <el-table-column prop="subCategoryName" label="子分类名称" min-width="150"/>
        <el-table-column prop="code" label="分类编码" min-width="150" align="center"/>
        <el-table-column label="分类 icon" min-width="120" align="center">
          <template #default="{ row }">
            <div class="content-categories-table__icon-box" :style="{ color: row.iconColor || defaultIconColor }">
              <el-icon class="content-categories-table__icon">
                <component :is="resolveIconComponent(row.icon)"/>
              </el-icon>
            </div>
          </template>
        </el-table-column>
        <el-table-column prop="description" label="说明" min-width="180" show-overflow-tooltip/>
        <el-table-column label="状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="row.status === 1 ? 'success' : 'info'">
              {{ statusLabel(row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="sortOrder" label="排序" width="90" align="center"/>
        <el-table-column label="操作" width="160" align="center" fixed="right">
          <template #default="{ row }">
            <AdminTableActions>
              <AdminActionButton @click="openEdit(row)">编辑</AdminActionButton>
              <AdminActionButton variant="danger" @click="remove(row)">删除</AdminActionButton>
            </AdminTableActions>
          </template>
        </el-table-column>
      </el-table>
    </AdminTableCard>

    <el-dialog
        v-model="dialogVisible"
        :title="mode === 'create' ? '新增内容分类' : '编辑内容分类'"
        width="620px"
        :close-on-click-modal="false"
    >
      <el-form ref="formRef" :model="form" :rules="rules" label-width="90px" class="content-category-form">
        <div class="content-category-form__grid">
          <el-form-item label="内容类型" prop="contentType">
            <el-select v-model="form.contentType" :disabled="mode === 'edit'">
              <el-option label="文章" value="article"/>
              <el-option label="协议" value="agreement"/>
              <el-option label="公告" value="notice"/>
              <el-option label="隐私政策" value="privacy"/>
            </el-select>
          </el-form-item>

          <el-form-item label="分类名称" prop="name">
            <el-input v-model="form.name" placeholder="请输入分类名称"/>
          </el-form-item>

          <el-form-item label="子分类名称" prop="subCategoryName">
            <el-input v-model="form.subCategoryName" placeholder="请输入子分类名称"/>
          </el-form-item>

          <el-form-item label="分类编码" prop="code">
            <el-input v-model="form.code" :disabled="mode === 'edit'" placeholder="请输入分类编码"/>
          </el-form-item>

          <el-form-item label="图标" prop="icon">
            <div class="content-category-form__icon-row">
              <el-select
                  v-model="form.icon"
                  filterable
                  clearable
                  placeholder="搜索并选择图标"
                  class="content-category-form__icon-select"
              >
                <el-option v-for="option in iconOptions" :key="option.value" :label="option.label"
                           :value="option.value">
                  <div class="content-category-form__icon-option">
                    <el-icon>
                      <component :is="resolveIconComponent(option.value)"/>
                    </el-icon>
                    <span>{{ option.label }}</span>
                  </div>
                </el-option>
              </el-select>

              <div class="content-category-form__icon-preview" :style="{ color: normalizeIconColor(form.iconColor) }">
                <el-icon :size="20">
                  <component :is="resolveIconComponent(form.icon) || MoreFilled"/>
                </el-icon>
              </div>
            </div>
          </el-form-item>

          <el-form-item label="图标颜色" prop="iconColor">
            <div class="content-category-form__color-row">
              <el-input v-model="form.iconColor" placeholder="#409EFF"/>
              <div class="content-category-form__color-preview"
                   :style="{ background: normalizeIconColor(form.iconColor) }"/>
            </div>
          </el-form-item>

          <el-form-item label="状态" prop="status">
            <el-select v-model="form.status">
              <el-option label="启用" :value="1"/>
              <el-option label="停用" :value="0"/>
            </el-select>
          </el-form-item>

          <el-form-item label="排序" class="content-category-form__sort">
            <el-input-number v-model="form.sortOrder" :min="0" controls-position="right"/>
          </el-form-item>

          <el-form-item label="说明" class="content-category-form__description">
            <el-input v-model="form.description" type="textarea" :rows="3" placeholder="请输入分类说明"/>
          </el-form-item>
        </div>
      </el-form>

      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="submit">保存</el-button>
      </template>
    </el-dialog>
  </AdminPageShell>
</template>

<style scoped lang="scss">
.content-categories-filter {
  display: flex;
  flex-wrap: wrap;
  gap: 12px 16px;

  :deep(.el-form-item) {
    margin-bottom: 0;
  }

  :deep(.el-select) {
    width: 160px;
  }

  :deep(.el-input) {
    width: 240px;
  }
}

.content-categories-filter__actions {
  display: flex;
  align-items: center;
}

.content-categories-table {
  :deep(.el-table__cell) {
    vertical-align: middle;
  }
}

.content-categories-table__icon-box {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  margin: 0 auto;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  background: linear-gradient(180deg, #fff, #f8fafc);
  box-shadow: 0 2px 8px rgba(15, 23, 42, 0.06);
}

.content-categories-table__icon {
  font-size: 16px;
}

.content-category-form__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px 16px;
}

.content-category-form__grid :deep(.el-select),
.content-category-form__grid :deep(.el-input),
.content-category-form__grid :deep(.el-input-number) {
  width: 100%;
}

.content-category-form__icon-row,
.content-category-form__color-row {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
}

.content-category-form__icon-select {
  flex: 1 1 auto;
  min-width: 0;
}

.content-category-form__icon-preview,
.content-category-form__color-preview {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 36px;
  width: 36px;
  height: 36px;
  min-width: 36px;
  border-radius: 10px;
  border: 1px solid #dbeafe;
  background: linear-gradient(180deg, #fff, #f8fafc);
  box-shadow: 0 2px 8px rgba(15, 23, 42, 0.06);
}

.content-category-form__color-preview {
  border-color: rgba(255, 255, 255, 0.35);
}

.content-category-form__icon-option {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.content-category-form__description {
  grid-column: 1 / -1;
}

@media (max-width: 768px) {
  .content-categories-filter {
    display: grid;
    grid-template-columns: 1fr;
    gap: 0;

    :deep(.el-form-item) {
      margin-bottom: 12px;
    }

    :deep(.el-select),
    :deep(.el-input) {
      width: 100%;
    }
  }

  .content-categories-filter__actions {
    display: flex;
    flex-wrap: wrap;
  }

  .content-category-form__grid {
    grid-template-columns: 1fr;
  }

  .content-category-form__description {
    grid-column: auto;
  }
}
</style>
