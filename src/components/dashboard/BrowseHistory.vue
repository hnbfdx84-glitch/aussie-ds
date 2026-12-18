<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Delete } from '@element-plus/icons-vue'
import { useBrowseHistoryStore, type BrowseHistoryEntry } from '@/stores/browseHistory'
import { useCurrencyStore } from '@/stores/currency'
import { useI18n } from 'vue-i18n'
import { productSeoLocation } from '@/utils/seoLinks'

type FootprintRange = 'all' | 'today' | '7d' | '30d'

const { t, locale } = useI18n()
const router = useRouter()
const historyStore = useBrowseHistoryStore()
const currencyStore = useCurrencyStore()

const searchKeyword = ref('')
const selectedIds = ref<string[]>([])
const range = ref<FootprintRange>('all')
const page = ref(1)
const pageSize = ref(10)

const dateLocale = computed(() => (locale.value === 'zh-CN' ? 'zh-CN' : 'en-US'))

function startOfDay(ts: number) {
  const date = new Date(ts)
  date.setHours(0, 0, 0, 0)
  return date.getTime()
}

function daysAgo(days: number) {
  const date = new Date()
  date.setHours(0, 0, 0, 0)
  date.setDate(date.getDate() - days)
  return date.getTime()
}

function dayKey(ts: number) {
  const date = new Date(ts)
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function inRange(entry: BrowseHistoryEntry) {
  if (range.value === 'all') return true
  if (range.value === 'today') return startOfDay(entry.lastViewedAt) === startOfDay(Date.now())
  if (range.value === '7d') return entry.lastViewedAt >= daysAgo(6)
  return entry.lastViewedAt >= daysAgo(29)
}

const filteredEntries = computed(() => {
  const keyword = searchKeyword.value.trim().toLowerCase()
  return historyStore.entries.filter((entry) => {
    if (!inRange(entry)) return false
    if (!keyword) return true
    return (
      entry.name.toLowerCase().includes(keyword) ||
      (entry.sku || '').toLowerCase().includes(keyword) ||
      entry.productId.toLowerCase().includes(keyword)
    )
  })
})

const total = computed(() => filteredEntries.value.length)

const pagedEntries = computed(() => {
  const start = (page.value - 1) * pageSize.value
  return filteredEntries.value.slice(start, start + pageSize.value)
})

const groupedEntries = computed(() => {
  const groups: { key: string; label: string; items: BrowseHistoryEntry[] }[] = []
  const index = new Map<string, number>()
  for (const entry of pagedEntries.value) {
    const key = dayKey(entry.lastViewedAt)
    const existing = index.get(key)
    if (existing == null) {
      index.set(key, groups.length)
      groups.push({ key, label: formatGroupLabel(key), items: [entry] })
    } else {
      groups[existing].items.push(entry)
    }
  }
  return groups
})

const idList = computed(() => pagedEntries.value.map((item) => item.productId))
const isAllSelected = computed(
  () => idList.value.length > 0 && selectedIds.value.length === idList.value.length,
)

watch(idList, (ids) => {
  const idSet = new Set(ids)
  selectedIds.value = selectedIds.value.filter((id) => idSet.has(id))
})

watch([range, searchKeyword], () => {
  page.value = 1
})

watch(total, (count) => {
  const maxPage = Math.max(1, Math.ceil(count / pageSize.value) || 1)
  if (page.value > maxPage) page.value = maxPage
})

const rangeOptions = computed(() => [
  { value: 'all' as FootprintRange, label: t('dashboard.footprintFilterAll') },
  { value: 'today' as FootprintRange, label: t('dashboard.rangeToday') },
  { value: '7d' as FootprintRange, label: t('dashboard.rangeLast7Days') },
  { value: '30d' as FootprintRange, label: t('dashboard.rangeLast30Days') },
])

function formatGroupLabel(key: string) {
  if (key === dayKey(Date.now())) return t('dashboard.footprintTodayGroup')
  const yesterday = new Date()
  yesterday.setDate(yesterday.getDate() - 1)
  if (key === dayKey(yesterday.getTime())) return t('dashboard.footprintYesterdayGroup')
  return key
}

function formatTime(ts: number) {
  return new Date(ts).toLocaleTimeString(dateLocale.value, { hour: '2-digit', minute: '2-digit' })
}

function checkedFromEvent(event: Event) {
  return (event.target as HTMLInputElement | null)?.checked ?? false
}

function toggleAll(checked: boolean) {
  selectedIds.value = checked ? [...idList.value] : []
}

function toggleItem(productId: string, checked: boolean) {
  if (checked) {
    if (!selectedIds.value.includes(productId)) selectedIds.value.push(productId)
    return
  }
  selectedIds.value = selectedIds.value.filter((id) => id !== productId)
}

function productLocation(entry: BrowseHistoryEntry) {
  return productSeoLocation({
    id: entry.productId,
    sku: entry.sku,
    name: entry.name,
  })
}

function goProducts() {
  void router.push({ name: 'Products' })
}

function removeOne(entry: BrowseHistoryEntry) {
  historyStore.remove(entry.productId)
  selectedIds.value = selectedIds.value.filter((id) => id !== entry.productId)
  ElMessage.success(t('dashboard.footprintRemoved'))
}


async function clearAll() {
  if (!historyStore.entries.length) return
  try {
    await ElMessageBox.confirm(t('dashboard.footprintClearConfirm'), t('common.deleteConfirm'), {
      type: 'warning',
    })
  } catch {
    return
  }
  historyStore.clear()
  selectedIds.value = []
  ElMessage.success(t('dashboard.footprintCleared'))
}
</script>

<template>
  <div class="browse-history">
    <div class="browse-history__head">
      <div>
        <h3>{{ t('dashboard.footprintTitle') }}</h3>
      </div>
    </div>

    <div class="browse-history__toolbar">
      <label>
        <input
          :checked="isAllSelected"
          type="checkbox"
          @change="toggleAll(checkedFromEvent($event))"
        />
        {{ t('products.selectAll') }}
      </label>

      <el-radio-group v-model="range" size="small" class="browse-history__ranges">
        <el-radio-button v-for="opt in rangeOptions" :key="opt.value" :value="opt.value">
          {{ opt.label }}
        </el-radio-button>
      </el-radio-group>

      <div class="browse-history__actions">
        <el-input
          v-model="searchKeyword"
          :placeholder="t('products.searchByNameOrSku')"
          clearable
          style="width: 220px"
        />
        <el-button type="danger" text :disabled="!historyStore.entries.length" @click="clearAll">
          <el-icon><Delete /></el-icon>
          {{ t('dashboard.footprintClearAll') }}
        </el-button>
      </div>
    </div>

    <el-empty v-if="!filteredEntries.length" :description="t('dashboard.footprintEmpty')">
      <el-button type="primary" @click="goProducts">{{ t('products.browseProducts') }}</el-button>
    </el-empty>

    <template v-else>
      <div class="browse-history__groups">
        <section v-for="group in groupedEntries" :key="group.key" class="browse-history__group">
          <div class="browse-history__list">
            <div v-for="item in group.items" :key="item.productId" class="browse-history__card">
              <input
                :checked="selectedIds.includes(item.productId)"
                class="browse-history__check"
                type="checkbox"
                @change="toggleItem(item.productId, checkedFromEvent($event))"
              />
              <RouterLink :to="productLocation(item)" class="browse-history__img-link">
                <el-image :src="item.imageUrl" fit="cover" class="browse-history__img" />
              </RouterLink>
              <div class="browse-history__body">
                <h4 class="browse-history__title">
                  <RouterLink :to="productLocation(item)">
                    {{ item.name || t('products.unnamedProduct') }}
                  </RouterLink>
                </h4>
                <p class="browse-history__meta">
                  <span v-if="item.sku">SKU: {{ item.sku }}</span>
                  <span v-if="item.supplyPrice != null">
                    {{ t('products.supplyPrice') }}: {{ currencyStore.formatPrice(item.supplyPrice) }}
                  </span>
                  <span v-if="item.stock != null">{{ t('products.stock') }}: {{ item.stock }}</span>
                  <span>{{ t('dashboard.footprintViewCount', { count: item.viewCount }) }}</span>
                  <span>{{ t('dashboard.footprintLastViewed') }} {{ formatTime(item.lastViewedAt) }}</span>
                </p>
              </div>
              <div class="browse-history__card-actions">
                <el-button text type="danger" @click="removeOne(item)">{{ t('products.delete') }}</el-button>
              </div>
            </div>
          </div>
        </section>
      </div>

      <div v-if="total > 0" class="browse-history__pager">
        <span class="browse-history__pager-total">{{ t('dashboard.totalRecords', { total }) }}</span>
        <el-pagination
          v-model:current-page="page"
          v-model:page-size="pageSize"
          :page-sizes="[10, 30, 50, 100]"
          :total="total"
          layout="sizes, prev, pager, next"
          background
          @update:page-size="page = 1"
        />
      </div>
    </template>
  </div>
</template>

<style scoped lang="scss">
.browse-history {
  &__head {
    margin-bottom: 16px;

    h3 {
      margin: 0;
      font-size: 16px;
      font-weight: 700;
      color: #111827;
    }

    p {
      margin: 6px 0 0;
      font-size: 13px;
      color: #6b7280;
    }
  }

  &__toolbar {
    display: flex;
    align-items: center;
    gap: 16px;
    margin-bottom: 20px;
    flex-wrap: wrap;

    label {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 14px;
    }
  }

  &__ranges {
    margin-left: 4px;
  }

  &__actions {
    margin-left: auto;
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    align-items: center;
  }



  &__groups {
    display: flex;
    flex-direction: column;
    gap: 20px;
  }


  &__list {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  &__card {
    background: #fff;
    border: 1px solid #e8edf3;
    border-radius: 14px;
    box-shadow: 0 2px 10px rgba(15, 23, 42, 0.04);
    padding: 12px 14px;
    display: flex;
    align-items: center;
    gap: 14px;
    min-width: 0;
  }

  &__check {
    width: 16px;
    height: 16px;
    flex-shrink: 0;
    cursor: pointer;
  }

  &__img-link {
    display: block;
    flex-shrink: 0;
    line-height: 0;
    cursor: pointer;
  }

  &__img {
    width: 80px;
    height: 80px;
    border-radius: 10px;
    overflow: hidden;
  }

  &__body {
    flex: 1 1 auto;
    min-width: 0;
  }

  &__title {
    margin: 0;
    font-size: 14px;
    font-weight: 650;
    color: #0f172a;
    line-height: 1.4;

    a {
      display: block;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      color: inherit;
      text-decoration: none;
      cursor: pointer;

      &:hover {
        color: var(--el-color-primary, #409eff);
      }
    }
  }

  &__meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 14px;
    margin: 6px 0 0;
    font-size: 13px;
    color: #64748b;
    line-height: 1.4;
  }

  &__card-actions {
    display: flex;
    gap: 8px;
    flex-shrink: 0;
  }

  &__pager {
    display: flex;
    justify-content: flex-end;
    align-items: center;
    margin-top: 16px;
    gap: 12px;
    flex-wrap: wrap;
  }

  &__pager-total {
    font-size: 14px;
    color: #64748b;
  }
}

@media (max-width: 768px) {
  .browse-history {
    &__actions {
      margin-left: 0;
      width: 100%;
    }

    &__card {
      flex-wrap: wrap;
      align-items: flex-start;
    }

    &__card-actions {
      width: 100%;
      justify-content: flex-end;
    }
  }
}
</style>
