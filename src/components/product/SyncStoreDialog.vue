<script setup lang="ts">
import { reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
const visible = defineModel<boolean>('visible', { default: false })

const props = defineProps<{
  productName?: string
}>()

const loading = ref(false)
const form = reactive({
  platform: 'shopify',
  storeName: '',
  autoPublish: true,
})

const platforms = [
  { label: 'Shopify', value: 'shopify' },
  { label: 'Amazon', value: 'amazon' },
  { label: 'eBay', value: 'ebay' },
  { label: 'WooCommerce', value: 'woocommerce' },
]

async function onSubmit() {
  if (!form.storeName.trim()) {
    ElMessage.warning(t('syncStore.pleaseEnterStoreName'))
    return
  }
  loading.value = true
  try {
    await new Promise((r) => setTimeout(r, 800))
    ElMessage.success(t('syncStore.syncSuccess', { name: props.productName ?? t('syncStore.productName') }))
    visible.value = false
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <el-dialog v-model="visible" :title="t('syncStore.title')" width="480px" destroy-on-close>
    <p class="sync-hint">{{ t('syncStore.hint') }}</p>
    <el-form label-position="top">
      <el-form-item :label="t('syncStore.platformLabel')">
        <el-select v-model="form.platform" style="width: 100%">
          <el-option
              v-for="p in platforms"
              :key="p.value"
              :label="p.label"
              :value="p.value"
          />
        </el-select>
      </el-form-item>
      <el-form-item :label="t('syncStore.storeName')">
        <el-input v-model="form.storeName" :placeholder="t('syncStore.storeNamePlaceholder')" />
      </el-form-item>
      <el-form-item>
        <el-checkbox v-model="form.autoPublish">{{ t('syncStore.autoPublish') }}</el-checkbox>
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="visible = false">{{ t('common.cancel') }}</el-button>
      <el-button type="primary" :loading="loading" @click="onSubmit">{{ t('syncStore.startSync') }}</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.sync-hint {
  margin: 0 0 16px;
  font-size: 14px;
  color: #666;
}
</style>
