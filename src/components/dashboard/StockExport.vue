<script setup lang="ts">
import { computed, ref } from 'vue'
import { ElLoading, ElMessage } from 'element-plus'
import { Download } from '@element-plus/icons-vue'
import { useI18n } from 'vue-i18n'
import { exportSkuStock, type SkuStockItem } from '@/api/products'
import { buildPostcodeZoneCsv, listAuPostcodeZones } from '@/utils/postcodeExport'
import { buildStockCsv, downloadStockCsv, parseSkuInput } from '@/utils/stockExport'

const SKU_LIMIT = 1000

const { t } = useI18n()

const skuInput = ref('')
const exporting = ref(false)
const postcodeExporting = ref(false)

const parsedSkus = computed(() => parseSkuInput(skuInput.value))

function csvHeaders(): [string, string, string, string] {
  return [
    t('dashboard.stockExportColSku'),
    t('dashboard.stockExportColTitle'),
    t('dashboard.stockExportColImage'),
    t('dashboard.stockExportColStock'),
  ]
}

function stockFileName() {
  const day = new Date().toISOString().slice(0, 10)
  return `stock-export-${day}.csv`
}

function downloadList(list: SkuStockItem[]) {
  downloadStockCsv(buildStockCsv(list, csvHeaders()), stockFileName())
}

function onReset() {
  skuInput.value = ''
}

function postcodeFileName() {
  const day = new Date().toISOString().slice(0, 10)
  return `postcode-export-${day}.csv`
}

function onExportPostcode() {
  postcodeExporting.value = true
  try {
    const rows = listAuPostcodeZones()
    if (!rows.length) {
      ElMessage.warning(t('dashboard.stockExportPostcodeEmpty'))
      return
    }
    const csv = buildPostcodeZoneCsv(rows, [
      t('dashboard.stockExportColZone'),
      t('dashboard.stockExportColPostcode'),
    ])
    downloadStockCsv(csv, postcodeFileName())
    ElMessage.success(t('dashboard.stockExportPostcodeSuccess', { count: rows.length }))
  } catch {
    ElMessage.error(t('common.fail') + t('common.retryLater'))
  } finally {
    postcodeExporting.value = false
  }
}

async function onExport() {
  const skus = parsedSkus.value
  if (skus.length > SKU_LIMIT) {
    ElMessage.warning(t('dashboard.stockExportSkuLimit', { limit: SKU_LIMIT }))
    return
  }

  exporting.value = true
  const loadingInst = ElLoading.service({
    lock: true,
    text: t('dashboard.stockExportExporting'),
    background: 'rgba(255, 255, 255, 0.7)',
  })
  try {
    const result = await exportSkuStock(skus.length ? skus : undefined)
    if (result.viaApi) {
      ElMessage.success(t('common.exportSuccess'))
      return
    }
    if (!result.list.length) {
      ElMessage.warning(t('dashboard.stockExportEmptyAll'))
      return
    }
    downloadList(result.list)
    ElMessage.success(t('dashboard.stockExportSuccess', { count: result.list.length }))
  } catch {
    ElMessage.error(t('common.fail') + t('common.retryLater'))
  } finally {
    exporting.value = false
    loadingInst.close()
  }
}
</script>

<template>
  <div class="stock-export">
    <div class="stock-export__head">
      <h3>{{ t('dashboard.stockExportTitle') }}</h3>
    </div>

    <div class="stock-export__search">
      <el-input
        v-model="skuInput"
        type="textarea"
        :rows="8"
        :placeholder="t('dashboard.stockExportPlaceholder')"
      />
      <div class="stock-export__actions">
        <el-button
          type="primary"
          :disabled="exporting || postcodeExporting"
          :loading="exporting"
          @click="onExport"
        >
          <el-icon><Download /></el-icon>
          {{ t('dashboard.stockExportExport') }}
        </el-button>

        <el-button :disabled="exporting || postcodeExporting" @click="onReset">{{ t('dashboard.reset') }}</el-button>
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.stock-export {
  &__head {
    margin-bottom: 16px;

    h3 {
      margin: 0;
      font-size: 16px;
      font-weight: 700;
    }
  }

  &__search {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  &__actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
}
</style>
