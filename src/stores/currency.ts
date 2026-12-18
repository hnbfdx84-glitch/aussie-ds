import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { displayCurrency } from '@/utils/currencyDisplay'

export type CurrencyCode = 'USD' | 'AUD' | 'EUR'

const CURRENCY_SYMBOLS: Record<CurrencyCode, string> = {
  USD: '$',
  AUD: displayCurrency('AUD'),
  EUR: '€',
}

function detectDefaultCurrency(): CurrencyCode {
  const lang = navigator.language.toLowerCase()
  if (lang.includes('au')) return 'AUD'
  if (lang.includes('eu') || lang.startsWith('de') || lang.startsWith('fr')) return 'EUR'
  return 'USD'
}

export const useCurrencyStore = defineStore('currency', () => {
  const currency = ref<CurrencyCode>(detectDefaultCurrency())
  const rates = ref<Partial<Record<CurrencyCode, number>>>({
    USD: 1,
    AUD: 1.55,
    EUR: 0.92,
  })

  const symbol = computed(() => CURRENCY_SYMBOLS[currency.value])

  function setCurrency(code: CurrencyCode) {
    currency.value = code
  }

  function formatPrice(amountAud: number,currencyCode:string): string {
    const c:string = currencyCode ? currencyCode : currency.value;
    const rate = rates.value[c] ?? 1
    const base = rates.value.AUD ?? 1
    const converted = (amountAud / base) * rate
    const amount = converted.toFixed(2)
    return `${symbol.value}${amount}`
  }

  return {
    currency,
    rates,
    symbol,
    setCurrency,
    formatPrice,
  }
})
