<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ElMessage } from 'element-plus'
import { payOrder, payMallOrders } from '@/api/orders'
import { hasCardCheckout, startCardCheckout } from '@/utils/cardCheckout'
import { payByBalance, quoteBalancePay, type PayQuote } from '@/api/wallet'
import { formatOrderPrice } from '@/utils/orderPrice'
import { notifyPayFinished, payDialogState } from '@/composables/payDialog'

const { t } = useI18n()
const channel = ref<'BALANCE' | 'STRIPE'>('BALANCE')
const couponId = ref<number | undefined>()
const quote = ref<PayQuote | null>(null)
const loading = ref(false)
const submitting = ref(false)

const ids = computed(() => payDialogState.orders.map((order) => order.id))
const currency = computed(() => quote.value?.currency || payDialogState.orders[0]?.currency || 'AUD')
const shortBalance = computed(() => channel.value === 'BALANCE' && quote.value != null && !quote.value.balanceEnough)

function money(amount?: number) {
  return formatOrderPrice(amount ?? 0, currency.value)
}

function couponLabel(coupon: { faceValue: number; useThreshold?: number; grantSource?: string }) {
  const spend = !coupon.useThreshold || coupon.useThreshold <= 0
    ? t('wallet.noThreshold')
    : t('wallet.minSpend', { amount: money(coupon.useThreshold) })
  const name = coupon.grantSource === 'JOIN' ? t('wallet.couponJoin') : t('wallet.couponGift')
  return `${name} · ${money(coupon.faceValue)} · ${spend}`
}

async function loadQuote() {
  if (!payDialogState.visible || !ids.value.length) return
  loading.value = true
  try {
    quote.value = await quoteBalancePay(ids.value, channel.value === 'BALANCE' ? couponId.value : undefined)
  } finally {
    loading.value = false
  }
}

watch(() => payDialogState.visible, (visible) => {
  if (!visible) return
  channel.value = 'BALANCE'
  couponId.value = undefined
  quote.value = null
  void loadQuote()
})

watch(couponId, () => {
  if (payDialogState.visible && channel.value === 'BALANCE') void loadQuote()
})

watch(channel, () => {
  if (channel.value === 'STRIPE') couponId.value = undefined
  if (payDialogState.visible) void loadQuote()
})

async function confirm() {
  if (!ids.value.length || submitting.value) return
  submitting.value = true
  try {
    if (channel.value === 'STRIPE') {
      const res = ids.value.length === 1
        ? await payOrder(payDialogState.orders[0].orderId)
        : await payMallOrders(ids.value)
      if (hasCardCheckout(res)) {
        await startCardCheckout(res)
        return
      }
      ElMessage.success(t('wallet.alreadyPaid'))
      notifyPayFinished()
      return
    }
    if (quote.value && !quote.value.balanceEnough) {
      ElMessage.warning(t('wallet.balanceNotEnough'))
      return
    }
    await payByBalance(ids.value, couponId.value)
    ElMessage.success(t('wallet.paySuccess'))
    notifyPayFinished()
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : ''
    if (message === 'airwallex sdk' || message === 'airwallex checkout missing') {
      ElMessage.error(t('wallet.cardPayFailed'))
    }
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <el-dialog
    :model-value="payDialogState.visible"
    width="480px"
    align-center
    :append-to-body="true"
    :close-on-click-modal="false"
    class="balance-pay-dialog"
    @close="payDialogState.visible = false"
  >
    <template #header>
      <div class="pay-head">
        <strong>{{ t('wallet.payTitle') }}</strong>
        <p>{{ t('wallet.payHint') }}</p>
      </div>
    </template>

    <div v-loading="loading" class="pay-body">
      <div class="pay-due">
        <div>
          <span>{{ t('wallet.payable') }}</span>
          <strong>{{ money(quote?.payable) }}</strong>
        </div>
        <em>{{ t('wallet.payOrderCount', { count: payDialogState.orders.length }) }}</em>
      </div>

      <div class="channels">
        <button
          type="button"
          class="channel"
          :class="{ 'is-on': channel === 'BALANCE', 'is-short': shortBalance }"
          @click="channel = 'BALANCE'"
        >
          <span>{{ t('wallet.balanceChannel') }}</span>
          <small>{{ t('wallet.availableBalance') }}</small>
          <strong>{{ money(quote?.available) }}</strong>
        </button>
        <button
          type="button"
          class="channel"
          :class="{ 'is-on': channel === 'STRIPE' }"
          @click="channel = 'STRIPE'"
        >
          <span>{{ t('wallet.stripeChannel') }}</span>
          <small>{{ t('wallet.stripeHint') }}</small>
        </button>
      </div>

      <template v-if="channel === 'BALANCE'">
        <label class="coupon-field">
          <span>{{ t('wallet.payCoupon') }}</span>
          <el-select v-model="couponId" clearable :placeholder="t('wallet.chooseCoupon')">
            <el-option
              v-for="coupon in quote?.coupons || []"
              :key="coupon.id"
              :disabled="coupon.usable === false"
              :value="coupon.id"
              :label="couponLabel(coupon)"
            />
          </el-select>
        </label>

        <div class="pay-bill">
          <div class="pay-bill__row">
            <span>{{ t('wallet.couponDeduct') }}</span>
            <strong>{{ money(quote?.couponDeduct) }}</strong>
          </div>
          <div class="pay-bill__row">
            <span>{{ t('wallet.balancePay') }}</span>
            <strong>{{ money(quote?.balancePay) }}</strong>
          </div>
          <div class="pay-bill__row is-after">
            <span>{{ t('wallet.balanceAfter') }}</span>
            <strong>{{ money(quote?.balanceAfter) }}</strong>
          </div>
        </div>

        <p v-if="shortBalance" class="pay-warn">{{ t('wallet.balanceNotEnough') }}</p>
      </template>
    </div>

    <template #footer>
      <el-button @click="payDialogState.visible = false">{{ t('common.cancel') }}</el-button>
      <el-button type="primary" :loading="submitting" :disabled="shortBalance" @click="confirm">
        {{ t('wallet.confirmPay') }}
      </el-button>
    </template>
  </el-dialog>
</template>

<style lang="scss">
.balance-pay-dialog.el-dialog {
  border-radius: 16px;
  padding: 0;
}

.balance-pay-dialog .el-dialog__header {
  padding: 20px 24px 0;
  margin: 0;
}

.balance-pay-dialog .el-dialog__body {
  padding: 16px 24px 8px;
}

.balance-pay-dialog .el-dialog__footer {
  padding: 8px 24px 20px;
}

.balance-pay-dialog .pay-head {
  padding-right: 28px;
}

.balance-pay-dialog .pay-head strong {
  display: block;
  font-size: 16px;
  font-weight: 600;
  color: #1a1a1a;
}

.balance-pay-dialog .pay-head p {
  margin: 6px 0 0;
  font-size: 13px;
  line-height: 1.6;
  color: #64748b;
}

.balance-pay-dialog .pay-body {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.balance-pay-dialog .pay-due {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 16px;
  border-radius: 12px;
  background: #f8fafc;
}

.balance-pay-dialog .pay-due span,
.balance-pay-dialog .pay-due em {
  font-size: 13px;
  font-style: normal;
  color: #64748b;
}

.balance-pay-dialog .pay-due strong {
  display: block;
  margin-top: 4px;
  font-size: 24px;
  line-height: 1.2;
  color: #1a1a1a;
}

.balance-pay-dialog .channels {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.balance-pay-dialog .channel {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  min-height: 92px;
  padding: 12px 14px;
  border: 1px solid #e5e7eb;
  border-radius: 12px;
  background: #fff;
  text-align: left;
  cursor: pointer;
}

.balance-pay-dialog .channel span {
  font-size: 14px;
  font-weight: 600;
  color: #1a1a1a;
}

.balance-pay-dialog .channel small {
  font-size: 13px;
  line-height: 1.5;
  color: #64748b;
}

.balance-pay-dialog .channel strong {
  font-size: 16px;
  line-height: 1.3;
  color: #15803d;
}

.balance-pay-dialog .channel.is-on {
  border-color: #2826c7;
  background: #f5f5ff;
  box-shadow: inset 0 0 0 1px #2826c7;
}

.balance-pay-dialog .channel.is-short strong {
  color: #be123c;
}

.balance-pay-dialog .coupon-field {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.balance-pay-dialog .coupon-field > span {
  font-size: 13px;
  color: #475569;
}

.balance-pay-dialog .coupon-field .el-select {
  width: 100%;
}

.balance-pay-dialog .pay-bill {
  padding: 4px 14px;
  border: 1px solid #e5e7eb;
  border-radius: 12px;
  background: #fff;
}

.balance-pay-dialog .pay-bill__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 0;
  border-bottom: 1px solid #e5e7eb;
}

.balance-pay-dialog .pay-bill__row:last-child {
  border-bottom: 0;
}

.balance-pay-dialog .pay-bill__row span {
  font-size: 13px;
  color: #64748b;
}

.balance-pay-dialog .pay-bill__row strong {
  font-size: 14px;
  font-weight: 600;
  color: #1a1a1a;
}

.balance-pay-dialog .pay-bill__row.is-after strong {
  font-size: 16px;
  color: #15803d;
}

.balance-pay-dialog .pay-warn {
  margin: 0;
  padding: 10px 12px;
  border-radius: 12px;
  background: #fff7ed;
  font-size: 13px;
  line-height: 1.5;
  color: #9a3412;
}
</style>
