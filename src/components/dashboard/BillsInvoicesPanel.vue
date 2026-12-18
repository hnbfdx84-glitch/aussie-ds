<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Document, Download, Printer } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import InvoiceDocument from '@/components/dashboard/InvoiceDocument.vue'
import DateTimeRangePicker from '@/components/DateTimeRangePicker.vue'
import { downloadInvoicePdf, fetchInvoiceDetail, fetchInvoices } from '@/api/bills'
import { fetchMyMerchantInfo } from '@/api/auth'
import type { InvoiceDetail, InvoiceParty, InvoiceSummary, InvoiceType } from '@/types/bill'
import { formatOrderPrice } from '@/utils/orderPrice'
import type { RegisterUserItem } from '@/types/user'
import { downloadInvoicePdfClient, downloadInvoicePdfFromElement } from '@/utils/invoicePdf'

import FileViewer from '@/components/file/FileViewer.vue'

const currentFileArray = ref([] as Array<{fileUrl: string, fileName: string}>)

const fileViewerVisible = ref<boolean>(false)

function saveBlob(blob: Blob, filename: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = filename
  a.click()
  URL.revokeObjectURL(a.href)
}

/* ===== 附件预览 ===== */
function previewAttachment(url: string , fileName: string) {
  console.log(url)
  if (!url) {
    ElMessage.warning(t('bills.attachmentMissing'))
    return
  }
  fileViewerVisible.value = true
  currentFileArray.value = [
    {
      fileUrl: url,
      fileName: fileName+".pdf"
    }
  ]
}

async function isLikelyPdfBlob(blob: Blob): Promise<boolean> {
  if (blob.type.includes('pdf')) return true
  if (blob.type.includes('json') || blob.type.includes('text') || blob.type.includes('html')) return false
  if (blob.size < 5) return false
  const head = await blob.slice(0, 5).text()
  return head.startsWith('%PDF-')
}


async function fetchPdfBlob(url: string): Promise<Blob> {
  const resp = await fetch(url)
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`)
  const blob = await resp.blob()
  if (!(await isLikelyPdfBlob(blob))) throw new Error('Response is not a PDF')
  return new Blob([blob], { type: 'application/pdf' })
}

function downloadByAnchor(url: string, filename: string) {
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.target = '_blank'
  a.rel = 'noopener noreferrer'
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
}

function merchantToBillTo(info: RegisterUserItem | null | undefined): InvoiceParty | null {
  if (!info) return null
  const addressLines = [info.companyAddr, info.city, info.province, info.postcode, info.country]
    .map((v) => (v == null ? '' : String(v).trim()))
    .filter(Boolean)
  const name = info.companyName || info.legalPerson || info.username || ''
  if (!name && !addressLines.length && !info.email) return null
  return {
    name: name || '—',
    addressLines,
    phone: info.mobile,
    email: info.email,
    taxId: info.abnCode || info.gstCode,
  }
}

const { t } = useI18n()

const loading = ref(false)
const list = ref<InvoiceSummary[]>([])
const total = ref(0)
const page = ref(1)
const pageSize = ref(10)
const typeFilter = ref<InvoiceType | ''>('')
const keyword = ref('')
const dateRange = ref<string[]>([])

const detailVisible = ref(false)
const detailLoading = ref(false)
const current = ref<InvoiceDetail | null>(null)
const downloadingId = ref<string | null>(null)
const previewDownloading = ref(false)
const invoicePreviewRef = ref<HTMLElement | null>(null)



const typeOptions = computed(() => [
  { label: t('bills.typeAll'), value: '' as const },
  { label: t('bills.typeEntryFee'), value: 'ENTRY_FEE' as const },
  { label: t('bills.typeOrderPay'), value: 'ORDER_PAY' as const },
])

function formatMoney(amount: number, currency = 'AUD') {
  return formatOrderPrice(amount, currency)
}

function formatType(type: InvoiceType) {
  return type === 2 ? t('bills.typeOrderPay') : t('bills.typeEntryFee');
}

function formatStatus(status: string) {
  if (status === 'VOID') return t('bills.statusVoid')
  if (status === 'ISSUED') return t('bills.statusIssued')
  return t('bills.statusPaid')
}

function formatDate(value?: string) {
  if (!value) return '—'
  const date = new Date(value.includes('T') || value.includes(' ') ? value : `${value}T00:00:00`)
  if (Number.isNaN(date.getTime())) return value
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

async function resolveInvoiceDetail(id: string): Promise<InvoiceDetail> {
  const [detail, merchantRes] = await Promise.all([
    fetchInvoiceDetail(id),
    fetchMyMerchantInfo().catch(() => null),
  ])
  const billTo = merchantToBillTo(merchantRes?.data)
  if (billTo && (!detail.billTo?.name || detail.billTo.name === '示例分销商')) {
    detail.billTo = billTo
  }
  return detail
}

async function loadList() {
  loading.value = true
  try {
    const pageResult = await fetchInvoices({
      type: typeFilter.value || undefined,
      keyword: keyword.value.trim() || undefined,
      startDate: dateRange.value[0] || undefined,
      endDate: dateRange.value[1] || undefined,
      pageNum: page.value,
      pageSize: pageSize.value,
    })
    list.value = pageResult.records
    total.value = pageResult.total

    console.log(list.value)

  } catch {
    list.value = []
    total.value = 0
  } finally {
    loading.value = false
  }
}

async function openDetail(row: InvoiceSummary) {
  previewAttachment(row.pdfUrl,row.invoiceNumber)
}


async function tryBackendPdf(id: string, filename: string): Promise<boolean> {
  try {
    const data = await downloadInvoicePdf(id, filename)
    if (!(data instanceof Blob)) return true
    if (await isLikelyPdfBlob(data)) {
      saveBlob(data, filename)
      return true
    }
  } catch {
    // 后端未就绪时走前端生成
  }
  return false
}

async function handleDownload(row: InvoiceSummary) {
  const fileName:string = row.invoiceNumber+".pdf";
  const pdfUrl:string = row.pdfUrl || row.id || '';
  if (!pdfUrl) {
    ElMessage.warning(t('bills.downloadFailed'))
    return
  }

  downloadingId.value = row.id
  try {
    const blob = await fetchPdfBlob(pdfUrl)
    saveBlob(blob, fileName)
    ElMessage.success(t('bills.downloadSuccess'))
  } catch {
    downloadByAnchor(pdfUrl, fileName)
    ElMessage.success(t('bills.downloadSuccess'))
  } finally {
    downloadingId.value = null
  }
}

async function handlePreviewDownload() {
  if (!current.value) return
  previewDownloading.value = true
  const filename = `${current.value.invoiceNumber || current.value.id}.pdf`
  try {
    const el = invoicePreviewRef.value?.querySelector('.invoice-doc') as HTMLElement | null
    if (el) {
      await downloadInvoicePdfFromElement(el, filename)
    } else {
      await downloadInvoicePdfClient(current.value, filename)
    }
    ElMessage.success(t('bills.downloadSuccess'))
  } catch {
    ElMessage.error(t('bills.downloadFailed'))
  } finally {
    previewDownloading.value = false
  }
}

function handlePrint() {
  window.print()
}

watch(typeFilter, () => {
  page.value = 1
  void loadList()
})

watch(dateRange, () => {
  page.value = 1
  void loadList()
})

watch(page, () => {
  void loadList()
})

watch(pageSize, () => {
  if (page.value !== 1) {
    page.value = 1
    return
  }
  void loadList()
})

onMounted(() => {
  void loadList()
})

function onSearch() {
  page.value = 1
  void loadList()
}

function onReset() {
  typeFilter.value = ''
  keyword.value = ''
  dateRange.value = []
  pageSize.value = 10
  page.value = 1
  void loadList()
}
</script>

<template>
  <div class="panel-card bills-panel">
    <div class="bills-panel__head">
      <div>
        <h2>{{ t('bills.title') }}</h2>
      </div>
      <div class="bills-panel__filters">
        <el-select v-model="typeFilter" :placeholder="t('bills.typePlaceholder')" clearable style="width: 150px">
          <el-option v-for="opt in typeOptions" :key="String(opt.value)" :label="opt.label" :value="opt.value" />
        </el-select>
        <DateTimeRangePicker
          v-model="dateRange"
          class="bills-panel__date-range"
          :with-time="false"
          :start-placeholder="t('bills.dateStart')"
          :end-placeholder="t('bills.dateEnd')"
        />
        <el-input
          v-model="keyword"
          clearable
          :placeholder="t('bills.searchPlaceholder')"
          style="width: 220px"
          @keyup.enter="onSearch"
          @clear="onSearch"
        />
        <el-button type="primary" @click="onSearch">{{ t('bills.search') }}</el-button>
        <el-button @click="onReset">{{ t('dashboard.reset') }}</el-button>
      </div>
    </div>

    <div v-loading="loading" class="bills-list">
      <article v-for="row in list" :key="row.id" class="bills-item">
        <div class="bills-item__main">
          <div class="bills-item__top">
            <div class="bills-item__tags">
              <el-tag size="small" effect="plain" :type="row.invoiceType === 2 ? 'warning' : 'primary'">
                {{ formatType(row.invoiceType) }}
              </el-tag>
              <el-tag size="small" type="success">{{ formatStatus(row.status) }}</el-tag>
            </div>
            <strong class="bills-item__amount">{{ formatMoney(row.amount, row.currency) }}</strong>
          </div>
          <div class="bills-item__title">{{ row.description || row.invoiceNumber }}</div>
          <div class="bills-item__meta">
            <span class="mono">{{ row.invoiceNumber }}</span>
            <i class="bills-item__dot">·</i>
            <span>{{ t('bills.paidDate') }} {{ row.paidDate }}</span>
            <template v-if="row.orderId">
              <i class="bills-item__dot">·</i>
              <span>{{ t('bills.relatedOrder') }} {{ row.orderId }}</span>
            </template>
          </div>
        </div>
        <div class="bills-item__actions">
          <el-button type="primary" size="small" @click="openDetail(row)">
            {{ t('bills.view') }}
          </el-button>
          <el-button
            size="small"
            :icon="Download"
            :loading="downloadingId === row.id"
            @click="handleDownload(row)"
          >
            {{ t('bills.download') }}
          </el-button>
        </div>
      </article>

      <div v-if="!loading && !list.length" class="bills-empty">
        <el-icon :size="36"><Document /></el-icon>
        <p>{{ t('bills.empty') }}</p>
      </div>
    </div>

    <div v-if="total > 0" class="dashboard-orders-pager">
      <span class="dashboard-orders-pager__total">{{ t('dashboard.totalRecords', { total }) }}</span>
      <el-pagination
        v-model:current-page="page"
        v-model:page-size="pageSize"
        :page-sizes="[10, 30, 50, 100]"
        layout="sizes, prev, pager, next"
        :total="total"
        background
      />
    </div>


    <FileViewer
        v-model="fileViewerVisible"
        :file-array="currentFileArray"
        @close="fileViewerVisible = false"
    />

    <el-dialog
      v-model="detailVisible"
      :title="t('bills.invoicePreview')"
      width="900px"
      top="4vh"
      class="invoice-preview-dialog"
      destroy-on-close
      append-to-body
    >
      <div v-loading="detailLoading" ref="invoicePreviewRef" class="invoice-preview-dialog__body">
        <InvoiceDocument v-if="current" :invoice="current" />
      </div>
      <template #footer>
        <el-button @click="detailVisible = false">{{ t('bills.close') }}</el-button>
        <el-button
          v-if="current"
          :loading="previewDownloading"
          @click="handlePreviewDownload"
        >
          <el-icon><Download /></el-icon>
          {{ t('bills.download') }}
        </el-button>
        <el-button v-if="current" type="primary" @click="handlePrint">
          <el-icon><Printer /></el-icon>
          {{ t('bills.print') }}
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped lang="scss">
.bills-panel {
  &__head {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 16px;
    margin-bottom: 20px;
    flex-wrap: wrap;

    h2 {
      margin: 0;
      font-size: 18px;
      font-weight: 700;
      color: #111827;
    }
  }

  &__desc {
    margin: 6px 0 0;
    font-size: 13px;
    color: #6b7280;
  }

  &__filters {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;

    :deep(.bills-panel__date-range) {
      width: 230px;
    }
  }
}

.bills-list {
  min-height: 160px;
}

.bills-item {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  padding: 16px;
  border: 1px solid #eef2f7;
  border-radius: 10px;
  margin-bottom: 10px;
  background: #fff;
  transition: border-color 0.15s, box-shadow 0.15s;

  &:hover {
    border-color: #dbe4f0;
    box-shadow: 0 1px 4px rgba(15, 23, 42, 0.04);
  }

  &__main {
    min-width: 0;
    flex: 1;
  }

  &__top {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    margin-bottom: 8px;
  }

  &__tags {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
  }

  &__amount {
    font-size: 16px;
    color: #111827;
    white-space: nowrap;
  }

  &__title {
    font-size: 14px;
    font-weight: 600;
    color: #1f2937;
    margin-bottom: 6px;
  }

  &__meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px;
    font-size: 13px;
    color: #6b7280;
  }

  &__dot {
    font-style: normal;
    color: #d1d5db;
    margin: 0 2px;
  }

  &__actions {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    flex-shrink: 0;
    align-self: center;

    :deep(.el-button) {
      margin: 0;
    }

    :deep(.el-button + .el-button) {
      margin-left: 0;
    }
  }
}

.mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}

.bills-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 48px 16px;
  color: #9ca3af;

  p {
    margin: 0;
    font-size: 14px;
  }
}

.dashboard-orders-pager {
  display: flex;
  justify-content: flex-end;
  align-items: center;
  margin-top: 16px;
  gap: 12px;
  flex-wrap: wrap;

  &__total {
    font-size: 14px;
    color: #64748b;
  }
}

.invoice-preview-dialog__body {
  min-height: 240px;
  background: #f3f4f6;
  border-radius: 8px;
  padding: 16px;
  max-height: 72vh;
  overflow: auto;
}

@media (max-width: 720px) {
  .bills-item {
    flex-direction: column;

    &__actions {
      width: 100%;
      flex-direction: row;
      justify-content: flex-end;
      gap: 8px;

      :deep(.el-button + .el-button) {
        margin-left: 0;
      }
    }
  }
}

@media print {
  :global(body *) {
    visibility: hidden !important;
  }

  :global(.invoice-preview-dialog),
  :global(.invoice-preview-dialog *) {
    visibility: visible !important;
  }

  :global(.invoice-preview-dialog) {
    position: absolute !important;
    left: 0 !important;
    top: 0 !important;
    width: 100% !important;
    margin: 0 !important;
    box-shadow: none !important;
  }

  :global(.el-dialog__header),
  :global(.el-dialog__footer),
  :global(.el-overlay) {
    display: none !important;
  }

  .invoice-preview-dialog__body {
    max-height: none;
    padding: 0;
    background: #fff;
    overflow: visible;
  }
}
</style>
