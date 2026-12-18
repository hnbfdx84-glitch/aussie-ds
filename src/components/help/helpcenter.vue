<script setup lang="ts">
import type {Component} from 'vue'
import {computed, onBeforeUnmount, onMounted, ref} from 'vue'
import {useRouter} from 'vue-router'
import * as ElIcons from '@element-plus/icons-vue'
import {fetchHelpCategories, type HelpCategory} from '@/api/helpArticle'
import {useI18n} from 'vue-i18n'

const router = useRouter()
const { t } = useI18n()
const searchQuery = ref('')
const searchInputRef = ref<HTMLInputElement | null>(null)
const categories = ref<HelpCategory[]>([])
const loading = ref(false)
const loadFailed = ref(false)
const cardColors = ['#6366f1', '#8b5cf6', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#ec4899', '#14b8a6', '#64748b']
const iconMap = ElIcons as Record<string, Component>
const fallbackIconName = 'Document'

const filteredCategories = computed(() => {
  const keyword = searchQuery.value.trim().toLowerCase()
  return keyword
      ? categories.value.filter((item) => `${item.name} ${item.subCategoryName} ${item.code}`.toLowerCase().includes(keyword))
      : categories.value
})

function resolveIconComponent(name?: string) {
  return name && iconMap[name] ? iconMap[name] : iconMap[fallbackIconName]
}

function accentColor(category: HelpCategory, index: number) {
  return category.iconColor || cardColors[index % cardColors.length]
}

function handleCardClick(category: HelpCategory) {
  router.push({name: 'HelpCategory', params: {categoryCode: category.code}, query: {categoryName: category.name}})
}

function handleCardKeydown(event: KeyboardEvent, category: HelpCategory) {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    handleCardClick(category)
  }
}

function focusSearch() {
  searchInputRef.value?.focus()
}

function onKeydown(event: KeyboardEvent) {
  if ((event.metaKey || event.ctrlKey) && event.key === 'k') {
    event.preventDefault()
    focusSearch()
  }
}

async function loadCategories() {
  loading.value = true
  loadFailed.value = false
  try {
    categories.value = await fetchHelpCategories()
  } catch {
    categories.value = []
    loadFailed.value = true
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  document.addEventListener('keydown', onKeydown)
  void loadCategories()
})
onBeforeUnmount(() => document.removeEventListener('keydown', onKeydown))
</script>

<template>
  <div class="help-center">
    <!-- 顶部区域 -->
    <header class="help-header">
      <div class="header-content">
        <h1 class="page-title">{{ t('help.title') }}</h1>
        <!--        <div class="search-wrapper">-->
        <!--          <svg class="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">-->
        <!--            <circle cx="11" cy="11" r="8" />-->
        <!--            <path d="M21 21l-4.35-4.35" />-->
        <!--          </svg>-->
        <!--          <input-->
        <!--              ref="searchInputRef"-->
        <!--              type="text"-->
        <!--              class="search-input"-->
        <!--              :placeholder="t('help.subtitle')"-->
        <!--              v-model="searchQuery"-->
        <!--          />-->
        <!--          <kbd class="search-shortcut">Ctrl/⌘ + K</kbd>-->
        <!--        </div>-->
      </div>
    </header>

    <!-- 主体卡片网格 -->
    <main class="help-main">
      <div class="container">
        <div class="category-grid">
          <div v-if="loading" class="empty-state"><p>{{ t('common.loading') }}</p></div>
          <template v-else>
          <div
              v-for="(category, index) in filteredCategories"
              :key="category.id"
              class="category-card"
              :style="{ '--card-color': accentColor(category, index) }"
              role="button"
              tabindex="0"
              @click="handleCardClick(category)"
              @keydown="handleCardKeydown($event, category)"
          >
            <div class="card-left-bar" :style="{ background: accentColor(category, index) }"/>
            <div class="card-content">

              <div class="card-title">
                <el-icon class="card-icon" :style="{ color: accentColor(category, index) }">
                  <component :is="resolveIconComponent(category.icon)"/>
                </el-icon>
                <span>{{ category.name }}</span>
              </div>
              <p class="card-subtitle">{{ category.subCategoryName }}</p>
              <div class="card-footer">
                <span class="article-count">
                  <svg class="article-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M4 6h16M4 12h16M4 18h10" />
                  </svg>
                   {{ t('help.articleCount', { count: category.articleCount }) }}
                </span>
              </div>
            </div>
          </div>

          <!-- 空状态 -->
            <div v-if="filteredCategories.length === 0" class="empty-state">
              <p>{{ loadFailed ? t('help.loadFailed') : t('help.noMatch') }}</p>
              <el-button v-if="loadFailed" type="primary" text @click="loadCategories">{{ t('help.reload') }}</el-button>
            </div>
          </template>
        </div>
      </div>
    </main>
  </div>
</template>

<style scoped lang="scss">
// ---- 全局变量 ----
$primary-gradient-start: #0f172a;
$primary-gradient-end: #1e293b;
$primary-accent: #312e81;
$card-shadow: 0 2px 12px rgba(0, 0, 0, 0.06);
$card-hover-shadow: 0 16px 40px rgba(0, 0, 0, 0.10);
$border-light: rgba(226, 232, 240, 0.6);
$bg-light: #f8fafc;
$text-dark: #1a1a1a;
$text-muted: #333;
$text-light: #94a3b8;
$white: #ffffff;

.help-center {
  font-family: var(--font-sans);
  background: #f8fafc;
  color: var(--text-primary);
}

// ---- 顶部标题区 ----
.help-header {
  padding: 48px 24px 56px;
  position: relative;
  overflow: hidden;
  display: flex;
  align-items: center;

  &::before {
    content: '';
    position: absolute;
    top: -40%;
    right: -10%;
    width: 500px;
    height: 500px;
    border-radius: 50%;
    pointer-events: none;
  }

  &::after {
    content: '';
    position: absolute;
    bottom: -30%;
    left: 20%;
    width: 400px;
    height: 400px;
    border-radius: 50%;
    pointer-events: none;
  }

  .header-content {
    max-width: 1200px;
    margin: 0 auto;
    position: relative;
    z-index: 1;
    display: inline-flex;
  }

  .page-title {
    font-size: 24px;
    font-weight: 700;
    color: #000000;
    margin-right: 20px;
    letter-spacing: -0.5px;
  }
}

// ---- 搜索框 ----
.search-wrapper {
  position: relative;
  width: 500px;
  display: flex;
  align-items: center;

  .search-icon {
    position: absolute;
    left: 16px;
    width: 20px;
    height: 20px;
    color: $text-light;
    pointer-events: none;
  }

  .search-input {
    width: 100%;
    padding: 14px 48px 14px 48px;
    font-size: 16px;
    background: rgba(255, 255, 255, 0.95);
    border: 2px solid transparent;
    border-radius: 12px;
    outline: none;
    transition: all 0.25s ease;
    color: $text-dark;
    backdrop-filter: blur(4px);
    box-shadow: 0 4px 20px rgba(0, 0, 0, 0.12);

    &::placeholder {
      color: $text-light;
    }

    &:focus {
      background: $white;
      border-color: #818cf8;
      box-shadow: 0 4px 28px rgba(99, 102, 241, 0.25);
      transform: scale(1.01);
    }
  }

  .search-shortcut {
    position: absolute;
    right: 14px;
    padding: 4px 10px;
    font-size: 13px;
    font-weight: 500;
    color: $text-light;
    background: #f1f5f9;
    border-radius: 6px;
    border: 1px solid #e2e8f0;
    letter-spacing: 0.3px;
    user-select: none;
  }
}

// ---- 主体 ----
.help-main {
  padding: 0 24px 60px;
  position: relative;
  z-index: 2;

  .container {
    max-width: 1200px;
    margin: 0 auto;
  }
}

// ---- 卡片网格 ----
.category-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 20px;
}

// ---- 单个卡片 ----
.category-card {
  background: $white;
  border-radius: 14px;
  padding: 0;
  box-shadow: $card-shadow;
  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
  cursor: pointer;
  display: flex;
  overflow: hidden;
  border: 1px solid $border-light;
  position: relative;

  &:hover {
    transform: translateY(-4px);
    box-shadow: $card-hover-shadow;
    border-color: transparent;

    .card-left-bar {
      width: 6px;
    }

    .card-icon {
      transform: scale(1.10);
    }

    .article-count {
      background: var(--card-color, #6366f1);
      color: $white;
    }
  }

  &:active {
    transform: scale(0.98);
  }

  // 左侧彩色条
  .card-left-bar {
    width: 5px;
    flex-shrink: 0;
    border-radius: 0 2px 2px 0;
    transition: width 0.3s ease;
  }

  // 卡片内容
  .card-content {
    padding: 20px 20px 16px 18px;
    flex: 1;
    display: flex;
    flex-direction: column;
    min-height: 120px;
    position: relative;

    .card-icon {
      font-size: 24px;
      line-height: 1;
      margin-bottom: 10px;
      transition: transform 0.3s ease;
    }

    .card-title {
      font-size: 16px;
      font-weight: 600;
      color: $text-dark;
      margin: 0 0 4px 0;
      line-height: 1.4;
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .card-subtitle {
      font-size: 14px;
      color: $text-muted;
      margin: 0 0 8px 0;
      line-height: 1.5;
    }

    .card-footer {
      margin-top: auto;
      display: flex;
      justify-content: flex-end;
      padding-top: 12px;
      border-top: 1px solid #f1f5f9;

      .article-count {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: 13px;
        font-weight: 500;
        color: $text-muted;
        background: $bg-light;
        padding: 4px 12px 4px 10px;
        border-radius: 20px;
        transition: all 0.25s ease;

        .article-icon {
          width: 16px;
          height: 16px;
          stroke: currentColor;
          stroke-width: 2;
          flex-shrink: 0;
        }
      }
    }
  }
}

// ---- 空状态 ----
.empty-state {
  grid-column: 1 / -1;
  text-align: center;
  padding: 60px 20px;
  color: $text-light;
  font-size: 16px;
  background: $white;
  border-radius: 14px;
  border: 2px dashed #e2e8f0;
}

// ---- 响应式 ----
@media (max-width: 1024px) {
  .category-grid {
    grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
    gap: 18px;
  }
}

@media (max-width: 768px) {
  .help-header {
    padding: 32px 20px 44px;
  }

  .page-title {
    font-size: 24px;
    margin-bottom: 18px;
  }

  .search-wrapper {
    max-width: 100%;

    .search-shortcut {
      display: none;
    }

    .search-input {
      padding: 12px 44px 12px 44px;
      font-size: 14px;
    }
  }

  .help-main {
    padding: 0 16px 40px;
    margin-top: -20px;
  }

  .category-grid {
    grid-template-columns: 1fr;
    gap: 14px;
  }

  .card-content {
    padding: 16px 16px 14px 14px;
    min-height: 100px;

    .card-icon {
      font-size: 24px;
      margin-bottom: 6px;
    }

    .card-title {
      font-size: 14px;
    }

    .card-subtitle {
      font-size: 13px;
    }

    .article-count {
      font-size: 13px;
      padding: 3px 10px 3px 8px;
    }
  }
}

@media (max-width: 480px) {
  .help-header {
    padding: 24px 16px 36px;
  }

  .page-title {
    font-size: 24px;
    margin-bottom: 14px;
  }

  .search-input {
    padding: 10px 38px 10px 38px;
    font-size: 14px;
    border-radius: 10px;
  }

  .search-icon {
    left: 12px;
    width: 18px;
    height: 18px;
  }

  .category-grid {
    gap: 12px;
  }

  .card-content {
    padding: 14px 14px 12px 12px;
    min-height: 88px;

    .card-icon {
      font-size: 24px;
    }
  }
}
</style>
