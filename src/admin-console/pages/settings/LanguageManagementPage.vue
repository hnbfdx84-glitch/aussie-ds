<script setup lang="ts">
import {ref, reactive, computed, onMounted} from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import AdminPageShell from '@/admin-console/components/AdminPageShell.vue'
import AdminFilterCard from '@/admin-console/components/AdminFilterCard.vue'
import AdminActionButton from '@/admin-console/components/AdminActionButton.vue'
import AdminTableActions from '@/admin-console/components/AdminTableActions.vue'
import AdminTableCard from '@/admin-console/components/AdminTableCard.vue'
import AdminStatusTag from '@/admin-console/components/AdminStatusTag.vue'

import {getLanList, type LanguageItem,updateLanguageItem ,addLanguageItem ,delLanguageItem} from "@/api/language.ts"

// ----- 工具函数：获取当前时间字符串 -----
const getNow = () => {
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`
}

// ----- 生成唯一 ID（简单自增，实际可用 uuid） -----
let nextId = 100
const generateId = () => nextId++

// ----- 原始数据（增加 id 字段） -----
const originalRows = ref<LanguageItem[]>([])

onMounted(()=>{
  query();
})


// ----- 筛选条件 -----
const filterName = ref('')
const filterStatus = ref(null)
const pageSize = ref(10)
const pageNum = ref(1)

// ----- 计算属性：根据筛选条件过滤数据 -----


// ----- 弹窗相关（新增/编辑共用） -----
const dialogVisible = ref(false)
const isEditMode = ref(false)
const editTargetId = ref<number | null>(null)  // 存储正在编辑的 id
const formRef = ref()
const formData = reactive<LanguageItem>({
  name: '',
  code: '',
  enabled: 0,
  sortIndex: 0,
})

// 表单校验规则（编辑时排除自身，通过 id 判断）
const formRules = {
  name: [
    { required: true, message: '请输入语种名称', trigger: 'blur' },
    {
      validator: (_rule: any, value: string, callback: any) => {
        if (!value.trim()) return callback()
        const exists = originalRows.value.some(item => {
          if (isEditMode.value && item.id === editTargetId.value) return false // 排除自身
          return item.name === value.trim()
        })
        if (exists) {
          callback(new Error('语种名称已存在'))
        } else {
          callback()
        }
      },
      trigger: 'blur'
    }
  ],
  code: [
    { required: true, message: '请输入语言代码', trigger: 'blur' },
    {
      validator: (_rule: any, value: string, callback: any) => {
        if (!value.trim()) return callback()
        const exists = originalRows.value.some(item => {
          if (isEditMode.value && item.id === editTargetId.value) return false
          return item.code === value.trim()
        })
        if (exists) {
          callback(new Error('语言代码已存在'))
        } else {
          callback()
        }
      },
      trigger: 'blur'
    }
  ],
}

// 打开新增弹窗
const handleOpenDialog = () => {
  isEditMode.value = false
  editTargetId.value = null
  dialogVisible.value = true
  formData.name = ''
  formData.code = ''
  formData.enabled = 1
  formData.sortIndex=null
  formRef.value?.clearValidate()
}

// 打开编辑弹窗
const handleEdit = (row: any) => {
  // 通过 id 查找目标
  const target = rows.value.find(item => item.id === row.id)
  if (!target) {
    ElMessage.error('未找到该语种数据')
    return
  }
  isEditMode.value = true
  editTargetId.value = target.id
  dialogVisible.value = true
  formData.name = target.name
  formData.code = target.code
  formData.sortIndex = target.sortIndex
  formData.enabled = target.enabled
  formRef.value?.clearValidate()
}

const handleCloseDialog = () => {
  dialogVisible.value = false
  editTargetId.value = null
}

// 保存（新增或更新）
const handleSaveLanguage = async () => {
  await formRef.value?.validate()
  if (isEditMode.value) {
    const target = rows.value.find(item => item.id === editTargetId.value)
    if (!target) {
      ElMessage.error('编辑目标丢失')
      return
    }
    target.name = formData.name.trim()
    target.code = formData.code.trim()
    target.enabled = formData.enabled
    target.sortIndex = formData.sortIndex
    // 更新
    const res = await updateLanguageItem(target);
    if (res.code == 200){
      ElMessage.success(`语种 ${target.name} 已更新`)
    }
  } else {
    const isEmpty = rows.value.length === 0
    const newLanguage:LanguageItem = {
      name: formData.name.trim(),
      code: formData.code.trim(),
      sortIndex: formData.sortIndex,
      enabled: isEmpty ? 1 : +formData.enabled,
      isDefault: +isEmpty,
    }
    const  res = await addLanguageItem(newLanguage)
    if (res.code == 200){
      ElMessage.success(res.message)
    }
  }
  query()
  dialogVisible.value = false
}

// 删除语言（仅允许停用且非主语言的语种）
const handleDelete = async (row: any) => {
  const target = rows.value.find(item => item.id === row.id)
  if (!target) {
    ElMessage.error('未找到该语种数据')
    return
  }
  if (target.isDefault) {
    ElMessage.warning('主语言不能删除，请先切换主语言')
    return
  }
  if (target.enabled) {
    ElMessage.warning('该语种处于启用状态，请先停用后再删除')
    return
  }
  try {
    await ElMessageBox.confirm(
        `确定要删除语种“${target.name}”吗？此操作不可撤销。`,
        '删除确认',
        { type: 'warning', confirmButtonText: '确定', cancelButtonText: '取消' }
    )
    const res = await delLanguageItem({id: row.id})
    if (res.code == 200){
      ElMessage.success(res.message)
    }
    query()
  } catch {
    // 用户取消
  }
}

// 切换主语言
const handleSwitchMainLanguage = async (row: any) => {
  const target = rows.value.find(item => item.id === row.id)
  if (!target) {
    ElMessage.error('未找到该语种数据')
    return
  }
  if (target.isDefault) {
    ElMessage.info('该语种已是主语言')
    return
  }
  // 切换为默认直接设置为可用
  target.enabled = 1
  target.isDefault = 1
  target.switchDefualt = 1;
  const res = await updateLanguageItem(target);
  if (res.code == 200){
    ElMessage.success(res.message)
  }
  query()
}

// 启用状态切换
const handleEnabledChange = (row: any, newVal: boolean) => {
  const target = originalRows.value.find(item => item.id === row.id)

  if (!target) return
  if (!newVal && target.isDefault) {
    ElMessage.warning('主语言不能停用，请先切换主语言')
    target.enabled = true
    return
  }
  target.enabled = newVal
  // target.updateTime = getNow()
  target.operator = 'admin'
  ElMessage.success(`语种“${target.name}”已${newVal ? '启用' : '停用'}`)
}

const  rows = ref<LanguageItem[]>([])
const  totalCount = ref(0)

const query = ()=>{
  getLanList({name:filterName.value, enabled:filterStatus.value,pageNum: pageNum.value,pageSize:pageSize.value}).then(res => {
    rows.value = res.data.records
    totalCount.value = res.data.total
  })
}

// 搜索与重置
const handleSearch = () => {
  query();
  // ElMessage.info(`共找到 ${rows.value.length} 条记录`)
}
const handleReset = () => {
  filterName.value = ''
  filterStatus.value = ''
  ElMessage.info('已重置筛选条件')
}

function handleCurrentChange(page:number) {
  pageNum.value = page;
  query();
}

function handleSizeChange(szie:number) {
  pageSize.value = szie;
  pageNum.value = 1;
  query();
}


</script>

<template>
  <AdminPageShell>
    <!-- 筛选卡片 -->
    <AdminFilterCard>
      <el-form :inline="true" @submit.prevent>
        <el-form-item label="语种名称">
          <el-input v-model="filterName" placeholder="输入语种名称" clearable />
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="filterStatus" placeholder="请选择" style="width: 160px" clearable>
            <el-option label="启用" :value="1" />
            <el-option label="停用" :value="0" />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="handleSearch">搜索</el-button>
          <el-button @click="handleReset">重置</el-button>
          <el-button type="primary" @click="handleOpenDialog">新增语种</el-button>
        </el-form-item>
      </el-form>
    </AdminFilterCard>

    <!-- 表格卡片 -->
    <AdminTableCard
        :total="totalCount"
        :show-pagination="true"
        :page-size="pageSize"
        :current-page="pageNum"
        @page-change="handleCurrentChange"
        @page-size-change="handleSizeChange"
    >
      <!-- 关键：row-key 使用 id -->
      <el-table :data="rows" style="width: 100%" row-key="id">
        <el-table-column prop="name" label="名称" min-width="150" align="center" />
        <el-table-column prop="code" label="语言代码" width="200" align="center" />
        <el-table-column prop="sortIndex" label="排序" width="200" align="center" />
        <el-table-column label="默认语言" width="150" align="center">
          <template #default="{ row }">
            <AdminStatusTag :text="row.isDefault ? '是' : '否'" />
          </template>
        </el-table-column>
        <el-table-column label="启用状态" width="120" align="center">
          <template #default="{ row }">
            <el-switch
                :model-value="!!row.enabled"
                @update:model-value="(val) => handleEnabledChange(row, val)"
                :disabled="row.isDefault"
            />
          </template>
        </el-table-column>
        <el-table-column prop="updateTime" label="操作时间" width="200" align="center" />
        <el-table-column prop="operator" label="操作人" width="120" align="center" />
        <el-table-column label="操作" width="320" align="center" fixed="right">
          <template #default="{ row }">
            <AdminTableActions>
              <AdminActionButton variant="info" @click="handleSwitchMainLanguage(row)">切换主语言</AdminActionButton>
              <AdminActionButton @click="handleEdit(row)">编辑</AdminActionButton>
              <AdminActionButton variant="danger" @click="handleDelete(row)">删除</AdminActionButton>
            </AdminTableActions>
          </template>
        </el-table-column>
      </el-table>
    </AdminTableCard>

    <!-- 新增/编辑弹窗 -->
    <el-dialog
        v-model="dialogVisible"
        :title="isEditMode ? '编辑语种' : '新增语种'"
        width="500px"
        :close-on-click-modal="false"
        @close="handleCloseDialog"
    >
      <el-form
          ref="formRef"
          :model="formData"
          :rules="formRules"
          label-width="80px"
          @submit.prevent
      >
        <el-form-item label="语种名称" prop="name">
          <el-input v-model="formData.name" placeholder="请输入语种名称，如：简体中文" />
        </el-form-item>
        <el-form-item label="语言代码" prop="code">
          <el-input v-model="formData.code" placeholder="请输入语言代码，如：zh-CN" />
        </el-form-item>
        <el-form-item label="排序" prop="sortIndex">
          <el-input v-model="formData.sortIndex" placeholder="排序" />
        </el-form-item>
        <el-form-item label="启用状态">
          <el-switch v-model="formData.enabled" :active-value="1" :inactive-value="0" :disabled="isEditMode && editTargetId !== null && rows.find(item => item.id === editTargetId)?.isDefault" />
          <span style="margin-left: 10px; color: #909399; font-size: 14px;">

            {{ formData.enabled ? '启用' : '停用' }}
          </span>
          <span v-if="isEditMode && editTargetId !== null && originalRows.find(item => item.id === editTargetId)?.isDefault" style="margin-left: 10px; color: #e6a23c; font-size: 13px;">
            （主语言不能停用）
          </span>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="handleCloseDialog">取消</el-button>
        <el-button type="primary" @click="handleSaveLanguage">保存</el-button>
      </template>
    </el-dialog>
  </AdminPageShell>
</template>