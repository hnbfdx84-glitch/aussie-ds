<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { CircleCheck, Loading, WarningFilled } from '@element-plus/icons-vue'
import AppHeader from '@/components/Header/index.vue'
import { fetchOnboardingStatus } from '@/api/auth'
import {
  MERCHANT_AUDIT_STATUS,
  ONBOARDING_STATUS_KEY,
  persistOnboardingUser,
  readStoredRegisterUser,
} from '@/constants/onboarding'
import {
  PAYMENT_CONFIRM_MAX_ATTEMPTS,
  PAYMENT_CONFIRM_POLL_INTERVAL_MS,
} from '@/constants/payment'
import { useUserStore } from '@/stores/user'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
type ConfirmPhase = 'verifying' | 'verified' | 'pending' | 'unavailable'

const router = useRouter()
const route = useRoute()
const userStore = useUserStore()

const phase = ref<ConfirmPhase>('verifying')
let cancelled = false

/** 支付网关回跳时可能携带的可选参数（仅展示，不作为已付依据） */
const paymentRef = computed(() => {
  const q = route.query
  return {
    orderId: q.orderId ? String(q.orderId) : q.outTradeNo ? String(q.outTradeNo) : '',
    tradeNo: q.tradeNo ? String(q.tradeNo) : '',
  }
})

const titleText = computed(() => {
  if (phase.value === 'verified') return t('registerPayment.successTitle')
  if (phase.value === 'pending') return t('registerPayment.confirmingTitle')
  if (phase.value === 'unavailable') return t('registerPayment.unavailableTitle')
  return t('registerPayment.verifyingTitle')
})

const leadText = computed(() => {
  if (phase.value === 'verified') {
    return t('registerPayment.successLead')
  }
  if (phase.value === 'pending') {
    return t('registerPayment.confirmingLead')
  }
  if (phase.value === 'unavailable') {
    return t('registerPayment.unavailableLead')
  }
  return t('registerPayment.verifyingLead')
})

function persistApprovedFromApi(email: string, auditStatus: number) {
  persistOnboardingUser({
    email,
    infoAuditStatus: auditStatus,
    auditStatus,
  })
  localStorage.setItem(ONBOARDING_STATUS_KEY, 'approved')
}

function persistLatestStatus(email: string, auditStatus: number) {
  persistOnboardingUser({
    email,
    infoAuditStatus: auditStatus,
    auditStatus,
  })
  if (auditStatus === MERCHANT_AUDIT_STATUS.APPROVED) {
    localStorage.setItem(ONBOARDING_STATUS_KEY, 'approved')
  } else if (auditStatus === MERCHANT_AUDIT_STATUS.APPROVED_UNPAID) {
    localStorage.setItem(ONBOARDING_STATUS_KEY, 'unpaid')
  } else if (auditStatus === MERCHANT_AUDIT_STATUS.REJECTED) {
    localStorage.setItem(ONBOARDING_STATUS_KEY, 'rejected')
  }
}

async function sleep(ms: number) {
  await new Promise((resolve) => setTimeout(resolve, ms))
}

/** 仅当接口返回已开通时视为支付成功；回跳 URL 本身不算已付 */
async function confirmPaymentStatus() {
  phase.value = 'verifying'
  const token = readStoredRegisterUser().onboardingToken

  if (!token) {
    phase.value = 'unavailable'
    return
  }

  for (let attempt = 0; attempt < PAYMENT_CONFIRM_MAX_ATTEMPTS; attempt++) {
    if (cancelled) return
    try {
      const res = await fetchOnboardingStatus(token)
      if ((res.code === 0 || res.code === 200) && res.data) {
        persistLatestStatus(res.data.email, res.data.auditStatus)
        if (res.data.auditStatus === MERCHANT_AUDIT_STATUS.APPROVED) {
          persistApprovedFromApi(res.data.email, res.data.auditStatus)
          if (userStore.isDistributorAuthenticated) {
            void userStore.fetchMe()
          }
          phase.value = 'verified'
          return
        }
      }
    } catch {
      // 单次失败继续轮询，最终仍以接口结果为准
    }
    if (attempt < PAYMENT_CONFIRM_MAX_ATTEMPTS - 1) {
      await sleep(PAYMENT_CONFIRM_POLL_INTERVAL_MS)
    }
  }

  if (!cancelled) {
    phase.value = 'pending'
  }
}

async function retryConfirm() {
  await confirmPaymentStatus()
}

async function goNext() {
  if (userStore.isDistributorAuthenticated) {
    await userStore.fetchMe()
    if (userStore.isDistributorActive) {
      await router.push({ name: 'Home' })
      return
    }
    await router.push({ name: 'RegisterStatus' })
    return
  }
  await router.push({
    name: 'Login',
    query: { redirect: '/' },
  })
}

function goRegisterStatus() {
  void router.push({ name: 'RegisterStatus' })
}

onMounted(() => {
  void confirmPaymentStatus()
})

onUnmounted(() => {
  cancelled = true
})
</script>

<template>
  <div class="auth-layout">
    <AppHeader />
    <main class="pay-success">
      <div class="pay-success__shell">
        <section class="pay-success__card" aria-live="polite">
          <div v-if="phase === 'verifying'" class="pay-success__loading">
            <el-icon class="is-loading" :size="36"><Loading /></el-icon>
            <p>{{ leadText }}</p>
          </div>

          <template v-else>
            <div
              class="pay-success__icon"
              :class="{
                'is-pending': phase === 'pending',
                'is-unavailable': phase === 'unavailable',
              }"
              aria-hidden="true"
            >
              <el-icon v-if="phase === 'verified'" :size="40"><CircleCheck /></el-icon>
              <el-icon v-else :size="40"><WarningFilled /></el-icon>
            </div>

            <p class="pay-success__eyebrow">{{ t('registerPayment.eyebrow') }}</p>
            <h1
              :class="{
                'is-pending': phase === 'pending' || phase === 'unavailable',
              }"
            >
              {{ titleText }}
            </h1>
            <p class="pay-success__lead">{{ leadText }}</p>

            <dl v-if="paymentRef.orderId || paymentRef.tradeNo" class="pay-success__meta">
              <div v-if="paymentRef.orderId" class="pay-success__meta-row">
                <dt>{{ t('registerPayment.merchantOrderId') }}</dt>
                <dd>{{ paymentRef.orderId }}</dd>
              </div>
              <div v-if="paymentRef.tradeNo" class="pay-success__meta-row">
                <dt>{{ t('registerPayment.tradeNo') }}</dt>
                <dd>{{ paymentRef.tradeNo }}</dd>
              </div>
            </dl>

            <div class="pay-success__actions">
              <button
                v-if="phase === 'verified'"
                type="button"
                class="pay-success__cta"
                @click="goNext"
              >
                {{ userStore.isDistributorAuthenticated ? t('registerPayment.enterDashboard') : t('registerPayment.goToLogin') }}
              </button>
              <button
                v-else-if="phase === 'pending'"
                type="button"
                class="pay-success__cta"
                @click="retryConfirm"
              >
                {{ t('registerPayment.refreshStatus') }}
              </button>
              <button
                v-else
                type="button"
                class="pay-success__cta"
                @click="goRegisterStatus"
              >
                {{ t('registerPayment.backToRegisterStatus') }}
              </button>
            </div>
          </template>
        </section>
      </div>
    </main>
  </div>
</template>

<style scoped lang="scss">
.auth-layout {
  --ps-ink: #0b1220;
  --ps-muted: #667085;
  --ps-line: #e8ecf1;
  --ps-accent: var(--primary-blue, #2826c7);
  --ps-green: #0f766e;
  --ps-amber: #b54708;

  min-height: 100vh;
  display: flex;
  flex-direction: column;
  background:
    radial-gradient(ellipse 70% 40% at 50% -8%, rgba(15, 118, 110, 0.08), transparent 60%),
    linear-gradient(180deg, #f7f8fb 0%, #eef1f6 100%);
  color: var(--ps-ink);
}

.pay-success {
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

  &__loading {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 16px;
    padding: 32px 0;
    color: var(--ps-muted);

    p {
      margin: 0;
      font-size: 14px;
    }

    .el-icon {
      color: var(--ps-accent);
    }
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
    background: var(--ps-green);
    box-shadow: 0 10px 28px rgba(15, 118, 110, 0.28);
    animation: ps-pop 0.45s cubic-bezier(0.22, 1, 0.36, 1) both;

    &.is-pending,
    &.is-unavailable {
      background: var(--ps-amber);
      box-shadow: 0 10px 28px rgba(181, 71, 8, 0.22);
    }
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
    color: var(--ps-green);

    &.is-pending {
      color: var(--ps-amber);
    }
  }

  &__lead {
    margin: 0 auto;
    max-width: 32em;
    font-size: 14px;
    line-height: 1.75;
    color: var(--ps-muted);
  }

  &__meta {
    margin: 28px 0 0;
    padding: 16px 18px;
    text-align: left;
    background: #f4f6f9;
    border-radius: 12px;
    border: 1px solid var(--ps-line);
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
      color: var(--ps-muted);
      font-weight: 500;
    }

    dd {
      margin: 0;
      color: var(--ps-ink);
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
    background: var(--ps-accent);
    color: #fff;
    font-size: 14px;
    font-weight: 600;
    letter-spacing: 0.01em;
    box-shadow: 0 8px 20px rgba(40, 38, 199, 0.22);
    transition:
      transform 0.15s ease,
      box-shadow 0.15s ease,
      filter 0.15s ease;

    &:hover {
      filter: brightness(1.05);
      box-shadow: 0 10px 24px rgba(40, 38, 199, 0.28);
    }

    &:active {
      transform: translateY(1px);
    }
  }
}

@keyframes ps-pop {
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
  .pay-success {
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
