<script setup lang="ts">
import { ref, reactive, computed } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import AdminPageShell from '@/admin-console/components/AdminPageShell.vue'
import AdminFilterCard from '@/admin-console/components/AdminFilterCard.vue'
import AdminActionButton from '@/admin-console/components/AdminActionButton.vue'
import AdminTableActions from '@/admin-console/components/AdminTableActions.vue'
import AdminTableCard from '@/admin-console/components/AdminTableCard.vue'

// ---------- 初始数据 ----------
const rows = ref([
  {
    currency: 'USD',
    symbol: '$',
    minUnit: '0.01',
    status: true,
    operateTime: '2026-06-18 10:00',
    operator: 'Admin'
  },
  {
    currency: 'AUD',
    symbol: 'A$',
    minUnit: '0.01',
    status: true,
    operateTime: '2026-06-18 10:05',
    operator: 'Admin'
  },
  {
    currency: 'JPY',
    symbol: 'JPY',
    minUnit: '1',
    status: false,
    operateTime: '2026-06-18 10:10',
    operator: 'Admin'
  }
])

// ---------- 筛选条件 ----------
const tempCurrency = ref('')          // 输入框绑定的币种
const tempStatus = ref('')            // 下拉框绑定的状态（'' | 'on' | 'off'）

const filterCurrency = ref('')        // 实际用于过滤的币种
const filterStatus = ref('')          // 实际用于过滤的状态

// ---------- 过滤后的数据（计算属性） ----------
const filteredRows = computed(() => {
  let result = rows.value

  // 币种过滤（模糊匹配）
  if (filterCurrency.value.trim()) {
    const keyword = filterCurrency.value.trim().toLowerCase()
    result = result.filter(item =>
        item.currency.toLowerCase().includes(keyword)
    )
  }

  // 状态过滤
  if (filterStatus.value === 'on') {
    result = result.filter(item => item.status === true)
  } else if (filterStatus.value === 'off') {
    result = result.filter(item => item.status === false)
  }

  return result
})

// ---------- 搜索与重置 ----------
const handleSearch = () => {
  filterCurrency.value = tempCurrency.value
  filterStatus.value = tempStatus.value
}

const handleReset = () => {
  tempCurrency.value = ''
  tempStatus.value = ''
  filterCurrency.value = ''
  filterStatus.value = ''
}

// ---------- 对话框 ----------
const dialogVisible = ref(false)
const dialogMode = ref<'add' | 'edit'>('add')
let editIndex = -1

const formData = reactive({
  currency: '',
  symbol: '',
  minUnit: '',
  status: true,
  operateTime: '',
  operator: ''
})

// ---------- 辅助 ----------
const getNow = () => {
  const d = new Date()
  return d.toLocaleString('zh-CN', { hour12: false })
}

const resetForm = () => {
  formData.currency = ''
  formData.symbol = ''
  formData.minUnit = ''
  formData.status = true
  formData.operateTime = getNow()
  formData.operator = 'Admin'
}

// ---------- 新增 ----------
const handleAdd = () => {
  dialogMode.value = 'add'
  resetForm()
  dialogVisible.value = true
}

// ---------- 编辑 ----------
const handleEdit = (row: any) => {
  dialogMode.value = 'edit'
  // 通过 row 对象在原始数组中查找索引
  const index = rows.value.findIndex(item => item === row)
  if (index === -1) {
    ElMessage.error('数据异常，请刷新后重试')
    return
  }
  editIndex = index
  Object.assign(formData, row)
  formData.operateTime = getNow()
  formData.operator = 'Admin'
  dialogVisible.value = true
}

// ---------- 删除（状态开启的币种不能删除） ----------
const handleDelete = (row: any) => {
  if (row.status === true) {
    ElMessage.warning('该币种已启用，无法删除')
    return
  }

  const index = rows.value.findIndex(item => item === row)
  if (index === -1) {
    ElMessage.error('数据异常，请刷新后重试')
    return
  }

  ElMessageBox.confirm('确定要删除该币种吗？', '提示', {
    confirmButtonText: '确定',
    cancelButtonText: '取消',
    type: 'warning'
  })
      .then(() => {
        rows.value.splice(index, 1)
        ElMessage.success('删除成功')
      })
      .catch(() => {})
}

// ---------- 提交 ----------
const submitForm = () => {
  if (!formData.currency || !formData.symbol || !formData.minUnit) {
    ElMessage.warning('请填写完整信息')
    return
  }

  const newRow = {
    currency: formData.currency,
    symbol: formData.symbol,
    minUnit: formData.minUnit,
    status: formData.status,
    operateTime: formData.operateTime,
    operator: formData.operator
  }

  if (dialogMode.value === 'add') {
    rows.value.push(newRow)
    ElMessage.success('新增成功')
  } else {
    rows.value[editIndex] = newRow
    ElMessage.success('编辑成功')
  }
  dialogVisible.value = false
}

// ==================== 工具函数（UI辅助） ====================
const getStatusText = (status: boolean) => status ? '启用' : '停用'
const getStatusType = (status: boolean) => status ? 'success' : 'danger'

</script>

<template>
  <AdminPageShell>
    <!-- 筛选栏 -->
    <AdminFilterCard>
      <el-form :inline="true">
        <el-form-item label="币种">
          <el-input
              v-model="tempCurrency"
              placeholder="输入币种代码"
              clearable
          />
        </el-form-item>
        <el-form-item label="状态">
          <el-select
              v-model="tempStatus"
              placeholder="请选择"
              style="width: 160px"
              clearable
          >
            <el-option label="全部" value="" />
            <el-option label="启用" value="on" />
            <el-option label="停用" value="off" />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="handleSearch">搜索</el-button>
          <el-button @click="handleReset">重置</el-button>
          <el-button type="primary" plain style="color: #ffffff;" @click="handleAdd">新增币种</el-button>
        </el-form-item>
      </el-form>
    </AdminFilterCard>

    <!-- 表格 -->
    <AdminTableCard :total="filteredRows.length" :show-pagination="false">
      <el-table :data="filteredRows" style="width: 100%">
        <el-table-column prop="currency" label="币种" min-width="120" align="center" />
        <el-table-column prop="symbol" label="符号" width="140" align="center" />
        <el-table-column prop="minUnit" label="最小单位" width="150" align="center" />

        <!-- 状态 -->
        <el-table-column label="状态" width="160" align="center">
          <template #default="{ row }">
            <div class="status-cell">
              <span class="status-text" :class="getStatusType(row.status)">
                {{ getStatusText(row.status) }}
              </span>
            </div>
          </template>
        </el-table-column>

        <el-table-column prop="operateTime" label="操作时间" width="220" align="center" />
        <el-table-column prop="operator" label="操作人" width="150" align="center" />

        <!-- 操作列 -->
        <el-table-column label="操作" width="160" align="center">
          <template #default="{ row }">
            <AdminTableActions>
              <AdminActionButton @click="handleEdit(row)">编辑</AdminActionButton>
              <AdminActionButton
                  variant="danger"
                  :disabled="row.status"
                  @click="handleDelete(row)"
              >
                删除
              </AdminActionButton>
            </AdminTableActions>
          </template>
        </el-table-column>
      </el-table>
    </AdminTableCard>

    <!-- 新增/编辑对话框 -->
    <el-dialog
        v-model="dialogVisible"
        :title="dialogMode === 'add' ? '新增币种' : '编辑币种'"
        width="500px"
        destroy-on-close
    >
      <el-form :model="formData" label-width="100px">
        <el-form-item label="币种">
          <el-input v-model="formData.currency" placeholder="请输入币种代码" />
        </el-form-item>
        <el-form-item label="符号">
          <el-input v-model="formData.symbol" placeholder="请输入符号" />
        </el-form-item>
        <el-form-item label="最小单位">
          <el-input v-model="formData.minUnit" placeholder="请输入最小单位" />
        </el-form-item>
        <el-form-item label="状态">
          <el-switch v-model="formData.status" />
        </el-form-item>
        <!-- 已移除操作时间和操作人显示 -->
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" @click="submitForm">确定</el-button>
      </template>
    </el-dialog>
  </AdminPageShell>
</template>

<style scoped>
.status-cell {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;

  .status-text {
    font-size: 13px;
    font-weight: 500;
    padding: 2px 8px;
    border-radius: 4px;
    min-width: 36px;
    text-align: center;

    &.success {
      color: #13ce66;
      background: rgba(19, 206, 102, 0.08);
    }

    &.danger {
      color: #ff4949;
      background: rgba(255, 73, 73, 0.08);
    }
  }
}
/* 所有内容已居中，无需额外样式 */
</style>