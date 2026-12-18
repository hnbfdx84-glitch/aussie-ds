<script setup lang="ts">
import {computed, onMounted, reactive, ref} from 'vue'
import type {FormInstance, FormItemRule, FormRules} from 'element-plus'
import {ElMessage} from 'element-plus'
import AdminPageShell from '@/admin-console/components/AdminPageShell.vue'
import AdminFilterCard from '@/admin-console/components/AdminFilterCard.vue'
import AdminActionButton from '@/admin-console/components/AdminActionButton.vue'
import AdminTableActions from '@/admin-console/components/AdminTableActions.vue'
import AdminTableCard from '@/admin-console/components/AdminTableCard.vue'
import {type AdminRoleRecord, listRoles} from '@/admin-console/api/role.ts'
import {
  type AdminUserCreateForm,
  type AdminUserResetPasswordForm,
  type AdminUserRoleForm,
  type AdminUserUpdateForm,
  assignManageUserRole,
  createManageUser,
  listCsManagerOptions,
  listSystemUsers,
  resetManageUserPassword,
  updateManageUser,
  type User,
  userRoleOptions,
} from '@/admin-console/api/user.ts'
import type {PageResult} from '@/types/api.ts'

import {ADMIN_DEFAULT_PAGE_SIZE} from '@/admin-console/composables/useAdminPagination.ts'
import {format} from "date-fns/format";
import {useUserStore} from "@/stores/user.ts";
import {generateCompliantPassword, PASSWORD_MAX_LENGTH, passwordPolicyError, rememberPassword,} from '@/utils/passwordPolicy'
import PasswordStrengthMeter from '@/components/PasswordStrengthMeter.vue'

const userStore = useUserStore()
const query = reactive({
  username: '',
  email: '',
  roleId: undefined as number | undefined,
  mobile: '',
  csManagerId: undefined as number | undefined,
  pageNum: 1,
  pageSize: ADMIN_DEFAULT_PAGE_SIZE,
})
const pageResult = ref<PageResult<User>>({records: [], list: [], total: 0, pageNum: 1, pageSize: ADMIN_DEFAULT_PAGE_SIZE})
const loading = ref(false)
const saving = ref(false)
const drawerVisible = ref(false)
const dialogMode = ref<'add' | 'edit' | 'reset'>('add')
const formRef = ref<FormInstance>()
const roleOptions = ref<Array<{ label: string; value: number }>>([])
const csManagerOptions = ref<Array<{ label: string; value: number }>>([])
const userRoleOtions = ref<Array<{ roleName: string; id: number }>>([])
const initialRoleId = ref<number | undefined>()
const ROLE_ACCOUNT_MANAGER = ref("ROLE_ACCOUNT_MANAGER");
const initialCsManagerId = ref<number | null | undefined>()

const emptyForm = (): {
  userId?: number
  username: string
  email: string
  mobile: string
  nickname: string
  userType: number
  frozenFlag: number
  roleId?: number
  roleIds?: number[]
  csManagerId?: number | null
  initPassword: string
  newPassword: string
  newPasswordConfirm: string
} => ({
  userId: undefined,
  username: '',
  email: '',
  mobile: '',
  nickname: '',
  userType: 0,
  roleIds: [],
  frozenFlag: 0,
  roleId: undefined,
  csManagerId: undefined,
  initPassword: '',
  newPassword: '',
  newPasswordConfirm: '',
})

const form = reactive(emptyForm())

/** 手机号：1 开头的 11 位数字 */
const MOBILE_PATTERN = /^1\d{10}$/

/** 新增用户时约束手机号输入：只保留数字，且必须以 1 开头，最长 11 位 */
function onMobileInput(value: string) {
  const digits = String(value ?? '').replace(/\D/g, '').slice(0, 11)
  form.mobile = digits.startsWith('1') ? digits : ''
}

const drawerTitle = computed(() => {
  const titleMap = {
    add: '新增系统用户',
    edit: '编辑系统用户',
    reset: '重置密码',
  } as const
  return titleMap[dialogMode.value]
})

const formRules = computed<FormRules>(() => {
  if (dialogMode.value === 'add') {
    return {
      username: [{required: true, message: '请输入会员名称', trigger: 'blur'}],
      email: [{required: true, message: '请输入邮箱', trigger: 'blur'}],
      mobile: [
        {required: true, message: '请输入手机号', trigger: 'blur'},
        {pattern: MOBILE_PATTERN, message: '手机号需为 1 开头的 11 位数字', trigger: 'blur'},
      ],
      nickname: [{required: true, message: '请输入昵称', trigger: 'blur'}],
      initPassword: [
        {required: true, message: '请确认初始密码', trigger: 'blur'},
        {validator: validatePolicyPassword, trigger: 'blur'},
      ],
    }
  }
  if (dialogMode.value === 'edit') {
    return {
      username: [{required: true, message: '请输入会员名称', trigger: 'blur'}],
      email: [{required: true, message: '请输入邮箱', trigger: 'blur'}],
      mobile: [{required: true, message: '请输入手机号', trigger: 'blur'}],
      nickname: [{required: true, message: '请输入昵称', trigger: 'blur'}],
    }
  }
  if (dialogMode.value === 'reset') {
    const validateConfirmPassword = (_rule: FormItemRule, value: string, callback: (error?: Error) => void) => {
      if (!value) {
        callback(new Error('请再次输入新密码'))
        return
      }
      if (value !== form.newPassword) {
        callback(new Error('两次输入的密码不一致'))
        return
      }
      callback()
    }

    return {
      newPassword: [
        {required: true, message: '请输入新密码', trigger: 'blur'},
        {validator: validatePolicyPassword, trigger: 'blur'},
      ],
      newPasswordConfirm: [{required: true, validator: validateConfirmPassword, trigger: 'blur'}],
    }
  }
  return {}
})

function passwordSubject() {
  return {
    username: form.username,
    email: form.email,
    mobile: form.mobile,
  }
}

function validatePolicyPassword(_rule: FormItemRule, value: string, callback: (error?: Error) => void) {
  if (!value) {
    callback()
    return
  }
  const message = passwordPolicyError(value, passwordSubject())
  callback(message ? new Error(message) : undefined)
}

function resetFormState() {
  Object.assign(form, emptyForm())
  initialRoleId.value = undefined
  initialCsManagerId.value = undefined
  formRef.value?.clearValidate()
}

function openAddDrawer() {
  dialogMode.value = 'add'
  resetFormState()
  form.initPassword = generateCompliantPassword(12, passwordSubject())
  drawerVisible.value = true
}

function openEditDrawer(row: User) {
  dialogMode.value = 'edit'
  resetFormState()
  form.userId = row.userId
  form.userType = row.userType
  form.username = row.username || ''
  form.email = row.email || ''
  form.mobile = row.mobile || ''
  form.nickname = row.nickname || ''
  form.frozenFlag = row.frozenFlag ?? 0
  form.roleIds = row.roleIds
  form.csManagerId = row.csManagerId ?? null
  initialRoleId.value = row.roleId
  initialCsManagerId.value = row.csManagerId ?? null
  drawerVisible.value = true
}

function openResetDrawer(row: User) {
  dialogMode.value = 'reset'
  resetFormState()
  form.userId = row.userId
  form.username = row.username || ''
  form.email = row.email || ''
  form.mobile = row.mobile || ''
  form.newPassword = ''
  drawerVisible.value = true
}

async function loadRoles() {
  try {
    const result = await listRoles({pageNum: 1, pageSize: 1000, enabledFlag: 1})
    const records = (result?.records ?? []) as AdminRoleRecord[]
    roleOptions.value = records
        .filter((item) => item.enabledFlag === 1)
        .map((item) => ({
          label: item.roleName || `角色 ${item.id}`,
          value: item.id,
        }))
  } catch {
    roleOptions.value = []
  }
}

async function loadCsManagers() {
  try {
    const options = await listCsManagerOptions(ROLE_ACCOUNT_MANAGER.value)
    csManagerOptions.value = (options ?? []).map((item) => ({
      label: item.username,
      value: item.userId,
    }))
    if (csManagerOptions.value.length) {
      return
    }
  } catch {
    // 后端选项接口未就绪时走本地兜底，方便先联调前端
  }

}

async function loadUserRole() {
  try {
    const options = await userRoleOptions()
    userRoleOtions.value = (options ?? []).map((item) => ({
      roleName: item.roleName,
      id: item.id,
    }))
    if (userRoleOtions.value.length) {
      return
    }
  } catch {
    // 后端选项接口未就绪时走本地兜底，方便先联调前端
  }
}


/** 系统用户列表只展示管理员账号，用户类型由接口层固定 */
async function loadMembers() {
  loading.value = true
  try {
    pageResult.value = await listSystemUsers({...query})
  } catch {
    // request.ts already surfaces the error toast
  } finally {
    loading.value = false
  }
}

async function onSearch() {
  query.pageNum = 1
  await loadMembers()
}

async function onReset() {
  query.username = ''
  query.email = ''
  query.mobile = ''
  query.csManagerId = undefined
  query.pageNum = 1
  query.pageSize = ADMIN_DEFAULT_PAGE_SIZE
  await loadMembers()
}

async function handlePageChange(page: number) {
  query.pageNum = page
  await loadMembers()
}

async function handlePageSizeChange(size: number) {
  query.pageSize = size
  query.pageNum = 1
  await loadMembers()
}

function formatDateTime(value?: number) {
  if (!value) {
    return '-'
  }
  return format(value, 'yyyy-MM-dd HH:mm')
}

async function submitForm() {
  if (!formRef.value) {
    return
  }
  await formRef.value.validate()
  saving.value = true
  try {
    if (dialogMode.value === 'add') {
      const payload: AdminUserCreateForm = {
        username: form.username,
        email: form.email,
        mobile: form.mobile,
        nickname: form.nickname,
        roleIds: form.roleIds,
        initPassword: form.initPassword,
      }
      await createManageUser(payload)
      rememberPassword(form.initPassword, passwordSubject())
      ElMessage.success('会员已创建')
    } else if (dialogMode.value === 'edit') {
      const payload: AdminUserUpdateForm = {
        userId: form.userId || 0,
        username: form.username,
        email: form.email,
        mobile: form.mobile,
        nickname: form.nickname,
        frozenFlag: form.frozenFlag,
        roleIds: form.roleIds,
        csManagerId: form.csManagerId ?? null,
      }
      await updateManageUser(payload)
      const userId = form.userId || 0
      if (can('member:set:role') && form.roleId && form.roleId !== initialRoleId.value) {
        const rolePayload: AdminUserRoleForm = {
          userId,
          roleId: form.roleId,
        }
        await assignManageUserRole(rolePayload)
      }
      ElMessage.success('会员已更新')
    } else if (dialogMode.value === 'reset') {
      const payload: AdminUserResetPasswordForm = {
        userId: form.userId || 0,
        newPassword: form.newPassword,
      }
      await resetManageUserPassword(payload)
      rememberPassword(form.newPassword, passwordSubject())
      ElMessage.success('密码已重置')
    }
    drawerVisible.value = false
    resetFormState()
    await loadMembers()
  } finally {
    saving.value = false
  }
}

function can(code: string) {
  return userStore.hasAdminPermission(code)
}

onMounted(async () => {
  void loadRoles().catch(() => {
  })
  await Promise.all([loadMembers(), loadUserRole(), loadCsManagers().catch(() => {
  })])
  if (!csManagerOptions.value.length) {
    void loadCsManagers().catch(() => {
    })
  }
})
</script>

<template>
  <AdminPageShell>
    <AdminFilterCard>
      <el-form :inline="true">
        <el-form-item label="账号">
          <el-input v-model="query.username" clearable placeholder="输入账号" @keyup.enter="onSearch"/>
        </el-form-item>
        <el-form-item label="邮箱">
          <el-input v-model="query.email" clearable placeholder="输入邮箱" @keyup.enter="onSearch"/>
        </el-form-item>
        <el-form-item label="角色">
          <el-select
              v-model="query.roleId"
              clearable
              filterable
              placeholder="选择角色"
              style="width: 180px"
              @change="onSearch"
          >
            <el-option
                v-for="manager in userRoleOtions"
                :key="manager.id"
                :label="manager.roleName"
                :value="manager.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="onSearch" :loading="loading">搜索</el-button>
          <el-button @click="onReset">重置</el-button>
          <el-button class="member-actions" type="primary" @click="openAddDrawer">新增系统用户</el-button>
        </el-form-item>
      </el-form>
    </AdminFilterCard>

    <AdminTableCard
        :total="pageResult.total"
        :current-page="pageResult.pageNum"
        :page-size="pageResult.pageSize"
        @page-change="handlePageChange"
        @page-size-change="handlePageSizeChange"
    >
      <el-table :data="pageResult.records" v-loading="loading" stripe border style="width: 100%" max-height="520">
        <el-table-column prop="username" label="账号" width="120" align="center" header-align="center" fixed="left"/>
        <el-table-column prop="email" label="邮箱" min-width="180" align="center" header-align="center"/>
        <el-table-column prop="mobile" label="手机号" min-width="140" align="center" header-align="center"/>
        <el-table-column prop="nickname" label="昵称" min-width="120" align="center" header-align="center"/>
        <el-table-column prop="adminFlagName" label="超级管理员" min-width="110" align="center" header-align="center"/>
        <el-table-column prop="frozenFlagName" label="冻结状态" min-width="110" align="center" header-align="center"/>
        <el-table-column prop="roleName" label="角色" min-width="140" align="center" header-align="center">
          <template #default="{ row }">
            {{ row.userType != 2 ? "-" : row.roleNameStr ? row.roleNameStr : '-' }}
          </template>
        </el-table-column>
        <el-table-column prop="csManagerName" label="用户类型" min-width="140" align="center" header-align="center">
          <template #default="{ row }">{{ row.userTypeName || '-' }}</template>
        </el-table-column>
        <el-table-column prop="regTime" label="注册时间" min-width="160" align="center" header-align="center">
          <template #default="{ row }">{{ formatDateTime(row.regTime) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="200" align="center" header-align="center" fixed="right">
          <template #default="{ row }">
            <AdminTableActions>
              <AdminActionButton v-if="!row.adminFlag && can('member:edit') "
                                 @click="openEditDrawer(row)">编辑
              </AdminActionButton>
              <AdminActionButton v-if="can('member:rest:pwd') " variant="warning"
                                 @click="openResetDrawer(row)">重置密码
              </AdminActionButton>
            </AdminTableActions>
          </template>
        </el-table-column>
      </el-table>
    </AdminTableCard>

    <el-drawer v-model="drawerVisible" :title="drawerTitle" size="480px" destroy-on-close>
      <el-form ref="formRef" :model="form" :rules="formRules" label-width="100px">
        <template v-if="dialogMode === 'add'">
          <el-form-item label="名称" prop="username">
            <el-input v-model="form.username" placeholder="输入名称"/>
          </el-form-item>
          <el-form-item label="邮箱" prop="email">
            <el-input v-model="form.email" placeholder="输入邮箱"/>
          </el-form-item>
          <el-form-item label="手机号" prop="mobile">
            <el-input
                :model-value="form.mobile"
                maxlength="11"
                placeholder="输入 1 开头的 11 位手机号"
                style="width: 100%"
                @input="onMobileInput"
            />
          </el-form-item>
          <el-form-item label="昵称" prop="nickname">
            <el-input v-model="form.nickname" placeholder="输入昵称"/>
          </el-form-item>
          <el-form-item label="角色">
            <el-select v-model="form.roleId" clearable placeholder="可选，后续可分配">
              <el-option v-for="role in roleOptions" :key="role.value" :label="role.label" :value="role.value"/>
            </el-select>
          </el-form-item>
          <el-form-item label="初始密码" prop="initPassword">
            <el-input v-model="form.initPassword" show-password :maxlength="PASSWORD_MAX_LENGTH"/>
            <PasswordStrengthMeter :password="form.initPassword" :username="form.username" :email="form.email" :mobile="form.mobile" />
          </el-form-item>
        </template>

        <template v-else-if="dialogMode === 'edit'">
          <el-form-item label="名称" prop="username">
            <el-input v-model="form.username" placeholder="输入名称"/>
          </el-form-item>
          <el-form-item label="邮箱" prop="email">
            <el-input v-model="form.email" placeholder="输入邮箱"/>
          </el-form-item>
          <el-form-item label="手机号" prop="mobile">
            <el-input v-model="form.mobile" placeholder="输入手机号"/>
          </el-form-item>
          <el-form-item label="昵称" prop="nickname">
            <el-input v-model="form.nickname" placeholder="输入昵称"/>
          </el-form-item>
          <el-form-item label="冻结状态">
            <el-switch v-model="form.frozenFlag" :active-value="1" :inactive-value="0" active-text="冻结" inactive-text="正常"/>
          </el-form-item>
          <el-form-item v-if="form.userType == 2 && can('member:set:role')" label="角色" prop="roleIds">
            <el-select v-model="form.roleIds" clearable multiple filterable placeholder="请选择角色" style="width: 100%">
              <el-option v-for="role in roleOptions" :key="role.value" :label="role.label" :value="role.value"/>
            </el-select>
          </el-form-item>
          <el-form-item v-if="form.userType != 2" label="客户经理" prop="csManagerId">
            <el-select
                v-model="form.csManagerId"
                clearable
                filterable
                placeholder="请选择客户经理，可清空"
                style="width: 100%"
            >
              <el-option
                  v-for="manager in csManagerOptions"
                  :key="manager.value"
                  :label="manager.label"
                  :value="manager.value"
              />
            </el-select>
          </el-form-item>
        </template>

        <template v-else-if="dialogMode === 'reset'">
          <el-form-item label="新密码" prop="newPassword">
            <el-input v-model="form.newPassword" show-password :maxlength="PASSWORD_MAX_LENGTH"/>
            <PasswordStrengthMeter :password="form.newPassword" :username="form.username" :email="form.email" :mobile="form.mobile" />
          </el-form-item>
          <el-form-item label="确认密码" prop="newPasswordConfirm">
            <el-input v-model="form.newPasswordConfirm" show-password :maxlength="PASSWORD_MAX_LENGTH" placeholder="再次输入新密码"/>
          </el-form-item>
        </template>

        <div class="drawer-actions">
          <el-button @click="drawerVisible = false">取消</el-button>
          <el-button type="primary" :loading="saving" @click="submitForm">保存</el-button>
        </div>
      </el-form>
    </el-drawer>
  </AdminPageShell>
</template>

<style scoped lang="scss">
.member-actions {
  display: flex;
  justify-content: flex-end;
}

.drawer-actions {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
  margin-top: 24px;
}

.password-policy-hint {
  margin: 6px 0 0;
  font-size: 12px;
  line-height: 1.5;
  color: #909399;
}
</style>