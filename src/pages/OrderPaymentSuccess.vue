<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { CircleCheck, Loading, WarningFilled } from '@element-plus/icons-vue'
import { fetchOrderById, fetchPaySession } from '@/api/orders'
import type { Order } from '@/types/order'
import {
  ORDER_PAYMENT_SUCCESS_COUNTDOWN_SECONDS,
  PAYMENT_CONFIRM_MAX_ATTEMPTS,
  PAYMENT_CONFIRM_POLL_INTERVAL_MS,
} from '@/constants/payment'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
type ConfirmPhase = 'verifying' | 'verified' | 'pending'

const router = useRouter()
const route = useRoute()

const phase = ref<ConfirmPhase>('verifying')
const countdown = ref(ORDER_PAYMENT_SUCCESS_COUNTDOWN_SECONDS)
let timer: ReturnType<typeof setInterval> | null = null
let cancelled = false

const orderId = computed(() => {
  const q = route.query
  return q.orderId ? String(q.orderId) : q.outTradeNo ? String(q.outTradeNo) : ''
})

const tradeNo = computed(() => (route.query.tradeNo ? String(route.query.tradeNo) : ''))
const sessionId = computed(() => (route.query.session_id ? String(route.query.session_id) : ''))
const batchPaidCount = ref(0)
const batchTotalCount = ref(0)
const isBatchPay = computed(() => batchTotalCount.value > 1)

const titleText = computed(() => {
  if (phase.value === 'verified') return t('orderPayment.successTitle')
  if (phase.value === 'pending') return t('orderPayment.confirmingTitle')
  return t('orderPayment.verifyingTitle')
})


const leadText = computed(() => {
  if (phase.value === 'verified') {
    return t('orderPayment.successLead')
  }
  if (phase.value === 'pending') {
    return t('orderPayment.confirmingLead')
  }
  return t('orderPayment.verifyingLead')
})

/** 仅允许站内相对路径，避免开放重定向 */
function resolveRedirectTarget(): string {
  const raw = route.query.redirect ? String(route.query.redirect) : ''
  if (raw.startsWith('/') && !raw.startsWith('//')) {
    return raw
  }
  if (orderId.value) {
    return `/order/${encodeURIComponent(orderId.value)}`
  }
  return '/orders'
}

function isOrderPaid(current?: Order | null) {
  if (!current) return false
  return (
    current.payStatus === 'SUCCESS' ||
    current.payStatus === '1' ||
    current.status === 'UNSHIPPED' ||
    current.status === '1'
  )
}

async function sleep(ms: number) {
  await new Promise((resolve) => setTimeout(resolve, ms))
}

async function confirmSessionPaid() {
  if (!sessionId.value) return false
  const status = await fetchPaySession(sessionId.value)
  batchTotalCount.value = Number(status?.totalCount ?? 0)
  batchPaidCount.value = Number(status?.paidCount ?? 0)
  return Boolean(status?.allPaid && batchTotalCount.value > 0)
}

async function confirmPaymentStatus() {
  phase.value = 'verifying'
  try {
    if (!sessionId.value && !orderId.value) {
      phase.value = 'pending'
      return
    }
    for (let i = 0; i < PAYMENT_CONFIRM_MAX_ATTEMPTS; i++) {
      if (cancelled) return
      if (i > 0) await sleep(PAYMENT_CONFIRM_POLL_INTERVAL_MS)
      if (sessionId.value && (await confirmSessionPaid())) {
        phase.value = 'verified'
        startCountdown()
        return
      }
      if (orderId.value) {
        const order = await fetchOrderById(orderId.value)
        if (isOrderPaid(order)) {
          phase.value = 'verified'
          startCountdown()
          return
        }
      }
    }
  } catch {
    // 核对失败时进入 pending，仍可手动返回订单页
  }

  if (!cancelled) {
    phase.value = 'pending'
  }
}

function goBack() {
  stopCountdown()
  void router.replace(resolveRedirectTarget())
}

function startCountdown() {
  stopCountdown()
  countdown.value = ORDER_PAYMENT_SUCCESS_COUNTDOWN_SECONDS
  timer = setInterval(() => {
    if (countdown.value <= 1) {
      goBack()
      return
    }
    countdown.value -= 1
  }, 1000)
}

function stopCountdown() {
  if (timer) {
    clearInterval(timer)
    timer = null
  }
}

async function retryConfirm() {
  stopCountdown()
  await confirmPaymentStatus()
}

onMounted(() => {
  void confirmPaymentStatus()
})

onUnmounted(() => {
  cancelled = true
  stopCountdown()
})
</script>

<template>
  <div class="order-pay-success container">
    <section class="order-pay-success__card" aria-live="polite">
      <div v-if="phase === 'verifying'" class="order-pay-success__loading">
        <el-icon class="is-loading" :size="36"><Loading /></el-icon>
        <p>{{ leadText }}</p>
      </div>

      <template v-else>
        <div
          class="order-pay-success__icon"
          :class="{ 'is-pending': phase === 'pending' }"
          aria-hidden="true"
        >
          <el-icon v-if="phase === 'verified'" :size="40"><CircleCheck /></el-icon>
          <el-icon v-else :size="40"><WarningFilled /></el-icon>
        </div>

        <p class="order-pay-success__eyebrow">{{ t('orderPayment.eyebrow') }}</p>
        <h1 :class="{ 'is-pending': phase === 'pending' }">{{ titleText }}</h1>
        <p class="order-pay-success__lead">
          <template v-if="phase === 'verified'">
            {{ t('orderPayment.successLead') }}
            <strong class="order-pay-success__count">{{ countdown }}</strong>
            {{ t('orderPayment.successLeadSuffix') }}
          </template>
          <template v-else>{{ leadText }}</template>
        </p>

        <dl v-if="orderId || tradeNo || isBatchPay" class="order-pay-success__meta">
          <div v-if="orderId" class="order-pay-success__meta-row">
            <dt>{{ t('orderPayment.orderId') }}</dt>
            <dd>{{ orderId }}</dd>
          </div>
          <div v-if="isBatchPay" class="order-pay-success__meta-row">
            <dt>{{ t('orderPayment.batchOrders', { paid: batchPaidCount, total: batchTotalCount }) }}</dt>
            <dd></dd>
          </div>
          <div v-if="tradeNo" class="order-pay-success__meta-row">
            <dt>{{ t('orderPayment.tradeNo') }}</dt>
            <dd>{{ tradeNo }}</dd>
          </div>
        </dl>

        <div class="order-pay-success__actions">
          <button
            v-if="phase === 'verified'"
            type="button"
            class="order-pay-success__cta"
            @click="goBack"
          >
            {{ t('orderPayment.goBack') }}
          </button>
          <button
            v-else
            type="button"
            class="order-pay-success__cta"
            @click="retryConfirm"
          >
            {{ t('orderPayment.refreshStatus') }}
          </button>
          <button
            v-if="phase === 'verified'"
            type="button"
            class="order-pay-success__link"
            @click="router.replace({ name: 'Orders' })"
          >
            {{ t('orderPayment.viewOrders') }}
          </button>
          <button
            v-else
            type="button"
            class="order-pay-success__link"
            @click="goBack"
          >
            {{ t('orderPayment.backToOrderDetail') }}
          </button>
        </div>
      </template>
    </section>
  </div>
</template>

<style scoped lang="scss">
.order-pay-success {
  --ops-ink: #0b1220;
  --ops-muted: #667085;
  --ops-line: #e8ecf1;
  --ops-accent: var(--primary-blue, #2826c7);
  --ops-green: #0f766e;
  --ops-amber: #b54708;

  padding: 56px 20px 80px;
  display: flex;
  justify-content: center;

  &__card {
    width: 100%;
    max-width: 560px;
    background: #fff;
    border: 1px solid rgba(15, 23, 42, 0.06);
    border-radius: 20px;
    box-shadow:
      0 1px 2px rgba(15, 23, 42, 0.03),
      0 18px 40px rgba(15, 23, 42, 0.05);
    padding: 56px 48px;
    text-align: center;
  }

  &__loading {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 16px;
    padding: 32px 0;
    color: var(--ops-muted);

    p {
      margin: 0;
      font-size: 14px;
    }

    .el-icon {
      color: var(--ops-accent);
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
    background: var(--ops-green);
    box-shadow: 0 10px 28px rgba(15, 118, 110, 0.28);
    animation: ops-pop 0.45s cubic-bezier(0.22, 1, 0.36, 1) both;

    &.is-pending {
      background: var(--ops-amber);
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
    color: var(--ops-green);

    &.is-pending {
      color: var(--ops-amber);
    }
  }

  &__lead {
    margin: 0 auto;
    max-width: 28em;
    font-size: 14px;
    line-height: 1.75;
    color: var(--ops-muted);
  }

  &__count {
    color: var(--ops-accent);
    font-variant-numeric: tabular-nums;
    font-weight: 700;
  }

  &__meta {
    margin: 28px 0 0;
    padding: 16px 18px;
    text-align: left;
    background: #f4f6f9;
    border-radius: 12px;
    border: 1px solid var(--ops-line);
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
      color: var(--ops-muted);
      font-weight: 500;
    }

    dd {
      margin: 0;
      color: var(--ops-ink);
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
    gap: 12px;
  }

  &__cta {
    appearance: none;
    border: none;
    cursor: pointer;
    min-width: 200px;
    height: 48px;
    padding: 0 28px;
    border-radius: 999px;
    background: var(--ops-accent);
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

  &__link {
    appearance: none;
    border: none;
    background: transparent;
    cursor: pointer;
    padding: 6px 12px;
    font-size: 14px;
    color: var(--ops-muted);
    text-decoration: underline;
    text-underline-offset: 3px;

    &:hover {
      color: var(--ops-accent);
    }
  }
}

@keyframes ops-pop {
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
  .order-pay-success {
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
