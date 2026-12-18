<script setup lang="ts">
import {computed, defineComponent, h, nextTick, onMounted, type PropType, reactive, ref, type VNodeChild, watch} from 'vue'
import {ElImage, ElMessage, ElMessageBox, ElTag} from 'element-plus'
import AdminPageShell from '@/admin-console/components/AdminPageShell.vue'
import AdminFilterCard from '@/admin-console/components/AdminFilterCard.vue'
import AdminTableCard from '@/admin-console/components/AdminTableCard.vue'
import AdminActionButton from '@/admin-console/components/AdminActionButton.vue'
import AdminTableActions from '@/admin-console/components/AdminTableActions.vue'
import {ADMIN_DEFAULT_PAGE_SIZE, ADMIN_PAGE_SIZES, adminServerPagination} from '@/admin-console/composables/useAdminPagination'
import {useUserStore} from '@/stores/user'
import {type AdminMarketingCategoryOption, listMarketingCategoryOptions} from '@/admin-console/api/marketingCategory'
import {categoryList, type SkuCategory} from '@/admin-console/api/skuCategory'
import {
  addMarketingCategorySkus,
  deleteMarketingCategorySku,
  listAvailableMarketingSkus,
  listMarketingPool,
  type MarketingAvailableSkuRecord,
  type MarketingPoolPageType,
  type MarketingPoolRecord,
} from '@/admin-console/api/marketingPool'

const props = defineProps<{
  title: string
  subtitle: string
  metricLabel: string
  pageType: MarketingPoolPageType
}>()

const userStore = useUserStore()
const pageType = computed(() => props.pageType ?? 'all')

const LOCATION_TYPE_OPTIONS = [
  {label: '顶部菜单', value: 1},
  {label: '游客页', value: 2},
] as const

function locationTypeLabel(value?: number | null) {
  return LOCATION_TYPE_OPTIONS.find((item) => item.value === value)?.label || '未分组'
}

function locationTypeMark(value?: number | null) {
  return value === 2 ? '游' : '顶'
}

function locationTypeTagType(value?: number | null): 'primary' | 'warning' | 'info' {
  if (value === 2) return 'warning'
  if (value === 1) return 'primary'
  return 'info'
}

function groupCategories(options: AdminMarketingCategoryOption[]) {
  return LOCATION_TYPE_OPTIONS
      .map((group) => ({
        value: group.value,
        label: group.label,
        options: options.filter((item) => (item.locationType ?? 1) === group.value),
      }))
      .filter((group) => group.options.length > 0)
}

const categoryOptions = ref<AdminMarketingCategoryOption[]>([])
const selectedCategoryIds = ref<number[]>([])
const filterCategoryGroups = computed(() => groupCategories(categoryOptions.value))
const query = reactive({
  title: '',
  sku: '',
})
const selectedRows = ref<MarketingPoolRecord[]>([])
const loading = ref(false)

type TableColumnProps = {
  width?: number | string
  minWidth?: number | string
  align?: 'left' | 'center' | 'right'
  showOverflowTooltip?: boolean
  fixed?: 'left' | 'right'
}

type ColumnDef = {
  key: string
  label: string
  defaultVisible?: boolean
  tableProps?: TableColumnProps
  scope?: (row: MarketingPoolRecord) => VNodeChild
}

const columnDefs = [
  {
    key: 'imageUrl',
    label: '图片',
    defaultVisible: true,
    tableProps: {minWidth: 84, align: 'center'},
    scope: (row: MarketingPoolRecord) =>
        h(ElImage, {
          src: row.imageUrl,
          fit: 'cover',
          style: 'width: 50px; height: 50px; border-radius: 4px',
        }),
  },
  {
    key: 'name',
    label: '商品名称',
    defaultVisible: true,
    tableProps: {minWidth: 120, showOverflowTooltip: true},
  },
  {
    key: 'subTitle',
    label: '副标题',
    tableProps: {minWidth: 120, showOverflowTooltip: true},
  },
  {
    key: 'sku',
    label: 'SKU',
    defaultVisible: true,
    tableProps: {minWidth: 140, align: 'center'},
  },
  {
    key: 'cateName',
    label: '营销分类',
    defaultVisible: true,
    tableProps: {minWidth: 180, align: 'center'},
    scope: (row: MarketingPoolRecord) =>
        h('div', {class: 'cate-cell'}, [
          h(ElTag, {
            size: 'small',
            effect: 'plain',
            type: locationTypeTagType(row.locationType),
          }, () => locationTypeLabel(row.locationType)),
          h('span', row.cateName || '-')
        ]),
  },
  {
    key: 'cateCode',
    label: '分类编码',
    tableProps: {minWidth: 120, align: 'center'},
  },
  {
    key: 'retailPrice',
    label: '售价',
    defaultVisible: true,
    tableProps: {minWidth: 80, align: 'center'},
  },
  {
    key: 'supplyPrice',
    label: '供货价',
    tableProps: {minWidth: 110, align: 'center'},
  },
  {
    key: 'stock',
    label: '库存',
    defaultVisible: true,
    tableProps: {minWidth: 90, align: 'center'},
  },
  {
    key: 'sales',
    label: '销量',
    tableProps: {minWidth: 90, align: 'center'},
  },
  {
    key: 'spec',
    label: '规格（长*宽*高，单位：cm）',
    defaultVisible: true,
    tableProps: {minWidth: 140, align: 'center'},
  },
  {
    key: 'grossWeight',
    label: '毛重（单位：kg）',
    tableProps: {minWidth: 90, align: 'center'},
  },
  {
    key: 'skuDesc',
    label: '商品描述',
    tableProps: {minWidth: 180, align: 'center', showOverflowTooltip: true},
  },
  {
    key: 'profitAmount',
    label: '利润额',
    tableProps: {minWidth: 110, align: 'center'},
  },
  {
    key: 'profitRate',
    label: '利润率',
    tableProps: {minWidth: 110, align: 'center'},
  },
  {
    key: 'sortIndex',
    label: '排序',
    tableProps: {minWidth: 90, align: 'center'},
  },
  {
    key: 'status',
    label: '上下架状态',
    defaultVisible: true,
    tableProps: {minWidth: 90, align: 'center'},
    scope: (row: MarketingPoolRecord) =>
        h(
            ElTag,
            {type: row.status === 1 ? 'success' : 'danger', effect: 'light'},
            () => formatStatus(row.status),
        ),
  },
  {
    key: 'discountRate',
    label: '折扣率',
    tableProps: {minWidth: 110, align: 'center'},
  },
  {
    key: 'marketingPrice',
    label: '活动价',
    tableProps: {minWidth: 110, align: 'center'},
  },
  {
    key: 'createTime',
    label: '创建时间',
    tableProps: {minWidth: 100},
  },
  {
    key: 'updateTime',
    label: '更新时间',
    defaultVisible: true,
    tableProps: {minWidth: 140, align: 'center'},
  },
  {
    key: 'metricValue',
    label: props.metricLabel,
    defaultVisible: true,
    tableProps: {minWidth: 140, align: 'center'},
  },
  {
    key: 'actions',
    label: '操作',
    defaultVisible: true,
    tableProps: {minWidth: 100, align: 'center', fixed: 'right'},
    scope: (row: MarketingPoolRecord) =>
        h(AdminTableActions, null, {
          default: () =>
              h(
                  AdminActionButton,
                  {
                    variant: 'danger',
                    onClick: () => removeSingle(row),
                  },
                  () => '删除',
              ),
        }),
  },
] as const satisfies readonly ColumnDef[]

type ColumnKey = (typeof columnDefs)[number]['key']

const allColumnKeys = columnDefs.map((item) => item.key) as ColumnKey[]
const defaultColumnKeys: ColumnKey[] = []
for (const item of columnDefs) {
  if ('defaultVisible' in item && item.defaultVisible) {
    defaultColumnKeys.push(item.key)
  }
}

const RenderNode = defineComponent({
  name: 'RenderNode',
  props: {
    node: {
      type: null as unknown as PropType<VNodeChild>,
      required: true,
    },
  },
  setup(props) {
    return () => props.node
  },
})

function getColumnPrefsKey() {
  const adminId = userStore.admin?.userId ?? userStore.admin?.id ?? 0
  return `marketing-pool-columns:${adminId}:${pageType.value}`
}

function loadColumnPrefs() {
  const raw = localStorage.getItem(getColumnPrefsKey())
  if (!raw) return [...defaultColumnKeys]
  try {
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed) && parsed.length > 0) {
      const normalized = parsed.filter((item): item is ColumnKey => allColumnKeys.includes(item as ColumnKey))
      if (normalized.length > 0) return normalized
    }
  } catch {
    // ignore invalid prefs
  }
  return [...defaultColumnKeys]
}

const visibleColumnKeys = ref<ColumnKey[]>(loadColumnPrefs())
const columnSettingVisible = ref(false)

watch(visibleColumnKeys, (keys) => {
  if (!keys.length) {
    visibleColumnKeys.value = [...defaultColumnKeys]
    return
  }
  localStorage.setItem(getColumnPrefsKey(), JSON.stringify(keys))
}, {deep: true})

watch(pageType, () => {
  visibleColumnKeys.value = loadColumnPrefs()
})

const page = adminServerPagination<MarketingPoolRecord>(async (pageNum, pageSize) => {
  loading.value = true
  try {
    return await listMarketingPool({
      pageNum,
      pageSize,
      title: query.title,
      sku: query.sku,
      cateIds: selectedCategoryIds.value,
      pageType: pageType.value,
    })
  } finally {
    loading.value = false
  }
}, { pageSize: ADMIN_DEFAULT_PAGE_SIZE })

function hasColumn(key: ColumnKey) {
  return visibleColumnKeys.value.includes(key)
}

function formatMoney(value?: number | null) {
  if (value === null || value === undefined) return '-'
  return `¥${Number(value).toFixed(2)}`
}

function formatRate(value?: number | null) {
  if (value === null || value === undefined) return '-'
  return `${(Number(value) * 100).toFixed(2)}%`
}

function formatText(value?: unknown) {
  if (value === null || value === undefined || value === '') return '-'
  return String(value)
}

function formatSpec(row: MarketingPoolRecord) {
  const length = row.length ?? '-'
  const width = row.width ?? '-'
  const height = row.height ?? '-'
  return `${length}*${width}*${height}`
}

function formatStatus(value?: number | null) {
  if (value === 1) return '上架中'
  if (value === 0) return '已下架'
  return formatText(value)
}

function resolveMetric(row: MarketingPoolRecord) {
  if (pageType.value === 'new') return formatText(row.createTime)
  if (pageType.value === 'hot') return formatText(row.sales)
  if (pageType.value === 'profit') return formatRate(row.profitRate)
  if (pageType.value === 'clearance') return formatRate(row.discountRate)
  return formatText(row.updateTime)
}

function renderColumnValue(key: ColumnKey, row: MarketingPoolRecord) {
  switch (key) {
    case 'retailPrice':
      return formatMoney(row.retailPrice)
    case 'supplyPrice':
      return formatMoney(row.supplyPrice)
    case 'profitAmount':
      return formatMoney(row.profitAmount)
    case 'profitRate':
      return formatRate(row.profitRate)
    case 'discountRate':
      return formatRate(row.discountRate)
    case 'spec':
      return formatSpec(row)
    case 'metricValue':
      return resolveMetric(row)
    default:
      return formatText(row[key as keyof MarketingPoolRecord])
  }
}

function renderColumnContent(column: (typeof columnDefs)[number], row: MarketingPoolRecord) {
  if ('scope' in column && column.scope) {
    return column.scope(row)
  }
  return renderColumnValue(column.key as ColumnKey, row)
}

function onSelectionChange(selection: MarketingPoolRecord[]) {
  selectedRows.value = selection
}

function onSearch() {
  page.resetPage()
}

function onReset() {
  query.title = ''
  query.sku = ''
  selectedCategoryIds.value = []
  page.resetPage()
}

async function removeSingle(row: MarketingPoolRecord) {
  try {
    await ElMessageBox.confirm(`确定要删除商品「${row.name || row.sku || row.id}」吗？`, '提示', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning',
    })
  } catch {
    return
  }

  await deleteMarketingCategorySku(row.id)
  ElMessage.success('删除成功')
  await page.load()
}

async function removeBatch() {
  if (selectedRows.value.length === 0) {
    ElMessage.warning('请至少选择一条记录')
    return
  }

  try {
    await ElMessageBox.confirm(`确定要删除选中的 ${selectedRows.value.length} 个商品吗？`, '提示', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning',
    })
  } catch {
    return
  }

  for (const row of selectedRows.value) {
    await deleteMarketingCategorySku(row.id)
  }
  selectedRows.value = []
  ElMessage.success('批量删除成功')
  await page.load()
}

const addDialogVisible = ref(false)
const addCateId = ref<number | undefined>()
const addCategoryOptions = computed(() => filterCategoryGroups.value.flatMap((group) => group.options))
const skuCategoryTree = ref<SkuCategory[]>([])
const addQuery = reactive({
  title: '',
  sku: '',
  skuCateId: null as number | null,
})
const availableTableRef = ref<{
  clearSelection: () => void
  toggleRowSelection: (row: MarketingAvailableSkuRecord, selected?: boolean) => void
} | null>(null)
const selectedAvailableSkus = reactive(new Map<number, MarketingAvailableSkuRecord>())
const restoringAvailableSelection = ref(false)
const addSelectedRows = computed(() => Array.from(selectedAvailableSkus.values()))

const availablePage = adminServerPagination<MarketingAvailableSkuRecord>(async (pageNum, pageSize) => {
  if (!addCateId.value) {
    return {records: [], list: [], total: 0, pageNum, pageSize}
  }
  return await listAvailableMarketingSkus({
    pageNum,
    pageSize,
    cateId: addCateId.value,
    title: addQuery.title,
    sku: addQuery.sku,
    skuCateIds: currentSkuCateIds(),
  })
}, {pageSize: ADMIN_DEFAULT_PAGE_SIZE})

function availableSkuKey(row: MarketingAvailableSkuRecord): number {
  return row.id
}

function collectSkuCategoryIds(nodes: SkuCategory[], targetId: number): number[] | null {
  for (const node of nodes) {
    if (node.id === targetId) return flattenSkuCategoryIds(node)
    const found = node.childrenList?.length ? collectSkuCategoryIds(node.childrenList, targetId) : null
    if (found) return found
  }
  return null
}

function flattenSkuCategoryIds(node: SkuCategory): number[] {
  const ids = node.id == null ? [] : [node.id]
  for (const child of node.childrenList ?? []) {
    ids.push(...flattenSkuCategoryIds(child))
  }
  return ids
}

function currentSkuCateIds(): number[] | undefined {
  if (addQuery.skuCateId == null) return undefined
  return collectSkuCategoryIds(skuCategoryTree.value, addQuery.skuCateId) ?? [addQuery.skuCateId]
}

async function loadSkuCategories() {
  try {
    const res = await categoryList({cateName: '', enableFlag: 1})
    skuCategoryTree.value = Array.isArray(res.data) ? res.data : []
  } catch {
    skuCategoryTree.value = []
  }
}

function clearAddSelection() {
  selectedAvailableSkus.clear()
  if (!availableTableRef.value) return

  restoringAvailableSelection.value = true
  try {
    availableTableRef.value.clearSelection()
  } finally {
    restoringAvailableSelection.value = false
  }
}

function onAddSelectionChange(selection: MarketingAvailableSkuRecord[]) {
  if (restoringAvailableSelection.value) return

  const currentPageKeys = new Set(availablePage.records.value.map(availableSkuKey))
  currentPageKeys.forEach((key) => selectedAvailableSkus.delete(key))
  selection.forEach((row) => selectedAvailableSkus.set(availableSkuKey(row), row))
}

async function restoreAvailableSelection() {
  await nextTick()
  if (!availableTableRef.value) return

  restoringAvailableSelection.value = true
  try {
    availableTableRef.value.clearSelection()
    for (const row of availablePage.records.value) {
      if (selectedAvailableSkus.has(availableSkuKey(row))) {
        availableTableRef.value.toggleRowSelection(row, true)
      }
    }
  } finally {
    restoringAvailableSelection.value = false
  }
}

watch(availablePage.records, () => {
  void restoreAvailableSelection()
})

function handleAddCateChange() {
  clearAddSelection()
  availablePage.resetPage()
}

function searchAvailableSkus() {
  clearAddSelection()
  availablePage.resetPage()
}

async function openAddDialog() {
  addDialogVisible.value = true
  const options = addCategoryOptions.value
  const preferred = selectedCategoryIds.value[0]
  addCateId.value = options.some((item) => item.id === preferred) ? preferred : options[0]?.id
  addQuery.title = ''
  addQuery.sku = ''
  addQuery.skuCateId = null
  clearAddSelection()
  if (skuCategoryTree.value.length === 0) {
    await loadSkuCategories()
  }
  availablePage.resetPage()
}

async function handleAddProducts() {
  if (!addCateId.value) {
    ElMessage.warning('请先选择营销分类')
    return
  }
  const skus = Array.from(new Set(
      addSelectedRows.value
          .map((item) => item.sku?.trim() ?? '')
          .filter((sku): sku is string => sku.length > 0),
  ))
  if (skus.length === 0) {
    ElMessage.warning('请至少选择一个商品')
    return
  }

  await addMarketingCategorySkus({
    cateId: addCateId.value,
    skus,
    sortIndex: 0,
    status: 1,
  })
  const count = skus.length
  clearAddSelection()
  addDialogVisible.value = false
  ElMessage.success(`成功添加 ${count} 个商品`)
  await page.load()
}

watch(addDialogVisible, (visible) => {
  if (!visible) clearAddSelection()
})

onMounted(async () => {
  const [categories] = await Promise.all([
    listMarketingCategoryOptions(),
    loadSkuCategories(),
  ])
  categoryOptions.value = categories
  await page.load()
})
</script>

<template>
  <AdminPageShell>
    <AdminFilterCard>
      <div class="filter-wrapper">
        <div class="filter-left-section">
          <div class="filter-item">
            <span class="filter-label">营销分类：</span>
            <el-select v-model="selectedCategoryIds" multiple collapse-tags collapse-tags-tooltip clearable filterable
                       placeholder="全部分类" style="width: 280px" @change="onSearch">
              <el-option-group v-for="group in filterCategoryGroups" :key="group.value" :label="group.label">
                <el-option v-for="item in group.options" :key="item.id" :label="item.cateName" :value="item.id">
                  <span class="cate-option">
                    <span class="location-mark" :class="item.locationType === 2 ? 'is-guest' : 'is-header'">
                      {{ locationTypeMark(item.locationType) }}
                    </span>
                    <span class="cate-option__name">{{ item.cateName }}</span>
                  </span>
                </el-option>
              </el-option-group>
            </el-select>
          </div>

          <div class="filter-item">
            <el-input v-model="query.title" placeholder="输入商品名称" clearable style="width: 180px" @keyup.enter="onSearch"/>
          </div>

          <div class="filter-item">
            <el-input v-model="query.sku" placeholder="输入 SKU" clearable style="width: 180px" @keyup.enter="onSearch"/>
          </div>

          <div class="button-group">
            <el-button type="primary" @click="onSearch">搜索</el-button>
            <el-button @click="onReset">重置</el-button>
            <el-button type="primary" :disabled="categoryOptions.length === 0" @click="openAddDialog">添加商品</el-button>
            <el-button type="danger" :disabled="selectedRows.length === 0" @click="removeBatch">批量删除</el-button>
            <el-button @click="columnSettingVisible = true">列设置</el-button>
          </div>
        </div>
      </div>
    </AdminFilterCard>

    <AdminTableCard
        :total="page.total.value"
        :current-page="page.pageNum.value"
        :page-size="page.pageSize.value"
        @page-change="page.onPageChange"
        @page-size-change="page.onSizeChange"
    >
      <el-table v-loading="loading" :data="page.records.value" stripe border show-overflow-tooltip
                max-height="520"
                @selection-change="onSelectionChange">
        <el-table-column type="selection" width="48" align="center" />

        <template v-for="column in columnDefs" :key="column.key">
          <el-table-column v-if="hasColumn(column.key)" :label="column.label" v-bind="column.tableProps">
            <template #default="{ row }">
              <RenderNode :node="renderColumnContent(column, row)"/>
            </template>
          </el-table-column>
        </template>
      </el-table>
    </AdminTableCard>

    <el-dialog v-model="addDialogVisible" title="添加商品" width="1100px" destroy-on-close class="add-product-dialog">
      <div class="dialog-content">
        <div class="search-section">
          <div class="search-box">
            <el-select v-model="addCateId" class="search-cate" filterable placeholder="先选择营销分类"
                       @change="handleAddCateChange">
              <el-option-group v-for="group in filterCategoryGroups" :key="group.value" :label="group.label">
                <el-option v-for="item in group.options" :key="item.id" :label="item.cateName" :value="item.id">
                  <span class="cate-option">
                    <span class="location-mark" :class="item.locationType === 2 ? 'is-guest' : 'is-header'">
                      {{ locationTypeMark(item.locationType) }}
                    </span>
                    <span class="cate-option__name">{{ item.cateName }}</span>
                  </span>
                </el-option>
              </el-option-group>
            </el-select>
            <el-tree-select
                v-model="addQuery.skuCateId"
                class="search-sku-cate"
                :data="skuCategoryTree"
                :props="{value: 'id', label: 'cateName', children: 'childrenList'}"
                check-strictly
                clearable
                filterable
                placeholder="SKU分类"
                @change="searchAvailableSkus"
            />
            <el-input v-model="addQuery.title" class="search-field" placeholder="搜索商品名称" clearable
                      @keyup.enter="searchAvailableSkus"/>
            <el-input v-model="addQuery.sku" class="search-field" placeholder="搜索 SKU" clearable
                      @keyup.enter="searchAvailableSkus"/>
            <el-button type="primary" @click="searchAvailableSkus">搜索</el-button>
          </div>
        </div>

        <div class="product-list-section">
          <div class="list-header">
            <div class="selected-info">已选择 <span class="highlight">{{ addSelectedRows.length }}</span> 个商品</div>
            <div class="search-info">共找到 <span class="highlight">{{ availablePage.total.value }}</span> 个商品</div>
          </div>

          <el-table ref="availableTableRef" v-loading="availablePage.loading.value" :data="availablePage.records.value"
                    row-key="id" border stripe height="420" @selection-change="onAddSelectionChange">
            <el-table-column type="selection" width="48" reserve-selection/>
            <el-table-column label="图片" min-width="80">
              <template #default="{ row }">
                <el-image :src="row.imageUrl" fit="cover" style="width: 48px; height: 48px; border-radius: 4px"/>
              </template>
            </el-table-column>
            <el-table-column prop="name" label="商品名称" min-width="180" show-overflow-tooltip/>
            <el-table-column prop="subTitle" label="副标题" min-width="160" show-overflow-tooltip/>
            <el-table-column prop="sku" label="SKU" min-width="150"/>
            <el-table-column label="库存" min-width="90" align="center">
              <template #default="{ row }">
                <el-tag :type="row.stock > 0 ? 'success' : 'danger'" size="small">{{ row.stock }}</el-tag>
              </template>
            </el-table-column>
          </el-table>
          <div class="dialog-pagination">
            <el-pagination
                layout="total, sizes, prev, pager, next"
                :current-page="availablePage.pageNum.value"
                :page-size="availablePage.pageSize.value"
                :page-sizes="[...ADMIN_PAGE_SIZES]"
                :total="availablePage.total.value"
                @current-change="availablePage.onPageChange"
                @size-change="availablePage.onSizeChange"
            />
          </div>
        </div>
      </div>

      <template #footer>
        <div class="dialog-footer">
          <div class="footer-info">
            <span v-if="addSelectedRows.length > 0">已选择 {{
                addSelectedRows.length
              }} 个商品，点击确认即可添加到当前营销分类</span>
          </div>
          <div class="footer-buttons">
            <el-button @click="addDialogVisible = false" size="large">取消</el-button>
            <el-button type="primary" @click="handleAddProducts" size="large"
                       :disabled="addSelectedRows.length === 0 || !addCateId">确认添加
            </el-button>
          </div>
        </div>
      </template>
    </el-dialog>

    <el-drawer v-model="columnSettingVisible" title="列设置" size="360px">
      <el-checkbox-group v-model="visibleColumnKeys">
        <div v-for="column in columnDefs" :key="column.key" class="column-setting-item">
          <el-checkbox :label="column.key">{{ column.label }}</el-checkbox>
        </div>
      </el-checkbox-group>
    </el-drawer>
  </AdminPageShell>
</template>

<style scoped>
.filter-wrapper {
  width: 100%;
}

.filter-left-section {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  justify-content: flex-start;
}

.filter-item {
  display: flex;
  align-items: center;
}

.filter-label {
  margin-right: 8px;
  color: #606266;
  font-size: 14px;
  white-space: nowrap;
}

.button-group {
  display: flex;
  gap: 8px;
  margin-left: 0;
}

:deep(.add-product-dialog) .el-dialog__body {
  padding: 0;
}

.dialog-content {
  display: flex;
  flex-direction: column;
  height: 72vh;
  max-height: 680px;
}

.search-section {
  padding: 20px 24px;
  border-bottom: 1px solid #ebeef5;
  background-color: #f8f9fa;
}

.search-box {
  display: flex;
  align-items: center;
  gap: 12px;
}

.search-cate {
  width: 200px;
  flex: 0 0 200px;
}

.search-sku-cate {
  width: 180px;
  flex: 0 0 180px;
}

.search-box .search-field {
  flex: 1;
  min-width: 0;
}

.search-info {
  color: #606266;
  font-size: 14px;
}

.highlight {
  color: #409eff;
  font-weight: bold;
}

.product-list-section {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  padding: 16px 24px;
}

.dialog-pagination {
  flex-shrink: 0;
  display: flex;
  justify-content: flex-end;
  padding-top: 12px;
}

.list-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 16px;
}

.selected-info {
  color: #606266;
  font-size: 14px;
}

.dialog-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 16px 24px;
  border-top: 1px solid #ebeef5;
  background-color: #f8f9fa;
}

.footer-buttons {
  display: flex;
  gap: 12px;
}

.column-setting-item {
  margin-bottom: 12px;
}

.cate-cell {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  flex-wrap: wrap;
}

.cate-option {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.cate-option__name {
  min-width: 0;
}

.location-mark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  font-size: 11px;
  font-weight: 600;
  line-height: 1;
  flex-shrink: 0;
}

.location-mark.is-header {
  color: #409eff;
  background: #ecf5ff;
}

.location-mark.is-guest {
  color: #e6a23c;
  background: #fdf6ec;
}

:deep(.el-table) {
  --el-table-border-color: #ebeef5;
  border-radius: 4px;
  overflow: hidden;
}
</style>
