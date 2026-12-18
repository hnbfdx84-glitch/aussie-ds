<script setup lang="ts">
import {computed, ref, reactive, onMounted} from 'vue'
import { ElMessage } from 'element-plus'
import {CopyDocument} from '@element-plus/icons-vue'
import AdminPageShell from '@/admin-console/components/AdminPageShell.vue'
import AdminFilterCard from '@/admin-console/components/AdminFilterCard.vue'
import AdminActionButton from '@/admin-console/components/AdminActionButton.vue'
import AdminTableActions from '@/admin-console/components/AdminTableActions.vue'
import AdminTableCard from '@/admin-console/components/AdminTableCard.vue'
import AdminStatusTag from '@/admin-console/components/AdminStatusTag.vue'

import {categoryList, type SkuCategory, update, add, deleteCategory} from "@/admin-console/api/skuCategory.ts";
import type {ApiResult} from "@/types/api.ts";
import {copyToClipboard} from '@/utils/clipboard'

interface CategoryNode {
  id: string
  name: string
  visible: boolean
  sort: number
  children?: CategoryNode[]
}

const categorys = ref<SkuCategory[]>( [])

async function queryCategoryList(){
  let res: ApiResult<SkuCategory[]>  = await categoryList({cateName: filters.value.cateName, enableFlag: filters.value.enableFlag})
  categorys.value = res.data;
}


onMounted(()=>{

  queryCategoryList();


})


// 递归排序
function sortTreeChildren(node: CategoryNode) {
  if (node.children?.length) {
    node.children.sort((a, b) => a.sort - b.sort)
    node.children.forEach(child => sortTreeChildren(child))
  }
}
function sortWholeTree(tree: CategoryNode[]) {
  tree.sort((a, b) => a.sort - b.sort)
  tree.forEach(node => sortTreeChildren(node))
}

const tree = ref<CategoryNode[]>([
  {
    id: '1', name: '家居园艺', visible: true, sort: 10,
    children: [
      { id: '1-1', name: '收纳整理', visible: true, sort: 1 },
      { id: '1-2', name: '厨房用品', visible: true, sort: 2 },
    ],
  },
  {
    id: '2', name: '玩具', visible: true, sort: 20,
    children: [
      { id: '2-1', name: '益智拼图', visible: true, sort: 1 },
      { id: '2-2', name: '遥控玩具', visible: false, sort: 2 },
    ],
  },
  { id: '3', name: '时尚箱包', visible: true, sort: 30 },
  { id: '4', name: '宠物', visible: true, sort: 40 },
])
sortWholeTree(tree.value)

const filters = ref({ cateName: '', enableFlag: null })

// 递归过滤树（保留匹配的节点及子孙）
const filteredTree = computed(() => {
  const nameFilter = filters.value.cateName.trim()
  const visibleFilter = filters.value.enableFlag
  function filterNode(node: CategoryNode): CategoryNode | null {
    const filteredChildren = node.children
        ?.map(child => filterNode(child))
        .filter((c): c is CategoryNode => c !== null) ?? []
    const selfMatch = (!nameFilter || node.name.includes(nameFilter)) &&
        (!visibleFilter ||
            (visibleFilter === 'show' && node.visible) ||
            (visibleFilter === 'hide' && !node.visible))
    if (selfMatch || filteredChildren.length) {
      return { ...node, children: filteredChildren }
    }
    return null
  }
  return tree.value.map(node => filterNode(node)).filter((n): n is CategoryNode => n !== null)
})

// 弹窗控制
const addTopDialogVisible = ref(false)
const editDialogVisible = ref(false)
const addSubDialogVisible = ref(false)
const batchSortDialogVisible = ref(false)

// 表单数据
const addTopForm = reactive({ id:0,parentId: 0, cateName: '', sortIndex: 0, enableFlag: 0 })
const editForm = reactive({ id: 0, cateName: '', sortIndex: 0, enableFlag: 0 })
const addSubForm = reactive({id:0, parentId: 0, cateName: '', sortIndex: 0, enableFlag: 0 })

// 批量排序数据
const flatNodesForSort = ref<Array<{ id: string, name: string, sort: number, path: string }>>([])
const batchSortEditList = ref<Array<{ id: string, sort: number }>>([])
// 批量排序弹窗中的搜索关键词
const sortSearchKeyword = ref('')







// 添加顶级分类
function handleAddTop() {
  addTopForm.cateName = ''
  addTopForm.sortIndex = 0
  addTopForm.enableFlag = 1
  addTopDialogVisible.value = true
}
async function confirmAddTop() {
  if (!addTopForm.cateName || !addTopForm.cateName.trim()) return ElMessage.warning('请输入分类名称')
  await add(addTopForm);
  addTopDialogVisible.value = false
  await queryCategoryList();
  ElMessage.success('添加成功')
}

// 编辑分类
function handleEdit(row: SkuCategory) {
  editForm.cateName = row.cateName
  editForm.id = row.id
  editForm.enableFlag = row.enableFlag
  editForm.sortIndex = row.sortIndex || 0
  editDialogVisible.value = true
}

async function confirmEdit() {
  if (!editForm.cateName.trim()) return ElMessage.warning('请输入分类名称')
  await update(editForm);
  await queryCategoryList()
  editDialogVisible.value = false
}

// 新增子类
function handleAddSub(row: SkuCategory) {
  addSubForm.parentId = row.id
  addSubForm.cateName = ''
  addSubForm.sortIndex = 0
  addSubForm.enableFlag = 1
  addSubDialogVisible.value = true
}
async function confirmAddSub() {
  if (!addSubForm.cateName.trim()) return ElMessage.warning('请输入子类名称')
  await add(addSubForm);
  await queryCategoryList();
  addSubDialogVisible.value = false
}

// 删除分类（增加子类数量提示）
async function handleDelete(row: SkuCategory) {
  if (!row.id) return ElMessage.warning('请选择要删除的记录')
  await deleteCategory(row);
  await queryCategoryList()
}

// 叶子节点（无子类）才展示复制入口
function isLeafNode(row: SkuCategory): boolean {
  return !row.childrenList || row.childrenList.length === 0
}

// 递归查找分类全路径（如：家居园艺 > 收纳整理）
function findCategoryPath(nodes: SkuCategory[], id: number, trail: string[] = []): string | null {
  for (const node of nodes) {
    const currentTrail = [...trail, node.cateName]
    if (node.id === id) return currentTrail.join('/')
    if (node.childrenList?.length) {
      const found = findCategoryPath(node.childrenList, id, currentTrail)
      if (found) return found
    }
  }
  return null
}

// 复制分类全路径
async function handleCopyPath(row: SkuCategory) {
  if (!row.id) return ElMessage.warning('请选择要复制的记录')
  const path = findCategoryPath(categorys.value, row.id)
  if (!path) return ElMessage.warning('未找到该分类')
  try {
    await copyToClipboard(path)
    ElMessage.success(`已复制：${path}`)
  } catch {
    ElMessage.error('复制失败')
  }
}

// 批量排序
function openBatchSort() {
  const flatList: Array<{ id: string, name: string, sort: number, path: string }> = []
  function flatten(node: CategoryNode, parentPath = '') {
    const path = parentPath ? `${parentPath} > ${node.name}` : node.name
    flatList.push({ id: node.id, name: node.name, sort: node.sort, path })
    node.children?.forEach(child => flatten(child, path))
  }
  tree.value.forEach(root => flatten(root))
  flatNodesForSort.value = flatList
  batchSortEditList.value = flatList.map(item => ({ id: item.id, sort: item.sort }))
  sortSearchKeyword.value = '' // 重置搜索
  batchSortDialogVisible.value = true
}

function onSearch() {
  queryCategoryList()
}
function onReset() {
  filters.value = { cateName: '', enableFlag: null }
  queryCategoryList();
}
</script>

<template>
  <AdminPageShell>
    <AdminFilterCard>
      <el-form :inline="true" class="filter-form">
        <el-form-item label="类目名称">
          <el-input v-model="filters.cateName" placeholder="输入类目名称" clearable />
        </el-form-item>
        <el-form-item label="显示状态">
          <el-select v-model="filters.enableFlag" placeholder="全部" style="width: 160px" clearable>
            <el-option label="显示" value="1" />
            <el-option label="隐藏" value="0" />
          </el-select>
        </el-form-item>
        <el-form-item>
          <!-- 搜索、重置、批量排序、添加分类 四个按钮连续排列 -->
          <el-button type="primary" @click="onSearch">搜索</el-button>
          <el-button @click="onReset">重置</el-button>
          <el-button type="primary" @click="handleAddTop">添加分类</el-button>
        </el-form-item>
      </el-form>
    </AdminFilterCard>

    <AdminTableCard :show-pagination="false">
      <el-table
        row-key="id"
        :data="categorys"
        :tree-props="{ children: 'childrenList' }"
        max-height="520"
      >
        <el-table-column prop="cateName" label="名称" min-width="260">
          <template #default="{ row }">
            <span class="cate-name-cell">
              <span>{{ row.cateName }}</span>
              <el-tooltip v-if="isLeafNode(row)" content="复制全路径" placement="top">
                <el-icon class="cate-copy-icon" @click.stop="handleCopyPath(row)"><CopyDocument /></el-icon>
              </el-tooltip>
            </span>
          </template>
        </el-table-column>
        <el-table-column label="是否显示" width="140">
          <template #default="{ row }">
            <AdminStatusTag :text="row.enableFlag ? '显示' : '隐藏'" :type="row.enableFlag ? 'success' : 'info'" />
          </template>
        </el-table-column>
        <el-table-column prop="sortIndex" label="排序" width="120" />
        <el-table-column label="操作" width="320" align="center">
          <template #default="{ row }">
            <AdminTableActions>
              <AdminActionButton @click="handleEdit(row)">编辑</AdminActionButton>
              <AdminActionButton variant="info" @click="handleAddSub(row)">新增子类</AdminActionButton>
              <AdminActionButton variant="danger" @click="handleDelete(row)">删除</AdminActionButton>
            </AdminTableActions>
          </template>
        </el-table-column>
      </el-table>
    </AdminTableCard>

    <!-- 添加顶级分类弹窗 -->
    <el-dialog v-model="addTopDialogVisible" title="添加分类" width="500px">
      <el-form :model="addTopForm" label-width="80px">
        <el-form-item label="分类名称" required><el-input v-model="addTopForm.cateName" /></el-form-item>
        <el-form-item label="排序值"><el-input-number v-model="addTopForm.sortIndex" :min="0" /></el-form-item>
        <el-form-item label="是否显示"><el-switch :active-value="1" :inactive-value="0" active-text="显示" inactive-text="隐藏" v-model="addTopForm.enableFlag" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="addTopDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="confirmAddTop">确定</el-button>
      </template>
    </el-dialog>

    <!-- 编辑分类弹窗 -->
    <el-dialog v-model="editDialogVisible" title="编辑分类" width="500px">
      <el-form :model="editForm" label-width="80px">
        <el-form-item label="分类名称" required><el-input v-model="editForm.cateName" /></el-form-item>
        <el-form-item label="排序值"><el-input-number v-model="editForm.sortIndex" :min="0" /></el-form-item>
        <el-form-item label="是否显示"><el-switch :active-value="1" :inactive-value="0" active-text="显示" inactive-text="隐藏" v-model="editForm.enableFlag" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="editDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="confirmEdit">保存</el-button>
      </template>
    </el-dialog>

    <!-- 新增子类弹窗 -->
    <el-dialog v-model="addSubDialogVisible" title="新增子类" width="500px">
      <el-form :model="addSubForm" label-width="80px">
        <el-form-item label="子类名称" required><el-input v-model="addSubForm.cateName" /></el-form-item>
        <el-form-item label="排序值"><el-input-number v-model="addSubForm.sortIndex" :min="0" /></el-form-item>
        <el-form-item label="是否显示"><el-switch :active-value="1" :inactive-value="0" active-text="显示" inactive-text="隐藏"  v-model="addSubForm.enableFlag" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="addSubDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="confirmAddSub">确定</el-button>
      </template>
    </el-dialog>

  </AdminPageShell>
</template>

<style scoped>
.filter-form {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}
.filter-form .el-form-item {
  margin-bottom: 0;
}
:deep(.el-table__row:hover) {
  background-color: var(--el-fill-color-light);
}
.cate-name-cell {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  vertical-align: middle;
}
.cate-copy-icon {
  flex-shrink: 0;
  color: var(--el-color-primary);
  cursor: pointer;
}
.cate-copy-icon:hover {
  opacity: 0.75;
}
:deep(.el-dialog) {
  border-radius: 12px;
}
</style>