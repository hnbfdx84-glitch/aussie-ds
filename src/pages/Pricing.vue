<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { Check } from '@element-plus/icons-vue'
import { useJoinFee } from '@/composables/useJoinFee'

const router = useRouter()
const { t } = useI18n()
const { joinFeeText } = useJoinFee()

const plans = computed(() => [
  {
    id: 'starter',
    name: t('pricing.starter'),
    price: `${joinFeeText.value}`,
    period: t('pricing.starterPeriod'),
    highlight: false,
    features: [
      t('pricing.starterFeature1'),
      t('pricing.starterFeature2'),
      t('pricing.starterFeature3'),
      t('pricing.starterFeature4'),
    ],
  },
  {
    id: 'pro',
    name: t('pricing.pro'),
    price: '$49',
    period: t('pricing.proPeriod'),
    highlight: true,
    features: [
      t('pricing.proFeature1'),
      t('pricing.proFeature2'),
      t('pricing.proFeature3'),
      t('pricing.proFeature4'),
      t('pricing.proFeature5'),
    ],
  },
  {
    id: 'enterprise',
    name: t('pricing.enterprise'),
    price: t('pricing.enterprisePrice'),
    period: '',
    highlight: false,
    features: [
      t('pricing.enterpriseFeature1'),
      t('pricing.enterpriseFeature2'),
      t('pricing.enterpriseFeature3'),
      t('pricing.enterpriseFeature4'),
      t('pricing.enterpriseFeature5'),
    ],
  },
])

function onSelect(planId: string) {
  if (planId === 'enterprise') return
  const href = router.resolve({ name: 'Register' }).href
  window.open(href, '_blank', 'noopener,noreferrer')
}
</script>

<template>
  <div class="pricing-page container">
    <div class="pricing-page__head">
      <h1>{{ t('route.pricing') }}</h1>
      <p>{{ t('pricing.subtitle') }}</p>
    </div>

    <div class="pricing-page__grid">
      <div
        v-for="plan in plans"
        :key="plan.id"
        class="pricing-card"
        :class="{ 'is-highlight': plan.highlight }"
      >
        <h2>{{ plan.name }}</h2>
        <div class="pricing-card__price">
          <strong>{{ plan.price }}</strong>
          <span v-if="plan.period">{{ plan.period }}</span>
        </div>
        <ul>
          <li v-for="f in plan.features" :key="f">
            <el-icon color="#22c55e"><Check /></el-icon>
            {{ f }}
          </li>
        </ul>
        <el-button
          :type="plan.highlight ? 'primary' : 'default'"
          size="large"
          class="pricing-card__btn"
          @click="onSelect(plan.id)"
        >
          {{ plan.id === 'enterprise' ? t('pricing.contactSales') : t('pricing.joinNow') }}
        </el-button>
      </div>
    </div>

    <div class="pricing-page__faq">
      <h3>{{ t('pricing.faqTitle') }}</h3>
      <el-collapse>
        <el-collapse-item :title="t('pricing.faq1q')" name="1">
          {{ t('pricing.faq1a') }}
        </el-collapse-item>
        <el-collapse-item :title="t('pricing.faq2q')" name="2">
          {{ t('pricing.faq2a') }}
        </el-collapse-item>
        <el-collapse-item :title="t('pricing.faq3q')" name="3">
          {{ t('pricing.faq3a') }}
        </el-collapse-item>
      </el-collapse>
    </div>
  </div>
</template>

<style scoped lang="scss">
.pricing-page {
  padding: 48px 16px 64px;

  &__head {
    text-align: center;
    margin-bottom: 40px;

    h1 {
      margin: 0 0 8px;
      font-size: 24px;
      color: var(--primary-blue);
    }

    p {
      margin: 0;
      color: #666;
    }
  }

  &__grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 24px;
    margin-bottom: 48px;
  }

  &__faq {
    max-width: 720px;
    margin: 0 auto;

    h3 {
      text-align: center;
      margin-bottom: 16px;
    }
  }
}

.pricing-card {
  background: #fff;
  border-radius: 16px;
  padding: 28px;
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.06);
  border: 2px solid transparent;

  &.is-highlight {
    border-color: var(--primary-blue);
    transform: scale(1.02);
  }

  h2 {
    margin: 0 0 12px;
    font-size: 24px;
  }

  &__price {
    margin-bottom: 20px;

    strong {
      font-family: var(--font-sans);
      font-size: var(--font-size-price-lg);
      font-weight: 700;
      color: var(--primary-blue);
      line-height: 1.15;
    }

    span {
      color: var(--text-secondary);
      margin-left: 4px;
    }
  }

  ul {
    list-style: none;
    padding: 0;
    margin: 0 0 24px;

    li {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 10px;
      font-size: 14px;
      color: var(--text-secondary);
    }
  }

  &__btn {
    width: 100%;
  }
}

@media (max-width: 992px) {
  .pricing-page__grid {
    grid-template-columns: 1fr;
  }

  .pricing-card.is-highlight {
    transform: none;
  }
}
</style>
