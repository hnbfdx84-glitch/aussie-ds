<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { CircleClose } from '@element-plus/icons-vue'
import AppHeader from '@/components/Header/index.vue'
import { applyJoinPayment } from '@/api/auth'
import { hasCardCheckout, parseCardCheckout, startCardCheckout } from '@/utils/cardCheckout'
import {
  readStoredRegisterUser,
} from '@/constants/onboarding'
import { useI18n } from 'vue-i18n'
import { useJoinFee } from '@/composables/useJoinFee'

const { t } = useI18n()
const { joinFeeText } = useJoinFee()
const router = useRouter()
const route = useRoute()

const retrying = ref(false)

/** 支付网关回跳时可能携带的可选参数 */
const paymentRef = computed(() => {
  const q = route.query
  return {
    orderId: q.orderId ? String(q.orderId) : q.outTradeNo ? String(q.outTradeNo) : '',
    tradeNo: q.tradeNo ? String(q.tradeNo) : '',
    reason: q.reason ? String(q.reason) : q.message ? String(q.message) : '',
  }
})

const failureHint = computed(() => {
  if (paymentRef.value.reason) return paymentRef.value.reason
  return t('registerPayment.failHint')
})

/** 重新拉取支付链接并跳转支付页 */
async function goRetry() {
  if (retrying.value) return
  retrying.value = true
  try {
    const token = readStoredRegisterUser().onboardingToken
    if (!token) {
      ElMessage.error(t('registerPayment.cannotPay'))
      await router.push({ name: 'RegisterStatus' })
      return
    }
    const res: any = await applyJoinPayment({ onboardingToken: token })
    const checkout = parseCardCheckout(res)
    if (!hasCardCheckout(checkout)) {
      ElMessage.error(t('registerPayment.payFailed'))
      return
    }
    await startCardCheckout(checkout)
  } catch {
    ElMessage.error(t('registerPayment.retryFailed'))
  } finally {
    retrying.value = false
  }
}


function goHome() {
  void router.push({ name: 'Home' })
}
</script>

<template>
  <div class="auth-layout">
    <AppHeader />
    <main class="pay-fail">
      <div class="pay-fail__shell">
        <section class="pay-fail__card" aria-live="polite">
          <div class="pay-fail__icon" aria-hidden="true">
            <el-icon :size="40"><CircleClose /></el-icon>
          </div>

          <p class="pay-fail__eyebrow">{{ t('registerPayment.eyebrow') }}</p>
          <h1>{{ t('registerPayment.failTitle') }}</h1>
          <p class="pay-fail__lead">
            {{ failureHint }}
            {{ t('registerPayment.failLead') }}
            <strong>{{ joinFeeText }} AUD</strong>。
          </p>

          <dl v-if="paymentRef.orderId || paymentRef.tradeNo" class="pay-fail__meta">
            <div v-if="paymentRef.orderId" class="pay-fail__meta-row">
              <dt>{{ t('registerPayment.merchantOrderId') }}</dt>
              <dd>{{ paymentRef.orderId }}</dd>
            </div>
            <div v-if="paymentRef.tradeNo" class="pay-fail__meta-row">
              <dt>{{ t('registerPayment.tradeNo') }}</dt>
              <dd>{{ paymentRef.tradeNo }}</dd>
            </div>
          </dl>

          <div class="pay-fail__actions">
            <button
              type="button"
              class="pay-fail__cta"
              :disabled="retrying"
              @click="goRetry"
            >
              {{ retrying ? t('registerPayment.retrying') : t('registerPayment.retry') }}
            </button>
            <button type="button" class="pay-fail__link" @click="goHome">
              {{ t('registerPayment.backHome') }}
            </button>
          </div>
        </section>
      </div>
    </main>
  </div>
</template>

<style scoped lang="scss">
.auth-layout {
  --pf-ink: #0b1220;
  --pf-muted: #667085;
  --pf-line: #e8ecf1;
  --pf-accent: var(--primary-blue, #2826c7);
  --pf-danger: #b42318;

  min-height: 100vh;
  display: flex;
  flex-direction: column;
  background:
    radial-gradient(ellipse 70% 40% at 50% -8%, rgba(180, 35, 24, 0.06), transparent 60%),
    linear-gradient(180deg, #f7f8fb 0%, #eef1f6 100%);
  color: var(--pf-ink);
}

.pay-fail {
  flex: 1;
  width: 100%;
  padding: 56px 20px 80px;
  display: flex;
  align-items: flex-start;
  justify-content: center;

  &__shell {
    width: 100%;
    max-width: 780px;
  }

  &__card {
    background: #fff;
    border: 1px solid rgba(15, 23, 42, 0.06);
    border-radius: 20px;
    box-shadow:
      0 1px 2px rgba(15, 23, 42, 0.03),
      0 18px 40px rgba(15, 23, 42, 0.05);
    padding: 60px;
    text-align: center;
  }

  &__icon {
    width: 72px;
    height: 72px;
    margin: 0 auto 20px;
    border-radius: 50%;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: #fff;
    background: var(--pf-danger);
    box-shadow: 0 10px 28px rgba(180, 35, 24, 0.22);
    animation: pf-pop 0.45s cubic-bezier(0.22, 1, 0.36, 1) both;
  }

  &__eyebrow {
    margin: 0 0 10px;
    font-size: 13px;
    font-weight: 600;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: #98a2b3;
  }

  h1 {
    margin: 0 0 14px;
    font-size: clamp(28px, 4vw, 34px);
    font-weight: 650;
    letter-spacing: -0.035em;
    line-height: 1.15;
    color: var(--pf-danger);
  }

  &__lead {
    margin: 0 auto;
    max-width: 32em;
    font-size: 14px;
    line-height: 1.75;
    color: var(--pf-muted);

    strong {
      color: var(--pf-ink);
      font-weight: 650;
    }
  }

  &__meta {
    margin: 28px 0 0;
    padding: 16px 18px;
    text-align: left;
    background: #f4f6f9;
    border-radius: 12px;
    border: 1px solid var(--pf-line);
  }

  &__meta-row {
    display: flex;
    justify-content: space-between;
    gap: 16px;
    font-size: 13px;
    line-height: 1.6;

    & + & {
      margin-top: 8px;
      padding-top: 8px;
      border-top: 1px solid rgba(15, 23, 42, 0.06);
    }

    dt {
      color: var(--pf-muted);
      font-weight: 500;
    }

    dd {
      margin: 0;
      color: var(--pf-ink);
      font-weight: 550;
      font-variant-numeric: tabular-nums;
      word-break: break-all;
      text-align: right;
    }
  }

  &__actions {
    margin-top: 32px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 14px;
  }

  &__cta {
    appearance: none;
    border: none;
    cursor: pointer;
    min-width: 200px;
    height: 48px;
    padding: 0 28px;
    border-radius: 999px;
    background: var(--pf-accent);
    color: #fff;
    font-size: 14px;
    font-weight: 600;
    letter-spacing: 0.01em;
    box-shadow: 0 8px 20px rgba(40, 38, 199, 0.22);
    transition:
      transform 0.15s ease,
      box-shadow 0.15s ease,
      filter 0.15s ease;

    &:hover:not(:disabled) {
      filter: brightness(1.05);
      box-shadow: 0 10px 24px rgba(40, 38, 199, 0.28);
    }

    &:active:not(:disabled) {
      transform: translateY(1px);
    }

    &:disabled {
      cursor: not-allowed;
      opacity: 0.7;
    }
  }

  &__link {
    appearance: none;
    border: none;
    background: transparent;
    cursor: pointer;
    padding: 4px 8px;
    font-size: 14px;
    font-weight: 550;
    color: var(--pf-muted);
    text-decoration: underline;
    text-underline-offset: 3px;
    transition: color 0.15s ease;

    &:hover {
      color: var(--pf-accent);
    }
  }
}

@keyframes pf-pop {
  from {
    opacity: 0;
    transform: scale(0.72);
  }
  to {
    opacity: 1;
    transform: scale(1);
  }
}

@media (max-width: 640px) {
  .pay-fail {
    padding: 32px 16px 56px;

    &__card {
      padding: 36px 22px 28px;
    }

    &__cta {
      width: 100%;
    }
  }
}
</style>
