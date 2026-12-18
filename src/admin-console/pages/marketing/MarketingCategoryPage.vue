<script setup lang="ts">
import type {Component} from 'vue'
import {computed, nextTick, onMounted, reactive, ref} from 'vue'
import {ElMessage, ElMessageBox, type FormInstance, type FormRules, type UploadRawFile} from 'element-plus'
import * as ElIcons from '@element-plus/icons-vue'
import {Delete, MoreFilled, Plus, RefreshRight, Search} from '@element-plus/icons-vue'
import AdminPageShell from '@/admin-console/components/AdminPageShell.vue'
import AdminFilterCard from '@/admin-console/components/AdminFilterCard.vue'
import AdminActionButton from '@/admin-console/components/AdminActionButton.vue'
import AdminTableActions from '@/admin-console/components/AdminTableActions.vue'
import AdminTableCard from '@/admin-console/components/AdminTableCard.vue'
import AdminStatusTag from '@/admin-console/components/AdminStatusTag.vue'
import {
  type AdminMarketingCategoryForm,
  type AdminMarketingCategoryQuery,
  type AdminMarketingCategoryRecord,
  createMarketingCategory,
  deleteMarketingCategory,
  getMarketingCategory,
  listMarketingCategories,
  updateMarketingCategory,
} from '@/admin-console/api/marketingCategory'
import {ADMIN_DEFAULT_PAGE_SIZE} from '@/admin-console/composables/useAdminPagination'
import type {MarketingBadgeType} from '@/types/catalog'
import {isApiSuccess} from '@/utils/apiResult'
import {normalizePageResult} from '@/utils/page'
import {getDictOptions, type DictItemOption} from "@/admin-console/utils/dict.ts";

const ICON_UPLOAD_ACTION = '/ds/mallapi/common/uploadFile/upload'
const ICON_MAX_SIZE_MB = 10
const ICON_RATIO_SIZE = 1000

const loading = ref(false)
const saving = ref(false)
const dialogVisible = ref(false)
const dialogMode = ref<'add' | 'edit'>('add')
const formRef = ref<FormInstance>()
const rows = ref<AdminMarketingCategoryRecord[]>([])
const total = ref(0)

const query = reactive<AdminMarketingCategoryQuery>({
  pageNum: 1,
  pageSize: ADMIN_DEFAULT_PAGE_SIZE,
  cateName: '',
  cateCode: '',
  locationType: null,
  enableFlag: null,
})

// const locationTypeOptions = [
//   { label: '顶部菜单', value: 1 },
//   { label: '游客页', value: 2 },
// ]

const dictTypeCode = "MARKETING_CATEGORY_CONFIGURATION_DISPLAY_LOCATIONS";

// 字典选项异步加载：不能在 setup 顶层 await（会使组件变成异步组件，无 Suspense 时整页不渲染）
const locationTypeOptions = ref<DictItemOption[]>([])


function locationTypeLabel(value?: number | null) {
  return locationTypeOptions.value.find((item) => item.key === String(value))?.value || '-'
}

const iconMap = ElIcons as Record<string, Component>
const iconNames = Object.keys(ElIcons)
    .filter((name) => /^[A-Z][A-Za-z0-9]+$/.test(name))
    .sort((a, b) => a.localeCompare(b))
const iconOptions = computed(() => iconNames.map((name) => ({label: name, value: name})))

const badgeTypeOptions: Array<{ label: string; value: MarketingBadgeType }> = [
  {label: 'default', value: 'default'},
  {label: 'primary', value: 'primary'},
  {label: 'success', value: 'success'},
  {label: 'warning', value: 'warning'},
  {label: 'danger', value: 'danger'},
  {label: 'info', value: 'info'},
]

const emptyForm = (): AdminMarketingCategoryForm => ({
  id: undefined,
  cateName: '',
  cateCode: '',
  sortIndex: 0,
  icon: '',
  badge: '',
  badgeType: 'default',
  locationType: 1,
  enableFlag: 1,
  translations: {
    'zh-CN': '',
    'en-US': '',
  },
})

const form = reactive<AdminMarketingCategoryForm>(emptyForm())

const formRules: FormRules = {
  cateName: [{required: true, message: '请输入分类名称', trigger: 'blur'}],
  cateCode: [{required: true, message: '请输入分类编码', trigger: 'blur'}],
  sortIndex: [{required: true, message: '请输入排序', trigger: 'change'}],
  locationType: [{required: true, message: '请选择展示位置', trigger: 'change'}],
}

function resolveIconComponent(name?: string) {
  return name ? iconMap[name] : undefined
}

function resolveIconColor(type?: string) {
  switch (type as MarketingBadgeType | undefined) {
    case 'primary':
      return 'var(--el-color-primary)'
    case 'success':
      return 'var(--el-color-success)'
    case 'warning':
      return 'var(--el-color-warning)'
    case 'danger':
      return 'var(--el-color-danger)'
    case 'info':
      return 'var(--el-color-info)'
    case 'default':
    default:
      return 'var(--el-text-color-regular)'
  }
}

function normalizeBadgeType(value?: string): MarketingBadgeType {
  const allowed: MarketingBadgeType[] = ['default', 'primary', 'success', 'warning', 'danger', 'info']
  return (value && allowed.includes(value as MarketingBadgeType)) ? (value as MarketingBadgeType) : 'default'
}

function extractUploadUrl(response: unknown): string {
  if (!response || typeof response !== 'object') return ''
  const body = response as { data?: unknown; url?: unknown }
  if (typeof body.data === 'string' && body.data) return body.data
  if (body.data && typeof body.data === 'object') {
    const nestedUrl = (body.data as { url?: unknown }).url
    if (typeof nestedUrl === 'string' && nestedUrl) return nestedUrl
  }
  if (typeof body.url === 'string' && body.url) return body.url
  return ''
}

function loadIconImageSize(file: File): Promise<{width: number; height: number}> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file)
    const image = new Image()
    image.onload = () => {
      const width = image.naturalWidth || image.width
      const height = image.naturalHeight || image.height
      URL.revokeObjectURL(objectUrl)
      resolve({width, height})
    }
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error('图片读取失败'))
    }
    image.src = objectUrl
  })
}

async function beforeIconUpload(file: UploadRawFile) {
  const name = file.name.toLowerCase()
  const isImage = file.type.startsWith('image/') || /\.(jpe?g|png|webp|gif)$/i.test(name)
  if (!isImage) {
    ElMessage.error('只能上传图片文件')
    return false
  }
  if (file.size / 1024 / 1024 > ICON_MAX_SIZE_MB) {
    ElMessage.error(`图片大小不能超过 ${ICON_MAX_SIZE_MB}MB`)
    return false
  }
  // try {
  //   const {width, height} = await loadIconImageSize(file)
  //   if (!width || !height || width !== height) {
  //     ElMessage.error(`图片比例须为 1:1（建议 ${ICON_RATIO_SIZE}×${ICON_RATIO_SIZE}）`)
  //     return false
  //   }
  // } catch {
  //   ElMessage.error('图片读取失败')
  //   return false
  // }
  return true
}

function handleIconUploadSuccess(response: { code?: number; data?: unknown; message?: string }) {
  if (response?.code != null && !isApiSuccess(response.code)) {
    ElMessage.error(response.message || '图标上传失败')
    return
  }
  const url = extractUploadUrl(response)
  if (!url) {
    ElMessage.error('上传成功但未获取到文件地址')
    return
  }
  form.icon = url
  ElMessage.success('图标上传成功')
}

function handleIconUploadError() {
  ElMessage.error('图标上传失败，请重试')
}

function clearIcon() {
  form.icon = ''
}

function resetForm() {
  Object.assign(form, emptyForm())
  formRef.value?.clearValidate()
}

async function loadCategories() {
  loading.value = true
  try {
    const result = await listMarketingCategories(query)
    const page = normalizePageResult<AdminMarketingCategoryRecord>(result)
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
  void loadCategories()
}

function onReset() {
  query.pageNum = 1
  query.cateName = ''
  query.cateCode = ''
  query.locationType = null
  query.enableFlag = null
  void loadCategories()
}

function openAddDialog() {
  dialogMode.value = 'add'
  resetForm()
  dialogVisible.value = true
  void nextTick(() => {
    formRef.value?.clearValidate()
  })
}

async function openEditDialog(row: AdminMarketingCategoryRecord) {
  if (!row.id) return
  dialogMode.value = 'edit'
  resetForm()
  const detail = await getMarketingCategory(row.id)
  Object.assign(form, {
    id: detail.id,
    cateName: detail.translations?.['zh-CN'] || detail.cateName || '',
    cateCode: detail.cateCode || '',
    sortIndex: Number(detail.sortIndex ?? 0),
    icon: detail.icon || '',
    badge: detail.badge || '',
    badgeType: normalizeBadgeType(detail.badgeType),
    locationType: detail.locationType ? detail.locationType : 1,
    enableFlag: detail.enableFlag === 0 ? 0 : 1,
    translations: {
      ...(detail.translations || {}),
      'zh-CN': detail.translations?.['zh-CN'] || detail.cateName || '',
      'en-US': detail.translations?.['en-US'] || '',
    },
  })
  dialogVisible.value = true
  void nextTick(() => {
    formRef.value?.clearValidate()
  })
}

async function submitForm() {
  await formRef.value?.validate()
  saving.value = true
  try {
    const translations = Object.fromEntries(
        Object.entries(form.translations || {}).map(([localeCode, value]) => [localeCode, value?.trim() || '']),
    )
    translations['zh-CN'] = form.cateName?.trim() || ''

    const payload: AdminMarketingCategoryForm = {
      ...form,
      cateName: translations['zh-CN'],
      cateCode: form.cateCode?.trim(),
      icon: form.icon?.trim(),
      badge: form.badge?.trim(),
      sortIndex: Number(form.sortIndex ?? 0),
      badgeType: normalizeBadgeType(form.badgeType),
      locationType: form.locationType ? form.locationType : 1,
      enableFlag: form.enableFlag === 0 ? 0 : 1,
      translations,
    }

    if (dialogMode.value === 'add') {
      await createMarketingCategory(payload)
      ElMessage.success('新增成功')
    } else {
      await updateMarketingCategory(payload)
      ElMessage.success('更新成功')
    }

    dialogVisible.value = false
    await loadCategories()
  } finally {
    saving.value = false
  }
}

async function handleDelete(row: AdminMarketingCategoryRecord) {
  if (!row.id) return
  try {
    await ElMessageBox.confirm(`确认删除分类「${row.cateName || row.cateCode || row.id}」吗？`, '删除确认', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning',
    })

    const shouldFallback = rows.value.length === 1 && (query.pageNum || 1) > 1
    await deleteMarketingCategory(row.id)
    ElMessage.success('删除成功')

    if (shouldFallback) {
      query.pageNum = (query.pageNum || 1) - 1
    }
    await loadCategories()
  } catch {
    // 用户取消
  }
}

function onPageChange(page: number) {
  query.pageNum = page
  void loadCategories()
}

function onPageSizeChange(size: number) {
  query.pageSize = size
  query.pageNum = 1
  void loadCategories()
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

onMounted(async () => {
  void loadCategories()
  try {
    locationTypeOptions.value = await getDictOptions(dictTypeCode)
  } catch {
    ElMessage.error('展示位置字典加载失败')
  }
})
</script>

<template>
  <AdminPageShell>
    <AdminFilterCard>
      <el-form :inline="true" class="marketing-category-filter">
        <el-form-item label="分类名称">
          <el-input v-model="query.cateName" placeholder="输入分类名称" clearable style="width: 220px" @keyup.enter="onSearch"/>
        </el-form-item>
        <el-form-item label="分类编码">
          <el-input v-model="query.cateCode" placeholder="输入分类编码" clearable style="width: 220px" @keyup.enter="onSearch"/>
        </el-form-item>
        <el-form-item label="展示位置">
          <el-select v-model="query.locationType" clearable placeholder="全部" style="width: 180px" @change="onSearch">
            <el-option v-for="item in locationTypeOptions" :key="item.key" :label="item.value" :value="Number(item.key)"/>
          </el-select>
        </el-form-item>
        <el-form-item label="启用状态">
          <el-select v-model="query.enableFlag" clearable placeholder="全部" style="width: 160px" @change="onSearch">
            <el-option label="启用" :value="1"/>
            <el-option label="停用" :value="0"/>
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :icon="Search" @click="onSearch">搜索</el-button>
          <el-button :icon="RefreshRight" @click="onReset">重置</el-button>
          <el-button type="primary" :icon="Plus" @click="openAddDialog">新增分类</el-button>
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
      <el-table v-loading="loading" :data="rows" stripe border class="marketing-category-table" max-height="520">
        <el-table-column prop="cateName" label="分类名称" min-width="160"/>
        <el-table-column prop="enName" label="English Name" min-width="160">
          <template #default="{ row }">
            <span>
              {{ row.translations['en-US'] }}
            </span>
          </template>
        </el-table-column>
        <el-table-column prop="cateCode" label="分类编码" min-width="140" align="center"/>
        <el-table-column label="展示位置" min-width="140" align="center">
          <template #default="{ row }">
            {{ locationTypeLabel(row.locationType) }}
          </template>
        </el-table-column>
        <el-table-column label="启用状态" min-width="110" align="center">
          <template #default="{ row }">
            <AdminStatusTag :text="row.enableFlag ? '启用' : '停用'" />
          </template>
        </el-table-column>
        <el-table-column prop="sortIndex" label="排序" min-width="90" align="center"/>
        <el-table-column label="图标" min-width="120" align="center">
          <template #default="{ row }">
            <div class="marketing-category-table__image-wrap">
              <el-image
                  v-if="row.icon"
                  :src="row.icon"
                  fit="cover"
                  class="marketing-category-table__icon-image"
              >
                <template #error>
                  <div class="marketing-category-table__icon-fallback">无图</div>
                </template>
              </el-image>
              <span v-else class="marketing-category-table__icon-empty">-</span>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="分类 icon" min-width="160" align="center">
          <template #default="{ row }">
            <div class="marketing-category-table__badge" :title="row.badge || ''">
              <el-tooltip v-if="resolveIconComponent(row.badge)" :content="row.badge" placement="top">
                <el-icon
                    class="marketing-category-table__badge-icon"
                    :style="{ color: resolveIconColor(row.badgeType) }"
                >
                  <component :is="resolveIconComponent(row.badge)"/>
                </el-icon>
              </el-tooltip>
              <span v-else class="marketing-category-table__icon-empty">-</span>
            </div>
          </template>
        </el-table-column>

        <!-- 更新时间：格式化到分 -->
        <el-table-column label="更新时间" min-width="170" align="center">
          <template #default="{ row }">
            {{ formatDateToMinute(row.updateTime) }}
          </template>
        </el-table-column>

        <!-- 新增操作人列，使用后端返回的 updateBy 字段 -->
        <el-table-column label="操作人" min-width="120" align="center">
          <template #default="{ row }">
            {{ row.updateBy || '-' }}
          </template>
        </el-table-column>

        <el-table-column label="操作" min-width="190" align="center" fixed="right">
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
        :title="dialogMode === 'add' ? '新增营销分类' : '编辑营销分类'"
        width="750px"
        class="marketing-category-dialog"
        destroy-on-close
        align-center
        :close-on-click-modal="false"
    >
      <el-form
          ref="formRef"
          :model="form"
          :rules="formRules"
          label-width="100px"
          class="marketing-category-form"
      >
        <div class="marketing-category-form__grid">
          <el-form-item label="分类名称" prop="cateName">
            <el-input v-model="form.cateName" placeholder="请输入中文分类名称" maxlength="64" show-word-limit/>
          </el-form-item>
          <el-form-item label="英文名称">
            <el-input v-model="form.translations['en-US']" placeholder="请输入英文分类名称" maxlength="64" show-word-limit/>
          </el-form-item>
          <el-form-item label="分类编码" prop="cateCode">
            <el-input v-model="form.cateCode" placeholder="请输入分类编码" :disabled="dialogMode === 'edit'"/>
          </el-form-item>
          <el-form-item label="展示位置" prop="locationType">
            <el-select v-model="form.locationType" placeholder="请选择展示位置">
              <el-option v-for="item in locationTypeOptions" :key="item.key" :label="item.value" :value="Number(item.key)"/>
            </el-select>
          </el-form-item>
          <el-form-item label="分类 icon" prop="badge">
            <div class="marketing-category-form__icon-row">
              <el-select
                  v-model="form.badge"
                  filterable
                  clearable
                  placeholder="搜索并选择图标"
                  class="marketing-category-form__icon-select"
              >
                <el-option v-for="option in iconOptions" :key="option.value" :label="option.label" :value="option.value">
                  <div class="marketing-category-form__icon-option">
                    <el-icon :style="{ color: resolveIconColor(form.badgeType) }">
                      <component :is="resolveIconComponent(option.value)"/>
                    </el-icon>
                    <span>{{ option.label }}</span>
                  </div>
                </el-option>
              </el-select>
              <div
                  class="marketing-category-form__icon-preview"
                  :style="{ color: form.badge ? resolveIconColor(form.badgeType) : '#c0c4cc' }"
              >
                <el-icon :size="20">
                  <component :is="resolveIconComponent(form.badge) || MoreFilled"/>
                </el-icon>
              </div>
            </div>
          </el-form-item>
          <el-form-item label="颜色" prop="badgeType">
            <div class="marketing-category-form__color-row">
              <el-select v-model="form.badgeType" clearable placeholder="请选择颜色">
                <el-option v-for="option in badgeTypeOptions" :key="option.value" :label="option.label" :value="option.value"/>
              </el-select>
              <div
                  class="marketing-category-form__color-preview"
                  :style="{ background: resolveIconColor(form.badgeType) }"
              />
            </div>
          </el-form-item>
          <el-form-item label="是否启用" prop="enableFlag">
            <el-switch
                v-model="form.enableFlag"
                :active-value="1"
                :inactive-value="0"
                active-text="启用"
                inactive-text="停用"
            />
          </el-form-item>
          <el-form-item label="排序" prop="sortIndex">
            <el-input-number v-model="form.sortIndex" :min="0" :max="255" controls-position="right"/>
          </el-form-item>
          <el-form-item label="图标" prop="icon" class="marketing-category-form__full">
            <div class="marketing-category-form__icon-upload">
              <el-upload
                  class="marketing-category-form__icon-uploader"
                  :action="ICON_UPLOAD_ACTION"
                  :auto-upload="true"
                  :show-file-list="false"
                  accept="image/jpeg,image/png,image/webp,image/gif,.jpg,.jpeg,.png,.webp,.gif"
                  list-type="picture-card"
                  :before-upload="beforeIconUpload"
                  :on-success="handleIconUploadSuccess"
                  :on-error="handleIconUploadError"
              >
                <div v-if="form.icon" class="marketing-category-form__icon-preview-card">
                  <img :src="form.icon" alt="图标预览"/>
                  <div class="marketing-category-form__icon-preview-mask">
                    <button
                        type="button"
                        class="marketing-category-form__icon-remove"
                        aria-label="移除图标"
                        @click.stop.prevent="clearIcon"
                        @mousedown.stop
                    >
                      <el-icon :size="18"><Delete/></el-icon>
                    </button>
                  </div>
                </div>
                <div v-else class="marketing-category-form__icon-placeholder">
                  <el-icon :size="20"><Plus/></el-icon>
                  <span>本地上传</span>
                </div>
              </el-upload>
              <div class="marketing-category-form__icon-url-col">
                <el-input v-model="form.icon" clearable placeholder="也可直接填写图标 URL"/>
                <p class="marketing-category-form__icon-hint">支持 JPG / PNG / WebP / GIF，
<!--                  比例 1:1（建议 {{ ICON_RATIO_SIZE }}×{{ ICON_RATIO_SIZE }}），-->
                  不超过 {{ ICON_MAX_SIZE_MB }}MB；上传后自动填入地址</p>
              </div>
            </div>
          </el-form-item>
        </div>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="submitForm">确定</el-button>
      </template>
    </el-dialog>
  </AdminPageShell>
</template>

<style scoped lang="scss">
.marketing-category-filter {
  display: flex;
  flex-wrap: wrap;
  gap: 12px 16px;

  :deep(.el-form-item) {
    margin-bottom: 0;
  }
}

.marketing-category-table {
  :deep(.el-table__cell) {
    vertical-align: middle;
  }
}

.marketing-category-table__image-wrap,
.marketing-category-table__badge {
  display: flex;
  align-items: center;
  justify-content: center;
}

.marketing-category-table__icon-image {
  width: 44px;
  height: 44px;
  border-radius: 12px;
  border: 1px solid #ebeef5;
  background: #f8fafc;
  box-shadow: 0 2px 8px rgba(15, 23, 42, 0.06);
}

.marketing-category-table__badge-icon {
  width: 32px;
  height: 32px;
  border-radius: 10px;
  background: rgba(148, 163, 184, 0.12);
}

.marketing-category-table__icon-fallback,
.marketing-category-table__icon-empty {
  color: #909399;
  font-size: 13px;
}

:deep(.marketing-category-dialog) {
  border-radius: 12px;
}

.marketing-category-dialog :deep(.el-dialog__header) {
  margin-right: 0;
  padding: 16px 20px 12px;
}

.marketing-category-dialog :deep(.el-dialog__body) {
  padding: 8px 20px 4px;
}

.marketing-category-dialog :deep(.el-dialog__footer) {
  padding: 12px 20px 16px;
}

.marketing-category-form__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 4px 12px;
}

.marketing-category-form__grid :deep(.el-form-item) {
  margin-bottom: 14px;
  align-items: center;
}

.marketing-category-form__grid :deep(.el-select),
.marketing-category-form__grid :deep(.el-input),
.marketing-category-form__grid :deep(.el-input-number) {
  width: 100%;
}

.marketing-category-form__full {
  grid-column: 1 / -1;
}

.marketing-category-form__icon-row,
.marketing-category-form__color-row {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
}

.marketing-category-form__icon-upload {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  width: 100%;
}

.marketing-category-form__icon-uploader {
  flex: 0 0 auto;

  :deep(.el-upload--picture-card) {
    width: 72px;
    height: 72px;
    overflow: hidden;
    border: 1px dashed #d1d5db;
    border-radius: 12px;
    background: #f8fafc;
    transition: border-color 0.2s, background 0.2s;
  }

  :deep(.el-upload--picture-card:hover) {
    border-color: #3b82f6;
    background: #eff6ff;
  }
}

.marketing-category-form__icon-placeholder {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  color: #909399;
  font-size: 12px;
  line-height: 1;
}

.marketing-category-form__icon-preview-card {
  position: relative;
  width: 100%;
  height: 100%;

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    border-radius: 8px;
  }
}

.marketing-category-form__icon-preview-mask {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 8px;
  background: rgba(15, 23, 42, 0.45);
  color: #fff;
  opacity: 0;
  transition: opacity 0.2s;
}

.marketing-category-form__icon-remove {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: none;
  background: transparent;
  color: inherit;
  cursor: pointer;
}

.marketing-category-form__icon-preview-card:hover .marketing-category-form__icon-preview-mask {
  opacity: 1;
}

.marketing-category-form__icon-url-col {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.marketing-category-form__icon-hint {
  margin: 0;
  color: #909399;
  font-size: 12px;
  line-height: 1.4;
}

.marketing-category-form__icon-select {
  flex: 1 1 auto;
  min-width: 0;
}

.marketing-category-form__color-row :deep(.el-select) {
  flex: 1 1 auto;
  min-width: 0;
}

.marketing-category-form__icon-option {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.marketing-category-form__icon-preview,
.marketing-category-form__color-preview {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 36px;
  width: 36px;
  height: 36px;
  min-width: 36px;
  overflow: hidden;
  border-radius: 10px;
  border: 1px solid #dbeafe;
  background: linear-gradient(180deg, #fff, #f8fafc);
  box-shadow: 0 2px 8px rgba(15, 23, 42, 0.06);
}

.marketing-category-form__color-preview {
  border-color: rgba(255, 255, 255, 0.35);
}

@media (max-width: 768px) {
  .marketing-category-form__grid {
    grid-template-columns: 1fr;
  }

  .marketing-category-form__full {
    grid-column: auto;
  }
}
</style>