<script setup lang="ts">
import { ref } from 'vue'
import { ElMessage } from 'element-plus'
import { Download, MapLocation } from '@element-plus/icons-vue'
import { useI18n } from 'vue-i18n'
import { downloadPostcodeZoneFile } from '@/api/downloadTemplate'

const { t } = useI18n()
const exporting = ref(false)

async function onExport() {
  exporting.value = true
  try {
    await downloadPostcodeZoneFile()
    ElMessage.success(t('common.exportSuccess'))
  } catch {
    ElMessage.error(t('common.fail') + t('common.retryLater'))
  } finally {
    exporting.value = false
  }
}
</script>

<template>
  <div class="postcode-export">
    <div class="postcode-export__lead">
      <span class="postcode-export__mark" aria-hidden="true">
        <el-icon><MapLocation /></el-icon>
      </span>
      <p class="postcode-export__hint">{{ t('dashboard.postcodeExportHint') }}</p>
    </div>
    <div class="postcode-export__actions">
      <el-button type="primary" :loading="exporting" :disabled="exporting" @click="onExport">
        <el-icon><Download /></el-icon>
        {{ t('dashboard.postcodeExportAction') }}
      </el-button>
    </div>
  </div>
</template>

<style scoped lang="scss">
.postcode-export {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 6px 6px 2px;

  &__lead {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  &__mark {
    display: grid;
    flex: 0 0 40px;
    place-items: center;
    width: 40px;
    height: 40px;
    border-radius: 10px;
    background: #eff6ff;
    color: #2563eb;
    font-size: 20px;
  }

  &__hint {
    margin: 0;
    color: #111827;
    font-size: 15px;
    font-weight: 600;
    line-height: 1.45;
  }

  &__actions {
    display: flex;
    flex-wrap: wrap;
  }
}
</style>
