<script setup lang="ts">
import { computed } from 'vue'
import CartCheckoutDialog from '@/components/cart/CartCheckoutDialog.vue'
import type { Order, UpdateOrderPayload } from '@/types/order'
import { formatOrderPrice } from '@/utils/orderPrice'
import { useI18n } from 'vue-i18n'
const props = defineProps<{
  modelValue: boolean
  order: Order | null
  submitting?: boolean
}>()
const { t } = useI18n()
const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'submit', payload: UpdateOrderPayload): void
}>()

const goodsTotal = computed(() => {
  const items = props.order?.items
  if (items?.length) {
    return items.reduce((sum, item) => sum + Number(item.orderAmount ?? 0), 0)
  }
  const total = Number(props.order?.totalAmount ?? 0)
  const freight = Number(props.order?.totalSalesFreight ?? 0)
  return Number((total - freight).toFixed(2))
})

const freightItems = computed(() =>
  (props.order?.items ?? []).map((item) => ({
    logiCode: item.logiCode,
    quantity: item.quantity,
  })),
)

function formatPrice(amount: number) {
  return formatOrderPrice(amount, props.order?.currency)
}

function handleSubmit(payload: UpdateOrderPayload) {
  emit('submit', payload)
}
</script>

<template>
  <CartCheckoutDialog
      :model-value="modelValue"
      :order="order"
      :submitting="submitting"
      :title="t('checkout.defaultTitle')"
      :submit-text="t('common.save')"
      :selected-total="goodsTotal"
      :freight-items="freightItems"
      :initial-freight="Number(order?.totalSalesFreight ?? 0)"
      :format-price="formatPrice"
      @update:model-value="emit('update:modelValue', $event)"
      @submit="handleSubmit"
  />
</template>
