<script setup lang="ts">
import { computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { isPayExpired, splitPayCountdown, usePayClock } from '@/composables/usePayCountdown'

const props = defineProps<{
  expireAt?: number | null
  /** 订单详情里挨着状态标签，字号略大 */
  prominent?: boolean
}>()

const emit = defineEmits<{
  expired: []
}>()

const { t } = useI18n()
const now = usePayClock()
let expiredNotified = false

const expired = computed(() => isPayExpired(props.expireAt, now.value))

watch(expired, (value, previous) => {
  if (!value || previous !== false || expiredNotified) return
  expiredNotified = true
  emit('expired')
})

const label = computed(() => {
  const prefix = props.prominent ? 'orderDetail' : 'dashboard'
  if (!props.expireAt || expired.value) return t(`${prefix}.payCountdownExpired`)
  const { days, clock } = splitPayCountdown(props.expireAt - now.value)
  if (days > 0) return t(`${prefix}.payCountdownWithDays`, { days, time: clock })
  return t(`${prefix}.payCountdown`, { time: clock })
})
</script>

<template>
  <span
    v-if="expireAt"
    class="pay-countdown"
    :class="{ 'is-expired': expired, 'pay-countdown--prominent': prominent }"
  >{{ label }}</span>
</template>

<style scoped>
.pay-countdown {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 999px;
  background: #ffe3e5;
  color: #e11d48;
  font-size: 12px;
  font-weight: 700;
  line-height: 18px;
  font-variant-numeric: tabular-nums;
}

.pay-countdown--prominent {
  flex: 0 1 auto;
  width: fit-content;
  max-width: 100%;
  padding: 6px 12px;
  border-radius: 8px;
  font-size: 14px;
  font-weight: 600;
  line-height: 22px;
  white-space: normal;
}

.pay-countdown.is-expired {
  background: #fecdd3;
  color: #be123c;
}
</style>
