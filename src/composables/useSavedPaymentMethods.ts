import { ref, watch } from 'vue'
import {AESEncryptionUtil} from '@/utils/aes-encryption'
import {
  DEMO_PAYMENT_PASSWORD,
  PAYMENT_PASSWORD_KEY,
  SAVED_PAYMENT_METHODS_KEY,
  type PaymentMethodType,
  type SavedPaymentMethod,
} from '@/constants/payment'

const aes = new AESEncryptionUtil()

function readMethods(): SavedPaymentMethod[] {
  const raw = localStorage.getItem(SAVED_PAYMENT_METHODS_KEY)
  if (!raw) return []
  try {
    return JSON.parse(raw) as SavedPaymentMethod[]
  } catch {
    return []
  }
}

function writeMethods(methods: SavedPaymentMethod[]) {
  localStorage.setItem(SAVED_PAYMENT_METHODS_KEY, JSON.stringify(methods))
}

function detectCardBrand(cardNumber: string): SavedPaymentMethod['cardBrand'] {
  const digits = cardNumber.replace(/\D/g, '')
  if (/^4/.test(digits)) return 'visa'
  if (/^5[1-5]/.test(digits) || /^2[2-7]/.test(digits)) return 'mastercard'
  if (/^3[47]/.test(digits)) return 'amex'
  return 'unknown'
}

function luhnCheck(cardNumber: string) {
  const digits = cardNumber.replace(/\D/g, '')
  if (digits.length < 13 || digits.length > 19) return false
  let sum = 0
  let shouldDouble = false
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let digit = Number(digits[i])
    if (shouldDouble) {
      digit *= 2
      if (digit > 9) digit -= 9
    }
    sum += digit
    shouldDouble = !shouldDouble
  }
  return sum % 10 === 0
}

const methods = ref<SavedPaymentMethod[]>(readMethods())

watch(
  methods,
  (value) => writeMethods(value),
  { deep: true },
)

export function useSavedPaymentMethods() {
  function getPaymentPassword(): string | null {
    const encrypted = localStorage.getItem(PAYMENT_PASSWORD_KEY)
    if (!encrypted) return null
    try {
      return aes.decrypt(encrypted)
    } catch {
      return null
    }
  }

  function setPaymentPassword(password: string) {
    localStorage.setItem(PAYMENT_PASSWORD_KEY, aes.encrypt(password))
  }

  function validatePaymentPassword(password: string) {
    const stored = getPaymentPassword()
    const expected = stored ?? DEMO_PAYMENT_PASSWORD
    return password === expected
  }

  function addMethod(input: {
    type: PaymentMethodType
    cardNumber?: string
    expiryMonth?: string
    expiryYear?: string
    cardholderName?: string
    paypalEmail?: string
    setAsDefault?: boolean
  }): SavedPaymentMethod {
    const id = crypto.randomUUID()
    let label = ''
    let last4: string | undefined
    let cardBrand: SavedPaymentMethod['cardBrand'] | undefined

    if (input.type === 'paypal') {
      const email = input.paypalEmail?.trim() ?? ''
      const digits = input.cardNumber?.replace(/\D/g, '') ?? ''
      if (digits.length >= 4) {
        last4 = digits.slice(-4)
        cardBrand = detectCardBrand(digits)
        label = `PayPal · ${email} ·••• ${last4}`
      } else {
        label = `PayPal · ${email}`
      }
    } else {
      const digits = input.cardNumber?.replace(/\D/g, '') ?? ''
      last4 = digits.slice(-4)
      cardBrand = detectCardBrand(digits)
      const brandLabel =
        cardBrand === 'visa' ? 'Visa' : cardBrand === 'mastercard' ? 'Mastercard' : '银行卡'
      label = `${brandLabel} ·••• ${last4}`
    }

    if (input.setAsDefault) {
      methods.value.forEach((m) => {
        m.isDefault = false
      })
    }

    const item: SavedPaymentMethod = {
      id,
      type: input.type,
      label,
      last4,
      cardBrand,
      expiryMonth: input.expiryMonth,
      expiryYear: input.expiryYear,
      paypalEmail: input.paypalEmail?.trim(),
      cardholderName: input.cardholderName?.trim(),
      isDefault: input.setAsDefault ?? methods.value.length === 0,
      createdAt: Date.now(),
    }

    methods.value = [item, ...methods.value.filter((m) => m.id !== id)]
    return item
  }

  function validateCardForm(input: {
    cardNumber: string
    expiryMonth: string
    expiryYear: string
    cvv: string
    cardholderName: string
  }) {
    const digits = input.cardNumber.replace(/\D/g, '')
    if (!luhnCheck(digits)) return '卡号格式不正确'
    if (!input.cardholderName.trim()) return '请填写持卡人姓名'
    if (!/^\d{2}$/.test(input.expiryMonth) || Number(input.expiryMonth) < 1 || Number(input.expiryMonth) > 12) {
      return '请填写有效的到期月份（MM）'
    }
    if (!/^\d{2,4}$/.test(input.expiryYear)) return '请填写有效的到期年份'
    const year = input.expiryYear.length === 2 ? 2000 + Number(input.expiryYear) : Number(input.expiryYear)
    const month = Number(input.expiryMonth)
    const now = new Date()
    const expiry = new Date(year, month, 0)
    if (expiry < now) return '卡片已过期'
    const cvvLen = digits.startsWith('3') ? 4 : 3
    if (!new RegExp(`^\\d{${cvvLen}}$`).test(input.cvv)) return `请填写 ${cvvLen} 位 CVV2`
    return null
  }

  function validatePaypalForm(
    email: string,
    linkedCard?: {
      cardNumber: string
      expiryMonth: string
      expiryYear: string
      cvv: string
    } | null,
  ) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return '请填写有效的 PayPal 邮箱'
    if (!linkedCard) return null
    return validateCardForm({
      cardNumber: linkedCard.cardNumber,
      expiryMonth: linkedCard.expiryMonth,
      expiryYear: linkedCard.expiryYear,
      cvv: linkedCard.cvv,
      cardholderName: email.trim() || 'PayPal',
    })
  }

  return {
    methods,
    getPaymentPassword,
    setPaymentPassword,
    validatePaymentPassword,
    addMethod,
    validateCardForm,
    validatePaypalForm,
    detectCardBrand,
  }
}
