<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import {
  deleteTicketProblemCategory,
  listTicketProblemCategories,
  saveTicketProblemCategory,
  type TicketProblemCategory,
} from '@/api/support'
import {
  createCategoryValue,
  mergeProblemCategories,
  removeLocalProblemCategory,
  writeLocalProblemCategory,
} from '@/admin-console/utils/ticket-problem-category'

const visible = defineModel<boolean>({ default: false })

const emit = defineEmits<{
  changed: [category?: TicketProblemCategory]
}>()

const loading = ref(false)
const saving = ref(false)
const categories = ref<TicketProblemCategory[]>([])
const keyword = ref('')
const editorVisible = ref(false)
const editorMode = ref<'add' | 'edit'>('add')
const pendingDelete = ref<TicketProblemCategory | null>(null)
const deleting = ref(false)
const deleteDialogVisible = computed({
  get: () => pendingDelete.value !== null,
  set: (open) => {
    if (!open) pendingDelete.value = null
  },
})
const form = reactive({
  value: '',
  label: '',
})

const filteredCategories = computed(() => {
  const text = keyword.value.trim().toLowerCase()
  if (!text) return categories.value
  return categories.value.filter((item) =>
    `${item.label} ${item.value}`.toLowerCase().includes(text),
  )
})

async function loadCategories() {
  loading.value = true
  let remote: TicketProblemCategory[] = []
  try {
    remote = await listTicketProblemCategories()
  } catch {
    remote = []
  } finally {
    categories.value = mergeProblemCategories(remote)
    loading.value = false
  }
}

watch(visible, (show) => {
  if (show) void loadCategories()
})

function openCreate() {
  editorMode.value = 'add'
  form.value = createCategoryValue('新分类')
  form.label = ''
  editorVisible.value = true
}

function openEdit(row: TicketProblemCategory) {
  if (row.builtin) return
  editorMode.value = 'edit'
  form.value = row.value
  form.label = row.label
  editorVisible.value = true
}

async function saveCategory() {
  const label = form.label.trim()
  if (!label) {
    ElMessage.warning('请输入问题分类名称')
    return
  }
  if (categories.value.some((item) => item.label === label && item.value !== form.value)) {
    ElMessage.warning('已存在同名问题分类')
    return
  }

  const payload: TicketProblemCategory = {
    value: editorMode.value === 'add' ? createCategoryValue(label) : form.value,
    label,
    builtin: false,
  }

  saving.value = true
  let synced = false
  try {
    const remote = await saveTicketProblemCategory(payload)
    if (remote && typeof remote === 'object' && (remote.value || remote.label)) {
      payload.value = remote.value || payload.value
      payload.label = remote.label || payload.label
      synced = true
    }
  } catch {
    synced = false
  } finally {
    saving.value = false
  }

  writeLocalProblemCategory(payload)
  await loadCategories()
  editorVisible.value = false
  emit('changed', payload)
  ElMessage.success(synced ? '问题分类已保存' : '问题分类已保存在本地，可在下拉中搜索选择')
}

function askRemoveCategory(row: TicketProblemCategory) {
  if (row.builtin) {
    ElMessage.warning('系统分类不能删除')
    return
  }
  pendingDelete.value = row
}

async function confirmRemoveCategory() {
  const row = pendingDelete.value
  if (!row) return

  deleting.value = true
  try {
    try {
      await deleteTicketProblemCategory(row.value)
    } catch {
      // local still deleted
    }
    removeLocalProblemCategory(row.value)
    await loadCategories()
    pendingDelete.value = null
    emit('changed')
    ElMessage.success('问题分类已删除')
  } finally {
    deleting.value = false
  }
}
</script>

<template>
  <el-dialog
    v-model="visible"
    title="问题分类管理"
    width="640px"
    align-center
    append-to-body
    :z-index="4300"
    :close-on-click-modal="false"
  >
    <div class="category-manager">
      <div class="category-manager__toolbar">
        <el-input v-model="keyword" placeholder="搜索问题分类" clearable style="width: 240px" />
        <el-button type="primary" @click="openCreate">新增分类</el-button>
      </div>
      <el-table :data="filteredCategories" v-loading="loading" max-height="380" stripe>
        <el-table-column prop="label" label="分类名称" min-width="180" show-overflow-tooltip />
        <el-table-column label="来源" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="row.builtin ? 'info' : 'success'" size="small">
              {{ row.builtin ? '系统' : '自定义' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="160" align="center">
          <template #default="{ row }">
            <el-button v-if="!row.builtin" type="primary" link @click="openEdit(row)">编辑</el-button>
            <el-button v-if="!row.builtin" type="danger" link @click="askRemoveCategory(row)">删除</el-button>
            <span v-else class="category-manager__locked">系统预设</span>
          </template>
        </el-table-column>
      </el-table>
    </div>
  </el-dialog>

  <el-dialog
    v-model="editorVisible"
    :title="editorMode === 'add' ? '新增问题分类' : '编辑问题分类'"
    width="460px"
    align-center
    append-to-body
    :z-index="4400"
    :close-on-click-modal="false"
  >
    <el-form label-position="top">
      <el-form-item label="分类名称" required>
        <el-input v-model="form.label" maxlength="20" show-word-limit placeholder="例如：退货换货、发票问题" />
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="editorVisible = false">取消</el-button>
      <el-button type="primary" :loading="saving" @click="saveCategory">保存</el-button>
    </template>
  </el-dialog>

  <el-dialog
    v-model="deleteDialogVisible"
    title="删除问题分类"
    width="420px"
    align-center
    append-to-body
    :z-index="8000"
    :close-on-click-modal="false"
  >
    <p class="delete-confirm-text">
      确定删除问题分类「{{ pendingDelete?.label }}」吗？该分类下的模板仍会保留。
    </p>
    <template #footer>
      <el-button @click="pendingDelete = null">取消</el-button>
      <el-button type="danger" :loading="deleting" @click="confirmRemoveCategory">删除</el-button>
    </template>
  </el-dialog>
</template>

<style scoped lang="scss">
.category-manager__toolbar {
  display: flex;
  gap: 8px;
  margin-bottom: 12px;
}

.category-manager__locked {
  font-size: 12px;
  color: #94a3b8;
}

.delete-confirm-text {
  margin: 0;
  line-height: 1.7;
  color: #334155;
}
</style>
