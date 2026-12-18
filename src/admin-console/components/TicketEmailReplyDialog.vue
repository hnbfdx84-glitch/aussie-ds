<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import {
  listTicketEmailTemplates,
  listTicketProblemCategories,
  sendSupportTicketEmail,
  type TicketEmailContext,
  type TicketEmailScene,
  type TicketEmailTemplate,
  type TicketProblemCategory,
} from '@/api/support'
import TicketEmailTemplateManager from '@/admin-console/components/TicketEmailTemplateManager.vue'
import TicketProblemCategoryManager from '@/admin-console/components/TicketProblemCategoryManager.vue'
import {
  buildMailtoUrl,
  filterTemplatesByCategory,
  inferTemplateCategory,
  interpolateTicketEmail,
  isValidEmail,
  mergeTicketEmailTemplates,
  resolveTemplateCategory,
  templateCategoryLabel,
  templateKey,
} from '@/admin-console/utils/ticket-email'
import { mergeProblemCategories } from '@/admin-console/utils/ticket-problem-category'

const visible = defineModel<boolean>({ default: false })

const props = defineProps<{
  scene: TicketEmailScene
  ticket: TicketEmailContext | null
}>()

const emit = defineEmits<{
  sent: [ticket: TicketEmailContext]
}>()

const templates = ref<TicketEmailTemplate[]>([])
const templatesLoading = ref(false)
const sending = ref(false)
const selectedCategory = ref('')
const selectedTemplateId = ref('')
const managerVisible = ref(false)
const categoryManagerVisible = ref(false)
const markProcessing = ref(true)
const syncingSelection = ref(false)
const categories = ref(mergeProblemCategories())
const form = ref({
  to: '',
  subject: '',
  content: '',
})

const selectedTemplate = computed(
  () => templates.value.find((item) => templateKey(item) === selectedTemplateId.value) || null,
)

const filteredTemplates = computed(() =>
  filterTemplatesByCategory(templates.value, selectedCategory.value),
)

function templateOptionLabel(item: TicketEmailTemplate) {
  const name = item.builtin ? `${item.name}（系统）` : item.name
  return `${templateCategoryLabel(item.category)} · ${name}`
}

const templateOptions = computed(() => {
  const list = templates.value
  if (!selectedCategory.value) return list
  const matched = new Set(
    filterTemplatesByCategory(list, selectedCategory.value).map((item) => templateKey(item)),
  )
  return [...list].sort((a, b) => {
    const aHit = matched.has(templateKey(a))
    const bHit = matched.has(templateKey(b))
    if (aHit === bHit) return 0
    return aHit ? -1 : 1
  })
})

function fillFromTicket() {
  const ticket = props.ticket
  form.value = {
    to: ticket?.email && ticket.email !== '—' ? ticket.email : '',
    subject: '',
    content: '',
  }
  markProcessing.value = true
  syncingSelection.value = true
  selectedCategory.value = inferTemplateCategory(ticket)
  selectedTemplateId.value = ''
  syncingSelection.value = false
}

async function reloadCategories() {
  let remote: TicketProblemCategory[] = []
  try {
    remote = await listTicketProblemCategories()
  } catch {
    remote = []
  }
  categories.value = mergeProblemCategories(remote)
}

async function reloadTemplates() {
  templatesLoading.value = true
  let remote: TicketEmailTemplate[] = []
  try {
    remote = await listTicketEmailTemplates(props.scene)
  } catch {
    remote = []
  } finally {
    templates.value = mergeTicketEmailTemplates(props.scene, remote)
    templatesLoading.value = false
  }
}

function applyTemplate(template?: TicketEmailTemplate | null) {
  const ticket = props.ticket
  const source = template ?? selectedTemplate.value
  if (!ticket || !source) return
  form.value.subject = interpolateTicketEmail(source.subject || '', ticket)
  form.value.content = interpolateTicketEmail(source.content || '', ticket)
}

function selectTemplate(template: TicketEmailTemplate | null, apply = true) {
  syncingSelection.value = true
  try {
    if (!template) {
      selectedTemplateId.value = ''
      return
    }
    selectedCategory.value = resolveTemplateCategory(template.category)
    selectedTemplateId.value = templateKey(template)
    if (apply) applyTemplate(template)
  } finally {
    syncingSelection.value = false
  }
}

function pickDefaultTemplate() {
  const list = filteredTemplates.value
  if (!list.length) {
    selectedTemplateId.value = ''
    return
  }
  const current = list.find((item) => templateKey(item) === selectedTemplateId.value)
  if (current) {
    selectedTemplateId.value = templateKey(current)
    return
  }
  if (!selectedCategory.value) {
    selectedTemplateId.value = ''
    return
  }
  selectTemplate(list[0])
}

function onTemplateSelect(id: string | number | null) {
  const key = String(id || '')
  if (!key) {
    selectedTemplateId.value = ''
    return
  }
  const template = templates.value.find((item) => templateKey(item) === key)
  if (template) selectTemplate(template)
}

async function onTemplatesChanged(template?: TicketEmailTemplate) {
  await reloadTemplates()
  if (template) {
    const latest =
      templates.value.find((item) => templateKey(item) === templateKey(template)) ||
      templates.value.find((item) => item.name === template.name && item.category === template.category) ||
      template
    selectTemplate(latest)
    return
  }
  pickDefaultTemplate()
}

async function onCategoriesChanged(category?: TicketProblemCategory) {
  await reloadCategories()
  if (category?.value) {
    syncingSelection.value = true
    selectedCategory.value = category.value
    syncingSelection.value = false
    pickDefaultTemplate()
  }
}

watch(
  () => [visible.value, props.ticket?.id, props.scene] as const,
  async ([show]) => {
    if (!show || !props.ticket) return
    fillFromTicket()
    await Promise.all([reloadCategories(), reloadTemplates()])
    pickDefaultTemplate()
  },
)

watch(selectedCategory, () => {
  if (!visible.value || syncingSelection.value) return
  pickDefaultTemplate()
}, { flush: 'sync' })

watch(managerVisible, async (show, wasOpen) => {
  if (wasOpen && !show) await reloadTemplates()
})

watch(categoryManagerVisible, async (show, wasOpen) => {
  if (wasOpen && !show) await reloadCategories()
})

function openMailClient() {
  if (!validateForm()) return
  window.location.href = buildMailtoUrl(form.value.to.trim(), form.value.subject.trim(), form.value.content.trim())
}

function validateForm() {
  if (!props.ticket) return false
  if (!isValidEmail(form.value.to)) {
    ElMessage.warning('请填写有效的收件邮箱')
    return false
  }
  if (!form.value.subject.trim()) {
    ElMessage.warning('请填写邮件主题')
    return false
  }
  if (!form.value.content.trim()) {
    ElMessage.warning('请填写邮件正文')
    return false
  }
  return true
}

async function submitSend() {
  if (!props.ticket || !validateForm()) return
  sending.value = true
  try {
    await sendSupportTicketEmail({
      id: props.ticket.id,
      ticketNo: props.ticket.ticketNo,
      scene: props.scene,
      to: form.value.to.trim(),
      subject: form.value.subject.trim(),
      content: form.value.content.trim(),
      templateId: selectedTemplateId.value || undefined,
      markProcessing: markProcessing.value,
    })
    ElMessage.success('邮件已发送')
    emit('sent', props.ticket)
    visible.value = false
  } catch {
    // 全局拦截器已提示错误
  } finally {
    sending.value = false
  }
}
</script>

<template>
  <el-dialog
    v-model="visible"
    title="邮件回复"
    width="720px"
    align-center
    append-to-body
    :z-index="4000"
    :close-on-click-modal="false"
    class="ticket-email-dialog"
  >
    <div v-if="ticket" class="email-reply">
      <div class="email-reply__meta">
        <div class="meta-row">
          <span class="meta-item">
            <span class="meta-label">工单编号</span>
            <span class="meta-value">{{ ticket.ticketNo }}</span>
          </span>
          <span class="meta-item">
            <span class="meta-label">邮箱</span>
            <span class="meta-value">{{ ticket.email || '—' }}</span>
          </span>
          <span v-if="ticket.name" class="meta-item">
            <span class="meta-label">联系人</span>
            <span class="meta-value">{{ ticket.name }}</span>
          </span>
          <el-tag v-if="ticket.typeName" size="small" type="primary">{{ ticket.typeName }}</el-tag>
        </div>
      </div>

      <div class="info-card">
        <div class="card-header">用户提交的问题</div>
        <div class="card-body">
          <p v-if="ticket.title" class="question-title">{{ ticket.title }}</p>
          <p v-if="ticket.orderNo && ticket.orderNo !== '—'" class="question-extra">关联订单：{{ ticket.orderNo }}</p>
          <p class="question-content">{{ ticket.description || '—' }}</p>
        </div>
      </div>

      <el-form label-position="right" label-width="88px" class="email-form">
        <el-form-item label="问题分类">
          <div class="inline-field">
            <el-select
              v-model="selectedCategory"
              placeholder="搜索或选择问题分类"
              clearable
              filterable
              teleported
              popper-class="ticket-email-select-dropdown"
            >
              <el-option
                v-for="item in categories"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
            <el-button type="primary" plain @click="categoryManagerVisible = true">管理分类</el-button>
          </div>
        </el-form-item>

        <el-form-item label="回复模板">
          <div class="inline-field">
            <el-select
              v-model="selectedTemplateId"
              placeholder="搜索或选择回复模板"
              filterable
              clearable
              teleported
              popper-class="ticket-email-select-dropdown"
              :loading="templatesLoading"
              @change="onTemplateSelect"
            >
              <el-option
                v-for="item in templateOptions"
                :key="templateKey(item)"
                :label="templateOptionLabel(item)"
                :value="templateKey(item)"
              />
            </el-select>
            <el-button :disabled="!selectedTemplate" @click="applyTemplate()">套用</el-button>
            <el-button type="primary" plain @click="managerVisible = true">管理模板</el-button>
          </div>
          <p v-if="!templates.length" class="variable-hint">
            暂无回复模板，可点击「管理模板」新增一套自定义回复。
          </p>
        </el-form-item>

        <el-form-item label="收件邮箱" required>
          <el-input v-model="form.to" placeholder="用户邮箱" clearable />
        </el-form-item>

        <el-form-item label="邮件主题" required>
          <el-input v-model="form.subject" placeholder="请输入邮件主题" clearable />
        </el-form-item>

        <el-form-item label="邮件正文" required>
          <el-input
            v-model="form.content"
            type="textarea"
            :rows="10"
            placeholder="选择模板后可按用户问题继续修改，再发送给用户"
          />
        </el-form-item>

<!--        <el-form-item>-->
<!--          <el-checkbox v-model="markProcessing">发送后将工单标记为处理中</el-checkbox>-->
<!--        </el-form-item>-->
      </el-form>
    </div>

    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button @click="openMailClient">打开邮箱客户端</el-button>
      <el-button type="primary" :loading="sending" @click="submitSend">发送邮件</el-button>
    </template>
  </el-dialog>

  <TicketEmailTemplateManager v-model="managerVisible" :scene="scene" @changed="onTemplatesChanged" />
  <TicketProblemCategoryManager v-model="categoryManagerVisible" @changed="onCategoriesChanged" />
</template>

<style scoped lang="scss">
.email-reply {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.email-reply__meta {
  padding: 12px 14px;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  background: #f8fafc;
}

.meta-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 20px;
}

.meta-item {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.meta-label {
  flex-shrink: 0;
  font-size: 13px;
  color: #64748b;
}

.meta-value {
  font-size: 14px;
  font-weight: 600;
  color: #0f172a;
  word-break: break-all;
}

.info-card {
  border: 1px solid #e2e8f0;
  border-radius: 12px;
  overflow: hidden;
  background: #fff;
}

.card-header {
  padding: 12px 16px;
  background: #f8fafc;
  border-bottom: 1px solid #e2e8f0;
  font-weight: 600;
  color: #334155;
}

.card-body {
  padding: 16px;
}

.question-title {
  margin: 0 0 8px;
  font-weight: 600;
  color: #0f172a;
}

.question-extra {
  margin: 0 0 8px;
  font-size: 13px;
  color: #64748b;
}

.question-content {
  margin: 0;
  line-height: 1.7;
  color: #334155;
  white-space: pre-wrap;
  word-break: break-word;
}

.email-form {
  :deep(.el-form-item) {
    margin-bottom: 16px;
    align-items: flex-start;
  }

  :deep(.el-form-item__label) {
    height: 32px;
    line-height: 32px;
    padding-right: 12px;
  }

  :deep(.el-form-item__content) {
    flex: 1;
    min-width: 0;
  }
}

.inline-field {
  display: flex;
  align-items: center;
  flex-wrap: nowrap;
  gap: 8px;
  width: 100%;

  .el-select {
    flex: 1;
    min-width: 0;
  }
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
</style>

<style lang="scss">
.ticket-email-select-dropdown {
  z-index: 5200 !important;
}
</style>
