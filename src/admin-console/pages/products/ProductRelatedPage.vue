<template>
  <AdminPageShell>
    <AdminFilterCard>
      <el-form :inline="true">
        <el-form-item label="主商品">
          <el-input v-model="filters.title" placeholder="输入商品标题" clearable />
        </el-form-item>
        <el-form-item label="主商品SKU">
          <el-input v-model="filters.sku" placeholder="输入主商品SKU" clearable />
        </el-form-item>
        <el-form-item label="关联商品SKU">
          <el-input v-model="filters.relatedSku" placeholder="输入关联商品SKU" clearable />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="onSearch">搜索</el-button>
          <el-button @click="onReset">重置</el-button>
          <el-button :disabled="selectedRows.length === 0" @click="handleBatchDelete">批量删除</el-button>
          <el-button @click="handleExportCSV">导出</el-button>
          <el-button type="primary" @click="openAddRelationDialog">新增关联</el-button>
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
      <el-table :data="pager.pageRows.value" style="width: 100%" @selection-change="onSelectionChange" max-height="520">
        <el-table-column type="selection" width="48" align="center" />
        <el-table-column label="主商品图" width="80" align="center">
          <template #default="{ row }">
            <el-image
                :src="row.primaryImage"
                style="width: 40px; height: 40px; border-radius: 4px"
                fit="cover"
                :preview-src-list="[row.primaryImage]"
                preview-teleported
            >
              <template #error>
                <div class="image-placeholder">无图</div>
              </template>
            </el-image>
          </template>
        </el-table-column>
        <el-table-column prop="primaryTitle" label="主商品" min-width="140" align="center" />
        <el-table-column prop="primarySku" label="主商品SKU" min-width="130" align="center" />
        <el-table-column label="关联商品图" width="100" align="center">
          <template #default="{ row }">
            <el-image
                :src="row.relatedImage"
                style="width: 40px; height: 40px; border-radius: 4px"
                fit="cover"
                :preview-src-list="[row.relatedImage]"
                preview-teleported
            >
              <template #error>
                <div class="image-placeholder">无图</div>
              </template>
            </el-image>
          </template>
        </el-table-column>
        <el-table-column prop="relatedTitle" label="关联商品标题" min-width="140" align="center" />
        <el-table-column prop="relatedSku" label="关联商品SKU" min-width="130" align="center" />
        <el-table-column prop="relationType" label="关联类型" width="100" align="center" />
        <el-table-column prop="weight" label="权重" width="80" align="center" />
        <el-table-column prop="updatedAt" label="更新时间" min-width="100" align="center" />
        <el-table-column label="操作" width="120" align="center" fixed="right">
          <template #default="{ row }">
            <AdminTableActions>
              <AdminActionButton variant="danger" @click="handleDelete(row)">删除</AdminActionButton>
            </AdminTableActions>
          </template>
        </el-table-column>
      </el-table>
    </AdminTableCard>

    <!-- 新增关联弹窗 -->
    <el-dialog v-model="dialogVisible" title="新建商品关联" width="1000px" destroy-on-close class="relation-dialog">
      <div class="dialog-body">
        <!-- 顶部提示与通用表单（含主商品搜索 + 关联商品搜索） -->
        <div class="dialog-header-info">
          <el-alert
              v-if="selectedMainProduct"
              :title="`当前主商品“${selectedMainProduct.title}”已关联 ${existingRelatedCount} 个商品，还可添加 ${remainingSlots} 个`"
              type="warning"
              :closable="false"
              show-icon
              class="custom-alert"
          />
          <el-form :model="relationForm" inline class="common-form">
            <el-form-item label="关联类型">
              <el-select v-model="relationForm.relationType" style="width: 150px">
                <el-option label="搭配推荐" value="搭配推荐" />
                <el-option label="替代商品" value="替代商品" />
                <el-option label="互补商品" value="互补商品" />
              </el-select>
            </el-form-item>
            <el-form-item label="主商品">
              <el-input
                  v-model="mainProductSearch"
                  placeholder="搜索 SKU / 商品名称"
                  clearable
                  prefix-icon="Search"
                  style="width: 170px"
              />
            </el-form-item>
            <el-form-item label="关联商品">
              <el-input
                  v-model="relatedProductSearch"
                  placeholder="搜索 SKU / 商品名称"
                  clearable
                  prefix-icon="Search"
                  style="width: 170px"
              />
            </el-form-item>
            <el-form-item label="权重">
              <el-input-number v-model="relationForm.weight" :min="0" :max="100" />
            </el-form-item>
          </el-form>
        </div>

        <!-- 左右双栏选择区 -->
        <div class="selection-area">
          <!-- 主商品栏（最多8个） -->
          <div class="selection-panel main-panel">
            <div class="panel-header">
              <span class="panel-title">选择主商品</span>
              <span class="panel-tip">（单选）</span>
            </div>
            <div class="panel-list no-scrollbar">
              <div
                  v-for="item in filteredMainProducts"
                  :key="item.sku"
                  :class="['product-item', { active: selectedMainProduct?.sku === item.sku, 'is-full': getRelatedCountForMainSku(item.sku) >= 6 }]"
                  @click="selectMainProduct(item)"
              >
                <el-image :src="item.image" class="product-img" fit="cover">
                  <template #error><div class="img-placeholder">无图</div></template>
                </el-image>
                <div class="product-info">
                  <div class="product-title">{{ item.title }}</div>
                  <div class="product-sku">SKU: {{ item.sku }}</div>
                </div>
                <div class="product-badge">
                  <el-tag v-if="getRelatedCountForMainSku(item.sku) >= 6" size="small" type="danger" effect="dark">已达上限</el-tag>
                  <el-tag v-else-if="getRelatedCountForMainSku(item.sku) > 0" size="small" type="info" effect="plain">
                    已关联 {{ getRelatedCountForMainSku(item.sku) }} 个
                  </el-tag>
                </div>
              </div>
              <el-empty v-if="filteredMainProducts.length === 0" description="暂无商品" :image-size="80" />
            </div>
          </div>

          <!-- 关联商品栏（最多8个，已移除外置搜索框） -->
          <div class="selection-panel related-panel">
            <div class="panel-header header-with-actions">
              <div class="header-left">
                <span class="panel-title">选择关联商品</span>
                <span class="panel-tip">（上限6个）</span>
              </div>
              <div class="header-actions">
                <el-button style="max-height: 30px;"  size="small" text type="primary" @click="clearSelectedRelated">清空已选</el-button>
                <span class="selected-count">已选 {{ selectedRelatedProducts.length }} 项</span>
              </div>
            </div>
            <div class="panel-list no-scrollbar">
              <div
                  v-for="item in filteredRelatedProducts"
                  :key="item.sku"
                  :class="[
                  'product-item',
                  { disabled: isRelatedItemDisabled(item) },
                  { selected: isRelatedSelected(item) }
                ]"
                  @click="toggleRelatedSelection(item)"
              >
                <el-image :src="item.image" class="product-img" fit="cover">
                  <template #error><div class="img-placeholder">无图</div></template>
                </el-image>
                <div class="product-info">
                  <div class="product-title">{{ item.title }}</div>
                  <div class="product-sku">SKU: {{ item.sku }}</div>
                </div>
                <el-tag v-if="isRelatedItemDisabled(item)" size="small" type="info" effect="plain">已关联</el-tag>
              </div>
              <el-empty v-if="filteredRelatedProducts.length === 0" description="暂无商品" :image-size="80" />
            </div>
          </div>
        </div>
      </div>

      <template #footer>
        <div class="dialog-footer">
          <el-button @click="dialogVisible = false">取消</el-button>
          <el-button type="primary" :disabled="!canAddRelations" @click="handleAddRelations">
            确认关联
          </el-button>
        </div>
      </template>
    </el-dialog>
  </AdminPageShell>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import AdminPageShell from '@/admin-console/components/AdminPageShell.vue'
import AdminFilterCard from '@/admin-console/components/AdminFilterCard.vue'
import AdminActionButton from '@/admin-console/components/AdminActionButton.vue'
import AdminTableActions from '@/admin-console/components/AdminTableActions.vue'
import AdminTableCard from '@/admin-console/components/AdminTableCard.vue'
import { useAdminPagination } from '@/admin-console/composables/useAdminPagination'

// ---------- 类型定义 ----------
interface RelationItem {
  id: string
  primaryTitle: string
  primarySku: string
  primaryImage: string
  relatedTitle: string
  relatedSku: string
  relatedImage: string
  relationType: string
  weight: number
  updatedAt: string
}

interface MockProduct {
  sku: string
  title: string
  image: string
}

// ---------- 筛选条件 ----------
const filters = ref({
  title: '',
  sku: '',
  relatedSku: '',
})

// ---------- 模拟商品库（带图片）----------
const allProducts = ref<MockProduct[]>([
  { sku: 'WH-1000XM4-B', title: '无线降噪耳机', image: 'https://picsum.photos/id/1/60/60' },
  { sku: 'FIT-TRK-2024', title: '智能运动手环', image: 'https://picsum.photos/id/2/60/60' },
  { sku: 'CASE-BLK', title: '蓝牙耳机保护壳', image: 'https://picsum.photos/id/3/60/60' },
  { sku: 'STRAP-02', title: '运动腕带替换件', image: 'https://picsum.photos/id/4/60/60' },
  { sku: 'CHG-65W', title: '65W快充充电头', image: 'https://picsum.photos/id/5/60/60' },
  { sku: 'PH-STND', title: '手机支架', image: 'https://picsum.photos/id/6/60/60' },
  { sku: 'SPK-PORT', title: '便携蓝牙音箱', image: 'https://picsum.photos/id/7/60/60' },
  { sku: 'USB-CABLE', title: '快充数据线', image: 'https://picsum.photos/id/8/60/60' },
])

// ---------- 模拟关联数据（含图片）----------
const sourceRows = ref<RelationItem[]>([
  {
    id: '1',
    primaryTitle: '无线降噪耳机',
    primarySku: 'WH-1000XM4-B',
    primaryImage: 'https://picsum.photos/id/1/60/60',
    relatedTitle: '蓝牙耳机保护壳',
    relatedSku: 'CASE-BLK',
    relatedImage: 'https://picsum.photos/id/3/60/60',
    relationType: '搭配推荐',
    weight: 95,
    updatedAt: '2026-05-28 10:20',
  },
  {
    id: '2',
    primaryTitle: '智能运动手环',
    primarySku: 'FIT-TRK-2024',
    primaryImage: 'https://picsum.photos/id/2/60/60',
    relatedTitle: '运动腕带替换件',
    relatedSku: 'STRAP-02',
    relatedImage: 'https://picsum.photos/id/4/60/60',
    relationType: '替代商品',
    weight: 82,
    updatedAt: '2026-05-27 16:30',
  },
])

// ---------- 表格选中 ----------
const selectedRows = ref<RelationItem[]>([])

// ---------- 筛选后的数据 ----------
const rows = computed(() =>
    sourceRows.value.filter((row) => {
      const matchTitle = !filters.value.title || row.primaryTitle.includes(filters.value.title.trim())
      const matchSku = !filters.value.sku || row.primarySku.toLowerCase().includes(filters.value.sku.trim().toLowerCase())
      const matchRelatedSku = !filters.value.relatedSku || row.relatedSku.toLowerCase().includes(filters.value.relatedSku.trim().toLowerCase())
      return matchTitle && matchSku && matchRelatedSku
    }),
)

const pager = useAdminPagination(rows)

// ---------- 弹窗相关 ----------
const dialogVisible = ref(false)
const mainProductSearch = ref('')
const relatedProductSearch = ref('')
const selectedMainProduct = ref<MockProduct | null>(null)
const selectedRelatedProducts = ref<MockProduct[]>([])
const filteredMainProducts = ref<MockProduct[]>([])
const filteredRelatedProducts = ref<MockProduct[]>([])

const relationForm = ref({
  relationType: '搭配推荐',
  weight: 80,
})

// 获取某个主商品已关联的不同商品数量（去重）
function getRelatedCountForMainSku(sku: string): number {
  const relations = sourceRows.value.filter(row => row.primarySku === sku)
  const distinctRelatedSkus = new Set(relations.map(r => r.relatedSku))
  return distinctRelatedSkus.size
}

// 当前选中主商品的已有关联数量
const existingRelatedCount = computed(() => {
  if (!selectedMainProduct.value) return 0
  return getRelatedCountForMainSku(selectedMainProduct.value.sku)
})

// 剩余可添加数量
const remainingSlots = computed(() => Math.max(0, 6 - existingRelatedCount.value))

// 判断某个关联商品是否已被当前主商品关联过
function isRelatedItemDisabled(item: MockProduct): boolean {
  if (!selectedMainProduct.value) return false
  return sourceRows.value.some(
      row => row.primarySku === selectedMainProduct.value!.sku && row.relatedSku === item.sku
  )
}

// 判断是否已被选中
function isRelatedSelected(item: MockProduct): boolean {
  return selectedRelatedProducts.value.some(p => p.sku === item.sku)
}

// 刷新主商品列表（支持搜索过滤，最多8个）
function refreshMainProductList() {
  let list = [...allProducts.value]
  const keyword = mainProductSearch.value.trim().toLowerCase()
  if (keyword) {
    list = list.filter(p => p.sku.toLowerCase().includes(keyword) || p.title.toLowerCase().includes(keyword))
  }
  filteredMainProducts.value = list.slice(0, 8)
}

// 刷新关联商品列表（基于当前主商品，排除自身，支持搜索过滤，最多8个）
function refreshRelatedProductList() {
  let list = [...allProducts.value]
  if (selectedMainProduct.value) {
    list = list.filter(p => p.sku !== selectedMainProduct.value!.sku)
  }
  const keyword = relatedProductSearch.value.trim().toLowerCase()
  if (keyword) {
    list = list.filter(p => p.sku.toLowerCase().includes(keyword) || p.title.toLowerCase().includes(keyword))
  }
  filteredRelatedProducts.value = list.slice(0, 8)
}

// 选择主商品（带上限检查）
function selectMainProduct(item: MockProduct) {
  if (getRelatedCountForMainSku(item.sku) >= 6) {
    ElMessage.warning(`该主商品已关联满6个商品，无法继续添加关联`)
    return
  }
  selectedMainProduct.value = item
}

// 切换关联商品选中状态（带上限校验）
function toggleRelatedSelection(item: MockProduct) {
  if (!selectedMainProduct.value) {
    ElMessage.warning('请先选择主商品')
    return
  }
  if (isRelatedItemDisabled(item)) {
    ElMessage.warning('该商品已关联过，不可重复选择')
    return
  }
  const index = selectedRelatedProducts.value.findIndex(p => p.sku === item.sku)
  if (index === -1) {
    if (selectedRelatedProducts.value.length + 1 > remainingSlots.value) {
      ElMessage.warning(`该主商品最多关联6个商品，本次最多还能添加 ${remainingSlots.value} 个`)
      return
    }
    selectedRelatedProducts.value.push(item)
  } else {
    selectedRelatedProducts.value.splice(index, 1)
  }
}

// 清空已选中的关联商品
function clearSelectedRelated() {
  selectedRelatedProducts.value = []
}

// 监听搜索词变化
watch(mainProductSearch, () => refreshMainProductList())
watch(relatedProductSearch, () => refreshRelatedProductList())

// 监听主商品变化，重置关联商品选择、清空关联搜索并刷新列表
watch(selectedMainProduct, () => {
  selectedRelatedProducts.value = []
  relatedProductSearch.value = ''
  refreshRelatedProductList()
})

// 是否可以确认关联
const canAddRelations = computed(() => {
  if (!selectedMainProduct.value) return false
  if (selectedRelatedProducts.value.length === 0) return false
  if (selectedRelatedProducts.value.length > remainingSlots.value) return false
  const hasDisabled = selectedRelatedProducts.value.some(item => isRelatedItemDisabled(item))
  return !hasDisabled
})

// 打开弹窗并重置状态
function openAddRelationDialog() {
  dialogVisible.value = true
  mainProductSearch.value = ''
  relatedProductSearch.value = ''
  selectedMainProduct.value = null
  selectedRelatedProducts.value = []
  relationForm.value = {
    relationType: '搭配推荐',
    weight: 80,
  }
  refreshMainProductList()
  refreshRelatedProductList()
}

// 新增多条关联记录
function handleAddRelations() {
  if (!selectedMainProduct.value) {
    ElMessage.warning('请选择主商品')
    return
  }
  if (selectedRelatedProducts.value.length === 0) {
    ElMessage.warning('请至少选择一个关联商品')
    return
  }

  const mainProduct = selectedMainProduct.value
  const newRelations: RelationItem[] = []
  const now = new Date()
  const formattedDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`

  if (selectedRelatedProducts.value.length + existingRelatedCount.value > 6) {
    ElMessage.warning(`该主商品最多关联6个商品，当前已关联 ${existingRelatedCount.value} 个，本次最多可选 ${remainingSlots.value} 个`)
    return
  }

  const duplicateItems = selectedRelatedProducts.value.filter(item => isRelatedItemDisabled(item))
  if (duplicateItems.length > 0) {
    const duplicateSkus = duplicateItems.map(i => i.sku).join(', ')
    ElMessage.warning(`以下商品已经关联过，无法重复添加：${duplicateSkus}`)
    return
  }

  for (const related of selectedRelatedProducts.value) {
    const newId = Date.now().toString() + Math.random().toString(36).substring(2, 6)
    newRelations.push({
      id: newId,
      primaryTitle: mainProduct.title,
      primarySku: mainProduct.sku,
      primaryImage: mainProduct.image,
      relatedTitle: related.title,
      relatedSku: related.sku,
      relatedImage: related.image,
      relationType: relationForm.value.relationType,
      weight: relationForm.value.weight,
      updatedAt: formattedDate,
    })
  }

  sourceRows.value.unshift(...newRelations)
  dialogVisible.value = false
  pager.pageNum.value = 1
  ElMessage.success(`成功添加 ${newRelations.length} 条关联关系`)
}

// ---------- 删除操作 ----------
function handleDelete(row: RelationItem) {
  ElMessageBox.confirm(`确认删除关联关系 “${row.primaryTitle} → ${row.relatedTitle}” 吗？`, '删除确认', {
    confirmButtonText: '确认删除',
    cancelButtonText: '取消',
    type: 'warning',
  })
      .then(() => {
        const index = sourceRows.value.findIndex((item) => item.id === row.id)
        if (index !== -1) {
          sourceRows.value.splice(index, 1)
          selectedRows.value = selectedRows.value.filter((selected) => selected.id !== row.id)
          if (pager.pageRows.value.length === 0 && pager.pageNum.value > 1) {
            pager.pageNum.value -= 1
          }
          ElMessage.success('删除成功')
        }
      })
      .catch(() => {})
}

function handleBatchDelete() {
  if (selectedRows.value.length === 0) {
    ElMessage.warning('请至少选择一条记录')
    return
  }
  const idsToDelete = selectedRows.value.map((item) => item.id)
  ElMessageBox.confirm(`确认删除 ${selectedRows.value.length} 条关联关系吗？`, '批量删除确认', {
    confirmButtonText: '确认删除',
    cancelButtonText: '取消',
    type: 'warning',
  })
      .then(() => {
        sourceRows.value = sourceRows.value.filter((item) => !idsToDelete.includes(item.id))
        selectedRows.value = []
        if (pager.pageRows.value.length === 0 && pager.pageNum.value > 1) {
          pager.pageNum.value -= 1
        }
        ElMessage.success('批量删除成功')
      })
      .catch(() => {})
}

// ---------- CSV 导出 ----------
function handleExportCSV() {
  let dataToExport = rows.value
  if (selectedRows.value.length > 0) {
    dataToExport = selectedRows.value
    ElMessage.info(`将导出已选中的 ${selectedRows.value.length} 条记录`)
  } else {
    if (dataToExport.length === 0) {
      ElMessage.warning('无数据可导出')
      return
    }
    ElMessage.info(`将导出当前筛选结果共 ${dataToExport.length} 条记录`)
  }

  const columns = [
    { label: '主商品标题', prop: 'primaryTitle' },
    { label: '主商品SKU', prop: 'primarySku' },
    { label: '主商品图片', prop: 'primaryImage' },
    { label: '关联商品标题', prop: 'relatedTitle' },
    { label: '关联商品SKU', prop: 'relatedSku' },
    { label: '关联商品图片', prop: 'relatedImage' },
    { label: '关联类型', prop: 'relationType' },
    { label: '权重', prop: 'weight' },
    { label: '更新时间', prop: 'updatedAt' },
  ]

  const headers = columns.map((col) => col.label).join(',')
  const rowsData = dataToExport.map((row) =>
      columns
          .map((col) => {
            let value = row[col.prop as keyof RelationItem]
            if (value !== undefined && value !== null) {
              value = String(value)
              if (value.includes(',') || value.includes('"') || value.includes('\n')) {
                value = `"${value.replace(/"/g, '""')}"`
              }
            } else {
              value = ''
            }
            return value
          })
          .join(','),
  )

  const csvContent = [headers, ...rowsData].join('\n')
  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' })
  const link = document.createElement('a')
  const url = URL.createObjectURL(blob)
  link.href = url
  link.setAttribute('download', `商品关联导出_${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.csv`)
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
  ElMessage.success('导出成功')
}

// ---------- 其他交互 ----------
function onSelectionChange(selection: RelationItem[]) {
  selectedRows.value = selection
}

function onSearch() {
  pager.resetPage()
  ElMessage.success(`查询完成，共 ${pager.total.value} 条`)
}

function onReset() {
  filters.value = { title: '', sku: '', relatedSku: '' }
  pager.resetPage()
  ElMessage.success('筛选条件已重置')
}
</script>

<style scoped>
/* 表格图片占位 */
.image-placeholder {
  width: 40px;
  height: 40px;
  background-color: #f5f7fa;
  color: #909399;
  font-size: 13px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 4px;
  margin: 0 auto;
}

/* 弹窗整体样式优化 */
.relation-dialog :deep(.el-dialog__body) {
  padding: 20px 24px;
  background: #f8fafc;
}

.relation-dialog :deep(.el-dialog__header) {
  border-bottom: 2px solid #e2e8f0;
  padding-bottom: 16px;
  margin-bottom: 0;
  background: #ffffff;
  border-radius: 12px 12px 0 0;
}

.relation-dialog :deep(.el-dialog__title) {
  font-size: 16px;
  font-weight: 600;
  color: #0f172a;
}

/* 头部提示区域 - 橙色文本 */
.dialog-header-info {
  background: #fffaf0;
  padding: 16px 20px;
  border-radius: 12px;
  margin-bottom: 8px;
  border-left: 4px solid #f97316;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
}

.custom-alert :deep(.el-alert__title) {
  color: #ea580c;
  font-weight: 500;
}

.custom-alert :deep(.el-alert--warning) {
  background-color: #fff7ed;
  border: none;
}

/* 顶部表单：四项并排（关联类型、权重、主商品搜索、关联商品搜索） */
.common-form {
  display: flex;

  border-radius: 12px;
}

.common-form .el-form-item {
  margin-bottom: 0;
}

.common-form .el-input,
.common-form .el-input-number,
.common-form .el-select {
  width: 140px;
}

.common-form .el-form-item:last-child .el-input {
  width: 170px;
}

.selection-area {
  display: flex;
  gap: 24px;
  min-height: auto;
}

.selection-panel {
  flex: 1;
  border-radius: 16px;
  background: #ffffff;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.06);
  transition: all 0.2s;
}

/* 主商品栏样式 */
.main-panel {
  border: 1px solid #e0f2fe;
  background: #fefefe;
}

.main-panel .panel-header {
  background: linear-gradient(90deg, #f0f9ff 0%, #ffffff 100%);
  border-bottom: 2px solid #bae6fd;
}

/* 关联商品栏样式 */
.related-panel {
  border: 1px solid #dcfce7;
  background: #fefefe;
}

.related-panel .panel-header {
  background: linear-gradient(90deg, #f0fdf4 0%, #ffffff 100%);
  border-bottom: 2px solid #bbf7d0;
}

.panel-header {
  padding: 12px 18px;
  font-weight: 600;
  display: flex;
  align-items: baseline;
  gap: 8px;
}

/* 带操作按钮的头部（关联商品栏） */
.header-with-actions {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.header-left {
  display: flex;
  align-items: baseline;
  gap: 8px;
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 12px;
}

/* 清空已选按钮字体白色 */
.header-actions .el-button--text {
  color: #ffffff !important;
  background-color: rgba(0, 0, 0, 0.15);
  border-radius: 4px;
  padding: 4px 8px;
  transition: background-color 0.2s;
}

.header-actions .el-button--text:hover {
  color: #f0f0f0 !important;
  background-color: rgba(0, 0, 0, 0.25);
}

.panel-title {
  font-size: 14px;
  color: #1e293b;
}

.panel-tip {
  font-size: 13px;
  color: #64748b;
  font-weight: normal;
  background: #f1f5f9;
  padding: 2px 8px;
  border-radius: 20px;
}

.selected-count {
  color: #059669;
  font-weight: 500;
  background: #ecfdf5;
  padding: 4px 10px;
  border-radius: 20px;
  font-size: 13px;
}

/* 去除滚动条，列表高度自适应 */
.panel-list.no-scrollbar {
  overflow-y: visible;
  max-height: none;
  padding: 8px 0;
}

.panel-list {
  flex: 1;
  overflow-y: visible;
  max-height: none;
}

/* 商品项样式 */
.product-item {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 12px 18px;
  cursor: pointer;
  transition: all 0.2s ease;
  border-bottom: 1px solid #f1f5f9;
}

.product-item:hover {
  background-color: #f8fafc;
}

/* 主商品选中高亮 */
.main-panel .product-item.active {
  background: linear-gradient(90deg, #e0f2fe 0%, #ffffff 100%);
  border-left: 4px solid #0284c7;
}

/* 关联商品选中高亮 */
.related-panel .product-item.selected {
  background: linear-gradient(90deg, #dcfce7 0%, #ffffff 100%);
  border-left: 4px solid #10b981;
}

.product-item.disabled {
  background-color: #f9fafb;
  cursor: not-allowed;
  opacity: 0.6;
}

.product-item.is-full {
  background-color: #fef2f2;
  cursor: not-allowed;
  opacity: 0.8;
  border-left: 3px solid #ef4444;
}

.product-img {
  width: 48px;
  height: 48px;
  border-radius: 10px;
  object-fit: cover;
  flex-shrink: 0;
  background: #f1f5f9;
  border: 1px solid #e2e8f0;
}

.img-placeholder {
  width: 48px;
  height: 48px;
  background-color: #f1f5f9;
  color: #94a3b8;
  font-size: 13px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 10px;
}

.product-info {
  flex: 1;
  min-width: 0;
}

.product-title {
  font-size: 14px;
  color: #0f172a;
  font-weight: 500;
  margin-bottom: 5px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.product-sku {
  font-size: 13px;
  color: #64748b;
  font-family: monospace;
}

.product-badge {
  flex-shrink: 0;
}

/* 底部按钮区域 */

.dialog-footer {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
  padding-top: 16px;
  border-top: 1px solid #e2e8f0;
  margin-top: 8px;
}

/* 确认关联按钮 - 已移除 hover 上浮效果，保留基本样式 */
.dialog-footer .el-button--primary {
  color: #ffffff !important;
}
</style>