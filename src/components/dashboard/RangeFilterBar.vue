<script setup lang="ts">
import { Calendar } from '@element-plus/icons-vue'
import { useI18n } from 'vue-i18n'
import { computed } from 'vue'
import { tInLocale } from '@/i18n'
import type { Locale } from '@/i18n/types'

export type RangeKey = 'today' | 'yesterday' | '7d' | '30d' | 'month' | 'custom'

const range = defineModel<RangeKey>('range', { default: '7d' })
const customRange = defineModel<string[]>('customRange', { default: () => [] })

const props = withDefaults(
    defineProps<{
      options?: { label: string; value: RangeKey }[]
      /** 固定文案语言；不传则跟随全局 i18n。管理端请传 zh-CN。 */
      locale?: Locale
    }>(),
    {
      options: undefined,
    },
)

const { t: i18nT } = useI18n()

function t(key: string) {
  return props.locale ? tInLocale(key, props.locale) : i18nT(key)
}

const defaultOptions = computed(() => [
  { label: t('dashboard.rangeToday'), value: 'today' as RangeKey },
  { label: t('dashboard.rangeYesterday'), value: 'yesterday' as RangeKey },
  { label: t('dashboard.rangeLast7Days'), value: '7d' as RangeKey },
  { label: t('dashboard.rangeLast30Days'), value: '30d' as RangeKey },
  { label: t('dashboard.rangeThisMonth'), value: 'month' as RangeKey },
  { label: t('dashboard.rangeCustom'), value: 'custom' as RangeKey },
])

const resolvedOptions = computed(() => props.options ?? defaultOptions.value)

function disableFutureDate(date: Date) {
  const today = new Date()
  today.setHours(23, 59, 59, 999)
  return date.getTime() > today.getTime()
}
</script>

<template>
  <div class="range-filter" :class="{ 'is-custom': range === 'custom' }">
    <el-radio-group v-model="range" size="small" class="range-filter__radios">
      <el-radio-button v-for="opt in resolvedOptions" :key="opt.value" :value="opt.value">
        {{ opt.label }}
      </el-radio-button>
    </el-radio-group>
    <Transition name="range-filter-pop">
      <div v-if="range === 'custom'" class="range-filter__custom">
        <span class="range-filter__divider" aria-hidden="true" />
        <el-icon class="range-filter__icon"><Calendar /></el-icon>
        <el-date-picker
          v-model="customRange"
          type="daterange"
          size="small"
          value-format="YYYY-MM-DD"
          unlink-panels
          :range-separator="t('dashboard.rangeTo')"
          :start-placeholder="t('dashboard.rangeStart')"
          :end-placeholder="t('dashboard.rangeEnd')"
          :disabled-date="disableFutureDate"
          :clearable="true"
          class="range-filter__picker"
        />
      </div>
    </Transition>
  </div>
</template>

<style scoped lang="scss">
.range-filter {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0;
  max-width: 100%;
  padding: 4px;
  background: #fff;
  border: 1px solid #e5e7eb;
  border-radius: 12px;
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.04);

  &__radios {
    flex: 0 1 auto;

    :deep(.el-radio-button__inner) {
      border: 0 !important;
      border-radius: 8px !important;
      box-shadow: none !important;
      background: transparent;
      color: #6b7280;
      font-weight: 500;
      padding: 7px 12px;
      transition: background 0.15s ease, color 0.15s ease;
    }

    :deep(.el-radio-button:first-child .el-radio-button__inner),
    :deep(.el-radio-button:last-child .el-radio-button__inner) {
      border-radius: 8px !important;
    }

    :deep(.el-radio-button__original-radio:checked + .el-radio-button__inner) {
      background: #eff6ff;
      color: #1d4ed8;
      box-shadow: none !important;
    }

    :deep(.el-radio-button__inner:hover) {
      color: #1d4ed8;
    }
  }

  &__custom {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    padding: 0 6px 0 2px;
  }

  &__divider {
    width: 1px;
    height: 22px;
    background: #e5e7eb;
    flex: 0 0 auto;
  }

  &__icon {
    color: #94a3b8;
    font-size: 15px;
    flex: 0 0 auto;
  }

  &__picker {
    width: 240px !important;

    :deep(.el-input__wrapper),
    :deep(.el-range-editor.el-input__wrapper) {
      box-shadow: none !important;
      background: #f8fafc;
      border-radius: 8px;
      padding: 0 10px;
      height: 30px;
    }

    :deep(.el-range-input) {
      font-size: 12px;
      color: #334155;
      background: transparent;
    }

    :deep(.el-range-separator) {
      flex: 0 0 auto;
      padding: 0 4px;
      color: #94a3b8;
      font-size: 12px;
    }

    :deep(.el-range__icon) {
      display: none;
    }
  }
}

.range-filter-pop-enter-active,
.range-filter-pop-leave-active {
  transition: opacity 0.18s ease, transform 0.18s ease;
}

.range-filter-pop-enter-from,
.range-filter-pop-leave-to {
  opacity: 0;
  transform: translateX(6px);
}
</style>
