<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { CreditCard, InfoFilled } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import { DISTRIBUTOR_ENTRY_FEE_AUD } from '@/constants/onboarding'
import {
  DEMO_PAYMENT_PASSWORD,
  type PaymentConfirmPayload,
  type PaymentMethodType,
  type SavedPaymentMethod,
} from '@/constants/payment'
import { useSavedPaymentMethods } from '@/composables/useSavedPaymentMethods'
import { useI18n } from 'vue-i18n'
const visible = defineModel<boolean>('visible', { default: false })
const { t } = useI18n()
const props = defineProps<{
  amount?: number
  loading?: boolean
}>()

const emit = defineEmits<{
  confirm: [payload: PaymentConfirmPayload]
}>()

export type PaymentMethod = PaymentMethodType

const PAYMENT_OPTIONS = computed(() => [
  { value: 'stripe' as const, label: 'Stripe', desc: t('joinFee.stripeDesc') },
  { value: 'paypal' as const, label: 'PayPal', desc: t('joinFee.paypalDesc') },
  { value: 'card' as const, label: t('joinFee.creditCardDesc'), desc: t('joinFee.creditCardDesc') },
])



const STEPS = computed(() => [
  { key: 'method' as const, label: t('joinFee.stepMethod') },
  { key: 'details' as const, label: t('joinFee.stepDetails') },
  { key: 'password' as const, label: t('joinFee.stepPassword') },
])

type PaymentStep = (typeof STEPS.value)[number]['key']


const step = ref<PaymentStep>('method')
const selected = ref<PaymentMethodType | null>(null)
const selectedSavedId = ref<string | null>(null)
const paymentPassword = ref('')
const paypalFunding = ref<'balance' | 'card'>('balance')
const acceptTerms = ref(0)
const acceptMarketing = ref(0)

const cardForm = reactive({
  cardholderName: '',
  cardNumber: '',
  expiryMonth: '',
  expiryYear: '',
  cvv: '',
})

const paypalEmail = ref('')

const {
  methods: savedMethods,
  validateCardForm,
  validatePaypalForm,
  validatePaymentPassword,
  addMethod,
  getPaymentPassword,
  setPaymentPassword,
} = useSavedPaymentMethods()

const usingSavedMethod = computed(() => Boolean(selectedSavedId.value))

const activeSavedMethod = computed(() =>
  savedMethods.value.find((item) => item.id === selectedSavedId.value) ?? null,
)

const isCardMethod = computed(
  () => !usingSavedMethod.value && (selected.value === 'stripe' || selected.value === 'card'),
)

const showPaypalCardFields = computed(
  () => !usingSavedMethod.value && selected.value === 'paypal' && paypalFunding.value === 'card',
)

const currentStepIndex = computed(() => STEPS.value.findIndex((item) => item.key === step.value))

const stepTitle = computed(() => {
  if (step.value === 'method') return t('joinFee.selectPaymentMethod')
  if (step.value === 'details') return t('joinFee.fillPaymentInfo')
  return t('joinFee.enterPassword')
})


const primaryLabel = computed(() =>
    step.value === 'password' ? t('joinFee.confirmPay') : t('joinFee.nextStep'),
)


const canProceedFromMethod = computed(
  () => Boolean(selectedSavedId.value || selected.value),
)

function selectMethod(method: PaymentMethodType) {
  selectedSavedId.value = null
  selected.value = method
}

function selectSavedMethod(item: SavedPaymentMethod) {
  selected.value = null
  selectedSavedId.value = item.id
}

function resetForm() {
  step.value = 'method'
  selected.value = null
  selectedSavedId.value = null
  paymentPassword.value = ''
  paypalFunding.value = 'balance'
  acceptTerms.value = 0
  acceptMarketing.value = 0
  cardForm.cardholderName = ''
  cardForm.cardNumber = ''
  cardForm.expiryMonth = ''
  cardForm.expiryYear = ''
  cardForm.cvv = ''
  paypalEmail.value = ''
}

function handleClosed() {
  resetForm()
}

function goBack() {
  if (step.value === 'password') {
    step.value = usingSavedMethod.value ? 'method' : 'details'
    return
  }
  if (step.value === 'details') {
    step.value = 'method'
  }
}

function validateDetails(): boolean {
  if (usingSavedMethod.value) return true
  if (!selected.value) return false

  if (isCardMethod.value) {
    const error = validateCardForm({
      cardNumber: cardForm.cardNumber,
      expiryMonth: cardForm.expiryMonth,
      expiryYear: cardForm.expiryYear,
      cvv: cardForm.cvv,
      cardholderName: cardForm.cardholderName,
    })
    if (error) {
      ElMessage.warning(error)
      return false
    }
    return true
  }

  if (selected.value === 'paypal') {
    const linkedCard =
      paypalFunding.value === 'card'
        ? {
            cardNumber: cardForm.cardNumber,
            expiryMonth: cardForm.expiryMonth,
            expiryYear: cardForm.expiryYear,
            cvv: cardForm.cvv,
          }
        : null
    const error = validatePaypalForm(paypalEmail.value, linkedCard)
    if (error) {
      ElMessage.warning(error)
      return false
    }
    return true
  }

  return false
}

function goNext() {
  if (step.value === 'method') {
    if (!acceptTerms.value) {
      ElMessage.warning(t('joinFee.agreeTermsFirst'))
      return
    }
    if (!canProceedFromMethod.value) return
    step.value = usingSavedMethod.value ? 'password' : 'details'
    return
  }

  if (step.value === 'details') {
    if (!validateDetails()) return
    step.value = 'password'
  }
}
function handlePrimary() {
  if (step.value !== 'password') {
    goNext()
    return
  }
  handleConfirm()
}

function saveNewPaymentMethod(method: PaymentMethodType) {
  if (method === 'paypal') {
    return addMethod({
      type: 'paypal',
      paypalEmail: paypalEmail.value,
      cardNumber: paypalFunding.value === 'card' ? cardForm.cardNumber : undefined,
      expiryMonth: paypalFunding.value === 'card' ? cardForm.expiryMonth : undefined,
      expiryYear: paypalFunding.value === 'card' ? cardForm.expiryYear : undefined,
      setAsDefault: true,
    })
  }

  return addMethod({
    type: method,
    cardNumber: cardForm.cardNumber,
    expiryMonth: cardForm.expiryMonth,
    expiryYear: cardForm.expiryYear,
    cardholderName: cardForm.cardholderName,
    setAsDefault: true,
  })
}

function handleConfirm() {
  const method = usingSavedMethod.value
      ? activeSavedMethod.value?.type
      : selected.value

  if (!method) return

  if (!acceptTerms.value) {
    ElMessage.warning(t('joinFee.agreeTermsFirst'))
    return
  }

  if (!paymentPassword.value.trim()) {
    ElMessage.warning(t('joinFee.enterPasswordWarning'))
    return
  }

  if (!validatePaymentPassword(paymentPassword.value)) {
    ElMessage.warning(t('joinFee.wrongPassword'))
    return
  }

  if (!getPaymentPassword()) {
    setPaymentPassword(paymentPassword.value)
  }

  let savedMethodId: string | undefined
  let savedNewMethod = false

  if (usingSavedMethod.value) {
    savedMethodId = selectedSavedId.value ?? undefined
  } else {
    const saved = saveNewPaymentMethod(method)
    savedMethodId = saved.id
    savedNewMethod = true
  }

  emit('confirm', {
    method,
    savedMethodId,
    savedNewMethod,
    acceptTerms: acceptTerms.value,
    acceptMarketing: acceptMarketing.value,
  })
}

function formatCardNumber(value: string) {
  return value.replace(/\D/g, '').slice(0, 19)
}

watch(paypalFunding, (value) => {
  if (value === 'balance') {
    cardForm.cardNumber = ''
    cardForm.expiryMonth = ''
    cardForm.expiryYear = ''
    cardForm.cvv = ''
  }
})
</script>

<template>
  <el-dialog
    v-model="visible"
    :title="t('joinFee.title')"
    width="560px"
    class="entry-fee-payment-dialog"
    destroy-on-close
    align-center
    :close-on-click-modal="false"
    @closed="handleClosed"
  >
    <div class="entry-fee-payment__summary">
      <span class="entry-fee-payment__label">{{ t('joinFee.oneTimeFee') }}</span>
      <strong class="entry-fee-payment__amount">
        {{ (props.amount ?? DISTRIBUTOR_ENTRY_FEE_AUD).toFixed(2) }} AUD
      </strong>
    </div>
    <div class="entry-fee-payment__agreement">
      <el-checkbox v-model="acceptTerms" :true-value="1" :false-value="0">
        {{ t('joinFee.agreeTerms') }} <span class="required-star">*</span>
      </el-checkbox>
      <el-checkbox v-model="acceptMarketing" :true-value="1" :false-value="0">
        {{ t('joinFee.receiveMarketing') }}
      </el-checkbox>
    </div>


    <div class="entry-fee-payment__steps" :aria-label="t('joinFee.stepsAriaLabel')">
      <div
        v-for="(item, index) in STEPS"
        :key="item.key"
        class="entry-fee-payment__step"
        :class="{
          'is-active': step === item.key,
          'is-done': currentStepIndex > index,
        }"
      >
        <span class="entry-fee-payment__step-num">{{ index + 1 }}</span>
        <span class="entry-fee-payment__step-label">{{ item.label }}</span>
      </div>
    </div>

    <p class="entry-fee-payment__hint">{{ stepTitle }}</p>

    <!-- Step 1: 选择支付方式 -->
    <div v-if="step === 'method'" class="entry-fee-payment__method-step">
      <div v-if="savedMethods.length" class="entry-fee-payment__saved">
        <p class="entry-fee-payment__saved-title">{{ t('joinFee.savedMethods') }}</p>
        <button
            v-for="item in savedMethods"
            :key="item.id"
            type="button"
            class="entry-fee-payment__card entry-fee-payment__card--saved"
            :class="{ 'is-selected': selectedSavedId === item.id }"
            @click="selectSavedMethod(item)"
        >
          <span class="entry-fee-payment__card-text">
            <strong>{{ item.label }}</strong>
            <small v-if="item.expiryMonth && item.expiryYear">
              {{ t('joinFee.expiry', { month: item.expiryMonth, year: item.expiryYear }) }}
            </small>
          </span>
        </button>
      </div>

      <p v-if="savedMethods.length" class="entry-fee-payment__saved-title">
        {{ t('joinFee.orNewMethod') }}
      </p>

      <div class="entry-fee-payment__cards">
        <button
          v-for="option in PAYMENT_OPTIONS"
          :key="option.value"
          type="button"
          class="entry-fee-payment__card"
          :class="{ 'is-selected': selected === option.value }"
          @click="selectMethod(option.value)"
        >
          <span class="entry-fee-payment__card-icon" aria-hidden="true">
            <el-icon v-if="option.value === 'card'"><CreditCard /></el-icon>
            <span v-else class="entry-fee-payment__brand">{{ option.label }}</span>
          </span>
          <span class="entry-fee-payment__card-text">
            <strong>{{ option.label }}</strong>
            <small>{{ option.desc }}</small>
          </span>
        </button>
      </div>
    </div>

    <!-- Step 2: 填报卡号 / PayPal -->
    <div v-else-if="step === 'details'" class="entry-fee-payment__form">
      <template v-if="isCardMethod">
        <el-form label-position="top" @submit.prevent>
          <el-form-item :label="t('joinFee.cardholderName')" required>
            <el-input
                v-model="cardForm.cardholderName"
                :placeholder="t('joinFee.cardholderNamePlaceholder')"
                maxlength="64"
            />
          </el-form-item>
          <el-form-item :label="t('joinFee.cardNumber')" required>
            <el-input
                :model-value="cardForm.cardNumber"
                :placeholder="t('joinFee.cardNumberPlaceholder')"
                maxlength="23"
                @update:model-value="cardForm.cardNumber = formatCardNumber($event)"
            />
          </el-form-item>
          <div class="entry-fee-payment__form-row">
            <el-form-item :label="t('joinFee.expiryMonth')" required>
              <el-input
                  v-model="cardForm.expiryMonth"
                  placeholder="MM"
                  maxlength="2"
              />
            </el-form-item>
            <el-form-item :label="t('joinFee.expiryYear')" required>
              <el-input
                  v-model="cardForm.expiryYear"
                  :placeholder="t('joinFee.expiryYearPlaceholder')"
                  maxlength="4"
              />
            </el-form-item>
            <el-form-item label="CVV2" required>
              <el-input
                  v-model="cardForm.cvv"
                  placeholder="CVV"
                  maxlength="4"
                  show-password
              />
            </el-form-item>
          </div>
        </el-form>
      </template>


      <template v-else-if="selected === 'paypal'">
        <el-form label-position="top" @submit.prevent>
          <el-form-item :label="t('joinFee.paypalEmail')" required>
            <el-input
                v-model="paypalEmail"
                type="email"
                placeholder="name@example.com"
            />
          </el-form-item>
          <el-form-item :label="t('joinFee.fundingMethod')" required>
            <el-radio-group v-model="paypalFunding">
              <el-radio value="balance">{{ t('joinFee.paypalBalance') }}</el-radio>
              <el-radio value="card">{{ t('joinFee.linkedCard') }}</el-radio>
            </el-radio-group>
          </el-form-item>
          <template v-if="showPaypalCardFields">
            <el-form-item :label="t('joinFee.cardNumber')" required>
              <el-input
                  :model-value="cardForm.cardNumber"
                  :placeholder="t('joinFee.linkedCardNumber')"
                  maxlength="23"
                  @update:model-value="cardForm.cardNumber = formatCardNumber($event)"
              />
            </el-form-item>
            <div class="entry-fee-payment__form-row">
              <el-form-item :label="t('joinFee.expiryMonth')" required>
                <el-input
                    v-model="cardForm.expiryMonth"
                    placeholder="MM"
                    maxlength="2"
                />
              </el-form-item>
              <el-form-item :label="t('joinFee.expiryYear')" required>
                <el-input
                    v-model="cardForm.expiryYear"
                    :placeholder="t('joinFee.expiryYearPlaceholder')"
                    maxlength="4"
                />
              </el-form-item>
              <el-form-item label="CVV2" required>
                <el-input
                    v-model="cardForm.cvv"
                    placeholder="CVV"
                    maxlength="4"
                    show-password
                />
              </el-form-item>
            </div>
          </template>
        </el-form>
      </template>
    </div>

    <!-- Step 3: 支付密码 -->
    <div v-else class="entry-fee-payment__form">
      <p v-if="usingSavedMethod && activeSavedMethod" class="entry-fee-payment__pay-with">
        {{ t('joinFee.useSavedMethod') }}<strong>{{ activeSavedMethod.label }}</strong>
      </p>
      <el-form label-position="top" @submit.prevent="handleConfirm">
        <el-form-item :label="t('joinFee.paymentPassword')" required>
          <el-input
              v-model="paymentPassword"
              type="password"
              :placeholder="t('joinFee.paymentPasswordPlaceholder')"
              show-password
              maxlength="32"
              @keyup.enter="handleConfirm"
          />
        </el-form-item>
      </el-form>
      <p class="entry-fee-payment__password-tip" v-html="t('joinFee.demoPasswordTip', { password: DEMO_PAYMENT_PASSWORD })"></p>
      <p v-if="!usingSavedMethod" class="entry-fee-payment__save-tip">
        {{ t('joinFee.autoSaveTip') }}
      </p>
    </div>

    <p class="entry-fee-payment__footer">
      <el-icon class="entry-fee-payment__info-icon"><InfoFilled /></el-icon>
      {{ t('joinFee.demoTip') }}
    </p>

    <template #footer>
      <el-button @click="visible = false">{{ t('joinFee.cancel') }}</el-button>
      <el-button v-if="step !== 'method'" @click="goBack">{{ t('joinFee.prevStep') }}</el-button>
      <el-button
          type="primary"
          :disabled="(step === 'method' && (!canProceedFromMethod || !acceptTerms)) || (step === 'password' && !acceptTerms)"
          :loading="props.loading"
          @click="handlePrimary"
      >
        {{ primaryLabel }}
      </el-button>
    </template>
  </el-dialog>
</template>

<style scoped lang="scss">
.entry-fee-payment {
  &__summary {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    margin-bottom: 16px;
    padding: 14px 16px;
    border-radius: 10px;
    background: #f8fafc;
    border: 1px solid #e5e7eb;
  }

  &__label {
    font-size: 14px;
    color: #6b7280;
  }

  &__amount {
    font-size: 24px;
    color: var(--primary-blue, #2826c7);
  }

  &__agreement {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-bottom: 16px;
    padding: 12px 14px;
    border-radius: 10px;
    background: #fff;
    border: 1px solid #e5e7eb;

    :deep(.el-checkbox) {
      height: auto;
      white-space: normal;
      align-items: flex-start;

      .el-checkbox__label {
        line-height: 1.5;
        color: #374151;
      }
    }
  }

  &__steps {
    display: flex;
    gap: 8px;
    margin-bottom: 16px;
  }

  &__step {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    padding: 8px 4px;
    border-radius: 8px;
    background: #f9fafb;
    color: #9ca3af;
    font-size: 13px;

    &.is-active {
      background: rgba(40, 38, 199, 0.08);
      color: var(--primary-blue, #2826c7);

      .entry-fee-payment__step-num {
        background: var(--primary-blue, #2826c7);
        color: #fff;
      }
    }

    &.is-done {
      color: #374151;

      .entry-fee-payment__step-num {
        background: #22c55e;
        color: #fff;
      }
    }
  }

  &__step-num {
    width: 22px;
    height: 22px;
    border-radius: 50%;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 13px;
    font-weight: 600;
    background: #e5e7eb;
    color: #6b7280;
  }

  &__hint {
    margin: 0 0 14px;
    font-size: 14px;
    font-weight: 600;
    color: #374151;
  }

  &__method-step {
    margin-bottom: 16px;
  }

  &__saved {
    margin-bottom: 12px;
  }

  &__saved-title {
    margin: 0 0 8px;
    font-size: 13px;
    font-weight: 600;
    color: #6b7280;
  }

  &__cards {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  &__card {
    display: flex;
    align-items: center;
    gap: 14px;
    width: 100%;
    padding: 14px 16px;
    text-align: left;
    background: #fff;
    border: 1px solid #e5e7eb;
    border-radius: 10px;
    cursor: pointer;
    transition: border-color 0.2s, box-shadow 0.2s;

    &:hover,
    &.is-selected {
      border-color: var(--primary-blue, #2826c7);
      box-shadow: 0 0 0 1px rgba(40, 38, 199, 0.12);
    }

    &--saved {
      padding: 12px 14px;
    }
  }

  &__card-icon {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 48px;
    height: 48px;
    border-radius: 10px;
    background: #f3f4f6;
    font-size: 24px;
    color: #374151;
  }

  &__brand {
    font-size: 14px;
    font-weight: 700;
    letter-spacing: -0.2px;
  }

  &__card-text {
    display: flex;
    flex-direction: column;
    gap: 2px;

    strong {
      font-size: 14px;
      color: #111827;
    }

    small {
      font-size: 13px;
      color: #9ca3af;
    }
  }

  &__form {
    margin-bottom: 16px;
  }

  &__form-row {
    display: grid;
    grid-template-columns: 1fr 1fr 1fr;
    gap: 12px;
  }

  &__pay-with {
    margin: 0 0 12px;
    font-size: 14px;
    color: #374151;

    strong {
      color: #111827;
    }
  }

  &__password-tip,
  &__save-tip {
    margin: 12px 0 0;
    font-size: 13px;
    line-height: 1.5;
    color: #6b7280;

    strong {
      color: #111827;
    }
  }

  &__footer {
    display: flex;
    align-items: flex-start;
    gap: 6px;
    margin: 0;
    font-size: 13px;
    line-height: 1.5;
    color: #9ca3af;
  }

  &__info-icon {
    flex-shrink: 0;
    margin-top: 2px;
    font-size: 14px;
  }
}

.required-star {
  color: #ef4444;
  margin-left: 2px;
}

:deep(.entry-fee-payment-dialog) {
  .el-dialog__header {
    padding: 18px 22px 8px;
    margin-right: 0;
  }

  .el-dialog__title {
    font-size: 16px;
    font-weight: 600;
    color: #111827;
  }

  .el-dialog__body {
    padding: 8px 22px 12px;
  }

  .el-dialog__footer {
    padding: 12px 22px 18px;
  }
}
</style>
