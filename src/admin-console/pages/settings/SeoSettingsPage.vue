<script setup lang="ts">
import {computed, onMounted, reactive, ref, watch} from 'vue'
import {ElMessage, type FormInstance, type FormRules} from 'element-plus'
import {RefreshRight} from '@element-plus/icons-vue'
import AdminPageShell from '@/admin-console/components/AdminPageShell.vue'
import AdminHeaderCard from '@/admin-console/components/AdminHeaderCard.vue'
import {getLanList, type LanguageItem} from '@/api/language'
import {getAdminSeoSettings, saveAdminSeoSettings} from '@/admin-console/api/seo'
import {normalizePageResult} from '@/utils/page'
import {
  createDefaultSeoLocale,
  createDefaultSeoSettings,
  DEFAULT_CATEGORY_URL_PATTERNS,
  DEFAULT_PRODUCT_URL_PATTERNS,
  isAllowedCategoryUrlPattern,
  isAllowedProductUrlPattern,
  syncSeoUrlPatternsFromMode,
  type SeoCategoryUrlMode,
  type SeoLocaleConfig,
  type SeoProductUrlMode,
  type SeoSettings,
} from '@/types/seo'

const loading = ref(false)
const saving = ref(false)
const configId = ref<number>()
const languageOptions = ref<LanguageItem[]>([])
const activeLocale = ref('zh-CN')
const formRef = ref<FormInstance>()

const form = reactive<SeoSettings>(createDefaultSeoSettings())

const formRules: FormRules = {
  siteName: [{required: true, message: '请输入站点名称', trigger: 'blur'}],
  robots: [{required: true, message: '请输入 robots 指令', trigger: 'blur'}],
  categoryUrlMode: [{required: true, message: '请选择类目链接模式', trigger: 'change'}],
  productUrlMode: [{required: true, message: '请选择详情链接模式', trigger: 'change'}],
}

const categoryUrlModeOptions: Array<{label: string; value: SeoCategoryUrlMode; hint: string}> = [
  {label: 'Slug 友好链接', value: 'slug', hint: '/category/{slug}'},
  {label: 'ID 链接', value: 'id', hint: '/category/{id}'},
  {label: 'ID + Slug', value: 'id-slug', hint: '/category/{id}--{slug}'},
]

const productUrlModeOptions: Array<{label: string; value: SeoProductUrlMode; hint: string}> = [
  {label: '商品 ID', value: 'id', hint: '/product/{id}'},
  {label: '商品 Slug', value: 'slug', hint: '/product/{slug}'},
  {label: 'ID + Slug', value: 'id-slug', hint: '/product/{id}--{slug}'},
]

const localeTabs = computed(() => {
  const codes = Object.keys(form.locales)
  if (!languageOptions.value.length) {
    return codes.map((code) => ({code, name: code}))
  }
  const fromLang = languageOptions.value
    .filter((item) => item.code)
    .map((item) => ({code: String(item.code), name: item.name || String(item.code)}))
  const known = new Set(fromLang.map((item) => item.code))
  codes.forEach((code) => {
    if (!known.has(code)) fromLang.push({code, name: code})
  })
  return fromLang
})

const currentLocale = computed<SeoLocaleConfig>(() => {
  if (!form.locales[activeLocale.value]) {
    form.locales[activeLocale.value] = createDefaultSeoLocale(activeLocale.value)
  }
  return form.locales[activeLocale.value]
})

const previewHomeTitle = computed(() => {
  const locale = currentLocale.value
  const title = locale.homeTitle || form.siteName
  const suffix = locale.titleSuffix || ''
  if (!suffix || title.includes(suffix.trim())) return title
  return `${title}${suffix.startsWith(' ') || suffix.startsWith('|') ? suffix : ` ${suffix}`}`
})

watch(
  () => form.categoryUrlMode,
  (mode) => {
    form.categoryUrlPattern = DEFAULT_CATEGORY_URL_PATTERNS[mode]
  },
)

watch(
  () => form.productUrlMode,
  (mode) => {
    form.productUrlPattern = DEFAULT_PRODUCT_URL_PATTERNS[mode]
  },
)

function unwrapPage<T>(res: unknown) {
  const raw = res as {data?: unknown}
  return normalizePageResult<T>(raw?.data ?? res)
}

async function loadLanguages() {
  try {
    const res = await getLanList({pageNum: 1, pageSize: 100, enabled: 1})
    const page = unwrapPage<LanguageItem>(res)
    languageOptions.value = (page.list || []).filter((item) => item.code)
  } catch {
    languageOptions.value = [
      {code: 'zh-CN', name: '简体中文', enabled: 1},
      {code: 'en-US', name: 'English', enabled: 1},
    ]
  }

  const codes = languageOptions.value.map((item) => String(item.code))
  codes.forEach((code) => {
    if (!form.locales[code]) {
      form.locales[code] = createDefaultSeoLocale(code)
    }
  })
  if (!codes.includes(activeLocale.value) && codes.length) {
    activeLocale.value = codes[0]
  }
}

async function loadSettings() {
  loading.value = true
  try {
    const localeCodes = languageOptions.value.map((item) => String(item.code)).filter(Boolean)
    const result = await getAdminSeoSettings(localeCodes.length ? localeCodes : undefined)
    configId.value = result.configId
    Object.assign(form, syncSeoUrlPatternsFromMode(result.settings))
    Object.keys(result.settings.locales).forEach((code) => {
      form.locales[code] = {...result.settings.locales[code]}
    })
    if (!form.locales[activeLocale.value]) {
      const first = Object.keys(form.locales)[0]
      if (first) activeLocale.value = first
    }
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : '加载 SEO 配置失败')
    Object.assign(form, createDefaultSeoSettings())
  } finally {
    loading.value = false
  }
}

async function handleSave() {
  await formRef.value?.validate()
  const synced = syncSeoUrlPatternsFromMode({...form, locales: {...form.locales}})
  if (!isAllowedCategoryUrlPattern(synced.categoryUrlPattern)) {
    ElMessage.error('类目链接模板必须以 /category/ 开头')
    return
  }
  if (!isAllowedProductUrlPattern(synced.productUrlPattern)) {
    ElMessage.error('详情链接模板必须以 /product/ 开头')
    return
  }
  Object.assign(form, synced)
  saving.value = true
  try {
    const saved = await saveAdminSeoSettings(synced, configId.value)
    Object.assign(form, saved)
    ElMessage.success('SEO 配置已保存，将用于游客端与用户端页面 meta 信息')
    await loadSettings()
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : '保存失败')
  } finally {
    saving.value = false
  }
}

function handleResetLocale() {
  form.locales[activeLocale.value] = createDefaultSeoLocale(activeLocale.value)
  ElMessage.success(`已重置 ${activeLocale.value} 文案为默认模板`)
}

onMounted(async () => {
  await loadLanguages()
  await loadSettings()
})
</script>

<template>
  <AdminPageShell>
    <AdminHeaderCard
      title="SEO 设置"
      subtitle="配置多语言 SEO 标题、关键词、描述与友好链接，适用于 Google 等主流搜索引擎抓取游客端与用户端页面。"
    >
      <template #actions>
        <el-button :icon="RefreshRight" :loading="loading" @click="loadSettings">刷新</el-button>
        <el-button type="primary" :loading="saving" @click="handleSave">保存配置</el-button>
      </template>
    </AdminHeaderCard>

    <el-card v-loading="loading" shadow="never" class="seo-card">
      <el-form ref="formRef" :model="form" :rules="formRules" label-width="168px" class="seo-form">
        <div class="seo-section">
          <h3 class="seo-section__title">全局设置</h3>
          <p class="seo-section__desc">站点级字段与 URL 规则对所有语言生效，影响 canonical / Open Graph 等推广信号。</p>

          <el-form-item label="站点名称" prop="siteName">
            <el-input v-model="form.siteName" maxlength="80" show-word-limit placeholder="如 AusDropship" />
          </el-form-item>

          <el-form-item label="Robots" prop="robots">
            <el-input v-model="form.robots" maxlength="80" placeholder="如 index,follow" />
            <div class="form-hint">常见值：index,follow / noindex,nofollow；适配 Googlebot 等爬虫。</div>
          </el-form-item>

          <el-form-item label="商品类目 SEO 链接" prop="categoryUrlMode">
            <el-radio-group v-model="form.categoryUrlMode">
              <el-radio
                v-for="item in categoryUrlModeOptions"
                :key="item.value"
                :value="item.value"
              >
                {{ item.label }}
                <span class="radio-hint">{{ item.hint }}</span>
              </el-radio>
            </el-radio-group>
          </el-form-item>

          <el-form-item label="类目链接模板">
            <el-input
              v-model="form.categoryUrlPattern"
              placeholder="/category/{slug}"
              maxlength="120"
              readonly
            />
            <div class="form-hint">随上方模式自动同步，仅允许 /category/ 前缀；id-slug 统一为 {id}--{slug}。</div>
          </el-form-item>

          <el-form-item label="商品详情 SEO 链接" prop="productUrlMode">
            <el-radio-group v-model="form.productUrlMode">
              <el-radio
                v-for="item in productUrlModeOptions"
                :key="item.value"
                :value="item.value"
              >
                {{ item.label }}
                <span class="radio-hint">{{ item.hint }}</span>
              </el-radio>
            </el-radio-group>
          </el-form-item>

          <el-form-item label="详情链接模板">
            <el-input
              v-model="form.productUrlPattern"
              placeholder="/product/{id}"
              maxlength="120"
              readonly
            />
            <div class="form-hint">随上方模式自动同步，仅允许 /product/ 前缀；id-slug 统一为 {id}--{slug}。</div>
          </el-form-item>
        </div>

        <div class="seo-section">
          <div class="seo-section__head">
            <div>
              <h3 class="seo-section__title">多语言 SEO 文案</h3>
              <p class="seo-section__desc">按语种维护首页、商品列表、类目页与详情页的标题 / 关键词 / 描述模板。</p>
            </div>
            <el-button @click="handleResetLocale">重置当前语种默认值</el-button>
          </div>

          <el-tabs v-model="activeLocale" type="card" class="seo-tabs">
            <el-tab-pane
              v-for="tab in localeTabs"
              :key="tab.code"
              :label="`${tab.name} (${tab.code})`"
              :name="tab.code"
            />
          </el-tabs>

          <el-form-item label="SEO 标题后缀">
            <el-input
              v-model="currentLocale.titleSuffix"
              maxlength="60"
              show-word-limit
              placeholder="如  | Aus Dropship"
            />
          </el-form-item>

          <el-form-item label="首页 SEO 标题">
            <el-input
              v-model="currentLocale.homeTitle"
              maxlength="120"
              show-word-limit
              placeholder="请输入首页标题"
            />
            <div class="form-hint">预览：{{ previewHomeTitle }}</div>
          </el-form-item>

          <el-form-item label="首页 SEO 关键词">
            <el-input
              v-model="currentLocale.homeKeywords"
              type="textarea"
              :rows="2"
              maxlength="300"
              show-word-limit
              placeholder="逗号分隔关键词与长尾词，如：澳洲一件代发,dropshipping"
            />
          </el-form-item>

          <el-form-item label="首页 SEO 描述">
            <el-input
              v-model="currentLocale.homeDescription"
              type="textarea"
              :rows="3"
              maxlength="320"
              show-word-limit
              placeholder="建议 120–160 字符，面向 Google 搜索结果摘要"
            />
          </el-form-item>

          <el-divider content-position="left">商品列表页</el-divider>
<!--          管理后台SEO列表页关键词标题注释-->
<!--          <el-form-item label="列表页标题">-->
<!--            <el-input v-model="currentLocale.productsTitle" maxlength="120" show-word-limit />-->
<!--            <div class="form-hint">无筛选时的默认标题；点击顶部营销分类（顶部菜单）时，页面标题会自动切换为对应分类名称。</div>-->
<!--          </el-form-item>-->
          <el-form-item label="列表页关键词">
            <el-input v-model="currentLocale.productsKeywords" type="textarea" :rows="2" maxlength="300" show-word-limit />
          </el-form-item>
          <el-form-item label="列表页描述">
            <el-input v-model="currentLocale.productsDescription" type="textarea" :rows="2" maxlength="320" show-word-limit />
          </el-form-item>

          <el-divider content-position="left">商品类目页模板</el-divider>

          <el-form-item label="类目标题模板">
            <el-input v-model="currentLocale.categoryTitleTemplate" maxlength="160" show-word-limit />
            <div class="form-hint">变量：{categoryName} {titleSuffix}</div>
          </el-form-item>
          <el-form-item label="类目关键词模板">
            <el-input v-model="currentLocale.categoryKeywordsTemplate" type="textarea" :rows="2" maxlength="300" show-word-limit />
            <div class="form-hint">变量：{categoryName}</div>
          </el-form-item>
          <el-form-item label="类目描述模板">
            <el-input v-model="currentLocale.categoryDescriptionTemplate" type="textarea" :rows="2" maxlength="320" show-word-limit />
            <div class="form-hint">变量：{categoryName}。前台按品类和澳洲仓覆盖范围生成唯一描述。</div>
          </el-form-item>

          <el-divider content-position="left">商品详情页模板</el-divider>

          <el-form-item label="详情标题模板">
            <el-input v-model="currentLocale.productTitleTemplate" maxlength="160" show-word-limit />
            <div class="form-hint">变量：{productName} {price} {titleSuffix}</div>
          </el-form-item>
          <el-form-item label="详情关键词模板">
            <el-input v-model="currentLocale.productKeywordsTemplate" type="textarea" :rows="2" maxlength="300" show-word-limit />
            <div class="form-hint">变量：{productName}</div>
          </el-form-item>
          <el-form-item label="详情描述模板">
            <el-input v-model="currentLocale.productDescriptionTemplate" type="textarea" :rows="2" maxlength="320" show-word-limit />
            <div class="form-hint">变量：{productName} {price} {summary}。前台描述含供货价与澳洲仓覆盖范围。</div>
          </el-form-item>
        </div>
      </el-form>

      <div class="seo-footer">
        <el-button type="primary" :loading="saving" @click="handleSave">保存 SEO 配置</el-button>
      </div>
    </el-card>
  </AdminPageShell>
</template>

<style scoped lang="scss">
.seo-card {
  border-radius: 12px;
  max-height: 680px;
  overflow: auto;
}

.seo-form {
  max-width: 960px;
}

.seo-section {
  margin-bottom: 28px;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--el-border-color-lighter);

  &:last-of-type {
    border-bottom: none;
  }
}

.seo-section__head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  margin-bottom: 8px;
}

.seo-section__title {
  margin: 0 0 6px;
  font-size: 16px;
  font-weight: 600;
  color: #1e293b;
}

.seo-section__desc {
  margin: 0 0 18px;
  color: #64748b;
  font-size: 13px;
  line-height: 1.5;
}

.seo-tabs {
  margin-bottom: 16px;
}

.form-hint {
  margin-top: 6px;
  color: #94a3b8;
  font-size: 12px;
  line-height: 1.4;
}

.radio-hint {
  margin-left: 6px;
  color: #94a3b8;
  font-size: 12px;
}

.seo-footer {
  display: flex;
  justify-content: flex-end;
  padding-top: 8px;
}
</style>
