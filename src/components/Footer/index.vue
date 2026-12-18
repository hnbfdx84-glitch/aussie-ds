<script setup lang="ts">
import {onBeforeUnmount, onMounted, ref} from 'vue'
import {useRouter} from 'vue-router'
import BrandLogo from '@/components/BrandLogo.vue'
import {useGuestNavigate} from '@/composables/useGuestNavigate'
import {useI18n} from 'vue-i18n'
import {fetchPublishedPrivacyPolicies, type PrivacyPolicy} from '@/api/privacyPolicy'
import {resolvePolicyDisplayTitle} from '@/utils/policyTitle'
import {policySeoLocation} from '@/utils/legalPolicySeo'

const {navigate, goRegister} = useGuestNavigate()
const router = useRouter()
const subscribeEmail = ref('')
const {t, locale} = useI18n()
const policies = ref<PrivacyPolicy[]>([])
let requestSequence = 0
let disposed = false

async function loadPolicies() {
  const sequence = ++requestSequence
  try {
    const records = await fetchPublishedPrivacyPolicies()
    if (!disposed && sequence === requestSequence) {
      policies.value = records
    }
  } catch {
    if (!disposed && sequence === requestSequence) {
      policies.value = []
    }
  }
}

function policyLabel(policy: PrivacyPolicy) {
  return resolvePolicyDisplayTitle(policy.title, String(locale.value)) || policy.title
}

/** 条款详情在新标签页打开，不打断当前浏览；链接用语义化 slug（/legal/policy/privacy-policy） */
function policyHref(policy: PrivacyPolicy) {
  return router.resolve(policySeoLocation(policy)).href
}

onMounted(() => void loadPolicies())
onBeforeUnmount(() => {
  disposed = true
  requestSequence++
})
</script>

<template>
  <footer class="app-footer">
<!--    订阅最新资讯-->
<!--    <section class="app-footer__subscribe">-->
<!--      <div class="container">-->
<!--        <h3>{{ t('footer.subscribeTitle') }}</h3>-->
<!--        <p>{{ t('footer.subscribeDesc') }}</p>-->
<!--        <div class="app-footer__subscribe-form">-->
<!--          <el-input v-model="subscribeEmail" :placeholder="t('footer.emailPlaceholder')" size="large" />-->
<!--          <el-button type="primary" size="large" >{{ t('footer.subscribe') }}</el-button>-->
<!--        </div>-->
<!--      </div>-->
<!--    </section>-->


    <section class="container app-footer__grid">
      <div>
        <div class="app-footer__brand">
          <span class="app-footer__logo">
            <BrandLogo />
          </span>
          AusDropship
        </div>
        <p class="app-footer__tagline">
          Your trusted partner for global distribution.
        </p>
      </div>
      <div>
        <h4>{{ t('footer.distributorServices') }}</h4>
<!--        @click.prevent="navigate({ name: 'About' })"-->
        <a class="app-footer__item-link" href="/about" >{{
            t('footer.aboutUs')
          }}</a>
<!--        @click.prevent="navigate({ name: 'Products' })"-->
        <a class="app-footer__item-link" href="/products" >{{
            t('footer.browseProducts')
          }}</a>
<!--        @click.prevent="goRegister"-->
        <a class="app-footer__item-link" href="/register" >{{ t('footer.becomeDistributor') }}</a>
<!--        控制面板-->
<!--        <a href="#" @click.prevent="navigate({ name: 'Dashboard' })">{{ t('footer.dashboard') }}</a>-->
      </div>
<!--      合作联系-->
<!--      <div>-->
<!--        <h4>{{ t('footer.partnership') }}</h4>-->
      <!--        <a href="#" @click.prevent="navigate({ name: 'HelpCenter' })">{{ t('footer.supplierEntry') }}</a>-->
<!--        <a href="#">{{ t('footer.partners') }}</a>-->
<!--      </div>-->
      <div>
<!--        @click.prevent="navigate({ name: 'HelpCenter' })"-->
        <h4>{{ t('footer.resourceCenter') }}</h4>
        <a class="app-footer__item-link" href="/help" >{{
            t('footer.helpCenter')
          }}</a>
<!--        <span class="app-footer__placeholder-link">{{ t('footer.logisticsInfo') }}</span>-->
      </div>

      <div>
        <h4>{{ t('footer.legal') }}</h4>
        <a
            v-for="policy in policies"
            :key="policy.id"
            class="app-footer__item-link"
            :href="policyHref(policy)"
            target="_blank"
            rel="noopener noreferrer"
        >{{ policyLabel(policy) }}</a>
      </div>
<!--      <div>-->
<!--        <h4>{{ t('footer.contactUs') }}</h4>-->
<!--        <p>support@distributuhub.com</p>-->
<!--        <p>+61 2 1234 5678</p>-->
<!--      </div>-->
    </section>


    <section class="app-footer__copy">
      <div class="container">
        {{ t('footer.copyright') }}
      </div>
    </section>
  </footer>
</template>

<style scoped lang="scss">
.app-footer {
  background: var(--footer-dark);
  color: #cbd5e1;
  margin-top: auto;

  &__subscribe {
    padding: 48px 0;
    text-align: center;
    border-bottom: 1px solid rgba(255, 255, 255, 0.1);

    h3 {
      color: #fff;
      margin: 0 0 8px;
      font-size: var(--font-size-lg);
    }

    p {
      margin: 0 0 20px;
      opacity: 0.85;
    }
  }

  &__subscribe-form {
    display: flex;
    gap: 12px;
    max-width: 480px;
    margin: 0 auto;
  }

  &__grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: clamp(8px, 2.4vw, 32px);
    padding: clamp(16px, 4vw, 40px) clamp(12px, 1.6vw, 16px);

    > div {
      min-width: 0;
    }

    h4 {
      color: #fff;
      margin: 0 0 clamp(6px, 1vw, 12px);
      font-size: clamp(12px, 3.4vw, 16px);
      line-height: 1.3;
    }

    .app-footer__item-link,
    .app-footer__placeholder-link {
      display: block;
      width: auto;
      max-width: 100%;
      margin: 0 0 clamp(4px, 0.7vw, 8px);
      color: inherit;
      font: inherit;
      font-size: clamp(11px, 3vw, 14px);
      line-height: 1.45;
      text-align: left;
      text-decoration: none;
      opacity: 0.85;
      overflow-wrap: anywhere;

      &:hover {
        color: var(--accent-lime);
      }
    }

    .app-footer__placeholder-link {
      cursor: default;
    }
  }

  &__brand {
    display: flex;
    align-items: center;
    gap: clamp(6px, 0.8vw, 10px);
    font-size: clamp(12px, 3.6vw, 24px);
    font-weight: 700;
    color: #fff;
    margin-bottom: clamp(4px, 0.6vw, 8px);
    line-height: 1.2;
    overflow-wrap: anywhere;
  }

  &__logo {
    width: clamp(28px, 9vw, 60px);
    height: clamp(28px, 9vw, 60px);
    border-radius: clamp(6px, 0.7vw, 10px);
    overflow: hidden;
    flex-shrink: 0;
  }

  &__tagline {
    margin: 0;
    font-size: clamp(11px, 2.8vw, 14px);
    line-height: 1.45;
    overflow-wrap: anywhere;
  }

  &__copy {
    border-top: 1px solid rgba(255, 255, 255, 0.1);
    padding: clamp(10px, 1.4vw, 16px) 0;
    font-size: clamp(11px, 2.8vw, 13px);
    text-align: center;
    overflow-wrap: anywhere;
  }

}

@media (max-width: 992px) {
  .app-footer__brand {
    flex-direction: column;
    align-items: flex-start;
  }

  .app-footer__subscribe-form {
    flex-direction: column;
  }
}
</style>
