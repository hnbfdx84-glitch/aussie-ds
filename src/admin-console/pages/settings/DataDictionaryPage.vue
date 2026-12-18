<script setup lang="ts">
import {computed, nextTick, onMounted, reactive, ref} from 'vue'
import {ElMessage, ElMessageBox, type FormInstance, type FormRules} from 'element-plus'
import {RefreshRight, Search} from '@element-plus/icons-vue'
import AdminActionButton from '@/admin-console/components/AdminActionButton.vue'
import AdminPageShell from '@/admin-console/components/AdminPageShell.vue'
import AdminStatusTag from '@/admin-console/components/AdminStatusTag.vue'
import AdminTableActions from '@/admin-console/components/AdminTableActions.vue'
import AdminTableCard from '@/admin-console/components/AdminTableCard.vue'
import {
  createDictItem,
  createDictType,
  deleteDictItem,
  deleteDictItems,
  deleteDictType,
  deleteDictTypes,
  type DictItemForm,
  type DictItemRecord,
  type DictTypeForm,
  type DictTypeRecord,
  getDictItem,
  getDictType,
  listDictItems,
  listDictTypes,
  updateDictItem,
  updateDictType,
} from '@/admin-console/api/dict'
import {ADMIN_DEFAULT_PAGE_SIZE} from '@/admin-console/composables/useAdminPagination'
import {clearDictCache} from '@/admin-console/utils/dict'
import {normalizePageResult} from '@/utils/page'

/**
 * 字典在管理后台发生变更后清掉对应的选项缓存，避免其他页面继续读到旧选项。
 */
function invalidateDictCache(codes: (string | null | undefined)[]) {
  codes.forEach((code) => {
    if (code) clearDictCache(code)
  })
}

/* ------------------------------ 字典类型（左侧） ------------------------------ */

const typeLoading = ref(false)
const typeRows = ref<DictTypeRecord[]>([])
const typeTotal = ref(0)
const typeSelection = ref<DictTypeRecord[]>([])
const typeTableRef = ref<{ setCurrentRow: (row: DictTypeRecord | null) => void }>()

const typeQuery = reactive({
  pageNum: 1,
  pageSize: ADMIN_DEFAULT_PAGE_SIZE,
  keyword: '',
})

const selectedType = ref<DictTypeRecord | null>(null)
const selectedTypeCode = computed(() => selectedType.value?.dictCode ?? '')

const typeDialogVisible = ref(false)
const typeDialogMode = ref<'add' | 'edit'>('add')
const typeSaving = ref(false)
const typeFormRef = ref<FormInstance>()

const emptyTypeForm = (): DictTypeForm => ({
  id: undefined,
  dictName: '',
  dictCode: '',
  remark: '',
  status: 1,
})

const typeForm = reactive<DictTypeForm>(emptyTypeForm())

const typeRules: FormRules = {
  dictName: [
    {required: true, message: '请输入字典名称', trigger: 'blur'},
    {max: 128, message: '字典名称不能超过 128 个字符', trigger: 'blur'},
  ],
  dictCode: [
    {required: true, message: '请输入字典编码', trigger: 'blur'},
    {max: 128, message: '字典编码不能超过 128 个字符', trigger: 'blur'},
  ],
  remark: [{max: 500, message: '备注不能超过 500 个字符', trigger: 'blur'}],
}

async function loadTypes() {
  typeLoading.value = true
  try {
    const result = await listDictTypes({
      pageNum: typeQuery.pageNum,
      pageSize: typeQuery.pageSize,
      keyword: typeQuery.keyword.trim() || undefined,
    })
    const page = normalizePageResult<DictTypeRecord>(result)
    typeRows.value = page.list
    typeTotal.value = page.total
    typeQuery.pageNum = page.pageNum || typeQuery.pageNum || 1
    typeQuery.pageSize = page.pageSize || typeQuery.pageSize || ADMIN_DEFAULT_PAGE_SIZE
    await applyDefaultTypeSelection()
  } catch {
    typeRows.value = []
    typeTotal.value = 0
    await applyDefaultTypeSelection()
  } finally {
    typeLoading.value = false
  }
}

/**
 * 左侧列表有数据时默认选中第一行；原选中项仍在当前页时保持选中，避免切换字典。
 */
async function applyDefaultTypeSelection() {
  if (!typeRows.value.length) {
    selectedType.value = null
    typeTableRef.value?.setCurrentRow(null)
    resetItemQuery()
    itemRows.value = []
    itemTotal.value = 0
    return
  }

  const preserved = typeRows.value.find((row) => row.id === selectedType.value?.id)
  selectedType.value = preserved ?? typeRows.value[0]
  await nextTick()
  typeTableRef.value?.setCurrentRow(selectedType.value)

  if (preserved) {
    return
  }
  resetItemQuery()
  await loadItems()
}

function onTypeCurrentChange(row: DictTypeRecord | null) {
  // setCurrentRow 触发的回调命中当前选中项时直接跳过，避免重复请求数据项
  if (!row || row.id === selectedType.value?.id) return
  selectedType.value = row
  resetItemQuery()
  void loadItems()
}

function onTypeSelectionChange(rows: DictTypeRecord[]) {
  typeSelection.value = rows
}

function onTypeSearch() {
  typeQuery.pageNum = 1
  void loadTypes()
}

function onTypeReset() {
  typeQuery.pageNum = 1
  typeQuery.keyword = ''
  void loadTypes()
}

function onTypePageChange(page: number) {
  typeQuery.pageNum = page
  void loadTypes()
}

function onTypePageSizeChange(size: number) {
  typeQuery.pageSize = size
  typeQuery.pageNum = 1
  void loadTypes()
}

async function openTypeDialog(row?: DictTypeRecord) {
  typeDialogMode.value = row ? 'edit' : 'add'
  Object.assign(typeForm, emptyTypeForm())
  typeDialogVisible.value = true
  void nextTick(() => typeFormRef.value?.clearValidate())

  if (!row) return

  const detail = await getDictType(row.id)
  Object.assign(typeForm, {
    id: detail.id,
    dictName: detail.dictName || '',
    dictCode: detail.dictCode || '',
    remark: detail.remark || '',
    status: detail.status === 0 ? 0 : 1,
  })
}

async function submitTypeForm() {
  await typeFormRef.value?.validate()
  typeSaving.value = true
  try {
    const payload: DictTypeForm = {
      id: typeForm.id,
      dictName: typeForm.dictName.trim(),
      dictCode: typeForm.dictCode.trim(),
      remark: typeForm.remark?.trim() || undefined,
      status: typeForm.status === 0 ? 0 : 1,
    }

    if (typeDialogMode.value === 'add') {
      await createDictType(payload)
      ElMessage.success('新增字典成功')
      typeQuery.pageNum = 1
      typeQuery.keyword = ''
    } else {
      const current = selectedType.value
      await updateDictType(payload)
      ElMessage.success('更新字典成功')
      // 字典编码是选项缓存的 key，改编码后旧 key 需要失效
      invalidateDictCache([current && current.id === payload.id ? current.dictCode : undefined])
      if (current && current.id === payload.id) {
        // 同步左侧当前选中行，避免列表刷新前页面仍显示旧值
        selectedType.value = {
          id: current.id,
          dictName: payload.dictName,
          dictCode: payload.dictCode,
          remark: payload.remark,
          status: payload.status,
        }
      }
    }

    typeDialogVisible.value = false
    await loadTypes()
  } finally {
    typeSaving.value = false
  }
}

async function handleDeleteType(row: DictTypeRecord) {
  if (!(await confirmTypeDelete([row]))) return
  await deleteDictType(row.id)
  ElMessage.success('删除字典成功')
  invalidateDictCache([row.dictCode])
  await reloadAfterTypeRemoval([row.id])
}

async function handleBatchDeleteTypes() {
  const targets = typeSelection.value
  if (!targets.length) {
    ElMessage.warning('请先勾选要删除的字典')
    return
  }
  if (!(await confirmTypeDelete(targets))) return
  await deleteDictTypes(targets.map((item) => item.id))
  ElMessage.success('删除字典成功')
  invalidateDictCache(targets.map((item) => item.dictCode))
  await reloadAfterTypeRemoval(targets.map((item) => item.id))
}

async function confirmTypeDelete(targets: DictTypeRecord[]) {
  const label = targets.length === 1
      ? `字典「${targets[0].dictName}」`
      : `选中的 ${targets.length} 个字典`
  try {
    await ElMessageBox.confirm(
        `确认删除${label}吗？该字典类型下的数据项将一并删除，此操作不可撤销。`,
        '删除确认',
        {type: 'warning', confirmButtonText: '确定', cancelButtonText: '取消'},
    )
    return true
  } catch {
    return false
  }
}

/** 删除字典类型后：选中项被删除则回到列表首行，并修正可能越界的页码。 */
async function reloadAfterTypeRemoval(removedIds: number[]) {
  if (selectedType.value && removedIds.includes(selectedType.value.id)) {
    selectedType.value = null
  }
  const shouldFallback = typeRows.value.length === removedIds.length && typeQuery.pageNum > 1
  if (shouldFallback) {
    typeQuery.pageNum -= 1
  }
  typeSelection.value = []
  await loadTypes()
}

/* ------------------------------ 字典数据项（右侧） ------------------------------ */

const itemLoading = ref(false)
const itemRows = ref<DictItemRecord[]>([])
const itemTotal = ref(0)
const itemSelection = ref<DictItemRecord[]>([])

const itemQuery = reactive({
  pageNum: 1,
  pageSize: ADMIN_DEFAULT_PAGE_SIZE,
  keyword: '',
})

const itemDialogVisible = ref(false)
const itemDialogMode = ref<'add' | 'edit'>('add')
const itemSaving = ref(false)
const itemFormRef = ref<FormInstance>()

const emptyItemForm = (): DictItemForm => ({
  id: undefined,
  dictTypeId: 0,
  itemName: '',
  itemValue: '',
  sortOrder: 1,
  remark: '',
  status: 1,
})

const itemForm = reactive<DictItemForm>(emptyItemForm())

const itemRules: FormRules = {
  itemName: [
    {required: true, message: '请输入数据项名称', trigger: 'blur'},
    {max: 128, message: '数据项名称不能超过 128 个字符', trigger: 'blur'},
  ],
  itemValue: [
    {required: true, message: '请输入数据项值', trigger: 'blur'},
    {max: 255, message: '数据项值不能超过 255 个字符', trigger: 'blur'},
  ],
  sortOrder: [{required: true, message: '请输入排序值', trigger: 'change'}],
  remark: [{max: 500, message: '备注不能超过 500 个字符', trigger: 'blur'}],
}

function resetItemQuery() {
  itemQuery.pageNum = 1
  itemQuery.keyword = ''
  itemSelection.value = []
}

// 并发请求下只接受最后一次的结果，避免切换字典时旧响应覆盖新列表
let latestItemRequestId = 0

async function loadItems() {
  const dictTypeId = selectedType.value?.id
  const requestId = ++latestItemRequestId

  if (!dictTypeId) {
    itemRows.value = []
    itemTotal.value = 0
    itemLoading.value = false
    return
  }

  itemLoading.value = true
  try {
    const result = await listDictItems({
      dictTypeId,
      pageNum: itemQuery.pageNum,
      pageSize: itemQuery.pageSize,
      keyword: itemQuery.keyword.trim() || undefined,
    })
    if (requestId !== latestItemRequestId) return
    const page = normalizePageResult<DictItemRecord>(result)
    itemRows.value = page.list
    itemTotal.value = page.total
    itemQuery.pageNum = page.pageNum || itemQuery.pageNum || 1
    itemQuery.pageSize = page.pageSize || itemQuery.pageSize || ADMIN_DEFAULT_PAGE_SIZE
  } catch {
    if (requestId !== latestItemRequestId) return
    itemRows.value = []
    itemTotal.value = 0
  } finally {
    if (requestId === latestItemRequestId) {
      itemLoading.value = false
    }
  }
}

function onItemSelectionChange(rows: DictItemRecord[]) {
  itemSelection.value = rows
}

function onItemSearch() {
  itemQuery.pageNum = 1
  void loadItems()
}

function onItemReset() {
  itemQuery.keyword = ''
  onItemSearch()
}

function onItemPageChange(page: number) {
  itemQuery.pageNum = page
  void loadItems()
}

function onItemPageSizeChange(size: number) {
  itemQuery.pageSize = size
  itemQuery.pageNum = 1
  void loadItems()
}

async function openItemDialog(row?: DictItemRecord) {
  if (!selectedType.value) {
    ElMessage.warning('请先选择左侧字典类型')
    return
  }
  itemDialogMode.value = row ? 'edit' : 'add'
  Object.assign(itemForm, emptyItemForm())
  itemFormRef.value?.clearValidate()
  itemDialogVisible.value = true
  void nextTick(() => itemFormRef.value?.clearValidate())

  itemForm.dictTypeId = selectedType.value.id

  if (!row) return

  const detail = await getDictItem(row.id)
  Object.assign(itemForm, {
    id: detail.id,
    dictTypeId: detail.dictTypeId,
    itemName: detail.itemName || '',
    itemValue: detail.itemValue || '',
    sortOrder: detail.sortOrder ?? 1,
    remark: detail.remark || '',
    status: detail.status === 0 ? 0 : 1,
  })
}

async function submitItemForm() {
  await itemFormRef.value?.validate()
  itemSaving.value = true
  try {
    const payload: DictItemForm = {
      id: itemForm.id,
      dictTypeId: itemForm.dictTypeId,
      itemName: itemForm.itemName.trim(),
      itemValue: itemForm.itemValue.trim(),
      sortOrder: itemForm.sortOrder ?? 1,
      remark: itemForm.remark?.trim() || undefined,
      status: itemForm.status === 0 ? 0 : 1,
    }

    if (itemDialogMode.value === 'add') {
      await createDictItem(payload)
      ElMessage.success('新增字典数据项成功')
    } else {
      await updateDictItem(payload)
      ElMessage.success('更新字典数据项成功')
    }

    invalidateDictCache([selectedType.value?.dictCode])
    itemDialogVisible.value = false
    await loadItems()
  } finally {
    itemSaving.value = false
  }
}

async function handleDeleteItem(row: DictItemRecord) {
  try {
    await ElMessageBox.confirm(`确认删除数据项「${row.itemName}」吗？`, '删除确认', {
      type: 'warning',
      confirmButtonText: '确定',
      cancelButtonText: '取消',
    })
  } catch {
    return
  }

  const shouldFallback = itemRows.value.length === 1 && itemQuery.pageNum > 1
  await deleteDictItem(row.id)
  ElMessage.success('删除字典数据项成功')
  invalidateDictCache([selectedType.value?.dictCode])
  if (shouldFallback) {
    itemQuery.pageNum -= 1
  }
  await loadItems()
}

async function handleBatchDeleteItems() {
  const targets = itemSelection.value
  if (!targets.length) {
    ElMessage.warning('请先勾选要删除的数据项')
    return
  }
  try {
    await ElMessageBox.confirm(
        `确认删除选中的 ${targets.length} 个数据项吗？此操作不可撤销。`,
        '删除确认',
        {type: 'warning', confirmButtonText: '确定', cancelButtonText: '取消'},
    )
  } catch {
    return
  }

  const shouldFallback = itemRows.value.length === targets.length && itemQuery.pageNum > 1
  await deleteDictItems(targets.map((item) => item.id))
  ElMessage.success('删除字典数据项成功')
  invalidateDictCache([selectedType.value?.dictCode])
  if (shouldFallback) {
    itemQuery.pageNum -= 1
  }
  itemSelection.value = []
  await loadItems()
}

onMounted(() => {
  void loadTypes()
})
</script>

<template>
  <AdminPageShell>
    <div class="dict-page">
      <!-- 字典类型 -->
      <AdminTableCard
          class="dict-page__panel dict-page__panel--type"
          :total="typeTotal"
          :current-page="typeQuery.pageNum"
          :page-size="typeQuery.pageSize"
          @page-change="onTypePageChange"
          @page-size-change="onTypePageSizeChange"
      >
        <template #toolbar>
          <div class="dict-toolbar">
            <span class="dict-toolbar__title">字典类型</span>
            <AdminActionButton variant="success" @click="openTypeDialog()">新增</AdminActionButton>
            <AdminActionButton
                variant="danger"
                :disabled="!typeSelection.length"
                @click="handleBatchDeleteTypes"
            >
              删除
            </AdminActionButton>
            <el-input
                v-model="typeQuery.keyword"
                class="dict-toolbar__search"
                placeholder="字典名称 / 字典编码"
                clearable
                @keyup.enter="onTypeSearch"
                @clear="onTypeSearch"
            />
            <el-button type="warning" :icon="Search" @click="onTypeSearch">搜索</el-button>
            <el-button :icon="RefreshRight" @click="onTypeReset">重置</el-button>
          </div>
        </template>

        <el-table
            ref="typeTableRef"
            v-loading="typeLoading"
            :data="typeRows"
            row-key="id"
            border
            highlight-current-row
            class="dict-table dict-table--type"
            @current-change="onTypeCurrentChange"
            @selection-change="onTypeSelectionChange"
        >
          <el-table-column type="selection" width="46" align="center"/>
          <el-table-column prop="dictName" label="字典名称" min-width="140" show-overflow-tooltip/>
          <el-table-column prop="dictCode" label="字典编码" min-width="180" show-overflow-tooltip/>
          <el-table-column label="状态" width="90" align="center">
            <template #default="{ row }">
              <AdminStatusTag :text="row.status === 1 ? '启用' : '停用'"/>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="140" align="center" fixed="right">
            <template #default="{ row }">
              <AdminTableActions>
                <AdminActionButton @click.stop="openTypeDialog(row)">编辑</AdminActionButton>
                <AdminActionButton variant="danger" @click.stop="handleDeleteType(row)">删除</AdminActionButton>
              </AdminTableActions>
            </template>
          </el-table-column>
        </el-table>
      </AdminTableCard>

      <!-- 字典数据项 -->
      <AdminTableCard
          class="dict-page__panel dict-page__panel--item"
          :total="itemTotal"
          :current-page="itemQuery.pageNum"
          :page-size="itemQuery.pageSize"
          @page-change="onItemPageChange"
          @page-size-change="onItemPageSizeChange"
      >
        <template #toolbar>
          <div class="dict-toolbar">
            <span class="dict-toolbar__title">字典数据项</span>
            <span v-if="selectedTypeCode" class="dict-toolbar__code">{{ selectedTypeCode }}</span>
            <AdminActionButton variant="success" :disabled="!selectedType" @click="openItemDialog()">新增</AdminActionButton>
            <AdminActionButton
                variant="danger"
                :disabled="!itemSelection.length"
                @click="handleBatchDeleteItems"
            >
              删除
            </AdminActionButton>
            <el-input
                v-model="itemQuery.keyword"
                class="dict-toolbar__search"
                placeholder="数据项名称 / 数据项值"
                clearable
                :disabled="!selectedType"
                @keyup.enter="onItemSearch"
                @clear="onItemSearch"
            />
            <el-button type="warning" :icon="Search" :disabled="!selectedType" @click="onItemSearch">搜索</el-button>
            <el-button :icon="RefreshRight" :disabled="!selectedType" @click="onItemReset">重置</el-button>
          </div>
        </template>

        <el-table
            v-loading="itemLoading"
            :data="itemRows"
            row-key="id"
            border
            class="dict-table dict-table--item"
            max-height="520"
            @selection-change="onItemSelectionChange"
        >
          <el-table-column type="selection" width="46" align="center"/>
          <el-table-column prop="itemName" label="数据项名称" min-width="160" show-overflow-tooltip/>
          <el-table-column prop="itemValue" label="数据项值" min-width="160" show-overflow-tooltip/>
          <el-table-column label="状态" width="90" align="center">
            <template #default="{ row }">
              <AdminStatusTag :text="row.status === 1 ? '启用' : '停用'"/>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="140" align="center" fixed="right">
            <template #default="{ row }">
              <AdminTableActions>
                <AdminActionButton @click="openItemDialog(row)">编辑</AdminActionButton>
                <AdminActionButton variant="danger" @click="handleDeleteItem(row)">删除</AdminActionButton>
              </AdminTableActions>
            </template>
          </el-table-column>
          <template #empty>
            {{ selectedType ? '暂无数据项' : '请选择左侧字典类型' }}
          </template>
        </el-table>
      </AdminTableCard>
    </div>

    <!-- 添加 / 编辑字典 -->
    <el-dialog
        v-model="typeDialogVisible"
        :title="typeDialogMode === 'add' ? '添加字典' : '编辑字典'"
        width="560px"
        :close-on-click-modal="false"
        destroy-on-close
    >
      <el-form ref="typeFormRef" :model="typeForm" :rules="typeRules" label-width="92px" @submit.prevent>
        <el-form-item label="字典名称" prop="dictName">
          <el-input v-model="typeForm.dictName" maxlength="128" placeholder="请输入字典名称"/>
        </el-form-item>
        <el-form-item label="字典编码" prop="dictCode">
          <el-input v-model="typeForm.dictCode" maxlength="128" placeholder="请输入字典编码"/>
        </el-form-item>
        <el-form-item label="状态">
          <el-radio-group v-model="typeForm.status">
            <el-radio :value="1">正常</el-radio>
            <el-radio :value="0">停用</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="备注" prop="remark">
          <el-input
              v-model="typeForm.remark"
              type="textarea"
              :rows="3"
              maxlength="500"
              show-word-limit
              placeholder="请输入内容"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="typeDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="typeSaving" @click="submitTypeForm">确定</el-button>
      </template>
    </el-dialog>

    <!-- 添加 / 编辑字典数据项 -->
    <el-dialog
        v-model="itemDialogVisible"
        :title="itemDialogMode === 'add' ? '添加字典数据项' : '编辑字典数据项'"
        width="560px"
        :close-on-click-modal="false"
        destroy-on-close
    >
      <el-form ref="itemFormRef" :model="itemForm" :rules="itemRules" label-width="110px" @submit.prevent>
        <el-form-item label="字典类型名称">
          <span class="dict-form__readonly">{{ selectedType?.dictName || '—' }}</span>
        </el-form-item>
        <el-form-item label="数据项名称" prop="itemName">
          <el-input v-model="itemForm.itemName" maxlength="128" placeholder="请输入字典数据项名称"/>
        </el-form-item>
        <el-form-item label="数据项值" prop="itemValue">
          <el-input v-model="itemForm.itemValue" maxlength="255" placeholder="请输入字典数据项值"/>
        </el-form-item>
        <el-form-item label="排序" prop="sortOrder">
          <el-input-number v-model="itemForm.sortOrder" :min="0" :step="1" controls-position="right"/>
        </el-form-item>
        <el-form-item label="状态">
          <el-radio-group v-model="itemForm.status">
            <el-radio :value="1">正常</el-radio>
            <el-radio :value="0">停用</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="备注" prop="remark">
          <el-input
              v-model="itemForm.remark"
              type="textarea"
              :rows="3"
              maxlength="500"
              show-word-limit
              placeholder="请输入内容"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="itemDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="itemSaving" @click="submitItemForm">确定</el-button>
      </template>
    </el-dialog>
  </AdminPageShell>
</template>

<style scoped lang="scss">
.dict-page {
  display: flex;
  align-items: stretch;
  gap: 16px;
}

.dict-page__panel {
  min-width: 0;
}

.dict-page__panel--type {
  flex: 1 1 42%;
}

.dict-page__panel--item {
  flex: 1 1 58%;
}

.dict-toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.dict-toolbar__title {
  margin-right: 4px;
  font-weight: 600;
  color: #1e293b;
}

.dict-toolbar__code {
  margin-right: 4px;
  color: #16a34a;
  font-size: 13px;
}

.dict-toolbar__search {
  width: 180px;
  margin-left: auto;
}

/* 当前选中的字典类型行高亮 */
.dict-table--type {
  :deep(.el-table__body tr.current-row > td.el-table__cell) {
    background-color: #fff7ed;
  }
}

.dict-form__readonly {
  color: #1e293b;
}

@media (max-width: 1200px) {
  .dict-page {
    flex-direction: column;
  }

  .dict-page__panel--type,
  .dict-page__panel--item {
    flex: 1 1 auto;
  }
}
</style>
