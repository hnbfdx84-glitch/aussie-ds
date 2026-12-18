<template>
  <AdminPageShell>
    <AdminFilterCard>
      <el-form :inline="true">
        <el-form-item label="标题">
          <el-input v-model="filters.title" placeholder="输入公告标题" clearable @keyup.enter="onSearch"/>
        </el-form-item>
        <el-form-item label="发布状态">
          <el-select v-model="filters.publishStatus" placeholder="请选择" style="width: 160px" @change="onSearch">
            <el-option label="全部" value="" />
            <el-option label="已发布" value="published" />
            <el-option label="草稿" value="draft" />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="onSearch">搜索</el-button>
          <el-button @click="onReset">重置</el-button>
          <el-button type="primary" @click="openEditor()">新增公告</el-button>
          <CustomButton type="success" :disabled="selectedRows.length === 0" @click="batchPublish">发布</CustomButton>
          <CustomButton type="danger" :disabled="selectedRows.length === 0" @click="batchDelete">删除</CustomButton>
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
          :data="pager.records.value"
          v-loading="pager.loading?.value ?? false"
          border
          style="width: 100%"
          max-height="520"
          @selection-change="handleSelectionChange"
      >
        <el-table-column type="selection" width="55" />

        <el-table-column prop="title" label="标题" min-width="200" />
        <el-table-column label="发布范围" width="120" align="center">
          <template #default="{ row }">{{ scopeMap[row.scope] || row.scope }}</template>
        </el-table-column>
        <el-table-column label="目标人数" width="100" align="center">
          <template #default="{ row }">
            <span
                v-if="row.scope === 'selected'"
                class="target-count-link"
                @click="openTargetUsers(row)"
            >{{ row.targetUserCount ?? 0 }} 人</span>
            <span v-else>-</span>
          </template>
        </el-table-column>
        <el-table-column label="发布状态" width="110" align="center">
          <template #default="{ row }">
            <AdminStatusTag :text="statusMap[row.publishStatus] || row.publishStatus" />
          </template>
        </el-table-column>
        <el-table-column label="置顶" width="90" align="center">
          <template #default="{ row }">
            <AdminStatusTag :text="row.pinned ? '已置顶' : '未置顶'" />
          </template>
        </el-table-column>

        <!-- 优化点：列名修正为“发布时间” (原字段为 publishedAt) -->
        <el-table-column label="发布时间" min-width="100" align="center">
          <template #default="{ row }">
            {{ formatDateTime(row.publishedAt) }}
          </template>
        </el-table-column>

        <el-table-column label="操作人" width="120" align="center">
          <template #default="{ row }">
            {{ row.updateBy || '-' }}
          </template>
        </el-table-column>

        <el-table-column label="操作" min-width="240" align="center">
          <template #default="{ row }">
            <AdminTableActions>
              <AdminActionButton v-if="row.publishStatus === 'draft'" variant="primary" @click="openEditor(row)">编辑
              </AdminActionButton>
              <AdminActionButton variant="warning" @click="openPreview(row)">预览</AdminActionButton>
              <AdminActionButton variant="info" @click="togglePin(row.id)">{{ row.pinned ? '取消置顶' : '置顶' }}</AdminActionButton>
            </AdminTableActions>
          </template>
        </el-table-column>
      </el-table>
    </AdminTableCard>

    <AdminRichTextDialog
        v-model="editorVisible"
        :title="editorTitle"
        :initial-content="currentRecord?.content || ''"
        @save="onSave"
    >
      <el-form :model="currentRecord!" label-width="100px" style="padding: 0 4px">
        <el-form-item label="公告标题" required>
          <el-input v-model="currentRecord!.title" placeholder="请输入公告标题" />
        </el-form-item>
        <el-form-item label="发布范围">
          <el-select v-model="currentRecord!.scope" style="width: 100%">
            <el-option label="全站" value="all" />
            <el-option label="分销商" value="distributor" />
            <el-option label="指定用户" value="selected" />
          </el-select>
        </el-form-item>
        <el-form-item v-if="currentRecord!.scope === 'selected'" label="目标用户">
          <div style="width: 100%">
            <el-button type="primary" size="small" @click="openUserPicker">
              选择用户（{{ currentRecord!.targetUserIds?.length || 0 }} 人）
            </el-button>
          </div>
        </el-form-item>
        <el-form-item label="置顶">
          <el-switch v-model="currentRecord!.pinned" />
        </el-form-item>
      </el-form>
    </AdminRichTextDialog>

    <!-- User Picker Dialog -->
    <el-dialog v-model="userPickerVisible" title="选择目标用户" width="640px" destroy-on-close>
      <div style="margin-bottom: 12px; display: flex; gap: 8px">
        <el-input
            v-model="userKeyword"
            placeholder="搜索用户名、昵称、手机号或邮箱"
            clearable
            @clear="loadUsers(true)"
            @keyup.enter="loadUsers(true)"
        />
        <el-button type="primary" @click="loadUsers(true)">搜索</el-button>
      </div>

      <el-table
          ref="userTableRef"
          :data="userList"
          style="width: 100%"
          max-height="360"
          row-key="userId"
          @selection-change="onUserSelectionChange"
      >
        <el-table-column type="selection" width="50" />
        <el-table-column prop="username" label="用户名" min-width="120" />
        <el-table-column prop="nickname" label="昵称" min-width="120" />
        <el-table-column prop="mobile" label="手机号" width="130" />
        <el-table-column prop="role" label="角色" min-width="100" />
      </el-table>

      <div style="margin-top: 12px; text-align: right">
        <!-- 优化点：分页组件增加 total 显示 -->
        <el-pagination
            small
            layout="total, prev, pager, next"
            :total="selectedUsersTotal"
            :page-size="userPageSize"
            :current-page="userPageNum"
            @current-change="onUserPageChange"
        />
      </div>

      <template #footer>
        <el-button @click="userPickerVisible = false">取消</el-button>
        <el-button type="primary" @click="confirmUsers">
          确认（已选 {{ selectedUserIds.length }} 人）
        </el-button>
      </template>
    </el-dialog>

    <AdminRichTextPreviewDialog
        v-model="previewVisible"
        :title="previewTitle"
        :content="previewContent"
        @closed="clearPreview"
    />

    <!-- Target Users Preview Dialog -->
    <el-dialog
        v-model="targetUsersVisible"
        title="目标用户列表"
        width="720px"
        class="target-user-dialog"
        destroy-on-close
    >
      <div v-if="!targetUsersLoading && targetUsersList.length > 0" class="target-user-stats">
        共 {{ targetUsersList.length }} 名目标用户
      </div>

      <el-table
          v-loading="targetUsersLoading"
          :data="targetUsersList"
          style="width: 100%"
          max-height="420"
          row-key="userId"
      >
        <el-table-column type="index" label="#" width="50" align="center" />
        <el-table-column prop="username" label="用户账号" min-width="140" />
        <el-table-column prop="nickname" label="昵称" min-width="120" />
        <el-table-column prop="mobile" label="手机号" width="140" align="center" />
        <el-table-column prop="role" label="角色" min-width="120" align="center" />
      </el-table>

      <div v-if="!targetUsersLoading && targetUsersList.length === 0" class="empty-state">
        <span>📭 暂无目标用户</span>
      </div>
    </el-dialog>
  </AdminPageShell>
</template>

<script setup lang="ts">
import {nextTick, onMounted, reactive, ref} from 'vue'
import {ElMessage, ElMessageBox} from 'element-plus'
import AdminPageShell from '@/admin-console/components/AdminPageShell.vue'
import AdminFilterCard from '@/admin-console/components/AdminFilterCard.vue'
import AdminTableCard from '@/admin-console/components/AdminTableCard.vue'
import AdminRichTextDialog from '@/admin-console/components/AdminRichTextDialog.vue'
import AdminStatusTag from '@/admin-console/components/AdminStatusTag.vue'
import {adminServerPagination} from '@/admin-console/composables/useAdminPagination'
import {
  addNotice,
  deleteNotice,
  type DistributorRecord,
  getNotice,
  listDistributors,
  listNotices,
  listNoticeTargetUsers,
  type NoticeQuery,
  type NoticeRecord,
  publishNotice,
  toggleNoticePin,
  updateNotice,
} from '@/admin-console/api/notice'
import AdminActionButton from "@/admin-console/components/AdminActionButton.vue"
import AdminTableActions from "@/admin-console/components/AdminTableActions.vue"
import CustomButton from "@/admin-console/components/CustomButton.vue"
import AdminRichTextPreviewDialog from '@/admin-console/components/AdminRichTextPreviewDialog.vue'

const filters = reactive<NoticeQuery>({
  title: '',
  publishStatus: '',
})

const pager = adminServerPagination(
    (pageNum: number, pageSize: number) =>
        listNotices({...filters, pageNum, pageSize}),
    {pageSize: 10},
)

const editorVisible = ref(false)
const previewVisible = ref(false)
const previewTitle = ref('')
const previewContent = ref('')
const currentRecord = ref<NoticeRecord | null>(null)
const editorTitle = ref('编辑公告')
const isNew = ref(false)

// target users preview state
const targetUsersVisible = ref(false)
const targetUsersLoading = ref(false)
const targetUsersList = ref<DistributorRecord[]>([])

// user picker state
const userPickerVisible = ref(false)
const userKeyword = ref('')
const userList = ref<DistributorRecord[]>([])
const selectedUserIds = ref<number[]>([])
const selectedUsersTotal = ref(0)
const userPageNum = ref(1)
const userPageSize = 10
const userTableRef = ref()
let restoringSelection = false

// 多选状态
const selectedRows = ref<NoticeRecord[]>([])

const statusMap: Record<string, string> = {
  draft: '草稿',
  published: '已发布',
}

const scopeMap: Record<string, string> = {
  all: '全站',
  distributor: '分销商',
  selected: '指定用户',
}

// ---------- 格式化时间到分钟 ----------
function formatDateTime(dateStr: string) {
  if (!dateStr) return ''
  const date = new Date(dateStr)
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  return `${year}-${month}-${day} ${hours}:${minutes}`
}

async function loadUsers(resetPage = false) {
  if (resetPage) userPageNum.value = 1
  try {
    const res = await listDistributors({
      pageNum: userPageNum.value,
      pageSize: userPageSize,
      keyword: userKeyword.value || undefined,
    })
    userList.value = res.records
    selectedUsersTotal.value = res.total
    await nextTick()
    restoringSelection = true
    if (userTableRef.value) {
      userList.value.forEach((row) => {
        if (selectedUserIds.value.includes(row.userId)) {
          ;(userTableRef.value as any).toggleRowSelection(row, true)
        }
      })
    }
    restoringSelection = false
  } catch {
    // 优化：增加用户可见的错误提示
    ElMessage.error('加载用户列表失败，请稍后重试')
  }
}

function openUserPicker() {
  userKeyword.value = ''
  selectedUserIds.value = currentRecord.value?.targetUserIds
      ? [...currentRecord.value.targetUserIds]
      : []
  userPageNum.value = 1
  userPickerVisible.value = true
  nextTick(() => loadUsers(true))
}

function onUserSelectionChange(rows: DistributorRecord[]) {
  if (restoringSelection) return
  const otherPageIds = selectedUserIds.value.filter(
      (id) => !userList.value.some((u) => u.userId === id),
  )
  selectedUserIds.value = [...otherPageIds, ...rows.map((r) => r.userId)]
}

function confirmUsers() {
  if (currentRecord.value) {
    currentRecord.value.targetUserIds = [...selectedUserIds.value]
    currentRecord.value.targetUserCount = selectedUserIds.value.length
  }
  userPickerVisible.value = false
}

onMounted(() => {
  pager.load()
})

async function openTargetUsers(row: NoticeRecord) {
  if (row.scope !== 'selected') return
  targetUsersVisible.value = true
  targetUsersLoading.value = true
  targetUsersList.value = []
  try {
    targetUsersList.value = await listNoticeTargetUsers(row.id)
  } catch {
    ElMessage.error('加载目标用户失败')
  } finally {
    targetUsersLoading.value = false
  }
}

function openPreview(record: NoticeRecord) {
  previewTitle.value = `公告预览：${record.title}`
  previewContent.value = record.content || ''
  previewVisible.value = true
}

function clearPreview() {
  if (previewVisible.value) return
  previewTitle.value = ''
  previewContent.value = ''
}

async function openEditor(record?: NoticeRecord) {
  if (record) {
    try {
      const detail = await getNotice(record.id)
      currentRecord.value = {
        ...record,
        ...detail,
        targetUserIds: detail.targetUserIds || [],
        targetUserCount: detail.targetUserIds?.length ?? record.targetUserCount ?? 0,
      }
    } catch {
      currentRecord.value = {...record}
      ElMessage.error('加载公告详情失败，已使用列表数据')
    }
    editorTitle.value = `编辑：${record.title}`
    isNew.value = false
  } else {
    currentRecord.value = {
      id: 0,
      title: '',
      scope: 'all',
      content: '',
      publishStatus: 'draft',
      pinned: false,
      publishedAt: '',
      createTime: '',
      updateTime: '',
      targetUserIds: [],
      targetUserCount: 0,
    }
    editorTitle.value = '新增公告'
    isNew.value = true
  }
  editorVisible.value = true
}

async function onSave(content: string) {
  if (!currentRecord.value) return
  const payload: Record<string, unknown> = {
    title: currentRecord.value.title,
    scope: currentRecord.value.scope,
    content,
    publishStatus: currentRecord.value.publishStatus || 'draft',
    pinned: currentRecord.value.pinned || false,
  }
  if (!isNew.value) payload.id = currentRecord.value.id
  if (currentRecord.value.scope === 'selected') {
    payload.targetUserIds = currentRecord.value.targetUserIds || []
  }

  try {
    if (isNew.value) {
      await addNotice(payload)
      ElMessage.success('公告已创建')
    } else {
      await updateNotice(payload)
      ElMessage.success('公告已更新')
    }
    editorVisible.value = false
    pager.load()
  } catch {
    ElMessage.error('操作失败')
  }
}

async function publishRecord(id: number) {
  try {
    await publishNotice(id)
    ElMessage.success('已发布')
    pager.load()
  } catch {
    ElMessage.error('发布失败')
  }
}

async function togglePin(id: number) {
  try {
    await toggleNoticePin(id)
    ElMessage.success('置顶状态已更新')
    pager.load()
  } catch {
    ElMessage.error('操作失败')
  }
}

async function deleteRecord(id: number) {
  try {
    await ElMessageBox.confirm('确认删除该公告？', '提示', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning',
    })
    await deleteNotice(id)
    ElMessage.success('已删除')
    pager.load()
  } catch {
    // cancelled or error
  }
}

// 批量发布
async function batchPublish() {
  if (selectedRows.value.length === 0) {
    ElMessage.warning('请先选择要发布的公告')
    return
  }
  const toPublish = selectedRows.value.filter(row => row.publishStatus !== 'published')
  if (toPublish.length === 0) {
    ElMessage.warning('所选公告均已发布，无需重复发布')
    return
  }
  try {
    await ElMessageBox.confirm(`确认发布选中的 ${toPublish.length} 个公告？`, '提示', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'info',
    })
    const results = await Promise.allSettled(toPublish.map(row => publishNotice(row.id)))
    const succeeded = results.filter(r => r.status === 'fulfilled').length
    const failed = results.filter(r => r.status === 'rejected').length
    if (failed === 0) {
      ElMessage.success(`成功发布 ${succeeded} 个公告`)
    } else {
      ElMessage.warning(`发布完成：成功 ${succeeded} 个，失败 ${failed} 个`)
    }
    pager.load()
    selectedRows.value = []
  } catch {
    // 用户取消
  }
}

// 批量删除
async function batchDelete() {
  if (selectedRows.value.length === 0) {
    ElMessage.warning('请先选择要删除的公告')
    return
  }
  try {
    await ElMessageBox.confirm(`确认删除选中的 ${selectedRows.value.length} 个公告？此操作不可恢复！`, '提示', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning',
    })
    const results = await Promise.allSettled(selectedRows.value.map(row => deleteNotice(row.id)))
    const succeeded = results.filter(r => r.status === 'fulfilled').length
    const failed = results.filter(r => r.status === 'rejected').length
    if (failed === 0) {
      ElMessage.success(`成功删除 ${succeeded} 个公告`)
    } else {
      ElMessage.warning(`删除完成：成功 ${succeeded} 个，失败 ${failed} 个`)
    }
    pager.load()
    selectedRows.value = []
  } catch {
    // 用户取消
  }
}

function handleSelectionChange(rows: NoticeRecord[]) {
  selectedRows.value = rows
}

function onSearch() {
  pager.resetPage()
}

function onReset() {
  filters.title = ''
  filters.publishStatus = ''
  pager.resetPage()
}

function onUserPageChange(page: number) {
  userPageNum.value = page
  loadUsers()
}
</script>

<style scoped>
.target-count-link {
  color: #409eff;
  cursor: pointer;
  text-decoration: underline;
  font-size: 13px;
}

.target-count-link:hover {
  color: #66b1ff;
  text-decoration: none;
}


.btn-blue:hover,
.btn-red:hover {
  opacity: 0.85;
}

/* ===== 目标用户列表对话框 - 大气简约样式 ===== */
:deep(.target-user-dialog .el-dialog) {
  border-radius: 16px;
  box-shadow: 0 20px 60px 0 rgba(0, 0, 0, 0.08);
  overflow: hidden;
}

:deep(.target-user-dialog .el-dialog__header) {
  padding: 20px 28px;
  background-color: #ffffff;
  border-bottom: 1px solid #f1f5f9;
}

:deep(.target-user-dialog .el-dialog__title) {
  font-size: 16px;
  font-weight: 600;
  color: #0f172a;
  letter-spacing: 0.3px;
}

:deep(.target-user-dialog .el-dialog__body) {
  padding: 24px 28px 20px 28px;
  background-color: #ffffff;
}

:deep(.target-user-dialog .el-dialog__footer) {
  padding: 16px 28px 24px 28px;
  border-top: 1px solid #f1f5f9;
}

.target-user-stats {
  display: inline-block;
  margin-bottom: 16px;
  padding: 4px 18px;
  background: #f1f5f9;
  color: #475569;
  font-size: 13px;
  font-weight: 500;
  border-radius: 20px;
  letter-spacing: 0.3px;
}

:deep(.target-user-dialog .el-table) {
  border: 1px solid #f1f5f9;
  border-radius: 12px;
  overflow: hidden;
}

:deep(.target-user-dialog .el-table th.el-table__cell) {
  background-color: #f8fafc;
  color: #1e293b;
  font-weight: 600;
  font-size: 13px;
  padding: 12px 0;
  border-bottom: 1px solid #e2e8f0;
}

:deep(.target-user-dialog .el-table .el-table__cell) {
  padding: 12px 0;
  color: #334155;
  font-size: 14px;
  border-bottom: 1px solid #f1f5f9;
}

:deep(.target-user-dialog .el-table .el-table__body tr:last-child .el-table__cell) {
  border-bottom: none;
}

:deep(.target-user-dialog .el-table__body tr:hover > td) {
  background-color: #f8fafc !important;
}

:deep(.target-user-dialog .el-table__body tr.el-table__row--striped td) {
  background-color: #fcfcfd;
}

.empty-state {
  display: flex;
  justify-content: center;
  align-items: center;
  padding: 60px 0;
  color: #94a3b8;
  font-size: 14px;
  background: #ffffff;
  border-radius: 12px;
}

.empty-state span {
  opacity: 0.7;
}
</style>