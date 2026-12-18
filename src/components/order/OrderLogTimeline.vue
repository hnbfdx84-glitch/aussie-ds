<script setup lang="ts">
import { ref, watch } from 'vue'
import { ElTimeline, ElTimelineItem, ElEmpty, ElTag } from 'element-plus'
import { fetchAdminOrderLogs, fetchOrderLogs } from '@/api/orders'
import type { OrderLog } from '@/types/order'
import { useI18n } from 'vue-i18n'
import { tInLocale } from '@/i18n'
const props = withDefaults(
  defineProps<{
    orderId?: string | null
    /** admin 拉全量；mall 仅 PUBLIC */
    source?: 'admin' | 'mall'
    /** 为 false 时不请求（例如弹窗未打开） */
    active?: boolean
  }>(),
  {
    source: 'mall',
    active: true,
  },
)
const { t: i18nT, locale } = useI18n()

function t(key: string, named?: Record<string, unknown>) {
  if (props.source === 'admin') {
    return tInLocale(key, 'zh-CN', named)
  }
  return named ? i18nT(key, named) : i18nT(key)
}
const loading = ref(false)
const logs = ref<OrderLog[]>([])
const errorText = ref('')

function formatDateTime(input?: string) {
  if (!input) return '—'
  const date = new Date(input)
  if (Number.isNaN(date.getTime())) return input
  return date.toLocaleString('zh-CN')
}

function operatorLabel(log: OrderLog) {
  const typeMap: Record<string, string> = {
    BUYER: t('orderLog.buyer'),
    ADMIN: t('orderLog.admin'),
    SYSTEM: t('orderLog.system'),
    GATEWAY: t('orderLog.gate'),
  }
  const typeText = typeMap[String(log.operatorType || '').toUpperCase()] || log.operatorType || t('orderLog.system')
  if (props.source === 'mall') {
    if (log.operatorType === 'ADMIN') return t('orderLog.platformHandle')
    if (log.operatorType === 'SYSTEM' || log.operatorType === 'GATEWAY') return typeText
    return log.operatorName || typeText
  }
  return log.operatorName ? `${typeText} · ${log.operatorName}` : typeText
}

function statusChangeText(log: OrderLog) {
  if (!log.fromStatusLabel && !log.toStatusLabel) return ''
  if (log.fromStatusLabel && log.toStatusLabel && log.fromStatusLabel !== log.toStatusLabel) {
    return `${log.fromStatusLabel} → ${log.toStatusLabel}`
  }
  return log.toStatusLabel || log.fromStatusLabel || ''
}

function visibilityTag(log: OrderLog) {
  return log.visibility === 'INTERNAL' ? t('orderLog.internal') : ''
}

async function loadLogs() {
  const orderId = props.orderId?.trim()
  if (!props.active || !orderId) {
    logs.value = []
    errorText.value = ''
    return
  }
  loading.value = true
  errorText.value = ''
  try {
    logs.value =
      props.source === 'admin'
        ? await fetchAdminOrderLogs(orderId)
        : await fetchOrderLogs(orderId)
  } catch (e: any) {
    logs.value = []
    errorText.value = e?.message || t('orderLog.loadFailed')
  } finally {
    loading.value = false
  }
}

watch(
  () => [props.orderId, props.source, props.active, locale.value] as const,
  () => {
    void loadLogs()
  },
  { immediate: true },
)

defineExpose({ reload: loadLogs })
</script>

<template>
  <div v-loading="loading" class="order-log-timeline">
    <p v-if="errorText" class="order-log-timeline__error">{{ errorText }}</p>
    <ElEmpty v-else-if="!loading && logs.length === 0" :description="t('orderLog.noLogs')" :image-size="64" />    <ElTimeline v-else>
      <ElTimelineItem
        v-for="log in logs"
        :key="log.id"
        :timestamp="formatDateTime(log.createTime)"
        placement="top"
      >
        <div class="order-log-timeline__item">
          <div class="order-log-timeline__title-row">
            <span class="order-log-timeline__title">{{ log.actionLabel || log.action }}</span>
            <ElTag
              v-if="source === 'admin' && visibilityTag(log)"
              size="small"
              type="info"
              effect="plain"
            >
              {{ visibilityTag(log) }}
            </ElTag>
          </div>
          <div class="order-log-timeline__meta">{{ operatorLabel(log) }}</div>
          <div v-if="statusChangeText(log)" class="order-log-timeline__status">
            {{ statusChangeText(log) }}
          </div>
          <div v-if="log.content" class="order-log-timeline__content">{{ log.content }}</div>
        </div>
      </ElTimelineItem>
    </ElTimeline>
  </div>
</template>

<style scoped lang="scss">
.order-log-timeline {
  min-height: 80px;

  &__error {
    margin: 0;
    color: #ef4444;
    font-size: 13px;
  }

  &__item {
    padding-bottom: 4px;
  }

  &__title-row {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  &__title {
    font-size: 14px;
    font-weight: 600;
    color: #1e293b;
  }

  &__meta {
    margin-top: 4px;
    font-size: 13px;
    color: #64748b;
  }

  &__status {
    margin-top: 4px;
    font-size: 13px;
    color: #0369a1;
  }

  &__content {
    margin-top: 6px;
    font-size: 13px;
    color: #334155;
    line-height: 1.5;
  }
}
</style>
