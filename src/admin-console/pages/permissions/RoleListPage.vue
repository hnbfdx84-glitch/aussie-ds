<script setup lang="ts">
import {nextTick, onMounted, reactive, ref} from 'vue'
import {ElMessage, ElMessageBox, type FormInstance, type FormRules} from 'element-plus'
import AdminPageShell from '@/admin-console/components/AdminPageShell.vue'
import AdminFilterCard from '@/admin-console/components/AdminFilterCard.vue'
import AdminActionButton from '@/admin-console/components/AdminActionButton.vue'
import AdminTableActions from '@/admin-console/components/AdminTableActions.vue'
import AdminTableCard from '@/admin-console/components/AdminTableCard.vue'
import {useUserStore} from '@/stores/user'
import type {AdminAuthTreeNode} from '@/admin-console/utils/menu-auth-tree'
import {buildAdminAuthTree} from '@/admin-console/utils/menu-auth-tree'
import {fetchMenuTree} from '@/admin-console/api/menu'
import {ADMIN_DEFAULT_PAGE_SIZE} from '@/admin-console/composables/useAdminPagination'
import {
  type AdminRoleForm,
  type AdminRoleQuery,
  type AdminRoleRecord,
  authorizeRole,
  checkRoleDeletable,
  createRole,
  deleteRole,
  getRoleMenus,
  getRolePermissions,
  listRoles,
  updateRole,
} from '@/admin-console/api/role'

const userStore = useUserStore()
const loading = ref(false)
const savingRole = ref(false)
const savingAuthorize = ref(false)
const treeLoading = ref(false)
const rows = ref<AdminRoleRecord[]>([])
const total = ref(0)
const query = reactive<AdminRoleQuery>({
  pageNum: 1,
  pageSize: ADMIN_DEFAULT_PAGE_SIZE,
  roleName: '',
  desc: '',
  enabledFlag: undefined,
})

const roleDialogVisible = ref(false)
const roleDialogMode = ref<'add' | 'edit'>('add')
const roleFormRef = ref<FormInstance>()
const roleForm = reactive<AdminRoleForm>({
  id: undefined,
  roleName: '',
  roleCode: '',
  roleType: 0,
  desc: '',
  enabledFlag: 1,
})
const roleRules: FormRules = {
  roleName: [{ required: true, message: '请输入角色名称', trigger: 'blur' }],
  roleCode: [{required: true, message: '请输入角色编码', trigger: 'blur'}],
  desc: [{ required: true, message: '请输入角色描述', trigger: 'blur' }],
}

const authorizeDialogVisible = ref(false)
const authorizeTreeRef = ref()
const authorizeTreeData = ref<AdminAuthTreeNode[]>([])
const authorizeRoleId = ref<number | null>(null)
const authorizeRoleName = ref('')
const selectedPermissionIds = ref<number[]>([])

async function syncAuthorizeTreeKeys(keys: string[]) {
  await nextTick()
  authorizeTreeRef.value?.setCheckedKeys(Array.from(new Set(keys)))
}

function isPermissionChecked(permissionId?: number) {
  return permissionId != null && selectedPermissionIds.value.includes(permissionId)
}

function togglePermission(permissionId?: number, checked?: boolean) {
  if (permissionId == null || checked == null) return

  const next = new Set(selectedPermissionIds.value)
  if (checked) {
    next.add(permissionId)
  } else {
    next.delete(permissionId)
  }
  selectedPermissionIds.value = Array.from(next)
}

function collectCheckedAuthorizeIds() {
  const menuIds: number[] = []
  const checkedKeys = (authorizeTreeRef.value?.getCheckedKeys(false) ?? []) as Array<string | number>

  checkedKeys.forEach((rawKey: string | number) => {
    const key = String(rawKey)
    const menuId = Number(key.slice(5))
    if (Number.isFinite(menuId)) {
      menuIds.push(menuId)
    }
  })

  return {
    menuIds: Array.from(new Set(menuIds)),
    permissionIds: Array.from(new Set(selectedPermissionIds.value)),
  }
}

const statusOptions = [
  { label: '全部', value: undefined },
  { label: '启用', value: 1 },
  { label: '停用', value: 0 },
]

function can(code: string) {
  return userStore.hasAdminPermission(code)
}

function resetRoleForm() {
  roleForm.id = undefined
  roleForm.roleName = ''
  roleForm.roleCode = ''
  roleForm.roleType = 0
  roleForm.desc = ''
  roleForm.enabledFlag = 1
}

function openAddRoleDialog() {
  resetRoleForm()
  roleDialogMode.value = 'add'
  roleDialogVisible.value = true
}

function openEditRoleDialog(row: AdminRoleRecord) {
  roleDialogMode.value = 'edit'
  roleForm.id = row.id
  roleForm.roleName = row.roleName || ''
  roleForm.roleCode = row.roleCode || ''
  roleForm.roleType = row.roleType || 0
  roleForm.desc = row.desc || ''
  roleForm.enabledFlag = row.enabledFlag ?? 1
  roleDialogVisible.value = true
}

async function loadRoles() {
  loading.value = true
  try {
    const result = await listRoles(query)
    rows.value = result.records || []
    total.value = result.total || 0
  } finally {
    loading.value = false
  }
}

function onSearch() {
  query.pageNum = 1
  void loadRoles()
}

function onReset() {
  query.pageNum = 1
  query.roleName = ''
  query.desc = ''
  query.enabledFlag = undefined
  void loadRoles()
}

async function submitRole() {
  await roleFormRef.value?.validate()
  savingRole.value = true
  try {
    const payload: AdminRoleForm = {
      ...roleForm,
      enabledFlag: Number(roleForm.enabledFlag ?? 1),
      roleType: Number(roleForm.roleType ?? 0),
    }
    if (roleDialogMode.value === 'add') {
      await createRole(payload)
      ElMessage.success('角色添加成功')
    } else {
      await updateRole(payload)
      ElMessage.success('角色更新成功')
    }
    roleDialogVisible.value = false
    await loadRoles()
  } finally {
    savingRole.value = false
  }
}

async function handleDeleteRole(row: AdminRoleRecord) {
  if (!row.id) return
  try {
    const checkResult = await checkRoleDeletable(row.id)
    if (!checkResult.deletable) {
      await ElMessageBox.alert(
          `该角色下存在 ${checkResult.unfrozenUserCount} 个未冻结的用户，无法删除。请先将相关用户冻结或转移至其他角色后再进行删除操作。`,
          '无法删除',
          {type: 'warning', confirmButtonText: '我知道了'},
      )
      return
    }
  } catch {
    return
  }
  try {
    await ElMessageBox.confirm(`确认删除角色「${row.roleName}」吗？`, '删除确认', { type: 'warning' })
    await deleteRole(row.id)
    ElMessage.success('删除成功')
    await loadRoles()
  } catch {
    ElMessage.info('已取消删除')
  }
}

async function openAuthorizeDialog(row: AdminRoleRecord) {
  if (!row.id) return
  authorizeRoleId.value = row.id
  authorizeRoleName.value = row.roleName || ''
  authorizeDialogVisible.value = true
  treeLoading.value = true
  authorizeTreeData.value = []
  selectedPermissionIds.value = []
  try {
    const [menus, roleMenus, rolePermissions] = await Promise.all([
      fetchMenuTree({visibleOnly: true}),
      getRoleMenus(row.id),
      getRolePermissions(row.id),
    ])
    authorizeTreeData.value = buildAdminAuthTree(menus)
    selectedPermissionIds.value = Array.from(new Set(rolePermissions))
    await syncAuthorizeTreeKeys(roleMenus.map((id) => `menu-${id}`))
  } finally {
    treeLoading.value = false
  }
}

async function submitAuthorize() {
  if (!authorizeRoleId.value) return
  savingAuthorize.value = true
  try {
    const { menuIds, permissionIds } = collectCheckedAuthorizeIds()

    await authorizeRole(authorizeRoleId.value, { menuIds, permissionIds })
    ElMessage.success('授权保存成功')
    authorizeDialogVisible.value = false
    await loadRoles()
  } finally {
    savingAuthorize.value = false
  }
}

function onPageChange(page: number) {
  query.pageNum = page
  void loadRoles()
}

function onPageSizeChange(size: number) {
  query.pageSize = size
  query.pageNum = 1
  void loadRoles()
}


onMounted(() => {
  void loadRoles()
})
</script>

<template>
  <AdminPageShell>
    <AdminFilterCard>
      <el-form :inline="true">
        <el-form-item label="角色状态">
          <el-select v-model="query.enabledFlag" placeholder="全部" clearable style="width: 120px">
            <el-option v-for="option in statusOptions" :key="String(option.value ?? 'all')" :label="option.label" :value="option.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="角色名称">
          <el-input v-model="query.roleName" placeholder="输入角色名称" clearable />
        </el-form-item>
        <el-form-item label="角色代码">
          <el-input v-model="query.roleCode" placeholder="输入角色代码" clearable/>
        </el-form-item>
        <el-form-item label="角色描述">
          <el-input v-model="query.desc" placeholder="输入角色描述" clearable />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="onSearch">搜索</el-button>
          <el-button @click="onReset">重置</el-button>
          <el-button v-if="can('role:add')" type="primary" @click="openAddRoleDialog">添加角色</el-button>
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
      <el-table v-loading="loading" stripe border :data="rows" style="width: 100%" max-height="520">
        <el-table-column prop="roleName" label="角色名称" min-width="120" align="center"/>
        <el-table-column prop="roleCode" label="角色代码" min-width="100" align="center"/>
        <el-table-column prop="desc" label="描述" min-width="240" />
        <el-table-column label="状态" min-width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="row.enabledFlag ? 'success' : 'info'">{{ row.enabledFlag ? '启用' : '停用' }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="userCount" label="关联账号数" width="120" align="center" />
        <el-table-column prop="updateTime" label="更新时间" min-width="120" align="center"/>
        <el-table-column label="操作" min-width="180" fixed="right" align="center">
          <template #default="{ row }">
            <AdminTableActions>
              <AdminActionButton v-if="can('role:authorize')"
                                 :disabled="row.roleCode === 'super_admin' || row.roleCode === 'distributor'"
                                 @click="openAuthorizeDialog(row)">
                分配权限
              </AdminActionButton>
              <AdminActionButton v-if="can('role:edit')" @click="openEditRoleDialog(row)">
                编辑
              </AdminActionButton>
              <AdminActionButton v-if="can('role:delete')" variant="danger"
                                 @click="handleDeleteRole(row)">
                删除
              </AdminActionButton>
            </AdminTableActions>
          </template>
        </el-table-column>
      </el-table>
    </AdminTableCard>

    <el-dialog
      v-model="roleDialogVisible"
      :title="roleDialogMode === 'add' ? '添加角色' : '编辑角色'"
      width="520px"
      :close-on-click-modal="false"
    >
      <el-form ref="roleFormRef" :model="roleForm" :rules="roleRules" label-width="96px">
        <el-form-item label="角色名称" prop="roleName">
          <el-input v-model="roleForm.roleName" placeholder="请输入角色名称" />
        </el-form-item>
        <el-form-item label="角色代码" prop="roleCode">
          <el-input v-model="roleForm.roleCode" placeholder="请输入角色代码"/>
        </el-form-item>
        <el-form-item label="角色描述" prop="desc">
          <el-input v-model="roleForm.desc" type="textarea" :rows="3" placeholder="请输入角色描述" />
        </el-form-item>
        <el-form-item label="启用状态">
          <el-switch v-model="roleForm.enabledFlag" :active-value="1" :inactive-value="0" active-text="启用" inactive-text="停用" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="roleDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="savingRole" @click="submitRole">确定</el-button>
      </template>
    </el-dialog>

    <el-dialog
      v-model="authorizeDialogVisible"
      :title="`分配权限 - ${authorizeRoleName}`"
      width="720px"
      :close-on-click-modal="false"
    >
      <div v-loading="treeLoading" class="authorize-dialog__body">
        <el-tree
          ref="authorizeTreeRef"
          :data="authorizeTreeData"
          node-key="id"
          show-checkbox
          default-expand-all
          :props="{ label: 'label', children: 'children' }"
        >
          <template #default="{ data }">
            <div class="authorize-tree__node">
              <span class="authorize-tree__label">
                <el-tag v-if="data.kind === 'catalog'" size="small" type="warning">目录</el-tag>
                <el-tag v-else size="small" type="success">菜单</el-tag>
                <span>{{ data.label }}</span>
              </span>
              <div v-if="data.permissions?.length" class="authorize-tree__permissions" @click.stop>
                <el-checkbox
                  v-for="permission in data.permissions"
                  :key="permission.id"
                  :model-value="isPermissionChecked(permission.id)"
                  @change="togglePermission(permission.id, $event)"
                >
                  {{ permission.name || permission.btnPerm || '按钮权限' }}
                </el-checkbox>
              </div>
            </div>
          </template>
        </el-tree>
      </div>
      <template #footer>
        <el-button @click="authorizeDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="savingAuthorize" @click="submitAuthorize">保存授权</el-button>
      </template>
    </el-dialog>
  </AdminPageShell>
</template>

<style scoped lang="scss">
.authorize-dialog__body {
  max-height: 520px;
  overflow: auto;
  padding-right: 4px;
}

.authorize-dialog__body :deep(.el-tree-node__content) {
  height: auto;
  align-items: flex-start;
  padding-top: 6px;
  padding-bottom: 6px;
}

.authorize-tree__node {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
  box-sizing: border-box;
}

.authorize-tree__label {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.authorize-tree__permissions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
  padding-left: 38px;
  width: 100%;
  box-sizing: border-box;
}

.authorize-tree__permissions :deep(.el-checkbox) {
  margin-right: 0;
}
</style>
