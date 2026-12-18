<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import {
  deleteTicketEmailTemplate,
  listTicketEmailTemplates,
  listTicketProblemCategories,
  saveTicketEmailTemplate,
  type TicketEmailScene,
  type TicketEmailTemplate,
  type TicketProblemCategory,
} from '@/api/support'
import {
  mergeTicketEmailTemplates,
  removeLocalTemplate,
  TICKET_EMAIL_VARIABLES,
  templateCategoryLabel,
  writeLocalTemplate,
} from '@/admin-console/utils/ticket-email'
import { mergeProblemCategories } from '@/admin-console/utils/ticket-problem-category'
import TicketProblemCategoryManager from '@/admin-console/components/TicketProblemCategoryManager.vue'

const visible = defineModel<boolean>({ default: false })

const props = defineProps<{
  scene: TicketEmailScene
}>()

const emit = defineEmits<{
  changed: [template?: TicketEmailTemplate]
}>()

const loading = ref(false)
const saving = ref(false)
const templates = ref<TicketEmailTemplate[]>([])
const categories = ref(mergeProblemCategories())
const filterCategory = ref('')
const keyword = ref('')
const editorVisible = ref(false)
const editorMode = ref<'add' | 'edit'>('add')
const categoryManagerVisible = ref(false)
const pendingDelete = ref<TicketEmailTemplate | null>(null)
const deleting = ref(false)
const deleteDialogVisible = computed({
  get: () => pendingDelete.value !== null,
  set: (open) => {
    if (!open) pendingDelete.value = null
  },
})

const form = reactive({
  id: '' as string | number,
  category: 'GENERAL',
  name: '',
  subject: '',
  content: '',
})

const variableHints = TICKET_EMAIL_VARIABLES.map((item) => `{{${item}}}`)

const filteredTemplates = computed(() => {
  const keywordText = keyword.value.trim().toLowerCase()
  return templates.value.filter((item) => {
    if (filterCategory.value && (item.category || 'GENERAL') !== filterCategory.value) return false
    if (!keywordText) return true
    return [item.name, item.subject, item.content].some((text) =>
      String(text || '')
        .toLowerCase()
        .includes(keywordText),
    )
  })
})

async function loadCategories() {
  let remote: TicketProblemCategory[] = []
  try {
    remote = await listTicketProblemCategories()
  } catch {
    remote = []
  }
  categories.value = mergeProblemCategories(remote)
}

async function loadTemplates() {
  loading.value = true
  let remote: TicketEmailTemplate[] = []
  try {
    remote = await listTicketEmailTemplates(props.scene)
  } catch {
    remote = []
  } finally {
    templates.value = mergeTicketEmailTemplates(props.scene, remote)
    loading.value = false
  }
}

watch(visible, (show) => {
  if (show) {
    void loadCategories()
    void loadTemplates()
  }
})

function onCategoriesChanged(category?: TicketProblemCategory) {
  void loadCategories()
  if (category?.value) filterCategory.value = category.value
}

function resetForm() {
  form.id = ''
  form.category = filterCategory.value || 'GENERAL'
  form.name = ''
  form.subject = ''
  form.content = ''
}

function openCreate() {
  editorMode.value = 'add'
  resetForm()
  form.id = `local-${Date.now()}`
  editorVisible.value = true
}

function openEdit(row: TicketEmailTemplate, asCopy = false) {
  editorMode.value = asCopy || row.builtin ? 'add' : 'edit'
  form.id = asCopy || row.builtin ? `local-${Date.now()}` : row.id
  form.category = row.category || 'GENERAL'
  form.name = asCopy || row.builtin ? `${row.name}（自定义）` : row.name
  form.subject = row.subject
  form.content = row.content
  editorVisible.value = true
}

async function saveTemplate() {
  if (!form.name.trim()) {
    ElMessage.warning('请输入模板名称')
    return
  }
  if (!form.subject.trim() || !form.content.trim()) {
    ElMessage.warning('请填写邮件主题和正文')
    return
  }

  const previousId = String(form.id || '')
  const payload: TicketEmailTemplate = {
    id: previousId || `local-${Date.now()}`,
    name: form.name.trim(),
    subject: form.subject.trim(),
    content: form.content.trim(),
    category: form.category,
    scene: props.scene,
    builtin: false,
  }

  saving.value = true
  let synced = false
  try {
    const remote = await saveTicketEmailTemplate({
      id: String(payload.id).startsWith('local-') ? undefined : payload.id,
      name: payload.name,
      subject: payload.subject,
      content: payload.content,
      category: payload.category,
      scene: props.scene,
    })
    if (remote && typeof remote === 'object') {
      const remoteId = (remote as TicketEmailTemplate).id
      if (remoteId !== undefined && remoteId !== null && String(remoteId).trim()) {
        payload.id = remoteId
      }
      if ((remote as TicketEmailTemplate).name || remoteId) synced = true
    }
  } catch {
    synced = false
  } finally {
    saving.value = false
  }

  if (previousId && String(payload.id) !== previousId) {
    removeLocalTemplate(props.scene, previousId)
  }
  writeLocalTemplate(props.scene, payload)
  await loadTemplates()
  editorVisible.value = false
  emit('changed', payload)
  ElMessage.success(synced ? '模板已保存' : '模板已保存在本地，可在回复下拉中直接选择')
}

function askRemoveTemplate(row: TicketEmailTemplate) {
  if (row.builtin) return
  pendingDelete.value = row
}

async function confirmRemoveTemplate() {
  const row = pendingDelete.value
  if (!row) return

  deleting.value = true
  try {
    if (!String(row.id).startsWith('local-')) {
      try {
        await deleteTicketEmailTemplate(row.id)
      } catch {
        // keep local delete
      }
    }
    removeLocalTemplate(props.scene, row.id)
    await loadTemplates()
    pendingDelete.value = null
    emit('changed')
    ElMessage.success('模板已删除')
  } finally {
    deleting.value = false
  }
}
</script>

<template>
  <el-dialog
    v-model="visible"
    title="回复模板管理"
    width="860px"
    align-center
    append-to-body
    :z-index="4100"
    :close-on-click-modal="false"
  >
    <div class="template-manager">
      <div class="template-manager__toolbar">
        <el-select v-model="filterCategory" placeholder="全部问题分类" clearable filterable teleported popper-class="ticket-email-select-dropdown" style="width: 180px">
          <el-option
            v-for="item in categories"
            :key="item.value"
            :label="item.label"
            :value="item.value"
          />
        </el-select>
        <el-input v-model="keyword" placeholder="搜索模板名称或内容" clearable style="width: 240px" />
        <el-button @click="categoryManagerVisible = true">管理分类</el-button>
        <el-button type="primary" @click="openCreate">新增模板</el-button>
      </div>

      <el-table :data="filteredTemplates" v-loading="loading" max-height="420" stripe>
        <el-table-column label="问题分类" width="120" align="center">
          <template #default="{ row }">{{ templateCategoryLabel(row.category) }}</template>
        </el-table-column>
        <el-table-column prop="name" label="模板名称" min-width="160" show-overflow-tooltip />
        <el-table-column prop="subject" label="邮件主题" min-width="220" show-overflow-tooltip />
        <el-table-column label="来源" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="row.builtin ? 'info' : 'success'" size="small">
              {{ row.builtin ? '系统' : '自定义' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="220" align="center">
          <template #default="{ row }">
            <el-button v-if="!row.builtin" type="primary" link @click="openEdit(row)">编辑</el-button>
            <el-button type="primary" link @click="openEdit(row, true)">复制</el-button>
            <el-button v-if="!row.builtin" type="danger" link @click="askRemoveTemplate(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </div>
  </el-dialog>

  <el-dialog
    v-model="editorVisible"
    :title="editorMode === 'add' ? '新增回复模板' : '编辑回复模板'"
    width="640px"
    align-center
    append-to-body
    :z-index="4200"
    :close-on-click-modal="false"
  >
    <el-form label-position="top">
      <el-form-item label="问题分类" required>
        <el-select v-model="form.category" placeholder="请选择问题分类" filterable teleported popper-class="ticket-email-select-dropdown" style="width: 100%">
          <el-option
            v-for="item in categories"
            :key="item.value"
            :label="item.label"
            :value="item.value"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="模板名称" required>
        <el-input v-model="form.name" placeholder="例如：物流延误说明" maxlength="40" show-word-limit />
      </el-form-item>
      <el-form-item label="邮件主题" required>
        <el-input v-model="form.subject" placeholder="可使用 {{ticketNo}} {{name}} 等变量" />
      </el-form-item>
      <el-form-item label="邮件正文" required>
        <el-input v-model="form.content" type="textarea" :rows="10" placeholder="按问题分类编写可复用的回复内容" />
        <p class="variable-hint">
          可用变量：
          <code v-for="item in variableHints" :key="item">{{ item }}</code>
        </p>
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="editorVisible = false">取消</el-button>
      <el-button type="primary" :loading="saving" @click="saveTemplate">保存模板</el-button>
    </template>
  </el-dialog>
  <TicketProblemCategoryManager v-model="categoryManagerVisible" @changed="onCategoriesChanged" />
  <el-dialog
    v-model="deleteDialogVisible"
    title="删除回复模板"
    width="420px"
    align-center
    append-to-body
    :z-index="8000"
    :close-on-click-modal="false"
  >
    <p class="delete-confirm-text">确定删除模板「{{ pendingDelete?.name }}」吗？</p>
    <template #footer>
      <el-button @click="pendingDelete = null">取消</el-button>
      <el-button type="danger" :loading="deleting" @click="confirmRemoveTemplate">删除</el-button>
    </template>
  </el-dialog>
</template>

<style scoped lang="scss">
.template-manager__toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 12px;
}

.variable-hint {
  margin: 8px 0 0;
  font-size: 12px;
  color: #94a3b8;
  line-height: 1.7;

  code {
    margin-right: 6px;
    padding: 1px 6px;
    border-radius: 4px;
    background: #f1f5f9;
    color: #475569;
  }
}

.delete-confirm-text {
  margin: 0;
  line-height: 1.7;
  color: #334155;
}
</style>
