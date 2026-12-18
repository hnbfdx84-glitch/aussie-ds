<script setup lang="ts">
import { ref, reactive, computed } from 'vue'
import { ElMessage } from 'element-plus'

import AdminPageShell from '@/admin-console/components/AdminPageShell.vue'
import AdminHeaderCard from '@/admin-console/components/AdminHeaderCard.vue'
import AdminFilterCard from '@/admin-console/components/AdminFilterCard.vue'
import AdminActionButton from '@/admin-console/components/AdminActionButton.vue'
import AdminTableActions from '@/admin-console/components/AdminTableActions.vue'
import AdminTableCard from '@/admin-console/components/AdminTableCard.vue'

// ---------- 数据 ----------
const originalData = ref([
  { currency: 'USD', rate: '1.0000', updatedAt: '2026-05-28 10:00' },
  { currency: 'AUD', rate: '0.6650', updatedAt: '2026-05-28 10:00' },
  { currency: 'EUR', rate: '1.0832', updatedAt: '2026-05-28 10:00' },
])

const tableData = ref([...originalData.value])

const searchForm = reactive({
  currency: '',
  updateDate: null as Date | null,
})

// ---------- 辅助函数：格式化本地日期为 YYYY-MM-DD ----------
const formatLocalDate = (date: Date): string => {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

// ---------- 过滤 / 搜索 ----------
const filterData = () => {
  const { currency, updateDate } = searchForm
  let filtered = [...originalData.value]

  if (currency.trim()) {
    const keyword = currency.trim().toUpperCase()
    filtered = filtered.filter(item => item.currency.toUpperCase().includes(keyword))
  }

  if (updateDate) {
    const dateStr = formatLocalDate(updateDate) // 使用本地日期字符串
    filtered = filtered.filter(item => item.updatedAt.startsWith(dateStr))
  }

  tableData.value = filtered
}

const handleSearch = () => {
  filterData()
}

// ---------- 重置 ----------
const handleReset = () => {
  searchForm.currency = ''
  searchForm.updateDate = null
  tableData.value = [...originalData.value]
}

// ---------- 同步官方汇率 ----------
const handleSync = async () => {
  try {
    await new Promise(resolve => setTimeout(resolve, 1000))

    const now = new Date()
    const updatedAt = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`

    const newData = originalData.value.map(item => {
      let newRate = parseFloat(item.rate)
      if (item.currency !== 'USD') {
        newRate = newRate + (Math.random() - 0.5) * 0.02
        newRate = Math.max(0.1, newRate)
      }
      return {
        ...item,
        rate: newRate.toFixed(4),
        updatedAt,
      }
    })

    originalData.value = newData
    filterData() // 重新应用过滤
    ElMessage.success('同步官方汇率成功')
  } catch {
    ElMessage.error('同步失败，请稍后重试')
  }
}

// ---------- 编辑汇率 ----------
const editDialogVisible = ref(false)
const editForm = reactive({
  currency: '',
  rate: '',
})

const handleEdit = (row: any) => {
  editForm.currency = row.currency
  editForm.rate = row.rate
  editDialogVisible.value = true
}

const saveEdit = () => {
  const newRate = parseFloat(editForm.rate)
  if (isNaN(newRate) || newRate <= 0) {
    ElMessage.warning('请输入有效的正数汇率')
    return
  }

  const formattedRate = newRate.toFixed(4)
  const targetCurrency = editForm.currency

  // 更新原始数据
  const origItem = originalData.value.find(item => item.currency === targetCurrency)
  if (origItem) {
    const now = new Date()
    const updatedAt = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
    origItem.rate = formattedRate
    origItem.updatedAt = updatedAt
  }

  // 重新过滤以刷新表格（保证过滤条件生效）
  filterData()

  editDialogVisible.value = false
  ElMessage.success('汇率已更新')
}

// ---------- 历史记录 ----------
const historyDialogVisible = ref(false)
const historyFullData = ref<Array<{ time: string; rate: string }>>([])
const historySearchKeyword = ref('')
const historyCurrency = ref('')

const historyDisplayData = computed(() => {
  const keyword = historySearchKeyword.value.trim().toLowerCase()
  if (!keyword) return historyFullData.value
  return historyFullData.value.filter(item =>
      item.time.toLowerCase().includes(keyword) ||
      item.rate.toLowerCase().includes(keyword)
  )
})

const handleHistory = (row: any) => {
  historyCurrency.value = row.currency
  const baseRate = parseFloat(row.rate)

  const history: Array<{ time: string; rate: string }> = []
  const now = new Date()
  for (let i = 1; i <= 5; i++) {
    const d = new Date(now)
    d.setDate(d.getDate() - i)
    const time = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
    const rate = (baseRate + (Math.random() - 0.5) * 0.05).toFixed(4)
    history.push({ time, rate })
  }
  historyFullData.value = history
  historySearchKeyword.value = ''
  historyDialogVisible.value = true
}

const resetHistorySearch = () => {
  historySearchKeyword.value = ''
}
</script>

<template>
  <AdminPageShell>
    <!-- 筛选卡片 -->
    <AdminFilterCard>
      <el-form :inline="true">
        <el-form-item label="币种">
          <el-input v-model="searchForm.currency" placeholder="输入币种代码" clearable />
        </el-form-item>
        <el-form-item label="更新时间">
          <!-- 移除 value-format，绑定 Date 对象 -->
          <el-date-picker
              v-model="searchForm.updateDate"
              type="date"
              placeholder="选择日期"
              clearable
          />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="handleSearch">搜索</el-button>
          <el-button @click="handleReset">重置</el-button>
          <el-button @click="handleSync">同步官方汇率</el-button>
        </el-form-item>
      </el-form>
    </AdminFilterCard>

    <!-- 表格卡片 -->
    <AdminTableCard :total="tableData.length" :show-pagination="false">
      <el-table :data="tableData" style="width: 100%">
        <el-table-column prop="currency" label="币种" min-width="280" align="center" />
        <el-table-column prop="rate" label="汇率(兑 USD)" min-width="200" align="center" />
        <el-table-column prop="updatedAt" label="更新时间" min-width="200" align="center" />
        <el-table-column label="操作" width="200" align="center">
          <template #default="{ row }">
            <AdminTableActions>
              <AdminActionButton @click="handleEdit(row)">编辑汇率</AdminActionButton>
              <AdminActionButton variant="info" @click="handleHistory(row)">历史</AdminActionButton>
            </AdminTableActions>
          </template>
        </el-table-column>
      </el-table>
    </AdminTableCard>

    <!-- 编辑汇率对话框 -->
    <el-dialog v-model="editDialogVisible" title="编辑汇率" width="400px" destroy-on-close>
      <el-form :model="editForm" label-width="80px">
        <el-form-item label="币种">
          <el-input v-model="editForm.currency" disabled />
        </el-form-item>
        <el-form-item label="汇率">
          <el-input v-model="editForm.rate" placeholder="请输入汇率（数字）" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="editDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="saveEdit">确认</el-button>
      </template>
    </el-dialog>

    <!-- 历史汇率对话框（含搜索） -->
    <el-dialog
        v-model="historyDialogVisible"
        :title="`${historyCurrency} 历史汇率`"
        width="600px"
        destroy-on-close
    >
      <div style="margin-bottom: 16px; display: flex; align-items: center; gap: 12px;">
        <el-input
            v-model="historySearchKeyword"
            placeholder="搜索时间或汇率（例如：2026 或 0.66）"
            clearable
            style="flex: 1;"
        />
        <el-button @click="resetHistorySearch">重置</el-button>
      </div>

      <el-table :data="historyDisplayData" style="width: 100%; ">
        <el-table-column prop="time" label="时间" min-width="180" />
        <el-table-column prop="rate" label="汇率(兑 USD)" />
      </el-table>
      <div v-if="historyDisplayData.length === 0" style="text-align: center; color: #909399; padding: 10px 0;">
        暂无匹配的历史记录
      </div>
      <template #footer>
        <el-button @click="historyDialogVisible = false">关闭</el-button>
      </template>
    </el-dialog>
  </AdminPageShell>
</template>