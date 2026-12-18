<script setup lang="ts">
import { computed, ref } from 'vue'
import AdminPageShell from '@/admin-console/components/AdminPageShell.vue'
import AdminHeaderCard from '@/admin-console/components/AdminHeaderCard.vue'
import AdminFilterCard from '@/admin-console/components/AdminFilterCard.vue'
import AdminActionButton from '@/admin-console/components/AdminActionButton.vue'
import AdminTableActions from '@/admin-console/components/AdminTableActions.vue'
import AdminTableCard from '@/admin-console/components/AdminTableCard.vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useAdminPagination } from '@/admin-console/composables/useAdminPagination'

// 当前操作人（可从全局用户状态获取，此处模拟）
const currentUser = ref('当前管理员')

// 同步库存时的加载状态
const syncing = ref(false)

// 模拟数据（增加产品图片、更新时间、操作人、预售字段）
const rows = ref([
  {
    title: '无线降噪耳机',
    sku: 'SKU-AU-1001',
    stock: 126,
    adjustQty: -20,
    afterStock: 106,
    reason: '清理尾货',
    productImage: 'https://picsum.photos/id/1/60/60',
    updateTime: '2024-11-12 14:32:21',
    operator: '王明',
    preSale: '是',
  },
  {
    title: '智能运动手环',
    sku: 'SKU-AU-2048',
    stock: 84,
    adjustQty: 16,
    afterStock: 100,
    reason: '盘点修正',
    productImage: 'https://picsum.photos/id/20/60/60',
    updateTime: '2024-11-18 09:15:43',
    operator: '李芳',
    preSale: '否',
  },
])

// 编辑状态：记录正在编辑的行SKU
const editingSku = ref<string>('')
// 筛选条件
const filters = ref({
  keyword: '',
  category: '',
})

// 表格多选：存储选中的行
const selectedRows = ref<any[]>([])
const tableRef = ref<any>(null)

// 筛选后的数据（全量，供导出使用）
const filteredRows = computed(() =>
    rows.value.filter((row) => {
      const matchesKeyword =
          !filters.value.keyword ||
          row.title.includes(filters.value.keyword.trim()) ||
          row.sku.toLowerCase().includes(filters.value.keyword.trim().toLowerCase())
      const matchesCategory =
          !filters.value.category ||
          (filters.value.category === 'electronics' && row.sku.includes('AU')) ||
          (filters.value.category === 'home' && row.title.includes('家'))
      return matchesKeyword && matchesCategory
    }),
)

// 分页
const pager = useAdminPagination(filteredRows)

// 校验是否有无效行（用于批量提交提示，目前批量提交已改为导入，此计算属性可保留或移除，暂保留）
const hasInvalidRows = computed(() =>
    rows.value.some((row) => Number.isNaN(Number(row.adjustQty)) || !row.reason || row.reason.length < 2),
)

// 计算调整后库存
function rowAfterStock(row: (typeof rows.value)[number]) {
  return row.stock + Number(row.adjustQty || 0)
}

// 开始编辑
function startEdit(sku: string) {
  editingSku.value = sku
}

// 保存编辑：更新调整数量、调整原因、更新时间、操作人，并退出编辑模式
function saveRow(row: any) {
  const adjustQtyNum = Number(row.adjustQty)
  if (isNaN(adjustQtyNum)) {
    ElMessage.warning('调整数量必须是数字')
    return
  }
  if (!row.reason || row.reason.trim().length < 2) {
    ElMessage.warning('调整原因至少需要2个字符')
    return
  }

  row.adjustQty = adjustQtyNum
  row.reason = row.reason.trim()
  const now = new Date()
  const formattedTime = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`
  row.updateTime = formattedTime
  row.operator = currentUser.value

  editingSku.value = ''
  ElMessage.success('保存成功')
}

function cancelEdit() {
  editingSku.value = ''
}

// ==================== 同步库存功能 ====================
// 模拟调用仓库API，获取每个SKU的最新库存
async function syncInventory() {
  if (syncing.value) return
  syncing.value = true
  try {
    // 模拟网络请求延迟
    await new Promise(resolve => setTimeout(resolve, 1500))

    // 模拟从仓库返回的最新库存数据（这里随机增减不超过当前库存的20%，且不低于0）
    const updatedRows = rows.value.map(row => {
      const oldStock = row.stock
      // 随机浮动 -20% 到 +20%，最小为0
      const changePercent = (Math.random() - 0.5) * 0.4
      let newStock = Math.floor(oldStock * (1 + changePercent))
      if (newStock < 0) newStock = 0
      return {
        ...row,
        stock: newStock,
      }
    })

    // 更新数据源
    rows.value = updatedRows

    // 同时更新当前选中的行数据（避免引用失效，但 rows 已整体替换，选中状态会被清空，根据需要可保留）
    clearSelected()

    // 记录同步操作日志（可选，可视为一次批量更新，这里只提示成功）
    const now = new Date()
    const formattedTime = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`

    // 也可以为每个被同步的商品记录 updateTime 和 operator，但需求未明确，可根据业务需要决定是否更新
    // 这里简单处理：给所有行的更新时间、操作人打上同步标记（可选，但不影响核心逻辑）
    rows.value = rows.value.map(row => ({
      ...row,
      updateTime: formattedTime,
      operator: currentUser.value,
    }))

    ElMessage.success(`库存同步完成！共同步 ${rows.value.length} 条商品库存`)
    // 刷新分页（因为数据源已变，但分页已通过响应式自动更新，不需要额外重置页码）
  } catch (error) {
    console.error(error)
    ElMessage.error('同步库存失败，请稍后重试')
  } finally {
    syncing.value = false
  }
}

// 下载导入模版
function downloadTemplate() {
  const headers = ['标题', 'SKU', '当前库存', '调整数量', '调整原因', '产品图片(可选)', '操作人(可选)', '预售(是/否)']
  const exampleRow = ['无线降噪耳机', 'SKU-AU-1001', '126', '-20', '清理尾货', 'https://picsum.photos/id/1/60/60', '管理员', '是']
  const csvContent = [headers.join(','), exampleRow.join(',')].join('\n')
  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' })
  const link = document.createElement('a')
  const url = URL.createObjectURL(blob)
  link.href = url
  link.setAttribute('download', '库存导入模版.csv')
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
  ElMessage.success('模版下载成功')
}

function parseCSV(content: string): string[][] {
  const rows: string[][] = []
  const regex = /(?:,|^)(?:"([^"]*(?:""[^"]*)*)"|([^",]*))/g
  const lines = content.split(/\r?\n/)
  for (const line of lines) {
    if (!line.trim()) continue
    const row: string[] = []
    let match
    while ((match = regex.exec(line)) !== null) {
      row.push(match[1] !== undefined ? match[1].replace(/""/g, '"') : (match[2] || ''))
    }
    if (row.length > 0) rows.push(row)
    regex.lastIndex = 0
  }
  return rows
}

function handleBatchImport() {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = '.json, .csv'
  input.onchange = async (e: any) => {
    const file = e.target.files[0]
    if (!file) return
    const fileType = file.name.split('.').pop()?.toLowerCase()
    const reader = new FileReader()
    reader.onload = (ev) => {
      try {
        let importedRaw: any[] = []
        const content = ev.target?.result as string
        if (fileType === 'json') {
          const parsed = JSON.parse(content)
          if (!Array.isArray(parsed)) throw new Error('JSON 格式必须是数组')
          importedRaw = parsed
        } else if (fileType === 'csv') {
          const csvRows = parseCSV(content)
          if (csvRows.length < 2) throw new Error('CSV文件至少包含表头+一行数据')
          const headers = csvRows[0].map(h => h.trim())
          const titleIdx = headers.findIndex(h => h.includes('标题') || h.toLowerCase() === 'title')
          const skuIdx = headers.findIndex(h => h.toLowerCase() === 'sku')
          const stockIdx = headers.findIndex(h => h.includes('当前库存') || h.toLowerCase() === 'stock')
          const adjustQtyIdx = headers.findIndex(h => h.includes('调整数量') || h.toLowerCase() === 'adjustqty')
          const reasonIdx = headers.findIndex(h => h.includes('调整原因') || h.toLowerCase() === 'reason')
          const imageIdx = headers.findIndex(h => h.includes('产品图片') || h.toLowerCase() === 'productimage')
          const operatorIdx = headers.findIndex(h => h.includes('操作人') || h.toLowerCase() === 'operator')
          const preSaleIdx = headers.findIndex(h => h.includes('预售') || h.toLowerCase() === 'presale')

          if (titleIdx === -1 || skuIdx === -1 || stockIdx === -1 || adjustQtyIdx === -1 || reasonIdx === -1) {
            throw new Error('CSV文件缺少必要列：标题、SKU、当前库存、调整数量、调整原因')
          }

          importedRaw = csvRows.slice(1).map((row, idx) => {
            let preSaleVal = preSaleIdx !== -1 ? row[preSaleIdx] : ''
            if (preSaleVal !== '是' && preSaleVal !== '否') preSaleVal = '否'
            return {
              title: row[titleIdx] || '',
              sku: row[skuIdx] || '',
              stock: row[stockIdx] || '0',
              adjustQty: row[adjustQtyIdx] || '0',
              reason: row[reasonIdx] || '',
              productImage: row[imageIdx] || '',
              operator: row[operatorIdx] || '',
              preSale: preSaleVal,
              _lineNum: idx + 2,
            }
          })
        } else {
          ElMessage.warning('仅支持 .json 或 .csv 格式文件')
          return
        }

        const successRows: any[] = []
        const errorRows: any[] = []
        const now = new Date()
        const nowStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`

        importedRaw.forEach((item, idx) => {
          const errors: string[] = []
          if (!item.title || item.title.trim() === '') errors.push('标题不能为空')
          if (!item.sku || item.sku.trim() === '') errors.push('SKU不能为空')
          const stockNum = Number(item.stock)
          if (isNaN(stockNum)) errors.push('当前库存必须是数字')
          const adjustQtyNum = Number(item.adjustQty)
          if (isNaN(adjustQtyNum)) errors.push('调整数量必须是数字')
          if (!item.reason || item.reason.trim().length < 2) errors.push('调整原因至少需要2个字符')

          if (errors.length > 0) {
            errorRows.push({
              ...item,
              _errorMsg: errors.join('；'),
              _lineNum: item._lineNum || (idx + 2),
            })
          } else {
            successRows.push({
              title: item.title.trim(),
              sku: item.sku.trim(),
              stock: stockNum,
              adjustQty: adjustQtyNum,
              reason: item.reason.trim(),
              productImage: item.productImage?.trim() || 'https://picsum.photos/id/26/60/60',
              operator: item.operator?.trim() || currentUser.value,
              updateTime: nowStr,
              preSale: item.preSale === '是' ? '是' : '否',
            })
          }
        })

        if (successRows.length > 0) {
          rows.value.push(...successRows)
          pager.resetPage()
          clearSelected()
        }

        if (errorRows.length > 0) {
          exportErrorFile(errorRows)
          ElMessage.warning(`成功导入 ${successRows.length} 条，失败 ${errorRows.length} 条，已导出错误文件`)
        } else {
          ElMessage.success(`成功导入 ${successRows.length} 条库存数据`)
        }
      } catch (err: any) {
        console.error(err)
        ElMessage.error('解析文件失败：' + (err.message || '未知错误'))
      } finally {
        input.value = ''
      }
    }
    reader.readAsText(file, 'UTF-8')
  }
  input.click()
}

function exportErrorFile(errorRows: any[]) {
  const firstRow = errorRows[0]
  const dataKeys = Object.keys(firstRow).filter(k => !k.startsWith('_'))
  const headers = [...dataKeys, '错误原因']
  const csvRows = errorRows.map(row => {
    const values = dataKeys.map(key => {
      let val = row[key] !== undefined ? String(row[key]) : ''
      if (val.includes(',') || val.includes('\n') || val.includes('"')) {
        val = `"${val.replace(/"/g, '""')}"`
      }
      return val
    })
    let errorMsg = row._errorMsg || '未知错误'
    if (errorMsg.includes(',') || errorMsg.includes('\n') || errorMsg.includes('"')) {
      errorMsg = `"${errorMsg.replace(/"/g, '""')}"`
    }
    values.push(errorMsg)
    return values.join(',')
  })
  const csvContent = [headers.join(','), ...csvRows].join('\n')
  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' })
  const link = document.createElement('a')
  const url = URL.createObjectURL(blob)
  link.href = url
  link.setAttribute('download', `导入错误报告_${new Date().toISOString().slice(0, 19)}.csv`)
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

function exportInventory() {
  let exportData = []
  if (selectedRows.value.length > 0) {
    exportData = selectedRows.value
    ElMessage.info(`导出选中的 ${exportData.length} 条数据`)
  } else {
    exportData = filteredRows.value
    ElMessage.info(`未勾选任何商品，导出全部筛选结果共 ${exportData.length} 条`)
  }

  if (exportData.length === 0) {
    ElMessage.warning('没有可导出的数据')
    return
  }

  const columns = [
    { label: '商品名称', prop: 'title' },
    { label: 'SKU', prop: 'sku' },
    { label: '当前库存', prop: 'stock' },
    { label: '调整数量', prop: 'adjustQty' },
    { label: '调整后库存', formatter: (row: any) => rowAfterStock(row) },
    { label: '调整原因', prop: 'reason' },
    { label: '产品图片', prop: 'productImage' },
    { label: '更新时间', prop: 'updateTime' },
    { label: '操作人', prop: 'operator' },
    { label: '预售', prop: 'preSale' },
  ]

  const headers = columns.map(col => col.label).join(',')
  const rowsData = exportData.map(row => {
    return columns.map(col => {
      let val = col.prop ? row[col.prop] : (col.formatter ? col.formatter(row) : '')
      if (val === undefined || val === null) val = ''
      if (typeof val === 'string' && (val.includes(',') || val.includes('\n') || val.includes('"'))) {
        val = `"${val.replace(/"/g, '""')}"`
      }
      return val
    }).join(',')
  }).join('\n')

  const csvContent = [headers, rowsData].join('\n')
  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' })
  const link = document.createElement('a')
  const url = URL.createObjectURL(blob)
  link.href = url
  link.setAttribute('download', `库存数据_${new Date().toISOString().slice(0, 19)}.csv`)
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

function handleSelectionChange(selection: any[]) {
  selectedRows.value = selection
}

function clearSelected() {
  if (tableRef.value) {
    tableRef.value.clearSelection()
  }
  selectedRows.value = []
}

function onSearch() {
  pager.resetPage()
  clearSelected()
  ElMessage.success(`查询完成，共 ${pager.total.value} 条`)
}

function onReset() {
  filters.value = { keyword: '', category: '' }
  pager.resetPage()
  clearSelected()
  ElMessage.success('筛选条件已重置')
}
</script>

<template>
  <AdminPageShell>
    <AdminFilterCard>
      <el-form :inline="true">
        <el-form-item label="名称/SKU">
          <el-input v-model="filters.keyword" placeholder="搜索商品名称或 SKU" />
        </el-form-item>
        <el-form-item label="分类">
          <el-select v-model="filters.category" placeholder="请选择" style="width: 160px">
            <el-option label="全部" value="" />
            <el-option label="电子产品" value="electronics" />
            <el-option label="家居用品" value="home" />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="onSearch">搜索</el-button>
          <el-button @click="onReset">重置</el-button>
          <el-button type="success" @click="exportInventory">库存导出</el-button>
          <el-button type="primary" :loading="syncing" @click="syncInventory">同步库存</el-button>
          <el-button type="primary" @click="downloadTemplate">下载模版</el-button>
          <el-button type="primary" @click="handleBatchImport">批量导入</el-button>
        </el-form-item>
      </el-form>
    </AdminFilterCard>

    <AdminTableCard
        :total="pager.total.value"
        :current-page="pager.pageNum.value"
        :page-size="pager.pageSize.value"
        @page-change="pager.onPageChange"
        @page-size-change="pager.onSizeChange"
        @size-change="pager.onSizeChange"
    >
      <el-table
          ref="tableRef"
          :data="pager.pageRows.value"
          row-key="sku"
          style="width: 100%"
          max-height="520"
          @selection-change="handleSelectionChange"
      >
        <el-table-column type="selection" width="55" align="center" reserve-selection />

        <el-table-column label="产品图片" width="90" align="center">
          <template #default="{ row }">
            <el-image
                :src="row.productImage"
                :preview-src-list="[row.productImage]"
                fit="cover"
                style="width: 48px; height: 48px; border-radius: 6px"
                :initial-index="0"
                preview-teleported
            />
          </template>
        </el-table-column>

        <el-table-column prop="title" label="标题" min-width="160" align="center" />
        <el-table-column prop="sku" label="SKU" min-width="140" align="center" />
        <el-table-column prop="preSale" label="预售" width="80" align="center" />
        <el-table-column prop="stock" label="当前库存" width="100" align="center" />

        <!-- 调整数量：列宽缩短为110，输入框自适应 -->
        <el-table-column label="调整数量" width="110" align="center">
          <template #default="{ row }">
            <el-input-number
                v-if="editingSku === row.sku"
                v-model="row.adjustQty"
                :step="1"
                controls-position="right"
                style="width: 100%"
            />
            <span v-else>{{ row.adjustQty }}</span>
          </template>
        </el-table-column>

        <!-- 调整后库存：列宽增加至130，确保标题完整显示 -->
        <el-table-column label="调整后库存" width="130" align="center">
          <template #default="{ row }">{{ rowAfterStock(row) }}</template>
        </el-table-column>

        <el-table-column label="调整原因" min-width="170" align="center">
          <template #default="{ row }">
            <el-input
                v-if="editingSku === row.sku"
                v-model="row.reason"
                placeholder="请输入调整原因"
            />
            <span v-else>{{ row.reason }}</span>
          </template>
        </el-table-column>

        <el-table-column prop="operator" label="操作人" width="110" align="center" />
        <el-table-column prop="updateTime" label="更新时间" width="160" align="center" />

        <el-table-column label="操作" width="160" align="center" fixed="right">
          <template #default="{ row }">
            <AdminTableActions>
              <AdminActionButton
                  v-if="editingSku !== row.sku"
                  @click="startEdit(row.sku)"
              >
                编辑
              </AdminActionButton>
              <template v-else>
                <AdminActionButton variant="success" @click="saveRow(row)">
                  保存
                </AdminActionButton>
                <AdminActionButton variant="danger" @click="cancelEdit">
                  取消
                </AdminActionButton>
              </template>
            </AdminTableActions>
          </template>
        </el-table-column>
      </el-table>
    </AdminTableCard>
  </AdminPageShell>
</template>