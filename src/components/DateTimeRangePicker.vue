<script lang="ts">
function pad2(value: number) {
  return String(value).padStart(2, '0')
}

function formatDateTime(date: Date, withTime: boolean) {
  const ymd = `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
  if (!withTime) return ymd
  return `${ymd} ${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}`
}

/** 默认近 N 天：开始 00:00:00，结束 23:59:59 */
export function lastNDaysRange(days: number, withTime = true): [string, string] {
  const end = new Date()
  const start = new Date()
  start.setHours(0, 0, 0, 0)
  start.setDate(start.getDate() - (days - 1))
  if (withTime) {
    end.setHours(23, 59, 59, 0)
  }
  return [formatDateTime(start, withTime), formatDateTime(end, withTime)]
}
</script>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { tInLocale } from '@/i18n'
import type { Locale } from '@/i18n/types'

const { t: i18nT } = useI18n()
const model = defineModel<string[]>({ default: () => [] })

const props = withDefaults(
  defineProps<{
    withTime?: boolean
    startPlaceholder?: string
    endPlaceholder?: string
    clearable?: boolean
    /** 固定文案语言；不传则跟随全局 i18n。管理端请传 zh-CN。 */
    locale?: Locale
    /** 优惠券有效期等场景需要选到今天之后。 */
    allowFuture?: boolean
  }>(),
  {
    withTime: true,
    clearable: true,
    allowFuture: false,
  },
)

function t(key: string) {
  return props.locale ? tInLocale(key, props.locale) : i18nT(key)
}

const resolvedStartPlaceholder = computed(
    () => props.startPlaceholder ?? (props.withTime ? t('dashboard.dateTimeStart') : t('dashboard.dateStart')),
)
const resolvedEndPlaceholder = computed(
    () => props.endPlaceholder ?? (props.withTime ? t('dashboard.dateTimeEnd') : t('dashboard.dateEnd')),
)


function startOfDay(date: Date) {
  const next = new Date(date)
  next.setHours(0, 0, 0, 0)
  return next
}

function endOfDay(date: Date) {
  const next = new Date(date)
  next.setHours(23, 59, 59, 0)
  return next
}

const dateShortcuts = computed(() => [
  {
    text: t('dashboard.shortcutToday'),
    value: () => {
      const today = new Date()
      return [startOfDay(today), endOfDay(today)] as [Date, Date]
    },
  },
  {
    text: t('dashboard.shortcutYesterday'),
    value: () => {
      const day = new Date()
      day.setDate(day.getDate() - 1)
      return [startOfDay(day), endOfDay(day)] as [Date, Date]
    },
  },
  {
    text: t('dashboard.shortcutLast7Days'),
    value: () => {
      const end = new Date()
      const start = new Date()
      start.setDate(end.getDate() - 6)
      return [startOfDay(start), endOfDay(end)] as [Date, Date]
    },
  },
  {
    text: t('dashboard.shortcutLast30Days'),
    value: () => {
      const end = new Date()
      const start = new Date()
      start.setDate(end.getDate() - 29)
      return [startOfDay(start), endOfDay(end)] as [Date, Date]
    },
  },
  {
    text: t('dashboard.shortcutThisMonth'),
    value: () => {
      const end = new Date()
      const start = new Date()
      start.setDate(1)
      return [startOfDay(start), endOfDay(end)] as [Date, Date]
    },
  },
])

const defaultTime: [Date, Date] = [
  new Date(2000, 0, 1, 0, 0, 0),
  new Date(2000, 0, 1, 23, 59, 59),
]

function disableFutureDate(date: Date) {
  const today = new Date()
  today.setHours(23, 59, 59, 999)
  return date.getTime() > today.getTime()
}
</script>

<template>
  <el-date-picker
      v-model="model"
      :type="withTime ? 'datetimerange' : 'daterange'"
      unlink-panels
      :range-separator="t('dashboard.dateTimeTo')"
      :start-placeholder="resolvedStartPlaceholder"
      :end-placeholder="resolvedEndPlaceholder"
      :value-format="withTime ? 'YYYY-MM-DD HH:mm:ss' : 'YYYY-MM-DD'"
      :format="withTime ? 'YYYY-MM-DD HH:mm:ss' : 'YYYY-MM-DD'"
      :shortcuts="dateShortcuts"
      :disabled-date="props.allowFuture ? undefined : disableFutureDate"
      :clearable="clearable"
      :default-time="withTime ? defaultTime : undefined"
      :class="withTime ? 'datetime-range-picker' : 'date-range-picker'"
  />
</template>

<style scoped lang="scss">
.datetime-range-picker {
  width: 400px;
}

.date-range-picker {
  width: 280px;
}

@media (max-width: 992px) {
  .datetime-range-picker,
  .date-range-picker {
    width: 100% !important;
    max-width: 100%;
    box-sizing: border-box;
  }
}
</style>
