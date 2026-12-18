<script setup lang="ts">
import {computed, onMounted, ref, watch} from 'vue'
import {useRoute, useRouter} from 'vue-router'
import {fetchHelpArticle, type HelpArticle} from '@/api/helpArticle'
import {useSeo} from '@/composables/useSeo'
import {sanitizeHtml} from '@/utils/sanitizeHtml'
import {helpTopicPageDescription} from '@/utils/pageTitles'
import {resolvePublicPath} from '@/utils/hreflang'
import {isMissingResource} from '@/utils/missingResource'
import {useI18n} from 'vue-i18n'
const route = useRoute()
const router = useRouter()
const article = ref<HelpArticle | null>(null)
const loading = ref(false)
const articleId = computed(() => Number(route.params.id))
const categoryCode = computed(() => String(route.query.categoryCode || article.value?.categoryCode || ''))
const categoryName = computed(() => String(route.query.categoryName || ''))
const content = computed(() => sanitizeHtml(article.value?.content))
const { t } = useI18n()
const { applyContentDescription } = useSeo()
function goDefaultPage() {
  void router.replace(resolvePublicPath('/'))
}

async function load() {
  const id = articleId.value
  if (!id) {
    goDefaultPage()
    return
  }
  loading.value = true
  try {
    const detail = await fetchHelpArticle(id)
    if (id !== articleId.value) return
    if (!detail) {
      goDefaultPage()
      return
    }
    article.value = detail
    if (detail.title) applyContentDescription(helpTopicPageDescription(detail.title))
  } catch (error) {
    if (id === articleId.value && isMissingResource(error)) goDefaultPage()
    else if (id === articleId.value) article.value = null
  } finally {
    if (id === articleId.value) loading.value = false
  }
}

function back() {
  categoryCode.value ? router.push({
    name: 'HelpCategory',
    params: {categoryCode: categoryCode.value},
    query: categoryName.value ? {categoryName: categoryName.value} : {},
  }) : router.push('/help')
}

onMounted(() => void load())
watch(articleId, () => void load())
</script>
<template>
  <main class="detail">
    <button type="button" @click="back">{{ t('help.backToHelpCenter') }}</button>
    <p v-if="loading">{{ t('common.loading') }}</p>
    <article v-else-if="article"><h1>{{ article.title }}</h1><small>{{ t('help.views', { count: article.views ?? 0 }) }}</small>
      <div class="body" v-html="content"/>
    </article>
    <p v-else>{{ t('help.articleNotFound') }}</p></main>
</template>
<style scoped>.detail {
  max-width: 880px;
  margin: 0 auto;
  padding: 32px 24px
}

.detail button {
  border: 0;
  background: none;
  color: #64748b;
  cursor: pointer
}

.detail article {
  margin-top: 24px;
  padding: 32px;
  border: 1px solid #e2e8f0;
  border-radius: 14px;
  background: #fff;
}

.detail small {
  color: #64748b
}

.body {
  margin-top: 28px;
  line-height: 1.8
}

.body :deep(img) {
  max-width: 100%
}</style>
