<script setup lang="ts">
import {computed, nextTick, onMounted, reactive, ref, watch} from 'vue'
import {ElMessage, ElMessageBox, type FormInstance, type FormRules} from 'element-plus'
import AdminPageShell from '@/admin-console/components/AdminPageShell.vue'
import AdminActionButton from '@/admin-console/components/AdminActionButton.vue'
import AdminTableActions from '@/admin-console/components/AdminTableActions.vue'
import AdminFilterCard from '@/admin-console/components/AdminFilterCard.vue'
import {useUserStore} from '@/stores/user'
import type {AdminMenuNode, AdminPermissionNode} from '@/admin-console/api/auth'
import {type AdminMenuForm, createMenu as addMenu, deleteMenu, fetchMenuTree, updateMenu,} from '@/admin-console/api/menu'
import {type AdminPermissionForm, createPermission, deletePermission, updatePermission,} from '@/admin-console/api/permission'

const userStore = useUserStore()
const loading = ref(false)
const savingMenu = ref(false)
const savingPermission = ref(false)
const menuData = ref<AdminMenuNode[]>([])
const selectedMenuId = ref<number | null>(null)
const query = reactive({
  name: '',
  path: '',
  component: '',
})

const iconOptions = ['DataBoard', 'Goods', 'Promotion', 'Tickets', 'Document', 'Money', 'User', 'Headset', 'Lock', 'Setting']
const menuTypeOptions = [
  { label: '目录', value: 'CATALOG' },
  { label: '菜单', value: 'MENU' },
]

const menuDialogVisible = ref(false)
const menuDialogMode = ref<'add' | 'edit'>('add')
const menuFormRef = ref<FormInstance>()
const menuForm = reactive<AdminMenuForm>({
  id: undefined,
  parentId: null,
  name: '',
  path: '',
  component: '',
  icon: '',
  sort: 0,
  visible: true,
  redirect: '',
  type: 'CATALOG',
})
const currentMenuLabel = ref('')

const permissionDialogVisible = ref(false)
const permissionDialogMode = ref<'add' | 'edit'>('add')
const permissionFormRef = ref<FormInstance>()
const permissionForm = reactive<AdminPermissionForm>({
  id: undefined,
  menuId: undefined,
  name: '',
  urlPerm: '',
  btnPerm: '',
})
const currentPermissionMenuLabel = ref('')

const menuRules: FormRules = {
  name: [{ required: true, message: '请输入名称', trigger: 'blur' }],
  type: [{ required: true, message: '请选择类型', trigger: 'change' }],
  sort: [{ required: true, message: '请输入排序', trigger: 'blur' }],
}

const permissionRules: FormRules = {
  name: [{ required: true, message: '请输入权限名称', trigger: 'blur' }],
  btnPerm: [{ required: true, message: '请输入按钮权限标识', trigger: 'blur' }],
}

function validateMenuField(requiredMessage: string) {
  return (_rule: unknown, value: string, callback: (error?: Error) => void) => {
    if (menuForm.type === 'MENU' && !String(value ?? '').trim()) {
      callback(new Error(requiredMessage))
      return
    }
    callback()
  }
}

menuRules.path = [{ validator: validateMenuField('请输入路由地址'), trigger: 'blur' }]
menuRules.component = [{ validator: validateMenuField('请输入前端组件标识'), trigger: 'blur' }]

function findMenuById(nodes: AdminMenuNode[], targetId: number | null): AdminMenuNode | null {
  if (!targetId) return null

  for (const node of nodes) {
    if (node.id === targetId) return node
    const child = node.children?.length ? findMenuById(node.children, targetId) : null
    if (child) return child
  }

  return null
}

function findParentMenu(nodes: AdminMenuNode[], targetId: number | null): AdminMenuNode | null {
  if (!targetId) return null

  for (const node of nodes) {
    if (node.children?.some((child) => child.id === targetId)) return node
    const parent = node.children?.length ? findParentMenu(node.children, targetId) : null
    if (parent) return parent
  }

  return null
}

function findFirstNodeId(nodes: AdminMenuNode[]): number | null {
  for (const node of nodes) {
    if (node.id) return node.id
    const childId = node.children?.length ? findFirstNodeId(node.children) : null
    if (childId) return childId
  }
  return null
}

function findFirstMenuId(nodes: AdminMenuNode[]): number | null {
  for (const node of nodes) {
    if (node.type === 'MENU' && node.id) return node.id
    const childId = node.children?.length ? findFirstMenuId(node.children) : null
    if (childId) return childId
  }
  return findFirstNodeId(nodes)
}

const displayMenus = computed(() => menuData.value)
const selectedMenu = computed(() => findMenuById(menuData.value, selectedMenuId.value))
const selectedMenuParent = computed(() => findParentMenu(menuData.value, selectedMenuId.value))
const selectedMenuPermissions = computed(() => selectedMenu.value?.permissions ?? [])

function syncSelectedMenu(nodes = displayMenus.value) {
  if (!nodes.length) {
    selectedMenuId.value = null
    return
  }

  if (selectedMenuId.value && findMenuById(nodes, selectedMenuId.value)) return
  selectedMenuId.value = findFirstMenuId(nodes)
}

watch(displayMenus, (nodes) => {
  syncSelectedMenu(nodes)
}, { immediate: true })

watch(() => menuDialogVisible.value, (visible) => {
  if (!visible) return
  void nextTick(() => {
    menuFormRef.value?.clearValidate()
  })
})

watch(() => menuForm.type, (type) => {
  if (type !== 'CATALOG' || !menuDialogVisible.value) return
  void nextTick(() => {
    menuFormRef.value?.clearValidate(['path', 'component'])
  })
})

function resetMenuForm() {
  menuForm.id = undefined
  menuForm.parentId = null
  menuForm.name = ''
  menuForm.path = ''
  menuForm.component = ''
  menuForm.icon = ''
  menuForm.sort = 0
  menuForm.visible = true
  menuForm.redirect = ''
  menuForm.type = 'CATALOG'
  currentMenuLabel.value = ''
}

function openAddRootDialog(type: 'CATALOG' | 'MENU') {
  resetMenuForm()
  menuDialogMode.value = 'add'
  menuForm.type = type
  menuDialogVisible.value = true
}

function openAddChildDialog(parent: AdminMenuNode, type: 'CATALOG' | 'MENU') {
  resetMenuForm()
  menuDialogMode.value = 'add'
  menuForm.parentId = parent.id ?? null
  menuForm.type = type
  currentMenuLabel.value = parent.name || ''
  menuDialogVisible.value = true
}

function openEditMenuDialog(row: AdminMenuNode) {
  menuDialogMode.value = 'edit'
  menuForm.id = row.id
  menuForm.parentId = row.parentId ?? null
  menuForm.name = row.name || ''
  menuForm.path = row.path || ''
  menuForm.component = row.component || ''
  menuForm.icon = row.icon || ''
  menuForm.sort = row.sort ?? 0
  menuForm.visible = row.visible ?? true
  menuForm.redirect = row.redirect || ''
  menuForm.type = row.type || 'CATALOG'
  currentMenuLabel.value = ''
  menuDialogVisible.value = true
}

function openAddPermissionDialog(menu: AdminMenuNode) {
  if (menu.type !== 'MENU') return

  permissionDialogMode.value = 'add'
  permissionForm.id = undefined
  permissionForm.menuId = menu.id
  permissionForm.name = ''
  permissionForm.urlPerm = ''
  permissionForm.btnPerm = ''
  currentPermissionMenuLabel.value = menu.name || ''
  permissionDialogVisible.value = true
}

function openEditPermissionDialog(menu: AdminMenuNode, permission: AdminPermissionNode) {
  if (menu.type !== 'MENU') return

  permissionDialogMode.value = 'edit'
  permissionForm.id = permission.id
  permissionForm.menuId = menu.id
  permissionForm.name = permission.name || ''
  permissionForm.urlPerm = permission.urlPerm || ''
  permissionForm.btnPerm = permission.btnPerm || ''
  currentPermissionMenuLabel.value = menu.name || ''
  permissionDialogVisible.value = true
}

async function loadMenus() {
  loading.value = true
  try {
    menuData.value = await fetchMenuTree({
      name: query.name.trim() || undefined,
      path: query.path.trim() || undefined,
      component: query.component.trim() || undefined,
    })
  } finally {
    loading.value = false
  }
}

async function submitMenu() {
  await menuFormRef.value?.validate()

  savingMenu.value = true
  try {
    const payload: AdminMenuForm = {
      ...menuForm,
      sort: Number(menuForm.sort || 0),
      visible: Boolean(menuForm.visible),
    }
    if (menuDialogMode.value === 'add') {
      await addMenu(payload)
      ElMessage.success('菜单添加成功')
    } else {
      await updateMenu(payload)
      ElMessage.success('菜单更新成功')
    }
    menuDialogVisible.value = false
    await loadMenus()
    try {
      await userStore.refreshAdminMenus()
    } catch {
      // 菜单已保存；刷新会话失败时下次进入后台会重新注册
    }
  } finally {
    savingMenu.value = false
  }
}

async function submitPermission() {
  await permissionFormRef.value?.validate()
  savingPermission.value = true
  try {
    const payload: AdminPermissionForm = { ...permissionForm }
    if (permissionDialogMode.value === 'add') {
      await createPermission(payload)
      ElMessage.success('按钮权限添加成功')
    } else {
      await updatePermission(payload)
      ElMessage.success('按钮权限更新成功')
    }
    permissionDialogVisible.value = false
    await loadMenus()
  } finally {
    savingPermission.value = false
  }
}

async function handleDeleteMenu(row: AdminMenuNode) {
  if (!row.id) return
  try {
    await ElMessageBox.confirm(`确认删除「${row.name}」吗？`, '删除确认', { type: 'warning' })
    await deleteMenu(row.id)
    ElMessage.success('删除成功')
    await loadMenus()
    try {
      await userStore.refreshAdminMenus()
    } catch {
      // 菜单已删除；刷新会话失败时下次进入后台会重新注册
    }
  } catch {
    ElMessage.info('已取消删除')
  }
}

async function handleDeletePermission(menu: AdminMenuNode, permission: AdminPermissionNode) {
  if (!permission.id) return
  try {
    await ElMessageBox.confirm(`确认删除菜单「${menu.name}」下的按钮权限「${permission.name}」吗？`, '删除确认', { type: 'warning' })
    await deletePermission(permission.id)
    ElMessage.success('删除成功')
    await loadMenus()
  } catch {
    ElMessage.info('已取消删除')
  }
}

function handleTreeNodeClick(data: AdminMenuNode) {
  if (!data.id) return
  selectedMenuId.value = data.id
}

function onSearch() {
  void loadMenus()
}

function onReset() {
  query.name = ''
  query.path = ''
  query.component = ''
  void loadMenus()
}

function can(code: string) {
  return userStore.hasAdminPermission(code)
}

onMounted(() => {
  void loadMenus()
})
</script>

<template>
  <AdminPageShell>
    <AdminFilterCard>
      <el-form class="tree-filter" :inline="true" @submit.prevent>
        <el-form-item label="名称">
          <el-input v-model="query.name" placeholder="输入目录/菜单名称" clearable />
        </el-form-item>
        <el-form-item label="路由">
          <el-input v-model="query.path" placeholder="输入路由地址" clearable />
        </el-form-item>
        <el-form-item label="组件">
          <el-input v-model="query.component" placeholder="输入前端组件标识" clearable />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="onSearch">搜索</el-button>
          <el-button @click="onReset">重置</el-button>
          <el-button v-if="can('menu:add')" type="primary" @click="openAddRootDialog('CATALOG')">新增</el-button>
        </el-form-item>
      </el-form>
    </AdminFilterCard>

    <div class="permission-layout">
      <el-card class="permission-layout__tree" shadow="never" v-loading="loading">
        <template #header>
          <div class="panel-header">
            <div>
              <strong>菜单树</strong>
              <span>点击菜单查看详情，目录只用于展开分组</span>
            </div>
          </div>
        </template>

        <div class="tree-scroll">
          <el-tree
            :data="displayMenus"
            node-key="id"
            highlight-current
            default-expand-all
            :current-node-key="selectedMenuId ?? undefined"
            :expand-on-click-node="false"
            :props="{ children: 'children', label: 'name' }"
            @node-click="handleTreeNodeClick"
          >
            <template #default="{ data }">
              <div class="tree-node" :class="{ 'tree-node--active': selectedMenuId === data.id }">
                <div class="tree-node__main">
                  <span class="tree-node__title">{{ data.name }}</span>
                  <el-tag size="small" :type="data.type === 'MENU' ? 'success' : 'warning'">
                    {{ data.type === 'MENU' ? '菜单' : '目录' }}
                  </el-tag>
                </div>
                <div class="tree-node__meta">
                  <span>{{ data.path || '无路由' }}</span>
                  <span v-if="data.type === 'MENU'">{{ data.permissions?.length ?? 0 }} 个按钮</span>
                  <span v-else>{{ data.children?.length ?? 0 }} 个子级</span>
                </div>
              </div>
            </template>
          </el-tree>
        </div>
      </el-card>

      <el-card class="permission-layout__detail" shadow="never">
        <template #header>
          <div class="detail-header">
            <div>
              <strong>{{ selectedMenu?.name || '请选择左侧菜单节点' }}</strong>
              <span v-if="selectedMenu">
                {{ selectedMenu.type === 'MENU' ? '菜单节点详情' : '目录节点详情' }}
              </span>
            </div>
            <div v-if="selectedMenu" class="detail-actions">
              <template v-if="selectedMenu.type === 'CATALOG'">
                <el-button v-if="can('menu:add')" type="primary" @click="openAddChildDialog(selectedMenu, 'CATALOG')">新增子目录</el-button>
                <el-button v-if="can('menu:add')" type="primary" @click="openAddChildDialog(selectedMenu, 'MENU')">新增菜单</el-button>
              </template>
              <el-button
                v-if="can('menu:permission:add') && selectedMenu.type === 'MENU'"
                type="primary"
                @click="openAddPermissionDialog(selectedMenu)"
              >
                新增按钮权限
              </el-button>
              <el-button v-if="can('menu:edit')" plain @click="openEditMenuDialog(selectedMenu)">编辑</el-button>
              <el-button v-if="can('menu:delete')" plain type="danger" @click="handleDeleteMenu(selectedMenu)">删除</el-button>
            </div>
          </div>
        </template>

        <template v-if="selectedMenu">
          <el-descriptions class="menu-detail-desc" :column="2" border>
            <el-descriptions-item label="名称">{{ selectedMenu.name || '--' }}</el-descriptions-item>
            <el-descriptions-item label="类型">
              <el-tag :type="selectedMenu.type === 'MENU' ? 'success' : 'warning'">
                {{ selectedMenu.type === 'MENU' ? '菜单' : '目录' }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="父级">{{ selectedMenuParent?.name || '无' }}</el-descriptions-item>
            <el-descriptions-item label="路由">{{ selectedMenu.path || '--' }}</el-descriptions-item>
            <el-descriptions-item label="组件">{{ selectedMenu.component || '--' }}</el-descriptions-item>
            <el-descriptions-item label="图标">{{ selectedMenu.icon || '--' }}</el-descriptions-item>
            <el-descriptions-item label="排序">{{ selectedMenu.sort ?? 0 }}</el-descriptions-item>
            <el-descriptions-item label="显示状态">
              <el-tag :type="selectedMenu.visible ? 'success' : 'danger'">{{
                  selectedMenu.visible ? '显示' : '隐藏'
                }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="重定向">{{ selectedMenu.redirect || '--' }}</el-descriptions-item>
            <el-descriptions-item label="按钮数量">{{ selectedMenuPermissions.length }}</el-descriptions-item>
          </el-descriptions>

          <div class="permission-section">
            <div class="permission-section__head">
              <div>
                <strong>按钮权限</strong>
                <span>菜单节点下的按钮权限可以单独分配给角色</span>
              </div>
              <!--              <el-button-->
              <!--                v-if="can('menu:permission:add') && selectedMenu.type === 'MENU'"-->
              <!--                type="primary"-->
              <!--                plain-->
              <!--                @click="openAddPermissionDialog(selectedMenu)"-->
              <!--              >-->
              <!--                新增按钮权限-->
              <!--              </el-button>-->
            </div>

            <template v-if="selectedMenu.type === 'MENU'">
              <div v-if="selectedMenuPermissions.length" class="permission-list">
                <div v-for="permission in selectedMenuPermissions" :key="permission.id" class="permission-item">
                  <div class="permission-item__info">
                    <strong>{{ permission.name || '未命名权限' }}</strong>
                    <span>{{ permission.btnPerm || '--' }}</span>
                    <small>{{ permission.urlPerm || '无 URL 标识' }}</small>
                  </div>
                  <AdminTableActions class="permission-item__actions">
                    <AdminActionButton
                      v-if="can('menu:permission:edit')"
                      @click="openEditPermissionDialog(selectedMenu, permission)"
                    >
                      编辑
                    </AdminActionButton>
                    <AdminActionButton
                      v-if="can('menu:permission:delete')"
                      variant="danger"
                      @click="handleDeletePermission(selectedMenu, permission)"
                    >
                      删除
                    </AdminActionButton>
                  </AdminTableActions>
                </div>
              </div>
              <el-empty v-else description="暂无按钮权限" />
            </template>
            <el-empty v-else description="目录节点不包含按钮权限" />
          </div>
        </template>

        <el-empty v-else description="请选择左侧菜单节点查看详情" />
      </el-card>
    </div>

    <el-dialog
      v-model="menuDialogVisible"
      :title="menuDialogMode === 'add' ? '新增菜单/目录' : '编辑菜单/目录'"
      width="640px"
      :close-on-click-modal="false"
    >
      <el-form ref="menuFormRef" :model="menuForm" :rules="menuRules" label-width="96px">
        <el-alert v-if="currentMenuLabel" type="info" :closable="false" show-icon style="margin-bottom: 16px">
          当前父级：{{ currentMenuLabel }}
        </el-alert>
        <el-form-item label="类型" prop="type">
          <el-radio-group v-model="menuForm.type" :disabled="menuDialogMode === 'edit'">
            <el-radio-button v-for="option in menuTypeOptions" :key="option.value" :label="option.value">
              {{ option.label }}
            </el-radio-button>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="名称" prop="name">
          <el-input v-model="menuForm.name" placeholder="请输入名称" />
        </el-form-item>
        <el-form-item label="路由地址" prop="path" :required="menuForm.type === 'MENU'">
          <el-input v-model="menuForm.path" placeholder="例如 /admin/cs/customer-support" />
        </el-form-item>
        <el-form-item label="组件路径" prop="component" :required="menuForm.type === 'MENU'">
          <el-input v-model="menuForm.component" placeholder="例如 admin-console/pages/cs/CustomerSupportPage" />
        </el-form-item>
        <el-form-item label="图标">
          <el-select v-model="menuForm.icon" placeholder="请选择图标" filterable clearable style="width: 100%">
            <el-option v-for="icon in iconOptions" :key="icon" :label="icon" :value="icon" />
          </el-select>
        </el-form-item>
        <el-form-item label="排序" prop="sort">
          <el-input-number v-model="menuForm.sort" :min="0" :max="9999" controls-position="right" style="width: 180px" />
        </el-form-item>
        <el-form-item label="重定向">
          <el-input v-model="menuForm.redirect" placeholder="可选" />
        </el-form-item>
        <el-form-item label="显示状态">
          <el-switch v-model="menuForm.visible" active-text="显示" inactive-text="隐藏" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="menuDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="savingMenu" @click="submitMenu">确定</el-button>
      </template>
    </el-dialog>

    <el-dialog
      v-model="permissionDialogVisible"
      :title="permissionDialogMode === 'add' ? '新增按钮权限' : '编辑按钮权限'"
      width="560px"
      :close-on-click-modal="false"
    >
      <el-form ref="permissionFormRef" :model="permissionForm" :rules="permissionRules" label-width="96px">
        <el-alert v-if="currentPermissionMenuLabel" type="info" :closable="false" show-icon style="margin-bottom: 16px">
          所属菜单：{{ currentPermissionMenuLabel }}
        </el-alert>
        <el-form-item label="权限名称" prop="name">
          <el-input v-model="permissionForm.name" placeholder="例如 新增角色" />
        </el-form-item>
        <el-form-item label="权限标识" prop="btnPerm">
          <el-input v-model="permissionForm.btnPerm" placeholder="例如 role:add" />
        </el-form-item>
        <el-form-item label="URL标识">
          <el-input v-model="permissionForm.urlPerm" placeholder="可选，例如 /adminapi/admin/role" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="permissionDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="savingPermission" @click="submitPermission">确定</el-button>
      </template>
    </el-dialog>
  </AdminPageShell>
</template>

<style scoped lang="scss">
.permission-layout {
  display: grid;
  grid-template-columns: minmax(360px, 380px) minmax(0, 1fr);
  gap: 16px;
  align-items: start;
}

.permission-layout__tree,
.permission-layout__detail {
  min-width: 0;
  min-height: 760px;
}

.permission-layout__tree :deep(.el-card__body),
.permission-layout__detail :deep(.el-card__body) {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-height: 0;
}

.panel-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;

  strong {
    display: block;
    color: #0f172a;
    font-size: 14px;
  }

  span {
    color: #64748b;
    font-size: 13px;
  }
}

.tree-filter {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 0;
}

.tree-scroll {
  flex: 1;
  min-height: 0;
  max-height: calc(100vh - 22rem);
  overflow-y: auto;
  padding-right: 4px;
}

:deep(.el-tree) {
  background: transparent;
}

:deep(.el-tree-node__content) {
  height: auto;
  padding: 8px 10px;
  border-radius: 12px;
}

:deep(.el-tree-node__content:hover) {
  background: #f8fafc;
}

:deep(.el-tree-node.is-current > .el-tree-node__content) {
  background: rgba(59, 130, 246, 0.1);
}

.tree-node {
  display: flex;
  flex-direction: column;
  gap: 4px;
  width: 100%;
}

.tree-node__main {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.tree-node__title {
  overflow: hidden;
  color: #0f172a;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tree-node__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  color: #64748b;
  font-size: 13px;
}

.detail-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;

  strong {
    display: block;
    color: #0f172a;
    font-size: 16px;
  }

  span {
    color: #64748b;
    font-size: 13px;
  }
}

.detail-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
}

:deep(.el-button--primary),
:deep(.el-button--primary.is-plain) {
  color: #fff;
}

.menu-detail-desc {
  margin-bottom: 4px;
}

.permission-section {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 12px;
  min-height: 0;
}

.permission-section__head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;

  strong {
    display: block;
    color: #0f172a;
    font-size: 14px;
  }

  span {
    color: #64748b;
    font-size: 13px;
  }
}

.permission-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

/* 窄屏下退回单列，避免卡片被挤到换行错乱 */
@media (max-width: 1440px) {
  .permission-list {
    grid-template-columns: minmax(0, 1fr);
  }
}

.permission-item {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  min-width: 0;
  padding: 14px 16px;
  border: 1px solid #e2e8f0;
  border-radius: 12px;
  background: #f8fbff;
}

.permission-item__info {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;

  strong {
    color: #0f172a;
    font-size: 14px;
  }

  span {
    color: #2563eb;
    font-size: 13px;
    overflow-wrap: anywhere;
  }

  small {
    color: #64748b;
    font-size: 13px;
    overflow-wrap: anywhere;
  }
}

.permission-item__actions {
  flex-shrink: 0;
  justify-content: flex-end;
}
</style>
