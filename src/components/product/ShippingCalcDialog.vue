<script setup lang="ts">
import { reactive, ref, watch ,computed} from 'vue'
import { ElMessage } from 'element-plus'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
export interface ShippingCalcForm {
  warehouse: string
  warehouseSku: string
  country: string
  state: string
  city: string
  postcode: string
  lengthCm: number | undefined
  heightCm: number | undefined
  widthCm: number | undefined
  grossWeightKg: number | undefined
}

export interface ShippingResultRow {
  channel: string
  chargeWeight: string
  zone: string
  baseFreight: string
  otherFees: string
  total: string
  currency: string
  detail: string
}

const visible = defineModel<boolean>('visible', { default: false })

const props = defineProps<{
  initialSku?: string
  initialWarehouse?: string
}>()

const defaultForm = (): ShippingCalcForm => ({
  warehouse: props.initialWarehouse ?? 'Sydney AU Warehouse',
  warehouseSku: props.initialSku ?? '',
  country: 'Australia',
  state: 'NSW',
  city: 'Sydney',
  postcode: '2000',
  lengthCm: 25,
  heightCm: 15,
  widthCm: 20,
  grossWeightKg: 0.85,
})

const emptyForm = (): ShippingCalcForm => ({
  warehouse: '',
  warehouseSku: '',
  country: '',
  state: '',
  city: '',
  postcode: '',
  lengthCm: undefined,
  heightCm: undefined,
  widthCm: undefined,
  grossWeightKg: undefined,
})

const form = reactive<ShippingCalcForm>(defaultForm())
const results = ref<ShippingResultRow[]>([])
const calculating = ref(false)

const conditionFields = computed(() => [
  { key: 'warehouse' as keyof ShippingCalcForm, label: t('shippingCalc.warehouse'), placeholder: t('shippingCalc.warehousePlaceholder') },
  { key: 'warehouseSku' as keyof ShippingCalcForm, label: t('shippingCalc.warehouseSku'), placeholder: t('shippingCalc.warehouseSkuPlaceholder') },
  { key: 'country' as keyof ShippingCalcForm, label: t('shippingCalc.country'), placeholder: t('shippingCalc.countryPlaceholder') },
  { key: 'state' as keyof ShippingCalcForm, label: t('shippingCalc.state'), placeholder: t('shippingCalc.statePlaceholder') },
  { key: 'city' as keyof ShippingCalcForm, label: t('shippingCalc.city'), placeholder: t('shippingCalc.cityPlaceholder') },
  { key: 'postcode' as keyof ShippingCalcForm, label: t('shippingCalc.postcode'), placeholder: t('shippingCalc.postcodePlaceholder') },
  { key: 'lengthCm' as keyof ShippingCalcForm, label: t('shippingCalc.length'), placeholder: '0', type: 'number' as const },
  { key: 'heightCm' as keyof ShippingCalcForm, label: t('shippingCalc.height'), placeholder: '0', type: 'number' as const },
  { key: 'widthCm' as keyof ShippingCalcForm, label: t('shippingCalc.width'), placeholder: '0', type: 'number' as const },
  { key: 'grossWeightKg' as keyof ShippingCalcForm, label: t('shippingCalc.grossWeight'), placeholder: '0', type: 'number' as const },
])


function resetAll() {
  Object.assign(form, emptyForm())
  results.value = []
}

function validateForm(): boolean {
  if (!form.warehouse.trim() || !form.warehouseSku.trim() || !form.country.trim()) {
    ElMessage.warning(t('shippingCalc.fillWarehouseCountry'))
    return false
  }
  if (!form.city.trim() || !form.postcode.trim()) {
    ElMessage.warning(t('shippingCalc.fillCityPostcode'))
    return false
  }
  const len = form.lengthCm ?? 0
  const h = form.heightCm ?? 0
  const w = form.widthCm ?? 0
  const weight = form.grossWeightKg ?? 0
  if (len <= 0 || h <= 0 || w <= 0 || weight <= 0) {
    ElMessage.warning(t('shippingCalc.sizeMustBePositive'))
    return false
  }
  return true
}


function runCalc() {
  if (!validateForm()) return
  calculating.value = true
  const lengthCm = form.lengthCm ?? 0
  const heightCm = form.heightCm ?? 0
  const widthCm = form.widthCm ?? 0
  const grossWeightKg = form.grossWeightKg ?? 0

  setTimeout(() => {
    const volWeight = (lengthCm * heightCm * widthCm) / 5000
    const chargeKg = Math.max(grossWeightKg, volWeight)
    const chargeStr = `${chargeKg.toFixed(2)} KG`
    const zone =
      form.country === 'Australia'
        ? form.state === 'NSW'
          ? 'AU-Metro'
          : 'AU-Regional'
        : form.country === 'United States'
          ? 'US-West'
          : 'INTL-1'

    const currency = form.country === 'Australia' ? 'AUD' : 'USD'
    const base1 = 6.5 + chargeKg * 4.2
    const base2 = 8.2 + chargeKg * 3.6
    const base3 = 5.9 + chargeKg * 5.1

    results.value = [
      {
        channel: 'AU Post eParcel',
        chargeWeight: chargeStr,
        zone,
        baseFreight: base1.toFixed(2),
        otherFees: '1.20',
        total: (base1 + 1.2).toFixed(2),
        currency,
        detail: t('shippingCalc.standardDelivery'),
      },
      {
        channel: 'StarTrack Express',
        chargeWeight: chargeStr,
        zone,
        baseFreight: base2.toFixed(2),
        otherFees: '2.50',
        total: (base2 + 2.5).toFixed(2),
        currency,
        detail: t('shippingCalc.expressDelivery'),
      },
      {
        channel: 'AusDropship Economy',
        chargeWeight: chargeStr,
        zone: `${zone}-E`,
        baseFreight: base3.toFixed(2),
        otherFees: '0.80',
        total: (base3 + 0.8).toFixed(2),
        currency,
        detail: t('shippingCalc.economyDelivery'),
      },
    ]
    calculating.value = false
    ElMessage.success(t('shippingCalc.calcSuccess'))
  }, 400)
}

watch(visible, (open) => {
  if (open) {
    Object.assign(form, defaultForm())
    results.value = []
  }
})
</script>

<template>
  <el-dialog
    v-model="visible"
    :title="t('shippingCalc.title')"
    width="900px"
    class="shipping-calc-dialog"
    destroy-on-close
    :close-on-click-modal="false"
    align-center
  >
    <div class="shipping-calc">
      <section class="shipping-calc__section">
        <h3>{{ t('shippingCalc.conditionTitle') }}</h3>
        <div class="shipping-calc__fields">
          <div
            v-for="field in conditionFields"
            :key="field.key"
            class="shipping-calc__row"
          >
            <label class="shipping-calc__label">{{ field.label }}</label>
            <el-input-number
              v-if="field.type === 'number'"
              v-model="form[field.key]"
              :min="0"
              :precision="field.key === 'grossWeightKg' ? 2 : 1"
              :controls="false"
              class="shipping-calc__control"
              :placeholder="field.placeholder"
            />
            <el-input
              v-else
              v-model="form[field.key]"
              class="shipping-calc__control"
              :placeholder="field.placeholder"
              clearable
            />
          </div>
        </div>
        <div class="shipping-calc__actions">
          <el-button type="primary" :loading="calculating" @click="runCalc">
            {{ t('shippingCalc.confirm') }}
          </el-button>
          <el-button @click="resetAll">{{ t('shippingCalc.reset') }}</el-button>
        </div>
      </section>

      <section class="shipping-calc__section shipping-calc__section--result">
        <h3>{{ t('shippingCalc.resultTitle') }}</h3>
        <el-table
            v-if="results.length"
            :data="results"
            stripe
            size="small"
            class="shipping-calc__table"
            :header-cell-style="{ background: '#f0f1f8', color: '#374151', fontWeight: 600 }"
        >
          <el-table-column prop="channel" :label="t('shippingCalc.channel')" min-width="128" />
          <el-table-column prop="chargeWeight" :label="t('shippingCalc.chargeWeight')" width="88" />
          <el-table-column prop="zone" :label="t('shippingCalc.zone')" width="96" />
          <el-table-column prop="baseFreight" :label="t('shippingCalc.baseFreight')" width="88" align="right" />
          <el-table-column prop="otherFees" :label="t('shippingCalc.otherFees')" width="88" align="right" />
          <el-table-column prop="total" :label="t('shippingCalc.totalCost')" width="88" align="right">
            <template #default="{ row }">
              <span class="shipping-calc__total">{{ row.total }}</span>
            </template>
          </el-table-column>
          <el-table-column prop="currency" :label="t('shippingCalc.currency')" width="64" align="center" />
          <el-table-column prop="detail" :label="t('shippingCalc.detail')" min-width="132" show-overflow-tooltip />
        </el-table>
        <div v-else class="shipping-calc__empty">
          {{ t('shippingCalc.emptyHint') }}
        </div>
      </section>
    </div>
  </el-dialog>
</template>

<style scoped lang="scss">
.shipping-calc {
  &__section {
    margin-bottom: 22px;

    h3 {
      margin: 0 0 14px;
      font-size: 14px;
      font-weight: 600;
      color: #111827;
      padding-left: 10px;
      border-left: 3px solid var(--primary-blue);
    }

    &--result {
      margin-bottom: 0;
    }
  }

  &__fields {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 12px 20px;
    padding: 16px 18px;
    background: #f8f9fc;
    border: 1px solid #e8eaf2;
    border-radius: 10px;
  }

  &__row {
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 0;
  }

  &__label {
    flex: 0 0 88px;
    font-size: 13px;
    font-weight: 500;
    color: #6b7280;
    text-align: right;
    line-height: 1.3;
  }

  &__control {
    flex: 1;
    min-width: 0;

    :deep(.el-input__wrapper),
    :deep(.el-input-number) {
      width: 100%;
    }
  }

  &__actions {
    display: flex;
    justify-content: center;
    gap: 12px;
    margin-top: 18px;

    .el-button {
      min-width: 96px;
    }
  }

  &__table {
    width: 100%;
    border-radius: 8px;
    overflow: hidden;

    :deep(.el-table__inner-wrapper::before) {
      display: none;
    }
  }

  &__total {
    color: var(--primary-blue);
    font-weight: 700;
  }

  &__empty {
    padding: 36px 16px;
    text-align: center;
    font-size: 13px;
    color: #9ca3af;
    background: #fafbfc;
    border: 1px dashed #e5e7eb;
    border-radius: 8px;
  }
}

:deep(.shipping-calc-dialog) {
  .el-dialog__header {
    margin-right: 0;
    padding: 18px 22px 12px;
    border-bottom: 1px solid #eef0f4;
  }

  .el-dialog__title {
    font-size: 16px;
    font-weight: 600;
    color: #111827;
  }

  .el-dialog__body {
    padding: 18px 22px 22px;
  }

  .el-dialog__headerbtn {
    top: 14px;
    right: 14px;
  }
}

@media (max-width: 640px) {
  .shipping-calc__fields {
    grid-template-columns: 1fr;
  }

  .shipping-calc__label {
    flex: 0 0 76px;
  }
}
</style>
