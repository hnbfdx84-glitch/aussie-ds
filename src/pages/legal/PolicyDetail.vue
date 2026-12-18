<script setup lang="ts">
import {computed, onMounted, ref, watch} from 'vue'
import {useRoute, useRouter} from 'vue-router'
import {useI18n} from 'vue-i18n'
import {fetchPrivacyPolicy, fetchPublishedPrivacyPolicies, type PrivacyPolicy} from '@/api/privacyPolicy'
import {normalizePolicyHtml} from '@/utils/policyHtml'
import {sanitizeHtml} from '@/utils/sanitizeHtml'
import {useSeo} from '@/composables/useSeo'
import {resolvePolicyDisplayTitle} from '@/utils/policyTitle'
import {buildPolicySeoPath, findPolicyBySeoKey} from '@/utils/legalPolicySeo'
import {resolvePublicPath, stripLocalePrefix} from '@/utils/hreflang'
import {isMissingResource} from '@/utils/missingResource'

function goDefaultPage() {
  void router.replace(resolvePublicPath('/'))
}

const route = useRoute()
const router = useRouter()
const {t, locale} = useI18n()
const {ensureLoaded: ensureSeoLoaded, applyLegalPolicySeo} = useSeo()
const policy = ref<PrivacyPolicy | null>(null)
const loading = ref(false)
/** 路由参数：语义化 slug（/legal/policy/privacy-policy），兼容历史数字 id */
const policyKey = computed(() => String(route.params.policyKey || ''))
const content = computed(() => normalizePolicyHtml(sanitizeHtml(policy.value?.content)))

function applyPolicyTitle() {
  const fallback = t('route.legalPolicy')
  const title = resolvePolicyDisplayTitle(policy.value?.title, String(locale.value), policy.value?.content) || fallback
  // canonical 固定指向语义化 slug，数字 id / 短别名不会被当成重复内容
  applyLegalPolicySeo(title, policy.value ? buildPolicySeoPath(policy.value) : undefined)
}

/** slug → id：纯数字直接用，其余按 slug 到已发布条款列表反查 */
async function resolvePolicyId(key: string) {
  if (!key) return undefined
  if (/^\d+$/.test(key)) return Number(key)
  const policies = await fetchPublishedPrivacyPolicies()
  return findPolicyBySeoKey(policies, key)?.id
}

/** 历史 /legal/policy/12 与短别名 /legal/policy/privacy 统一替换为规范 slug 地址 */
function syncPrettyPath() {
  if (!policy.value) return
  const pretty = buildPolicySeoPath(policy.value)
  if (stripLocalePrefix(route.path) === pretty) return
  void router.replace(resolvePublicPath(pretty))
}

async function load() {
  // 地址被替换为 slug 后会再加载一次：此时保留当前正文，不闪 loading
  loading.value = policy.value === null
  try {
    const id = await resolvePolicyId(policyKey.value)
    if (!id) {
      goDefaultPage()
      return
    }
    if (policy.value?.id !== id) {
      policy.value = await fetchPrivacyPolicy(id)
    }
    await ensureSeoLoaded()
    applyPolicyTitle()
    syncPrettyPath()
  } catch (error) {
    if (isMissingResource(error)) goDefaultPage()
    else policy.value = null
  } finally {
    loading.value = false
  }
}

onMounted(() => void load())
watch(policyKey, () => void load())
watch(locale, () => {
  if (policy.value) applyPolicyTitle()
})
</script>

<template>
  <main class="legal-policy">
    <p v-if="loading" class="legal-policy__hint">{{ t('common.loading') }}</p>
    <article v-else-if="policy" class="legal-policy__card">
      <div v-if="content" class="legal-policy__body" v-html="content"/>
      <el-empty v-else :description="t('common.noData')"/>
    </article>
    <el-empty v-else :description="t('legalPolicy.notFound')"/>
  </main>
</template>

<style scoped lang="scss">
.legal-policy {
  width: 100%;
  max-width: 1000px;
  min-width: 0;
  margin: 0 auto;
  padding: 32px 24px 56px;
}

.legal-policy__hint {
  padding: 48px 0;
  color: #64748b;
  text-align: center;
}

.legal-policy__card {
  min-width: 0;
  padding: 40px 44px;
  border: 1px solid #e2e8f0;
  border-radius: 14px;
  background: #fff;
  overflow-wrap: anywhere;
}

.legal-policy__body {
  min-width: 0;
  max-width: 100%;
  color: #1e293b;
  font-size: 14px;
  line-height: 1.75;
  letter-spacing: 0.2px;
  white-space: normal;
  overflow-wrap: anywhere;
  word-break: break-word;
}

.legal-policy__body :deep(*) {
  white-space: normal !important;
  overflow-wrap: anywhere;
  word-break: break-word;
}

.legal-policy__body :deep(div),
.legal-policy__body :deep(p),
.legal-policy__body :deep(h1),
.legal-policy__body :deep(h2),
.legal-policy__body :deep(h3),
.legal-policy__body :deep(h4),
.legal-policy__body :deep(li),
.legal-policy__body :deep(blockquote),
.legal-policy__body :deep(pre),
.legal-policy__body :deep(table),
.legal-policy__body :deep(section) {
  max-width: 100% !important;
}

.legal-policy__body :deep(> :first-child) {
  margin-top: 0;
}

.legal-policy__body :deep(h1),
.legal-policy__body :deep(h2),
.legal-policy__body :deep(h3),
.legal-policy__body :deep(h4) {
  margin: 1.2em 0 0.6em;
  color: #0f172a;
  font-weight: 600;
  line-height: 1.3;
}

.legal-policy__body :deep(h1) {
  font-size: 1.8em;
}

.legal-policy__body :deep(h2) {
  font-size: 1.5em;
}

.legal-policy__body :deep(h3) {
  font-size: 1.25em;
}

.legal-policy__body :deep(h4) {
  font-size: 1.1em;
}

.legal-policy__body :deep(p) {
  margin: 0.8em 0;
}

.legal-policy__body :deep(ul),
.legal-policy__body :deep(ol) {
  margin: 0.6em 0;
  padding-left: 1.6em;
}

.legal-policy__body :deep(li) {
  margin: 0.3em 0;
}

.legal-policy__body :deep(blockquote) {
  margin: 1em 0;
  padding: 0.5em 1.2em;
  border-left: 4px solid #4f7cff;
  border-radius: 0 8px 8px 0;
  background: #eef2ff;
}

.legal-policy__body :deep(a) {
  color: #4f7cff;
}

.legal-policy__body :deep(img) {
  display: block;
  width: auto;
  max-width: 100%;
  height: auto;
  margin: 1em auto;
  border-radius: 8px;
}

.legal-policy__body :deep(table) {
  width: 100%;
  margin: 1em 0;
  border-collapse: collapse;
}

.legal-policy__body :deep(th),
.legal-policy__body :deep(td) {
  padding: 0.5em 0.8em;
  border: 1px solid #d1d5db;
  text-align: left;
}

.legal-policy__body :deep(th) {
  background: #eef2ff;
}

@media (max-width: 600px) {
  .legal-policy {
    padding: 20px 16px 40px;
  }

  .legal-policy__card {
    padding: 24px 18px;
  }
}
</style>
