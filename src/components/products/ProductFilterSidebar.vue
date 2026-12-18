<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { ArrowRight, Filter } from '@element-plus/icons-vue'
import { getSkuCategoryTree, skuCategorySkuCount } from '@/api/categories.ts'
import type { SkuCategoryCount, SkuCategoryItem } from '@/types/catalog.ts'
import { categoryMatchesSeoKey } from '@/utils/seoLinks'
import { useI18n } from 'vue-i18n'
const props = defineProps<{
  categorySlug?: string
  subSlug?: string
  showCategoryNav?: boolean
  q?: string
}>()

const { t } = useI18n()
const emit = defineEmits<{
  'update:categorySlug': [slug: string | undefined]
  'update:subSlug': [slug: string | undefined]
  'select-category': [payload: {id: string; cateCode?: string; cateName?: string} | undefined]
}>()

const showCategoryNav = computed(() => props.showCategoryNav ?? true)

/** 手风琴：同时仅展开一个一级分类 */
const expandedSlug = ref<string | null>(null)
const cateCount = ref<SkuCategoryCount>({ cateMap: {} })
const sidebar_categories = ref<SkuCategoryItem[]>([])

const stickyTop = ref('0px')
const cardMaxHeight = ref('100vh')
let headerObserver: ResizeObserver | null = null

function syncStickyTop() {
  const header = document.querySelector('.app-header')
  const headerHeight = header instanceof HTMLElement ? header.offsetHeight : 0
  const offset = headerHeight + 20
  stickyTop.value = `${offset}px`
  cardMaxHeight.value = `calc(100vh - ${offset}px)`
}

function findParentSlug(slug: string | undefined): string | null {
  if (!slug) return null
  for (const cat of sidebar_categories.value) {
    if (categoryMatchesSeoKey(cat, slug)) return cat.id.toString()
    if (cat.childrenList?.some((sub) => categoryMatchesSeoKey(sub, slug))) return cat.id.toString()
  }
  return null
}

function isCategoryActive(cat: SkuCategoryItem) {
  return categoryMatchesSeoKey(cat, props.categorySlug)
}

function isExpanded(cat: SkuCategoryItem) {
  return expandedSlug.value === cat.id.toString()
}

function hasChildren(cat: SkuCategoryItem) {
  return Boolean(cat.childrenList && cat.childrenList.length > 0)
}

/** 点击一级：展开/收起（互斥）；展开时选中该分类 */
function toggleCategory(cat: SkuCategoryItem) {
  const id = cat.id.toString()
  if (expandedSlug.value === id) {
    expandedSlug.value = null
    return
  }
  expandedSlug.value = id
  emit('update:categorySlug', id)
  emit('update:subSlug', undefined)
  emit('select-category', {
    id,
    cateCode: cat.cateCode,
    cateName: cat.cateName,
  })
}

function selectSub(sub: SkuCategoryItem) {
  const id = sub.id.toString()
  const next = isCategoryActive(sub) ? undefined : id
  emit('update:subSlug', next)
  emit('update:categorySlug', next)
  emit('select-category', next ? {id, cateCode: sub.cateCode, cateName: sub.cateName} : undefined)
}

async function findSkuCategoryTree() {
  try {
    sidebar_categories.value = await getSkuCategoryTree()
  } catch {
    sidebar_categories.value = []
  }
  const parent = findParentSlug(props.categorySlug)
  if (parent) expandedSlug.value = parent
}

async function findCategorySkuCount() {
  try {
    cateCount.value = await skuCategorySkuCount({ q: props.q })
  } catch {
    cateCount.value = { cateMap: {} }
  }
}

watch(
  () => props.categorySlug,
  (slug) => {
    const parent = findParentSlug(slug)
    if (parent) expandedSlug.value = parent
  },
)

watch(
  () => props.q,
  () => {
    void findCategorySkuCount()
  },
)

onMounted(() => {
  void findSkuCategoryTree()
  void findCategorySkuCount()

  syncStickyTop()
  const header = document.querySelector('.app-header')
  if (header instanceof HTMLElement) {
    headerObserver = new ResizeObserver(() => syncStickyTop())
    headerObserver.observe(header)
  }
  window.addEventListener('resize', syncStickyTop)
})

onBeforeUnmount(() => {
  headerObserver?.disconnect()
  headerObserver = null
  window.removeEventListener('resize', syncStickyTop)
})
</script>

<template>
  <aside v-if="showCategoryNav" class="filter-sidebar">
    <div
      class="filter-sidebar__card"
      :style="{ top: stickyTop, maxHeight: cardMaxHeight }"
    >
      <div class="filter-sidebar__header">
        <el-icon :size="20"><Filter /></el-icon>
        <h2>{{ t('products.browseProducts') }}</h2>
      </div>

      <div class="filter-sidebar__categories">
        <div v-for="cat in sidebar_categories" :key="cat.id" class="filter-sidebar__cat-group">
          <button
            type="button"
            class="filter-sidebar__cat-btn"
            :class="{
              'is-active': isCategoryActive(cat),
              'is-open': isExpanded(cat),
            }"
            @click="toggleCategory(cat)"
          >
            <span
              v-if="hasChildren(cat)"
              class="filter-sidebar__cat-arrow"
              :class="{ 'is-open': isExpanded(cat) }"
            >
              <el-icon :size="14"><ArrowRight /></el-icon>
            </span>
            <span v-else class="filter-sidebar__cat-arrow filter-sidebar__cat-arrow--spacer" />
            <span class="filter-sidebar__cat-name">{{ cat.cateName }}</span>
            <span class="filter-sidebar__cat-count is-active">
              ({{ cateCount.cateMap[cat.id]?.skuCount ?? 0 }})
            </span>
          </button>

          <div
            v-if="isExpanded(cat) && hasChildren(cat)"
            class="filter-sidebar__subs"
          >
            <button
              v-for="sub in cat.childrenList"
              :key="sub.id"
              type="button"
              class="filter-sidebar__sub-btn"
              :class="{ 'is-active': isCategoryActive(sub) }"
              @click="selectSub(sub)"
            >
              <span>{{ sub.cateName }}</span>
              <span class="filter-sidebar__sub-count">
                ({{ cateCount.cateMap[sub.id]?.skuCount ?? 0 }})
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  </aside>
</template>

<style scoped lang="scss">
.filter-sidebar {
  width: 268px;
  flex-shrink: 0;
  align-self: stretch;

  &__card {
    position: sticky;
    top: 0;
    z-index: 20;
    background: #fff;
    border-radius: 8px;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
    overflow: hidden;
    display: flex;
    flex-direction: column;
  }

  &__header {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 14px 16px;
    background: linear-gradient(90deg, var(--primary-blue), var(--gradient-mid));
    color: #fff;
    flex-shrink: 0;

    h2 {
      margin: 0;
      font-size: 16px;
      font-weight: 700;
    }
  }

  &__categories {
    padding: 10px 8px;
    overflow-x: hidden;
    overflow-y: auto;
    flex: 1;
    min-height: 0;
  }

  &__cat-group {
    margin-bottom: 4px;
  }

  &__cat-btn {
    display: flex;
    align-items: center;
    gap: 6px;
    width: 100%;
    padding: 8px 10px;
    border: none;
    border-radius: 8px;
    background: transparent;
    cursor: pointer;
    font-size: 13px;
    color: #374151;
    text-align: left;
    transition: background 0.15s;

    &:hover {
      background: #f9fafb;
    }

    &.is-active {
      background: rgba(40, 38, 199, 0.08);
      color: var(--primary-blue);
      font-weight: 600;
    }
  }

  &__cat-arrow {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 16px;
    color: #9ca3af;
    transition: transform 0.2s ease;
    flex-shrink: 0;

    &.is-open {
      transform: rotate(90deg);
      color: var(--primary-blue);
    }

    &--spacer {
      visibility: hidden;
    }
  }

  &__cat-name {
    flex: 1;
  }

  &__cat-count {
    font-size: 13px;
    padding: 2px 8px;
    border-radius: 999px;
    background: #f3f4f6;
    color: #6b7280;

    &.is-active {
      background: rgba(40, 38, 199, 0.12);
      color: var(--primary-blue);
    }
  }

  &__subs {
    margin: 4px 0 8px 28px;
  }

  &__sub-btn {
    display: flex;
    justify-content: space-between;
    width: 100%;
    padding: 6px 12px;
    border: none;
    border-radius: 6px;
    background: transparent;
    font-size: 13px;
    color: #6b7280;
    cursor: pointer;
    text-align: left;

    &:hover,
    &.is-active {
      color: var(--primary-blue);
      background: rgba(40, 38, 199, 0.06);
    }
  }

  &__sub-count {
    font-size: 13px;
    color: #9ca3af;
  }
}

@media (max-width: 992px) {
  .filter-sidebar {
    width: 100%;

    &__card {
      position: static !important;
      top: auto !important;
      max-height: none !important;
      border-radius: 12px;
      box-shadow: none;
      background: #fff;
      border: 1px solid #eee;
      overflow: visible;
      padding: 10px 12px;
    }

    &__header {
      display: none;
    }

    &__categories {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      padding: 0;
      overflow: visible;
    }

    &__cat-group {
      display: contents;
    }

    &__cat-btn {
      order: 0;
      width: auto;
      min-height: 40px;
      padding: 0 12px;
      border: 0;
      border-radius: 999px;
      background: #f3f4f6;
      white-space: nowrap;
    }

    &__cat-count,
    &__sub-count,
    &__cat-arrow--spacer {
      display: none;
    }

    &__subs {
      order: 1;
      flex: 1 0 100%;
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin: 4px 0 0;
      padding-top: 8px;
      border-top: 1px solid #f3f4f6;
    }

    &__sub-btn {
      width: auto;
      min-height: 36px;
      padding: 0 12px;
      border-radius: 999px;
      white-space: nowrap;
      background: #f3f4f6;
      color: #1f2937;
    }
  }
}
</style>
