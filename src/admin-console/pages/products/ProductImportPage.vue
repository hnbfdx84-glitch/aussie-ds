<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { UploadFilled } from '@element-plus/icons-vue'
import AdminPageShell from '@/admin-console/components/AdminPageShell.vue'
import AdminHeaderCard from '@/admin-console/components/AdminHeaderCard.vue'
import AdminFilterCard from '@/admin-console/components/AdminFilterCard.vue'
import AdminActionButton from '@/admin-console/components/AdminActionButton.vue'
import AdminTableActions from '@/admin-console/components/AdminTableActions.vue'
import AdminTableCard from '@/admin-console/components/AdminTableCard.vue'
import AdminStatusTag from '@/admin-console/components/AdminStatusTag.vue'

const logs = ref([
  {
    fileName: 'product-template-batch1.xlsx',
    uploadedAt: '2026-05-28 11:00',
    status: '导入成功',
    progress: 100,
    success: 120,
    failed: 0,
    detail: ['全部记录导入成功。'],
  },
  {
    fileName: 'product-template-batch2.xlsx',
    uploadedAt: '2026-05-28 10:35',
    status: '部分失败',
    progress: 100,
    success: 96,
    failed: 4,
    detail: ['第 18 行 SKU 重复', '第 36 行价格格式错误', '第 72 行库存为空', '第 103 行分类不存在'],
  },
  {
    fileName: 'product-template-batch3.xls',
    uploadedAt: '2026-05-27 18:10',
    status: '处理中',
    progress: 36,
    success: 0,
    failed: 0,
    detail: ['任务正在队列中处理，请稍后刷新。'],
  },
])

const detailVisible = ref(false)
const activeLog = ref<(typeof logs.value)[number] | null>(null)

function openDetail(row: (typeof logs.value)[number]) {
  activeLog.value = row
  detailVisible.value = true
}

let timer: ReturnType<typeof setInterval> | null = null

function tickProgress() {
  logs.value = logs.value.map((log) => {
    if (log.status !== '处理中') return log
    const nextProgress = Math.min(log.progress + 8, 100)
    if (nextProgress >= 100) {
      return {
        ...log,
        progress: 100,
        status: '导入成功',
        success: 118,
        failed: 2,
        detail: ['第 14 行图片链接为空', '第 33 行类目编码不存在'],
      }
    }
    return { ...log, progress: nextProgress }
  })
}

onMounted(() => {
  timer = setInterval(tickProgress, 2500)
})

onBeforeUnmount(() => {
  if (timer) clearInterval(timer)
})
</script>

<template>
  <AdminPageShell>
    <AdminFilterCard>
      <el-upload drag :auto-upload="false" class="import-upload">
        <el-icon class="el-icon--upload"><UploadFilled /></el-icon>
        <div class="el-upload__text">将 Excel 文件拖到此处，或<em>点击上传</em></div>
        <template #tip>
          <div class="el-upload__tip">仅支持 .xls / .xlsx，建议使用官方导入模板。</div>
        </template>
      </el-upload>
      <el-button>下载导入模板</el-button>
    </AdminFilterCard>

    <AdminTableCard :total="logs.length" :show-pagination="false">
      <el-table :data="logs" style="width: 100%">
        <el-table-column prop="fileName" label="文件名" min-width="220" />
        <el-table-column prop="uploadedAt" label="上传时间" min-width="160" />
        <el-table-column label="导入状态" width="220">
          <template #default="{ row }">
            <div class="status-cell">
              <AdminStatusTag :text="row.status" />
              <el-progress
                v-if="row.status === '处理中'"
                :percentage="row.progress"
                :stroke-width="7"
                :show-text="false"
              />
            </div>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="200" align="center">
          <template #default="{ row }">
            <AdminTableActions>
              <AdminActionButton @click="openDetail(row)">查看详情</AdminActionButton>
              <AdminActionButton variant="danger">删除</AdminActionButton>
            </AdminTableActions>
          </template>
        </el-table-column>
      </el-table>
    </AdminTableCard>

    <el-drawer v-model="detailVisible" title="导入任务详情" size="480px">
      <template v-if="activeLog">
        <el-descriptions :column="1" border>
          <el-descriptions-item label="文件名">{{ activeLog.fileName }}</el-descriptions-item>
          <el-descriptions-item label="上传时间">{{ activeLog.uploadedAt }}</el-descriptions-item>
          <el-descriptions-item label="任务状态">{{ activeLog.status }}</el-descriptions-item>
          <el-descriptions-item label="成功/失败">{{ activeLog.success }} / {{ activeLog.failed }}</el-descriptions-item>
        </el-descriptions>
        <div class="import-detail__list">
          <h4>日志明细</h4>
          <el-alert
            v-for="item in activeLog.detail"
            :key="item"
            :title="item"
            type="info"
            show-icon
            :closable="false"
          />
        </div>
      </template>
    </el-drawer>
  </AdminPageShell>
</template>

<style scoped>
.import-upload {
  width: 100%;
}

.status-cell {
  display: grid;
  gap: 6px;
}

.import-detail__list {
  margin-top: 14px;
  display: grid;
  gap: 8px;
}

.import-detail__list h4 {
  margin: 0 0 4px;
  color: #334155;
}
</style>
