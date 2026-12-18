<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { Document, Location, Message, OfficeBuilding } from '@element-plus/icons-vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { fetchPublishedPrivacyPolicies, type PrivacyPolicy } from '@/api/privacyPolicy'
import { INVOICE_ISSUER } from '@/constants/invoice'
import { isReturnsPolicyTitle } from '@/utils/policyTitle'
import { policySeoLocation } from '@/utils/legalPolicySeo'

const { t } = useI18n()
const router = useRouter()

const company = INVOICE_ISSUER
const contactEmail = 'info@ausdropship.com.au'
const returnsPolicy = ref<PrivacyPolicy | null>(null)
let returnsPolicyRequest: Promise<void> | null = null
let disposed = false

function loadReturnsPolicy() {
  if (!returnsPolicyRequest) {
    returnsPolicyRequest = fetchPublishedPrivacyPolicies()
      .then((records) => {
        const match = records.find((item) => isReturnsPolicyTitle(item.title))
        if (!disposed) returnsPolicy.value = match ?? null
      })
      .catch(() => {
        if (!disposed) returnsPolicy.value = null
      })
  }
  return returnsPolicyRequest
}

/** 退货政策链接用语义化 slug（/legal/policy/returns-refunds-and-warranty-policy） */
const returnsPolicyTo = computed(() =>
  returnsPolicy.value ? policySeoLocation(returnsPolicy.value) : null,
)

const returnsPolicyHref = computed(() =>
  returnsPolicyTo.value ? router.resolve(returnsPolicyTo.value).href : undefined,
)

async function openReturnsPolicy(event: MouseEvent) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return
  event.preventDefault()
  await loadReturnsPolicy()
  if (!returnsPolicy.value) return
  await router.push(policySeoLocation(returnsPolicy.value))
}

onMounted(() => {
  void loadReturnsPolicy()
})

onBeforeUnmount(() => {
  disposed = true
})

const storyPoints = computed(() => [
  t('about.storyWhy1'),
  t('about.storyWhy2'),
  t('about.storyWhy3'),
  t('about.storyWhy4'),
])

const highlights = computed(() => [
  t('about.highlightSku'),
  t('about.highlightWarehouse'),
  t('about.highlightSupport'),
  t('about.highlightPlatform'),
])

const documents = computed(() => [
  {
    title: t('about.docCompanyProfileTitle'),
    desc: t('about.docCompanyProfileDesc'),
  },
  {
    title: t('about.docServiceGuideTitle'),
    desc: t('about.docServiceGuideDesc'),
  },
  {
    title: t('about.docPartnershipTitle'),
    desc: t('about.docPartnershipDesc'),
  },
])
</script>

<template>
  <div class="about-page">
    <div class="container about-page__content">
      <article class="about-page__lead">
        <header class="about-page__lead-hero">
          <h1>{{ t('about.storyTitle') }}</h1>
          <p>{{ t('about.storyIntro') }}</p>
        </header>

        <div class="about-page__lead-body">
          <div class="about-page__story">
            <section class="about-page__lead-block">
              <h2>{{ t('about.storyWhoTitle') }}</h2>
              <p>{{ t('about.storyWhoBody') }}</p>
              <i18n-t keypath="about.storyWhoContact" tag="p">
                <template #email>
                  <strong class="about-page__lead-email">{{ contactEmail }}</strong>
                </template>
              </i18n-t>
            </section>

            <section class="about-page__lead-block">
              <h2>{{ t('about.storyHowTitle') }}</h2>
              <p>{{ t('about.storyHowBody') }}</p>
            </section>
          </div>

          <section class="about-page__why">
            <h2>{{ t('about.storyWhyTitle') }}</h2>
            <ul class="about-page__lead-points">
              <li v-for="item in storyPoints" :key="item">{{ item }}</li>
            </ul>
          </section>

          <section class="about-page__lead-promise">
            <h2>{{ t('about.storyPromiseTitle') }}</h2>
            <i18n-t keypath="about.storyPromise" tag="p">
              <template #law>
                <strong>{{ t('about.storyLaw') }}</strong>
              </template>
              <template #policy>
                <a :href="returnsPolicyHref" @click="openReturnsPolicy">{{ t('about.storyPolicyLink') }}</a>
              </template>
              <template #email>{{ contactEmail }}</template>
            </i18n-t>
          </section>
        </div>
      </article>

      <section class="about-page__section">
        <h2>{{ t('about.profileTitle') }}</h2>
        <p class="about-page__intro">{{ t('about.profileIntro') }}</p>

        <div class="about-page__profile">
          <div class="about-page__meta">
            <div class="about-page__meta-item">
              <el-icon><OfficeBuilding /></el-icon>
              <div>
                <span>{{ t('about.legalName') }}</span>
                <strong>{{ company.companyName }}</strong>
              </div>
            </div>
            <div class="about-page__meta-item">
              <el-icon><Location /></el-icon>
              <div>
                <span>{{ t('about.address') }}</span>
                <strong>
                  <template v-for="(line, index) in company.addressLines" :key="line">
                    {{ line }}<br v-if="index < company.addressLines.length - 1" />
                  </template>
                </strong>
              </div>
            </div>
            <div class="about-page__meta-item">
              <el-icon><Message /></el-icon>
              <div>
                <span>{{ t('about.contactEmail') }}</span>
                <strong>{{ company.email }}</strong>
              </div>
            </div>
          </div>

          <ul class="about-page__highlights">
            <li v-for="item in highlights" :key="item">{{ item }}</li>
          </ul>
        </div>
      </section>
      <!--关于我们-文件介绍/企业简介书/服务与履约说明/合作伙伴手册  隐藏注译-->
<!--      <section class="about-page__section">-->
<!--        <h2>{{ t('about.docsTitle') }}</h2>-->
<!--        <p class="about-page__intro">{{ t('about.docsIntro') }}</p>-->

<!--        <div class="about-page__docs">-->
<!--          <article v-for="doc in documents" :key="doc.title" class="about-page__doc">-->
<!--            <div class="about-page__doc-icon">-->
<!--              <el-icon :size="22"><Document /></el-icon>-->
<!--            </div>-->
<!--            <div>-->
<!--              <h3>{{ doc.title }}</h3>-->
<!--              <p>{{ doc.desc }}</p>-->
<!--            </div>-->
<!--          </article>-->
<!--        </div>-->
<!--      </section>-->
    </div>
  </div>
</template>

<style scoped lang="scss">
.about-page {
  background: #f5f6fa;
  min-height: 60vh;

  &__content {
    display: grid;
    gap: 28px;
    padding-top: 28px;
    padding-bottom: 64px;
  }

  &__lead {
    background: #fff;
    border: 1px solid #e2e8f0;
    overflow: hidden;
  }

  &__lead-hero {
    padding: 36px 40px 32px;
    background: linear-gradient(135deg, var(--gradient-left, #1e1b8a), var(--primary-blue, #2826c7));
    color: #fff;

    h1 {
      margin: 0 0 12px;
      color: #fff;
      font-size: clamp(28px, 4vw, 40px);
      font-weight: 700;
      letter-spacing: -0.02em;
    }

    p {
      margin: 0;
      color: rgba(255, 255, 255, 0.92);
      line-height: 1.75;
      font-size: var(--font-size-md, 16px);
    }
  }

  &__lead-body {
    display: grid;
    gap: 28px;
    padding: 28px 40px 32px;
  }

  &__story {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 16px;
  }

  &__lead-block {
    padding: 20px 22px;
    background: #f8fafc;
    border: 1px solid #e2e8f0;

    h2 {
      margin: 0 0 10px;
      color: #0f172a;
      font-weight: 600;
      line-height: 1.4;
    }

    p {
      margin: 0;
      color: #334155;
      line-height: 1.7;
      font-size: var(--font-size-md, 16px);
    }

    p + p {
      margin-top: 10px;
    }
  }

  &__lead-email {
    color: var(--primary-blue, #2826c7);
    font-weight: 600;
  }

  &__why,
  &__section {
    h2 {
      margin: 0 0 14px;
      color: #0f172a;
      font-size: var(--font-size-lg);
      font-weight: 600;
    }
  }

  &__lead-points {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 12px;

    li {
      position: relative;
      margin: 0;
      padding: 16px 16px 16px 36px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      color: #334155;
      line-height: 1.5;

      &::before {
        content: '';
        position: absolute;
        left: 16px;
        top: 22px;
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: var(--accent-lime, #84cc16);
      }
    }
  }

  &__lead-promise {
    padding: 20px 22px;
    background: rgba(40, 38, 199, 0.05);
    border: 1px solid rgba(40, 38, 199, 0.12);

    h2 {
      margin: 0 0 10px;
      color: #0f172a;
      font-size: var(--font-size-lg);
      font-weight: 600;
    }

    p {
      margin: 0;
      color: #334155;
      line-height: 1.7;
    }

    strong {
      color: #0f172a;
      font-weight: 600;
    }

    a {
      color: var(--primary-blue, #2826c7);
      font-weight: 600;
      text-decoration: underline;
      text-underline-offset: 3px;

      &:hover {
        opacity: 0.8;
      }
    }
  }

  &__intro {
    margin: 0 0 16px;
    max-width: 760px;
    color: #64748b;
    line-height: 1.6;
  }

  &__profile {
    display: grid;
    grid-template-columns: 1.2fr 1fr;
    gap: 16px;
    align-items: stretch;
  }

  &__meta,
  &__highlights {
    background: #fff;
    border: 1px solid #e2e8f0;
  }

  &__meta {
    display: grid;
    gap: 16px;
    padding: 24px;
  }

  &__meta-item {
    display: flex;
    gap: 12px;
    align-items: flex-start;

    .el-icon {
      margin-top: 2px;
      color: var(--primary-blue);
      flex-shrink: 0;
    }

    span {
      display: block;
      color: #94a3b8;
      font-size: var(--font-size-xs);
      margin-bottom: 4px;
    }

    strong {
      color: #0f172a;
      font-weight: 600;
      line-height: 1.5;
    }
  }

  &__highlights {
    margin: 0;
    padding: 24px;
    list-style: none;
    display: grid;
    gap: 14px;
    align-content: start;

    li {
      position: relative;
      padding-left: 18px;
      color: #334155;
      line-height: 1.5;

      &::before {
        content: '';
        position: absolute;
        left: 0;
        top: 0.55em;
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: var(--accent-lime, #84cc16);
      }
    }
  }

  &__docs {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 16px;
  }

  &__doc {
    display: flex;
    gap: 16px;
    align-items: flex-start;
    height: 100%;
    background: #fff;
    border: 1px solid #e2e8f0;
    padding: 20px 24px;

    h3 {
      margin: 0 0 6px;
      color: #0f172a;
      font-size: var(--font-size-md, 16px);
    }

    p {
      margin: 0;
      color: #64748b;
      line-height: 1.6;
    }
  }

  &__doc-icon {
    width: 44px;
    height: 44px;
    border-radius: 10px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: rgba(40, 38, 199, 0.08);
    color: var(--primary-blue);
    flex-shrink: 0;
  }
}

@media (max-width: 960px) {
  .about-page {
    &__story,
    &__docs,
    &__profile {
      grid-template-columns: 1fr;
    }

    &__lead-points {
      grid-template-columns: 1fr 1fr;
    }
  }
}

@media (max-width: 640px) {
  .about-page {
    &__content {
      padding-top: 16px;
      padding-bottom: 40px;
    }

    &__lead-hero,
    &__lead-body {
      padding-right: 20px;
      padding-left: 20px;
    }

    &__lead-hero {
      padding-top: 28px;
      padding-bottom: 24px;
    }

    &__lead-points {
      grid-template-columns: 1fr;
    }
  }
}
</style>
