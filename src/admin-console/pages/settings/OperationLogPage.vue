<script setup lang="ts">
import {computed, onMounted, reactive, ref} from 'vue'
import {RefreshRight, Search} from '@element-plus/icons-vue'
import AdminFilterCard from '@/admin-console/components/AdminFilterCard.vue'
import AdminPageShell from '@/admin-console/components/AdminPageShell.vue'
import AdminTableCard from '@/admin-console/components/AdminTableCard.vue'
import DateTimeRangePicker, {lastNDaysRange} from '@/components/DateTimeRangePicker.vue'
import {listOperationLogs, type OperationLogRecord} from '@/admin-console/api/operationLog'
import {ADMIN_DEFAULT_PAGE_SIZE} from '@/admin-console/composables/useAdminPagination'
import {normalizePageResult} from '@/utils/page'

const loading = ref(false)
const rows = ref<OperationLogRecord[]>([])
const total = ref(0)
// 默认展示最近一周
const dateRange = ref<string[]>(lastNDaysRange(7))
const dateRangeHint = computed(() => dateRange.value?.length ? '' : '未选择时间范围时，系统默认查询最近一周')

const query = reactive({
  pageNum: 1,
  pageSize: ADMIN_DEFAULT_PAGE_SIZE,
  username: '',
  content: '',
})

// 并发请求下只接受最后一次的结果，避免旧响应覆盖新筛选条件的列表
let latestRequestId = 0

async function loadLogs() {
  const requestId = ++latestRequestId
  loading.value = true
  try {
    const result = await listOperationLogs({
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      username: query.username.trim() || undefined,
      content: query.content.trim() || undefined,
      startTime: dateRange.value?.[0] || undefined,
      endTime: dateRange.value?.[1] || undefined,
    })
    if (requestId !== latestRequestId) {
      return
    }
    const page = normalizePageResult<OperationLogRecord>(result)
    rows.value = page.list
    total.value = page.total
    query.pageNum = page.pageNum || query.pageNum || 1
    query.pageSize = page.pageSize || query.pageSize || ADMIN_DEFAULT_PAGE_SIZE
  } catch {
    if (requestId !== latestRequestId) {
      return
    }
    rows.value = []
    total.value = 0
  } finally {
    if (requestId === latestRequestId) {
      loading.value = false
    }
  }
}

function onSearch() {
  query.pageNum = 1
  void loadLogs()
}

function onReset() {
  query.pageNum = 1
  query.username = ''
  query.content = ''
  dateRange.value = lastNDaysRange(7)
  void loadLogs()
}

function onPageChange(page: number) {
  query.pageNum = page
  void loadLogs()
}

function onPageSizeChange(size: number) {
  query.pageSize = size
  query.pageNum = 1
  void loadLogs()
}

function statusTagType(status?: string) {
  return status === 'FAIL' ? 'danger' : status === 'SUCCESS' ? 'success' : 'info'
}

function statusLabel(status?: string) {
  return status === 'FAIL' ? '失败' : status === 'SUCCESS' ? '成功' : '未知'
}

onMounted(() => {
  void loadLogs()
})
</script>

<template>
  <AdminPageShell>
    <AdminFilterCard>
      <el-form :inline="true" class="operation-log-filter" @submit.prevent>
        <el-form-item label="用户账号">
          <el-input
              v-model="query.username"
              placeholder="输入用户账号搜索"
              clearable
              style="width: 200px"
              @keyup.enter="onSearch"
              @clear="onSearch"
          />
        </el-form-item>
        <el-form-item label="操作内容">
          <el-input
              v-model="query.content"
              placeholder="输入操作内容搜索"
              clearable
              style="width: 220px"
              @keyup.enter="onSearch"
              @clear="onSearch"
          />
        </el-form-item>
        <el-form-item label="操作时间">
          <DateTimeRangePicker v-model="dateRange" locale="zh-CN"/>
        </el-form-item>
        <el-form-item v-if="dateRangeHint" class="operation-log-hint">
          <span>{{ dateRangeHint }}</span>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :icon="Search" @click="onSearch">查询</el-button>
          <el-button :icon="RefreshRight" @click="onReset">重置</el-button>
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
      <el-table v-loading="loading" :data="rows" stripe border row-key="id" max-height="520">
        <el-table-column prop="id" label="ID" width="90" align="center"/>
        <el-table-column prop="userId" label="用户ID" width="110" align="center">
          <template #default="{ row }">
            {{ row.userId ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column prop="username" label="用户账号" width="150" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.username || '—' }}
          </template>
        </el-table-column>
        <el-table-column prop="content" label="操作内容" min-width="200" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.content || '—' }}
          </template>
        </el-table-column>
        <el-table-column prop="requestIp" label="访问IP" width="150" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.requestIp || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="访问参数" min-width="240">
          <template #default="{ row }">
            <el-tooltip v-if="row.requestParams" :content="row.requestParams" placement="top-start"
                        popper-class="operation-log-params-tooltip">
              <span class="operation-log-ellipsis">{{ row.requestParams }}</span>
            </el-tooltip>
            <span v-else>—</span>
          </template>
        </el-table-column>
        <el-table-column label="执行状态" width="110" align="center">
          <template #default="{ row }">
            <el-tag :type="statusTagType(row.status)" size="small">{{ statusLabel(row.status) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="异常摘要" min-width="200" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.errorMessage || '—' }}
          </template>
        </el-table-column>
        <el-table-column prop="createTime" label="操作时间" width="180">
          <template #default="{ row }">
            {{ row.createTime || '—' }}
          </template>
        </el-table-column>
      </el-table>
    </AdminTableCard>
  </AdminPageShell>
</template>

<style scoped lang="scss">
.operation-log-filter {
  display: flex;
  flex-wrap: wrap;
  gap: 12px 16px;

  :deep(.el-form-item) {
    margin-bottom: 0;
  }
}

.operation-log-ellipsis {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-family: Consolas, Monaco, 'Courier New', monospace;
  font-size: 13px;
}

:global(.operation-log-params-tooltip) {
  max-width: 560px;
  max-height: 360px;
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-word;
  line-height: 1.6;
}
</style>