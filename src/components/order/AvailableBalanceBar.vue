<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { fetchWalletSummary, type WalletSummary } from '@/api/wallet'
import { formatOrderPrice } from '@/utils/orderPrice'

const props = defineProps<{
  visible: boolean
  compact?: boolean
}>()
const { t } = useI18n()
const summary = ref<WalletSummary | null>(null)

async function load() {
  if (!props.visible) return
  try {
    summary.value = await fetchWalletSummary('AU')
  } catch {
    summary.value = null
  }
}

onMounted(load)
watch(() => props.visible, load)
</script>

<template>
  <div v-if="visible && summary" class="available-balance" :class="{ 'is-compact': compact }">
    {{ t('wallet.availableBalance') }}
    <strong>{{ formatOrderPrice(summary.available, summary.currency) }}</strong>
  </div>
</template>

<style scoped>
.available-balance {
  margin: 12px 0;
  padding: 10px 14px;
  border-radius: 8px;
  background: #f4f8f6;
  color: #245c45;
}
.available-balance strong {
  margin-left: 8px;
  font-size: 16px;
}
.available-balance.is-compact {
  display: inline-flex;
  align-items: center;
  margin: 0 0 0 8px;
  padding: 4px 12px;
  white-space: nowrap;
  font-size: 14px;
}
</style>
