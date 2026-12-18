<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ElDrawer, ElEmpty } from 'element-plus'
import { Location } from '@element-plus/icons-vue'
import { useI18n } from 'vue-i18n'
import { tInLocale } from '@/i18n'
import { fetchAdminTrack718List, fetchMallTrack718List } from '@/api/orders'
import type { Track718Event } from '@/types/order'
import type { Track718Locale } from '@/utils/track718'
import { formatTrack718Time, getTrack718StatusText, getTrack718StatusTone } from '@/utils/track718'

const props = withDefaults(
  defineProps<{
    visible: boolean
    orderId?: string | null
    trackingNumber?: string | null
    source?: 'admin' | 'mall'
  }>(),
  {
    source: 'mall',
  },
)

const emit = defineEmits<{
  (e: 'update:visible', value: boolean): void
}>()

const { t: i18nT, locale } = useI18n()
const loading = ref(false)
const errorText = ref('')
const events = ref<Track718Event[]>([])

const drawerVisible = computed({
  get: () => props.visible,
  set: (value) => emit('update:visible', value),
})

const currentLocale = computed((): Track718Locale => (
  props.source === 'admin' ? 'zh-CN' : locale.value === 'en-US' ? 'en-US' : 'zh-CN'
))

function t(key: string, named?: Record<string, unknown>) {
  if (props.source === 'admin') {
    return tInLocale(key, 'zh-CN', named)
  }
  return named ? i18nT(key, named) : i18nT(key)
}

const drawerTitle = computed(() => {
  const trackingNumber = props.trackingNumber?.trim()
  return trackingNumber
    ? t('orderDetail.trackingTimelineWithNo', { trackingNumber })
    : t('orderDetail.trackingTimeline')
})

function sortedEvents(list: Track718Event[]) {
  return [...list].sort((a, b) => {
    const aTime = Number(a.opTime ?? 0)
    const bTime = Number(b.opTime ?? 0)
    return bTime - aTime
  })
}

function eventStatusText(item: Track718Event) {
  return getTrack718StatusText(item.shipStatusCode, item.shipStatus, currentLocale.value)
}

function eventStatusTone(item: Track718Event) {
  return getTrack718StatusTone(item.shipStatusCode, item.shipStatus)
}

const displayEvents = computed(() =>
  events.value.map((item, index) => ({
    item,
    index,
    time: formatTrack718Time(item.opTime),
    statusText: eventStatusText(item),
    statusTone: eventStatusTone(item),
  })),
)

async function loadEvents() {
  const orderId = props.orderId?.trim() || ''
  const trackingNumber = props.trackingNumber?.trim() || ''
  if (!props.visible || !orderId || !trackingNumber) {
    events.value = []
    errorText.value = ''
    return
  }
  loading.value = true
  errorText.value = ''
  try {
    const list =
      props.source === 'admin'
        ? await fetchAdminTrack718List(orderId, trackingNumber)
        : await fetchMallTrack718List(orderId, trackingNumber)
    events.value = sortedEvents(list)
  } catch (e: unknown) {
    events.value = []
    errorText.value = (e as { message?: string })?.message || t('orderDetail.loadTrackingFailed')
  } finally {
    loading.value = false
  }
}

watch(
  () => [props.visible, props.orderId, props.trackingNumber, props.source] as const,
  () => {
    void loadEvents()
  },
)
</script>

<template>
  <ElDrawer
    v-model="drawerVisible"
    :title="drawerTitle"
    size="480px"
    destroy-on-close
    :z-index="4000"
  >
    <div v-loading="loading" class="track718-drawer">
      <p v-if="errorText" class="track718-drawer__error">{{ errorText }}</p>
      <ElEmpty
        v-else-if="!loading && events.length === 0"
        :description="t('orderDetail.noTrackingEvents')"
        :image-size="72"
      />
      <ol v-else class="track718-drawer__list">
        <li
          v-for="row in displayEvents"
          :key="`${row.item.trackingNo || trackingNumber || 'track'}-${row.item.opTime || row.index}`"
          class="track718-drawer__item"
          :class="{ 'is-latest': row.index === 0 }"
        >
          <span class="track718-drawer__dot" aria-hidden="true" />
          <div class="track718-drawer__body">
            <div class="track718-drawer__meta">
              <p class="track718-drawer__time">{{ row.time }}</p>
              <span
                v-if="row.statusText"
                class="track718-drawer__status"
                :class="`is-${row.statusTone}`"
              >
                {{ row.statusText }}
              </span>
            </div>
            <p class="track718-drawer__desc">
              <el-icon><Location /></el-icon>
              <span>{{ row.item.trackDesc || t('orderDetail.trackingUpdate') }}</span>
            </p>
          </div>
        </li>
      </ol>
    </div>
  </ElDrawer>
</template>

<style scoped lang="scss">
.track718-drawer {
  min-height: 120px;

  &__error {
    margin: 0;
    color: #ef4444;
    font-size: 13px;
  }

  &__list {
    margin: 0;
    padding: 2px 0 8px;
    list-style: none;
  }

  &__item {
    position: relative;
    display: flex;
    gap: 14px;
    padding-bottom: 22px;

    &:last-child {
      padding-bottom: 0;

      &::before {
        display: none;
      }
    }

    &::before {
      content: '';
      position: absolute;
      top: 16px;
      bottom: 0;
      left: 5px;
      width: 1px;
      background: #e2e8f0;
    }
  }

  &__dot {
    position: relative;
    z-index: 1;
    flex: 0 0 11px;
    width: 11px;
    height: 11px;
    margin-top: 5px;
    box-sizing: border-box;
    border: 2px solid #cbd5e1;
    border-radius: 50%;
    background: #fff;
  }

  &__body {
    min-width: 0;
    flex: 1;
  }

  &__meta {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 10px;
    margin-bottom: 6px;
  }

  &__time {
    margin: 0;
    font-size: 13px;
    font-weight: 400;
    line-height: 1.4;
    font-variant-numeric: tabular-nums;
    color: #94a3b8;
  }

  &__status {
    display: inline-flex;
    align-items: center;
    flex-shrink: 0;
    padding: 0 8px;
    border: 1px solid #e2e8f0;
    border-radius: 999px;
    background: #f8fafc;
    color: #64748b;
    font-size: 12px;
    font-weight: 600;
    line-height: 1.7;
    white-space: nowrap;

    &.is-success {
      color: #166534;
      background: #ecfdf3;
      border-color: #bbf7d0;
    }

    &.is-primary {
      color: #1d4ed8;
      background: #eff6ff;
      border-color: #bfdbfe;
    }

    &.is-warning {
      color: #9a3412;
      background: #fff7ed;
      border-color: #fed7aa;
    }

    &.is-danger {
      color: #b42318;
      background: #fef3f2;
      border-color: #fecdca;
    }
  }

  &__desc {
    display: flex;
    align-items: flex-start;
    gap: 6px;
    margin: 0;
    font-size: 13px;
    font-weight: 400;
    line-height: 1.6;
    color: #64748b;

    .el-icon {
      flex-shrink: 0;
      margin-top: 3px;
      font-size: 14px;
      color: #94a3b8;
    }
  }

  &__item.is-latest {
    .track718-drawer__dot {
      border: 0;
      background: var(--el-color-primary);
      box-shadow: 0 0 0 4px color-mix(in srgb, var(--el-color-primary) 16%, transparent);
    }

    .track718-drawer__time {
      color: #64748b;
    }

    .track718-drawer__desc {
      font-weight: 500;
      color: #1e293b;

      .el-icon {
        color: var(--el-color-primary);
      }
    }
  }
}
</style>
