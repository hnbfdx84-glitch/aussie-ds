<script setup lang="ts">
import {computed, nextTick, onBeforeUnmount, reactive, ref, watch} from 'vue'
import type { FormInstance, FormRules } from 'element-plus'
import { ElMessage } from 'element-plus'
import {
  fetchCitiesPage,
  fetchAllProvinces,
  type RegionCity,
  type RegionProvince,
} from '@/api/regions'
import { calcShippingByErp } from '@/api/products'
import type { Order, ShippingAddress } from '@/types/order'
import { useI18n } from 'vue-i18n'

export interface CheckoutSubmitPayload {
  shippingAddress: ShippingAddress
  buyerMessage?: string
  deliveryType: 0 | 1
  presale: 0 | 1
  planShipDate?: string
  lastDeliverTime?: string
  thirdBuyerId?: string
}

export interface CheckoutFreightItem {
  logiCode?: string
  quantity?: number
}

const { t } = useI18n()
const props = withDefaults(defineProps<{
  modelValue: boolean
  submitting?: boolean
  selectedTotal: number
  formatPrice: (amount: number) => string
  order?: Order | null
  title?: string
  submitText?: string
  freightItems?: CheckoutFreightItem[]
  initialFreight?: number
}>(), {
  order: null,
  freightItems: () => [],
  initialFreight: undefined,
})



const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'submit', payload: CheckoutSubmitPayload): void
}>()

const ADDRESS_TEXT_MAX = 40

const checkoutFormRef = ref<FormInstance>()

const checkoutForm = reactive({
  firstName: '',
  lastName: '',
  phone: '',
  email: '',
  country: 'Australia',
  province: '',
  city: '',
  street1: '',
  street2: '',
  company: '',
  zipcode: '',
  buyerMessage: '',
  deliveryType: 1 as 0 | 1,
  presale: 0 as 0 | 1,
  planShipDate: '',
  lastDeliverTime: '',
  thirdBuyerId: '',
})


const selectedProvinceCode = ref('')

function isAustraliaCountry(country: string) {
  const value = country.trim().toLowerCase()
  return value === 'au' || value === 'australia' || value === '澳大利亚'
}

const isAustralia = computed(() => isAustraliaCountry(checkoutForm.country))

const checkoutRules = computed<FormRules>(() => ({
  firstName: [{ required: true, message: t('checkout.firstNameRequired'), trigger: 'blur' }],
  phone: [{ required: true, message: t('checkout.phoneRequired'), trigger: 'blur' }],
  email: [{ type: 'email', message: t('checkout.emailInvalid'), trigger: ['blur', 'change'] }],
  country: [{ required: true, message: t('checkout.countryRequired'), trigger: 'change' }],
  province: [{
    validator: (_rule, value, callback) => {
      if (!isAustraliaCountry(checkoutForm.country)) {
        callback()
        return
      }
      const province = String(value ?? '').trim() || selectedProvinceCode.value?.trim() || ''
      if (!province) {
        callback(new Error(t('checkout.provinceRequired')))
        return
      }
      callback()
    },
    trigger: ['change', 'blur'],
  }],
  city: [{ required: true, message: t('checkout.cityRequired'), trigger: ['change', 'blur'] }],
  street1: [
    { required: true, message: t('checkout.address1Required'), trigger: 'blur' },
    { max: ADDRESS_TEXT_MAX, message: t('checkout.address1Max'), trigger: 'blur' },
  ],
  street2: [{ max: ADDRESS_TEXT_MAX, message: t('checkout.address2Max'), trigger: 'blur' }],
  buyerMessage: [{ max: ADDRESS_TEXT_MAX, message: t('checkout.buyerMessageMax'), trigger: 'blur' }],
  zipcode: [{ required: true, message: t('checkout.zipcodeRequired'), trigger: 'blur' }],
}))

const provinceOptions = ref<RegionProvince[]>([])
const cityOptions = ref<RegionCity[]>([])
const selectedCityCode = ref('')
const selectedCityValue = ref('')
const provinceLoading = ref(false)
const cityLoading = ref(false)
const cityPageNum = ref(1)
const cityPageSize = 50
const cityHasMore = ref(true)
const cityKeyword = ref('')
const citySelectDropdownClass = 'cart-city-select-dropdown'
let cityDropdownWrapEl: HTMLElement | null = null
let citySearchTimer: ReturnType<typeof setTimeout> | null = null
let cityRequestVersion = 0
let freightTimer: ReturnType<typeof setTimeout> | null = null
let freightRequestVersion = 0

const originalZipcode = ref('')
const freightAmount = ref<number | null>(null)
const freightHint = ref('')
const freightLoading = ref(false)

const goodsTotal = computed(() => Number(props.selectedTotal) || 0)
const payableTotal = computed(() => {
  if (freightAmount.value == null) return goodsTotal.value
  return Number((goodsTotal.value + freightAmount.value).toFixed(2))
})
const freightLogiCodes = computed(() =>
  [...new Set((props.freightItems ?? [])
    .map((item) => item.logiCode?.trim())
    .filter((code): code is string => Boolean(code)))]
)
const freightDisplayText = computed(() => {
  if (freightLoading.value) return t('checkout.freightCalculating')
  if (freightAmount.value == null) return '—'
  if (freightAmount.value === 0) return t('checkout.freightFree')
  return props.formatPrice(freightAmount.value)
})

const dialogVisible = ref(false)

watch(
  () => props.modelValue,
  async (visible) => {
    dialogVisible.value = visible
    if (!visible) return
    if (!provinceOptions.value.length) {
      await loadProvinces()
    }
    if (props.order) {
      await fillFromOrder(props.order)
    } else {
      resetForm()
    }
    await nextTick()
    checkoutFormRef.value?.clearValidate()
    void calcCheckoutFreight()
  },
  { immediate: true },
)

watch(dialogVisible, (visible) => {
  emit('update:modelValue', visible)
})

async function loadProvinces() {
  provinceLoading.value = true
  try {
    provinceOptions.value = await fetchAllProvinces('AU')
  } finally {
    provinceLoading.value = false
  }
}

async function loadCities(provinceCode: string, append = false) {
  if (!provinceCode) return
  const requestVersion = ++cityRequestVersion
  if (!append) {
    cityPageNum.value = 1
    cityHasMore.value = true
  }
  if (!cityHasMore.value) return
  cityLoading.value = true
  try {
    const result = await fetchCitiesPage({
      countryCode: 'AU',
      provinceCode,
      keyword: cityKeyword.value || undefined,
      pageNum: cityPageNum.value,
      pageSize: cityPageSize,
    })
    if (requestVersion !== cityRequestVersion) return
    const incoming = result.list
    cityOptions.value = append ? [...cityOptions.value, ...incoming] : incoming
    cityHasMore.value = cityOptions.value.length < result.total
    if (cityHasMore.value) {
      cityPageNum.value += 1
    }
  } finally {
    cityLoading.value = false
  }
}

async function handleProvinceChange(provinceCode: string) {
  const province = findProvince(provinceCode)
  selectedProvinceCode.value = province?.provinceCode || provinceCode || ''
  checkoutForm.province = province?.provinceName || provinceCode || ''
  selectedCityCode.value = ''
  selectedCityValue.value = ''
  checkoutForm.city = ''
  cityKeyword.value = ''
  const resolvedCode = province?.provinceCode || ''
  if (resolvedCode) {
    await loadCities(resolvedCode, false)
  } else {
    cityOptions.value = []
  }
  void checkoutFormRef.value?.validateField(['province', 'city'])
}

function handleCityChange(cityValue: string) {
  const normalizedValue = cityValue?.trim() ?? ''
  const city = findCity(normalizedValue, normalizedValue)
  selectedCityValue.value = normalizedValue
  if (city) {
    selectedCityCode.value = city.cityCode
    checkoutForm.city = city.cityName
  } else {
    selectedCityCode.value = ''
    checkoutForm.city = normalizedValue
  }
  void checkoutFormRef.value?.validateField('city')
}

function handleCityClear() {
  selectedCityCode.value = ''
  selectedCityValue.value = ''
  checkoutForm.city = ''
  void checkoutFormRef.value?.validateField('city')
}

function triggerCityLoadOnNearBottom(target: HTMLElement | null) {
  if (!target || cityLoading.value || !cityHasMore.value || !selectedProvinceCode.value) return
  const nearBottom = target.scrollTop + target.clientHeight >= target.scrollHeight - 24
  if (nearBottom) {
    void loadCities(selectedProvinceCode.value, true)
  }
}

function handleCityDropdownWrapScroll(event: Event) {
  triggerCityLoadOnNearBottom(event.target as HTMLElement | null)
}

function bindCityDropdownScroll() {
  const wrap = document.querySelector(
    `.${citySelectDropdownClass} .el-select-dropdown__wrap`,
  ) as HTMLElement | null
  if (!wrap) return
  if (cityDropdownWrapEl && cityDropdownWrapEl !== wrap) {
    cityDropdownWrapEl.removeEventListener('scroll', handleCityDropdownWrapScroll)
  }
  cityDropdownWrapEl = wrap
  cityDropdownWrapEl.removeEventListener('scroll', handleCityDropdownWrapScroll)
  cityDropdownWrapEl.addEventListener('scroll', handleCityDropdownWrapScroll, { passive: true })
}

function handleCityDropdownVisible(visible: boolean) {
  if (!visible) {
    if (cityDropdownWrapEl) {
      cityDropdownWrapEl.removeEventListener('scroll', handleCityDropdownWrapScroll)
      cityDropdownWrapEl = null
    }
    return
  }
  if (selectedProvinceCode.value && !cityOptions.value.length) {
    void loadCities(selectedProvinceCode.value, false)
  }
  void nextTick(() => {
    bindCityDropdownScroll()
  })
}

function handleCitySearch(keyword: string) {
  cityKeyword.value = keyword.trim()
  if (!selectedProvinceCode.value) return
  if (citySearchTimer) {
    clearTimeout(citySearchTimer)
  }
  citySearchTimer = setTimeout(() => {
    void loadCities(selectedProvinceCode.value, false)
  }, 220)
}

onBeforeUnmount(() => {
  if (citySearchTimer) {
    clearTimeout(citySearchTimer)
    citySearchTimer = null
  }
  if (freightTimer) {
    clearTimeout(freightTimer)
    freightTimer = null
  }
  if (cityDropdownWrapEl) {
    cityDropdownWrapEl.removeEventListener('scroll', handleCityDropdownWrapScroll)
    cityDropdownWrapEl = null
  }
})

function closeDialog() {
  dialogVisible.value = false
}

function toPickerTime(value?: string | null) {
  if (!value) return ''
  return value.replace('T', ' ').replace(/\.0+$/, '').slice(0, 19)
}

function normalizeRegionKey(value?: string | null) {
  return (value || '').trim().toUpperCase().replace(/[.\s_-]/g, '')
}

function findProvince(value?: string | null) {
  const key = normalizeRegionKey(value)
  if (!key) return undefined
  return provinceOptions.value.find((item) =>
    normalizeRegionKey(item.provinceCode) === key
    || normalizeRegionKey(item.provinceName) === key
  )
}

function findCity(code?: string | null, name?: string | null) {
  const codeKey = (code || '').trim().toLowerCase()
  const nameKey = (name || '').trim().toLowerCase()
  if (!codeKey && !nameKey) return undefined
  return cityOptions.value.find((item) =>
    (codeKey && item.cityCode?.toLowerCase() === codeKey)
    || (nameKey && item.cityName?.toLowerCase() === nameKey)
  )
}

function resetForm() {
  checkoutForm.firstName = ''
  checkoutForm.lastName = ''
  checkoutForm.phone = ''
  checkoutForm.email = ''
  checkoutForm.country = 'Australia'
  checkoutForm.province = ''
  checkoutForm.city = ''
  checkoutForm.street1 = ''
  checkoutForm.street2 = ''
  checkoutForm.company = ''
  checkoutForm.zipcode = ''
  checkoutForm.buyerMessage = ''
  checkoutForm.deliveryType = 1
  checkoutForm.presale = 0
  checkoutForm.planShipDate = ''
  checkoutForm.lastDeliverTime = ''
  checkoutForm.thirdBuyerId = ''
  selectedProvinceCode.value = ''
  selectedCityCode.value = ''
  selectedCityValue.value = ''
  cityOptions.value = []
  cityKeyword.value = ''
  originalZipcode.value = ''
  freightAmount.value = props.initialFreight != null ? Number(props.initialFreight) : null
  freightHint.value = ''
  freightLoading.value = false
}

async function fillFromOrder(order: Order) {
  const address = order.shippingAddress || {}
  checkoutForm.firstName = address.firstName?.trim() || ''
  checkoutForm.lastName = address.lastName?.trim() || ''
  checkoutForm.phone = address.phone?.trim() || ''
  checkoutForm.email = address.email?.trim() || ''
  checkoutForm.country = address.country?.trim() || 'Australia'
  checkoutForm.street1 = address.street1?.trim() || ''
  checkoutForm.street2 = address.street2?.trim() || ''
  checkoutForm.company = address.company?.trim() || ''
  checkoutForm.zipcode = address.zipcode?.trim() || ''
  originalZipcode.value = checkoutForm.zipcode
  checkoutForm.buyerMessage = order.buyerMessage?.trim() || ''
  checkoutForm.deliveryType = order.deliveryType === 0 ? 0 : 1
  checkoutForm.presale = order.presale === 1 ? 1 : 0
  checkoutForm.planShipDate = toPickerTime(order.planShipDate || order.plan_ship_date)
  checkoutForm.lastDeliverTime = toPickerTime(order.lastDeliverTime || order.last_deliver_time)
  checkoutForm.thirdBuyerId = (order.thirdBuyerId || order.third_buyer_id || '').trim()

  if (!provinceOptions.value.length) {
    await loadProvinces()
  }
  const rawProvinceCode = address.provinceCode?.trim() || ''
  const rawProvinceName = address.province?.trim() || ''
  const matchedProvince = findProvince(rawProvinceCode) || findProvince(rawProvinceName)
  selectedProvinceCode.value = matchedProvince?.provinceCode || rawProvinceCode || rawProvinceName
  checkoutForm.province = matchedProvince?.provinceName || rawProvinceName || rawProvinceCode
  cityKeyword.value = address.city?.trim() || ''
  const provinceCodeForCity = matchedProvince?.provinceCode || ''
  if (provinceCodeForCity) {
    await loadCities(provinceCodeForCity, false)
  } else {
    cityOptions.value = []
  }
  const cityCode = address.cityCode?.trim() || ''
  const cityName = address.city?.trim() || ''
  const matchedCity = findCity(cityCode, cityName)
  selectedCityCode.value = matchedCity?.cityCode || cityCode
  selectedCityValue.value = matchedCity?.cityCode || cityName
  checkoutForm.city = matchedCity?.cityName || cityName
}

function scheduleFreightCalc() {
  if (freightTimer) {
    clearTimeout(freightTimer)
  }
  freightTimer = setTimeout(() => {
    void calcCheckoutFreight()
  }, 350)
}

function applyInitialFreight(hint = '') {
  freightAmount.value = props.initialFreight != null ? Number(props.initialFreight) : null
  freightHint.value = hint
  freightLoading.value = false
}

async function calcCheckoutFreight() {
  const postCode = checkoutForm.zipcode.trim()
  if (postCode.length < 4) {
    freightAmount.value = null
    freightHint.value = postCode ? t('checkout.freightInvalidPostcode') : t('checkout.freightNeedPostcode')
    freightLoading.value = false
    return
  }

  if (!freightLogiCodes.value.length) {
    if (props.initialFreight != null && postCode === originalZipcode.value) {
      applyInitialFreight()
      return
    }
    applyInitialFreight(postCode === originalZipcode.value ? '' : t('checkout.freightRecalcOnSave'))
    return
  }

  const requestVersion = ++freightRequestVersion
  freightLoading.value = true
  freightHint.value = ''
  try {
    const results = await Promise.all(
      freightLogiCodes.value.map(async (logiCode) => {
        const res = await calcShippingByErp({ logiCode, postCode }, { silent: true }) as {
          data?: { logisticsFee?: number | null; freight?: string }
        }
        return { logiCode, data: res?.data ?? res }
      }),
    )
    if (requestVersion !== freightRequestVersion) return

    const feeByLogi = new Map<string, number>()
    for (const { logiCode, data } of results) {
      const payload = data as { logisticsFee?: number | null; freight?: string } | undefined
      const unitFee = Number(payload?.logisticsFee)
      if (!Number.isFinite(unitFee)) {
        freightAmount.value = null
        freightHint.value = payload?.freight || t('checkout.freightFailed')
        return
      }
      feeByLogi.set(logiCode, unitFee)
    }

    let total = 0
    for (const item of props.freightItems ?? []) {
      const code = item.logiCode?.trim()
      if (!code) continue
      total += (feeByLogi.get(code) ?? 0) * (item.quantity ?? 1)
    }
    freightAmount.value = Number(total.toFixed(2))
    freightHint.value = ''
  } catch (error: unknown) {
    if (requestVersion !== freightRequestVersion) return
    freightAmount.value = null
    freightHint.value = error instanceof Error && error.message
      ? error.message
      : t('checkout.freightFailed')
  } finally {
    if (requestVersion === freightRequestVersion) {
      freightLoading.value = false
    }
  }
}

watch(() => checkoutForm.zipcode, () => {
  scheduleFreightCalc()
})

watch(() => props.freightItems, () => {
  if (dialogVisible.value) scheduleFreightCalc()
}, { deep: true })

async function handleSubmit() {
  const valid = await checkoutFormRef.value?.validate().catch(() => false)
  if (!valid) return
  if (freightLoading.value) {
    ElMessage.warning(t('checkout.freightCalculating'))
    return
  }
  if (freightLogiCodes.value.length && freightAmount.value == null) {
    ElMessage.warning(freightHint.value || t('checkout.freightFailed'))
    return
  }

  const firstName = checkoutForm.firstName.trim()
  const lastName = checkoutForm.lastName.trim()
  const fullName = `${firstName} ${lastName}`.trim()

  const shippingAddress: ShippingAddress = {
    country: checkoutForm.country.trim(),
    countryCode: 'AU',
    province: checkoutForm.province.trim(),
    provinceCode: selectedProvinceCode.value || '',
    city: checkoutForm.city.trim(),
    cityCode: selectedCityCode.value || '',
    street1: checkoutForm.street1.trim(),
    street2: checkoutForm.street2.trim() || '',
    company: checkoutForm.company.trim() || '',
    zipcode: checkoutForm.zipcode.trim(),
    firstName,
    lastName: lastName || '',
    fullName,
    email: checkoutForm.email.trim() || '',
    phone: checkoutForm.phone.trim(),
  }

  emit('submit', {
    shippingAddress,
    buyerMessage: checkoutForm.buyerMessage.trim() || '',
    deliveryType: checkoutForm.deliveryType,
    presale: checkoutForm.presale,
    planShipDate: checkoutForm.planShipDate || undefined,
    lastDeliverTime: checkoutForm.lastDeliverTime || undefined,
    thirdBuyerId: checkoutForm.thirdBuyerId.trim() || undefined,
  })
}
</script>

<template>
  <el-dialog
    v-model="dialogVisible"
    :title="title || t('checkout.defaultTitle')"
    width="860px"
    destroy-on-close
    class="cart-checkout-dialog"
  >
    <el-form
      ref="checkoutFormRef"
      :model="checkoutForm"
      :rules="checkoutRules"
      label-position="left"
      label-width="120px"
      class="cart-checkout-dialog__form"
    >
      <div class="cart-checkout-dialog__section">
        <div class="cart-checkout-dialog__title">{{ t('checkout.contactInfo') }}</div>
        <el-row :gutter="12" class="cart-checkout-dialog__row">
          <el-col :xs="24" :sm="12">
            <el-form-item :label="t('checkout.firstName')" prop="firstName">
              <el-input v-model="checkoutForm.firstName" :placeholder="t('checkout.firstNamePlaceholder')" />
            </el-form-item>
          </el-col>
          <el-col :xs="24" :sm="12">
            <el-form-item :label="t('checkout.lastName')">
              <el-input v-model="checkoutForm.lastName" :placeholder="t('checkout.lastNamePlaceholder')" />
            </el-form-item>
          </el-col>
          <el-col :xs="24" :sm="12">
            <el-form-item :label="t('checkout.phone')" prop="phone">
              <el-input v-model="checkoutForm.phone" :placeholder="t('checkout.phonePlaceholder')" />
            </el-form-item>
          </el-col>
          <el-col :xs="24" :sm="12">
            <el-form-item :label="t('checkout.email')" prop="email">
              <el-input v-model="checkoutForm.email" :placeholder="t('checkout.emailPlaceholder')" />
            </el-form-item>
          </el-col>
        </el-row>
      </div>

      <div class="cart-checkout-dialog__section">
        <div class="cart-checkout-dialog__title">{{ t('checkout.shippingAddress') }}</div>
        <el-row :gutter="12" class="cart-checkout-dialog__row">
          <el-col :xs="24" :sm="12">
            <el-form-item :label="t('checkout.country')" prop="country">
              <el-input v-model="checkoutForm.country" disabled />
            </el-form-item>
          </el-col>
          <el-col :xs="24" :sm="12">
            <el-form-item :label="t('checkout.province')" prop="province" :required="isAustralia">
              <el-select
                  :model-value="selectedProvinceCode"
                  :loading="provinceLoading"
                  filterable
                  allow-create
                  default-first-option
                  clearable
                  :placeholder="t('checkout.provincePlaceholder')"
                  @change="handleProvinceChange"
              >
                <el-option
                    v-for="item in provinceOptions"
                    :key="item.provinceCode"
                    :label="`${item.provinceName} (${item.provinceCode})`"
                    :value="item.provinceCode"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :xs="24" :sm="12">
            <el-form-item :label="t('checkout.postcode')" prop="zipcode">
              <el-input v-model="checkoutForm.zipcode" />
            </el-form-item>
          </el-col>
          <el-col :xs="24" :sm="12">
            <el-form-item :label="t('checkout.city')" prop="city">
              <el-select
                  v-model="selectedCityValue"
                  :loading="cityLoading"
                  :popper-class="citySelectDropdownClass"
                  filterable
                  remote
                  allow-create
                  default-first-option
                  clearable
                  :remote-method="handleCitySearch"
                  :placeholder="selectedProvinceCode ? t('checkout.citySelectPlaceholder') : t('checkout.citySelectPlaceholderFirst')"
                  @visible-change="handleCityDropdownVisible"
                  @change="handleCityChange"
                  @clear="handleCityClear"
              >
                <el-option
                    v-for="item in cityOptions"
                    :key="item.cityCode"
                    :label="item.cityName"
                    :value="item.cityCode"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :xs="24">
            <el-form-item :label="t('checkout.address1')" prop="street1">
              <el-input
                v-model="checkoutForm.street1"
                :maxlength="ADDRESS_TEXT_MAX"
                show-word-limit
                :placeholder="t('checkout.address1Placeholder')"
              />
            </el-form-item>
          </el-col>
          <el-col :xs="24" :sm="12">
            <el-form-item :label="t('checkout.address2')" prop="street2">
              <el-input
                v-model="checkoutForm.street2"
                :maxlength="ADDRESS_TEXT_MAX"
                show-word-limit
                :placeholder="t('checkout.address2Placeholder')"
              />
            </el-form-item>
          </el-col>
          <el-col :xs="24" :sm="12">
            <el-form-item :label="t('checkout.company')">
              <el-input v-model="checkoutForm.company" :placeholder="t('checkout.companyPlaceholder')" />
            </el-form-item>
          </el-col>
        </el-row>
      </div>

<!--      <div class="cart-checkout-dialog__section">-->
<!--        <div class="cart-checkout-dialog__title">{{ t('checkout.deliverySettings') }}</div>-->
<!--        <el-row :gutter="12" class="cart-checkout-dialog__row">-->
<!--          <el-col :xs="24" :sm="12">-->
<!--            <el-form-item :label="t('checkout.deliveryType')">-->
<!--              <el-select v-model="checkoutForm.deliveryType">-->
<!--                <el-option :label="t('checkout.selfPickup')" :value="0" />-->
<!--                <el-option :label="t('checkout.warehouseDelivery')" :value="1" />-->
<!--              </el-select>-->
<!--            </el-form-item>-->
<!--          </el-col>-->
<!--          <el-col :xs="24" :sm="12">-->
<!--            <el-form-item :label="t('checkout.presale')">-->
<!--              <el-switch-->
<!--                  v-model="checkoutForm.presale"-->
<!--                  class="cart-checkout-dialog__switch"-->
<!--                  :active-value="1"-->
<!--                  :inactive-value="0"-->
<!--                  :active-text="t('checkout.presaleYes')"-->
<!--                  :inactive-text="t('checkout.presaleNo')"-->
<!--              />-->
<!--            </el-form-item>-->
<!--          </el-col>-->
<!--          <el-col :xs="24" :sm="12">-->
<!--            <el-form-item :label="t('checkout.planShipDate')">-->
<!--              <el-date-picker-->
<!--                  v-model="checkoutForm.planShipDate"-->
<!--                  type="datetime"-->
<!--                  value-format="YYYY-MM-DD HH:mm:ss"-->
<!--                  format="YYYY-MM-DD HH:mm"-->
<!--                  :placeholder="t('checkout.planShipDatePlaceholder')"-->
<!--              />-->
<!--            </el-form-item>-->
<!--          </el-col>-->
<!--          <el-col :xs="24" :sm="12">-->
<!--            <el-form-item :label="t('checkout.lastDeliverTime')">-->
<!--              <el-date-picker-->
<!--                  v-model="checkoutForm.lastDeliverTime"-->
<!--                  type="datetime"-->
<!--                  value-format="YYYY-MM-DD HH:mm:ss"-->
<!--                  format="YYYY-MM-DD HH:mm"-->
<!--                  :placeholder="t('checkout.lastDeliverTimePlaceholder')"-->
<!--              />-->
<!--            </el-form-item>-->
<!--          </el-col>-->
<!--          <el-col :xs="24">-->
<!--            <el-form-item :label="t('checkout.thirdBuyerId')">-->
<!--              <el-input-->
<!--                  v-model="checkoutForm.thirdBuyerId"-->
<!--                  :placeholder="t('checkout.thirdBuyerIdPlaceholder')"-->
<!--              />-->
<!--            </el-form-item>-->
<!--          </el-col>-->
<!--        </el-row>-->
<!--      </div>-->

      <div class="cart-checkout-dialog__section">
        <div class="cart-checkout-dialog__title">{{ t('checkout.remarkAndAmount') }}</div>
        <el-form-item :label="t('checkout.buyerMessage')" prop="buyerMessage">
          <el-input
            v-model="checkoutForm.buyerMessage"
            type="textarea"
            :rows="3"
            resize="none"
            :maxlength="ADDRESS_TEXT_MAX"
            show-word-limit
            :placeholder="t('checkout.buyerMessagePlaceholder')"
          />
        </el-form-item>
        <div class="cart-checkout-dialog__summary">
          <div class="cart-checkout-dialog__summary-row">
            <span>{{ t('checkout.totalAmount') }}</span>
            <strong>{{ formatPrice(goodsTotal) }}</strong>
          </div>
          <div
            v-if="freightLoading || Boolean(freightHint) || (freightAmount != null && freightAmount > 0)"
            class="cart-checkout-dialog__summary-row"
          >
            <span>{{ t('checkout.totalFreight') }}</span>
            <strong :class="{ 'is-muted': freightAmount == null || freightLoading }">{{ freightDisplayText }}</strong>
          </div>
          <p v-if="freightHint" class="cart-checkout-dialog__summary-hint">{{ freightHint }}</p>
          <div class="cart-checkout-dialog__summary-row cart-checkout-dialog__summary-row--total">
            <span>{{ t('checkout.payableAmount') }}</span>
            <strong>{{ formatPrice(payableTotal) }}</strong>
          </div>
        </div>
      </div>
    </el-form>
    <template #footer>
      <el-button @click="closeDialog">{{ t('checkout.cancel') }}</el-button>
      <el-button type="primary" :loading="submitting" @click="handleSubmit">
        {{ submitText || t('checkout.defaultSubmit') }}
      </el-button>
    </template>
  </el-dialog>
</template>

<style scoped lang="scss">
:deep(.cart-checkout-dialog .el-dialog__body) {
  max-height: min(72vh, 640px);
  overflow-y: auto;
  padding-top: 12px;
}

:deep(.cart-checkout-dialog .el-dialog__footer) {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}

.cart-checkout-dialog {
  &__summary {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 12px 14px;
    background: #f6f8fb;
    border-radius: 10px;
    font-size: 14px;
  }

  &__summary-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    color: #4b5563;

    strong {
      color: #1f2937;
      font-size: 14px;
      font-weight: 600;

      &.is-muted {
        color: #94a3b8;
        font-weight: 500;
      }
    }

    &--total {
      padding-top: 8px;
      margin-top: 2px;
      border-top: 1px dashed #dbe3ee;
      color: #1f2937;
      font-weight: 600;

      strong {
        color: var(--primary-blue);
        font-size: 16px;
      }
    }
  }

  &__summary-hint {
    margin: 0;
    color: #f56c6c;
    font-size: 12px;
    line-height: 1.4;
    text-align: right;
  }

  &__title {
    margin-bottom: 12px;
    color: #1f2937;
    font-size: 14px;
    font-weight: 700;
  }

  &__form {
    display: flex;
    flex-direction: column;
    gap: 12px;

    :deep(.el-form-item__label) {
      justify-content: flex-end;
      text-align: right;
      color: #4b5563;
      font-weight: 500;
      padding-right: 10px;
    }

    :deep(.el-form-item.is-required:not(.is-no-asterisk) .el-form-item__label::before) {
      display: none;
    }

    :deep(.el-form-item.is-required:not(.is-no-asterisk) .el-form-item__label::after) {
      content: '*';
      margin-left: 4px;
      color: #f56c6c;
      font-weight: 700;
    }

    :deep(.el-form-item__content) {
      min-width: 0;
      text-align: right;
    }

    :deep(.el-input__inner),
    :deep(.el-textarea__inner),
    :deep(.el-select__selected-item),
    :deep(.el-select__placeholder),
    :deep(.el-date-editor .el-input__inner) {
      text-align: left;
    }

    :deep(.el-select__wrapper),
    :deep(.el-date-editor.el-input__wrapper) {
      justify-content: flex-start;
    }

    :deep(.el-select),
    :deep(.el-date-editor.el-input) {
      width: 100%;
    }

    .el-form-item {
      margin-bottom: 12px;
    }

    .el-form-item:last-child {
      margin-bottom: 0;
    }
  }

  &__section {
    padding: 16px;
    border: 1px solid #e9edf5;
    border-radius: 10px;
    background: #fff;
    box-shadow: 0 1px 2px rgba(15, 23, 42, 0.03);
  }

  &__row {
    row-gap: 18px;
  }

  &__switch {
    :deep(.el-switch__label) {
      color: #4b5563;
    }
  }
}

:deep(.cart-city-select-dropdown .el-select-dropdown__item) {
  text-align: left;
}

@media (max-width: 768px) {
  :deep(.cart-checkout-dialog .el-dialog) {
    width: calc(100vw - 24px) !important;
    margin-top: 5vh;
  }

  .cart-checkout-dialog {
    &__section {
      padding: 14px;
    }
  }
}
</style>
