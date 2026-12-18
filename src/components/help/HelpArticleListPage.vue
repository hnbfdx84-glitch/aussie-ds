<script setup lang="ts">
import {computed, onMounted, ref, watch} from 'vue'
import {useRouter} from 'vue-router'
import {fetchHelpArticles, type HelpArticle} from '@/api/helpArticle'
import {useSeo} from '@/composables/useSeo'
import {helpTopicPageDescription} from '@/utils/pageTitles'
import {useI18n} from 'vue-i18n'

const props = defineProps<{ categoryCode: string; categoryName?: string }>()
const router = useRouter()
const loading = ref(false)
const articles = ref<HelpArticle[]>([])
const searchQuery = ref('')
const localCategoryName = ref(props.categoryName)
const filteredArticles = computed(() => {
  const keyword = searchQuery.value.trim().toLowerCase()
  return keyword ? articles.value.filter((item) => `${item.title} ${item.summary ?? ''}`.toLowerCase().includes(keyword)) : articles.value
})
const { t } = useI18n()
const { applyContentDescription } = useSeo()
async function load() {
  const code = props.categoryCode
  loading.value = true
  try {
    const list = (await fetchHelpArticles({categoryCode: code, pageNum: 1, pageSize: 100})).list
    if (code !== props.categoryCode) return
    articles.value = list
    localCategoryName.value = list[0]?.categoryName || props.categoryName || code
    applyContentDescription(helpTopicPageDescription(localCategoryName.value || code))
    resetRouter()
  } finally {
    if (code === props.categoryCode) loading.value = false
  }
}

function resetRouter() {
  const nextQuery = {...router.currentRoute.value.query}
  if (nextQuery.categoryName) {
    nextQuery.categoryName = localCategoryName.value || ''
    router.replace({
      params: router.currentRoute.value.params,
      query: nextQuery,
    })
  }
}

function back() {
  router.push('/help')
}

function open(article: HelpArticle) {
  router.push({
    name: 'HelpArticleDetail',
    params: {id: article.id},
    query: {
      categoryCode: props.categoryCode,
      categoryName: localCategoryName.value || '',
    },
  })
}

onMounted(() => void load())
watch(() => props.categoryCode, () => {
  searchQuery.value = '';
  void load()
})
</script>
<template>
  <main class="help-page">
    <header>
      <button type="button" @click="back">{{ t('help.backToHelpCenter') }}</button>
      <h1>{{ localCategoryName || categoryCode }}</h1>
      <el-input v-model="searchQuery" :placeholder="t('help.searchCategory')" clearable/>
    </header>
    <p v-if="loading">{{ t('common.loading') }}</p>
    <ul v-else-if="filteredArticles.length">
      <li v-for="article in filteredArticles" :key="article.id" @click="open(article)"><h2>{{ article.title }}</h2>
        <p>{{ article.summary }}</p><small>{{ t('help.views', { count: article.views ?? 0 }) }}</small></li>
    </ul>
    <p v-else>{{ t('help.noArticles') }}</p>
  </main>
</template>
<style scoped>.help-page {
  max-width: 900px;
  margin: 0 auto;
  padding: 32px 24px
}

.help-page header {
  display: grid;
  gap: 16px
}

.help-page button {
  width: max-content;
  border: 0;
  background: none;
  color: #64748b;
  cursor: pointer
}

.help-page h1 {
  margin: 0
}

.help-page ul {
  padding: 0;
  list-style: none;
  display: grid;
  gap: 12px
}

.help-page li {
  padding: 20px;
  border: 1px solid #e2e8f0;
  border-radius: 12px;
  cursor: pointer;
  background: #ffffff;
}

.help-page li:hover {
  border-color: #6366f1
}

.help-page h2, .help-page p {
  margin: 0 0 8px
}

.help-page p, small {
  color: #64748b
}</style>
