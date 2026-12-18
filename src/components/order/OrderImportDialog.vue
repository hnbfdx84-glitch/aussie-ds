<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Document, Upload } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import AdminDistributorSelect from '@/admin-console/components/AdminDistributorSelect.vue'
import { importAdminOrders, importMallOrders, type OrderImportResult } from '@/api/orders'
import { useI18n } from 'vue-i18n'
const visible = defineModel<boolean>({ default: false })
const { t } = useI18n()
const props = withDefaults(defineProps<{
  admin?: boolean
}>(), {
  admin: false,
})

const emit = defineEmits<{
  imported: []
}>()

const platform = ref<'AUTO' | 'EBAY' | 'AMAZON'>('AUTO')
const userId = ref<number | undefined>()
const importFile = ref<File>()
const importUploadKey = ref(0)
const importing = ref(false)
const result = ref<OrderImportResult | null>(null)

const acceptTypes = '.csv,.txt,.tsv,.xlsx,.xls'

const fileTip = computed(() => {
  if (platform.value === 'EBAY') return t('orderImport.fileTipEbay')
  if (platform.value === 'AMAZON') return t('orderImport.fileTipAmazon')
  return t('orderImport.fileTip')
})

watch(visible, (open) => {
  if (!open) return
  platform.value = 'AUTO'
  userId.value = undefined
  importFile.value = undefined
  importUploadKey.value += 1
  result.value = null
})


const ERROR_PREVIEW_LIMIT = 3

const resultSummary = computed(() => {
  if (!result.value) return ''
  return t('orderImport.resultSummary', {
    orderCount: result.value.orderCount,
    successCount: result.value.successCount,
    skipCount: result.value.skipCount,
    failCount: result.value.failCount,
  })
})

const previewErrors = computed(() => (result.value?.errors || []).slice(0, ERROR_PREVIEW_LIMIT))

const hasMoreErrors = computed(() => (result.value?.errors?.length || 0) > ERROR_PREVIEW_LIMIT)

function handleFileChange(file: { raw?: File }) {
  importFile.value = file.raw
  result.value = null
}

function clearImportFile() {
  importFile.value = undefined
  result.value = null
  importUploadKey.value += 1
}

function handleExceed(files: File[]) {
  const file = files[0]
  if (!file) return
  importFile.value = file
  result.value = null
  importUploadKey.value += 1
}

function downloadTemplate() {
  const columns: Array<[string, string]> = [
    // [t('orderImport.platform'), 'DROPSHIP'],
    [t('orderImport.platformOrderId'), '03-12345-67890'],
    [t('orderImport.lineOrderId'), '1234567890123'],
    ['SKU', 'SKU001'],
    [t('orderImport.quantity'), '1'],
    [t('orderImport.currency'), 'AUD'],
    // [t('orderImport.latestShipTime'), '2026-08-03 23:59:59'],
    // [t('orderImport.latestDeliveryTime'), '2026-08-08 23:59:59'],
    // [t('orderImport.buyerId'), 'ebay-buyer-001'],
    [t('orderImport.firstName'), 'Jane'],
    [t('orderImport.lastName'), 'Doe'],
    [t('orderImport.buyerEmail'), 'buyer@example.com'],
    [t('orderImport.phone'), '0400000000'],
    [t('orderImport.company'), 'Example Pty Ltd'],
    [t('orderImport.street1'), '1 Example St'],
    [t('orderImport.street2'), 'Unit 2'],
    [t('orderImport.city'), 'Sydney'],
    [t('orderImport.stateProvince'), 'NSW'],
    [t('orderImport.postcode'), '2000'],
    [t('orderImport.country'), 'Australia'],
    [t('orderImport.countryCode'), 'AU'],
    [t('orderImport.buyerMessage'), 'Leave at door'],
    // [t('orderImport.serviceLevel'), 'STANDARD'],
    // [t('orderImport.primeOrder'), 'N'],
  ]
  const csv = [
    columns.map(([header]) => escapeCsv(header)).join(','),
    columns.map(([, value]) => escapeCsv(value)).join(','),
  ].join('\n')
  const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = `${t('orderImport.templateFileName')}_${new Date().toISOString().slice(0, 10)}.csv`
  link.click()
  URL.revokeObjectURL(link.href)
  ElMessage.success(t('orderImport.templateDownloaded'))
}

function escapeCsv(value: string) {
  if (value.includes(',') || value.includes('"') || value.includes('\n')) {
    return `"${value.replace(/"/g, '""')}"`
  }
  return value
}

function downloadErrorCsv() {
  const errors = result.value?.errors || []
  if (!errors.length) {
    ElMessage.warning(t('orderImport.noFailedRecords'))
    return
  }
  const headers = [t('orderImport.rowNumber'), t('orderImport.platformOrderId'), 'SKU', t('orderImport.type'), t('orderImport.reason')]
  const lines = [headers.join(',')]
  for (const item of errors) {
    lines.push([
      String(item.rowNumber ?? ''),
      escapeCsv(item.platformOrderId || ''),
      escapeCsv(item.sku || ''),
      item.type === 'SKIP' ? t('orderImport.skip') : t('orderImport.fail'),
      escapeCsv(item.reason || ''),
    ].join(','))
  }
  const blob = new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = `${t('orderImport.resultFileName')}_${new Date().toISOString().slice(0, 10)}.csv`
  link.click()
  URL.revokeObjectURL(link.href)
}

async function executeImport() {
  if (props.admin && !userId.value) {
    ElMessage.warning(t('orderImport.pleaseSelectDistributor'))
    return
  }
  if (!importFile.value) {
    ElMessage.warning(t('orderImport.pleaseSelectFile'))
    return
  }
  importing.value = true
  result.value = null
  try {
    const formData = new FormData()
    formData.append('file', importFile.value)
    if (platform.value !== 'AUTO') {
      formData.append('platform', platform.value)
    }
    if (props.admin && userId.value) {
      formData.append('userId', String(userId.value))
    }
    const data = props.admin ? await importAdminOrders(formData) : await importMallOrders(formData)
    if (data.successCount > 0) {
      emit('imported')
    }
    if (!data.errors?.length) {
      ElMessage.success(
        data.successCount > 0
          ? t('orderImport.importSuccess', { count: data.successCount })
          : t('orderImport.noSuccessImport'),
      )
      visible.value = false
      return
    }
    result.value = data
  } catch (error: any) {
    ElMessage.error(error?.message || t('orderImport.importFailed'))
  } finally {
    importing.value = false
  }
}
</script>

<template>
  <el-dialog
    v-model="visible"
    :title="t('orderImport.title')"
    width="640px"
    class="order-import-dialog"
    :close-on-click-modal="false"
    destroy-on-close
  >
    <div class="import-tips">
      <p v-html="t('orderImport.tip1')"></p>
      <p>{{ t('orderImport.tip2') }}</p>
      <p>{{ t('orderImport.tip3') }}</p>
      <p>{{ t('orderImport.tip4') }}</p>
    </div>

    <div class="import-options">
      <div class="import-option">
        <span class="import-option__label">{{ t('orderImport.platform') }}</span>
        <el-radio-group v-model="platform">
          <el-radio-button value="AUTO">{{ t('orderImport.autoDetect') }}</el-radio-button>
          <el-radio-button value="EBAY">eBay</el-radio-button>
          <el-radio-button value="AMAZON">Amazon</el-radio-button>
        </el-radio-group>
      </div>
      <div v-if="admin" class="import-option">
        <span class="import-option__label">{{ t('orderImport.distributor') }}</span>
        <AdminDistributorSelect v-model="userId" />
      </div>
    </div>

    <div class="upload-dropzone">
      <el-upload
        :key="importUploadKey"
        action="#"
        :auto-upload="false"
        :on-change="handleFileChange"
        :on-exceed="handleExceed"
        :show-file-list="false"
        :accept="acceptTypes"
        :limit="1"
        :multiple="false"
        drag
        class="dropzone-upload"
      >
        <div class="dropzone-content">
          <el-icon class="dropzone-icon"><Upload /></el-icon>
          <div class="dropzone-text"><em>{{ t('orderImport.clickUpload') }}</em> {{ t('orderImport.orDrag') }}</div>
          <div class="dropzone-tip">{{ fileTip }}</div>
        </div>
      </el-upload>
    </div>

    <div v-if="importFile" class="file-info">
      <div class="file-info__icon">
        <el-icon><Document /></el-icon>
      </div>
      <div class="file-info__content">
        <div class="file-info__name">{{ importFile.name }}</div>
        <div class="file-info__size">{{ (importFile.size / 1024).toFixed(2) }} KB</div>
      </div>
      <el-button type="danger" link @click="clearImportFile">{{ t('orderImport.delete') }}</el-button>    </div>

    <div v-if="result" class="import-result">
      <div class="import-result__summary">{{ resultSummary }}</div>
      <el-table v-if="previewErrors.length" :data="previewErrors" max-height="220" size="small" stripe>
        <el-table-column prop="rowNumber" :label="t('orderImport.rowNumber')" width="70" />
        <el-table-column prop="platformOrderId" :label="t('orderImport.platformOrderId')" min-width="140" show-overflow-tooltip />
        <el-table-column prop="sku" label="SKU" min-width="120" show-overflow-tooltip />
        <el-table-column :label="t('orderImport.type')" width="80">
          <template #default="{ row }">{{ row.type === 'SKIP' ? t('orderImport.skip') : t('orderImport.fail') }}</template>
        </el-table-column>
        <el-table-column prop="reason" :label="t('orderImport.reason')" min-width="180" show-overflow-tooltip />
      </el-table>
      <p v-if="hasMoreErrors" class="import-result__more">
        {{ t('orderImport.moreErrorsHint', { total: result.errors.length }) }}
        <el-button type="primary" link @click="downloadErrorCsv">{{ t('orderImport.exportResult') }}</el-button>
      </p>
    </div>

    <template #footer>
      <el-button v-if="platform === 'AUTO'" @click="downloadTemplate">{{ t('orderImport.downloadTemplate') }}</el-button>
      <el-button v-if="result?.errors?.length" @click="downloadErrorCsv">{{ t('orderImport.exportResult') }}</el-button>
      <el-button @click="visible = false">{{ t('orderImport.close') }}</el-button>
      <el-button type="primary" :loading="importing" @click="executeImport">{{ t('orderImport.startImport') }}</el-button>
    </template>
  </el-dialog>
</template>

<style scoped lang="scss">
.import-tips {
  margin-bottom: 16px;
  padding: 12px 16px;
  background: #f0f9ff;
  border-radius: 6px;
  border-left: 4px solid #3b82f6;
  p {
    margin: 4px 0;
    font-size: 13px;
    color: #475569;
    line-height: 1.5;
  }
}
.import-options {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-bottom: 16px;
}
.import-option {
  display: flex;
  align-items: center;
  gap: 12px;
  &__label {
    width: 56px;
    color: #6b7280;
    font-size: 13px;
    flex-shrink: 0;
  }
}
.upload-dropzone {
  :deep(.el-upload-dragger) {
    padding: 28px 16px;
    border: 2px dashed #d1d5db;
    border-radius: 8px;
    background: #f9fafb;
  }
}
.dropzone-content {
  text-align: center;
}
.dropzone-icon {
  font-size: 24px;
  color: #3b82f6;
  margin-bottom: 12px;
}
.dropzone-text {
  font-size: 15px;
  color: #374151;
  em {
    color: #3b82f6;
    font-style: normal;
    font-weight: 500;
  }
}
.dropzone-tip {
  margin-top: 6px;
  font-size: 12px;
  color: #9ca3af;
}
.file-info {
  margin-top: 12px;
  padding: 10px 12px;
  border: 1px solid #e5e7eb;
  border-radius: 6px;
  display: flex;
  align-items: center;
  gap: 12px;
  background: #f9fafb;
  &__icon {
    color: #3b82f6;
    font-size: 20px;
  }
  &__content {
    flex: 1;
    min-width: 0;
  }
  &__name {
    font-size: 13px;
    color: #111827;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  &__size {
    font-size: 12px;
    color: #9ca3af;
  }
}
.import-result {
  margin-top: 16px;
  &__summary {
    margin-bottom: 8px;
    font-size: 13px;
    color: #374151;
  }
  &__more {
    margin: 8px 0 0;
    font-size: 12px;
    color: #b45309;
    line-height: 1.5;
  }
}
</style>
