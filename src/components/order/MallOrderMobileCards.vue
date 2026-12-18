<script setup lang="ts">
import {useI18n} from 'vue-i18n'
import type {Order} from '@/types/order'
import {getOrderStatusDisplay} from '@/utils/orderStatusDisplay'
import {formatOrderPrice} from '@/utils/orderPrice'
import {isPayExpired} from '@/composables/usePayCountdown'

const props = defineProps<{
  orders: Order[]
  selectedIds: string[]
  recreatingOrderId?: string | null
  payNow: number
  canDelete: (order: Order) => boolean
  canCancel: (order: Order) => boolean
}>()

const emit = defineEmits<{
  toggle: [id: string, checked: boolean]
  detail: [order: Order]
  edit: [order: Order]
  delete: [order: Order]
  cancel: [order: Order]
  recreate: [order: Order]
}>()

const {t, locale} = useI18n()

function orderNo(order: Order) {
  return order.orderId || String(order.id)
}

function statusOf(order: Order) {
  return getOrderStatusDisplay(order.status, locale.value)
}

function when(order: Order) {
  const raw = order.createTime
  if (!raw) return ''
  const date = new Date(raw)
  if (Number.isNaN(date.getTime())) return raw
  return date.toLocaleString()
}

function skuLine(order: Order) {
  const items = order.items ?? []
  const first = items[0]
  const title = first?.skuTitle || first?.sku || t('dashboard.noSkuDetail')
  if (items.length <= 1) return title
  return `${title} +${items.length - 1}`
}

function checkedFromEvent(event: Event) {
  return (event.target as HTMLInputElement).checked
}
</script>

<template>
  <div v-if="orders.length" class="mall-order-mobile-list">
    <article v-for="order in orders" :key="order.id" class="mall-order-mobile">
      <header class="mall-order-mobile__head">
        <label class="mall-order-mobile__check">
          <input
            type="checkbox"
            :checked="selectedIds.includes(String(order.id))"
            @change="emit('toggle', String(order.id), checkedFromEvent($event))"
          />
        </label>
        <button type="button" class="mall-order-mobile__no" @click="emit('detail', order)">
          {{ orderNo(order) }}
        </button>
        <span class="status-pill" :class="statusOf(order).class">{{ statusOf(order).label }}</span>
      </header>
      <p class="mall-order-mobile__meta">
        <span>{{ when(order) }}</span>
        <span v-if="order.platformOrderId">{{ order.platformOrderId }}</span>
      </p>
      <p class="mall-order-mobile__sku">{{ skuLine(order) }}</p>
      <p class="mall-order-mobile__amount">{{ formatOrderPrice(order.totalAmount, order.currency) }}</p>
      <div class="mall-order-mobile__actions">
        <el-button size="small" @click="emit('detail', order)">{{ t('dashboard.detail') }}</el-button>
        <el-button
          v-if="order.status === 'PENDING'"
          type="primary"
          size="small"
          :disabled="isPayExpired(order.payExpireAt, props.payNow)"
          @click="emit('detail', order)"
        >
          {{ t('dashboard.goToPay') }}
        </el-button>
        <el-button v-if="order.status === 'PENDING'" size="small" @click="emit('edit', order)">
          {{ t('common.edit') }}
        </el-button>
        <el-button v-if="canDelete(order)" type="danger" size="small" @click="emit('delete', order)">
          {{ t('orderDetail.deleteOrder') }}
        </el-button>
        <el-button v-if="canCancel(order)" type="warning" size="small" @click="emit('cancel', order)">
          {{ t('orderDetail.cancelOrder') }}
        </el-button>
        <el-button
          v-if="order.status === 'CANCELLED'"
          type="primary"
          size="small"
          :loading="recreatingOrderId === String(order.id)"
          @click="emit('recreate', order)"
        >
          {{ t('dashboard.recreate') }}
        </el-button>
      </div>
    </article>
  </div>
</template>

<style scoped lang="scss">
@use '../../styles/order-shared.scss' as orderShared;

@include orderShared.status-pill;

.mall-order-mobile-list {
  display: none;
}

@media (max-width: 768px) {
  .mall-order-mobile-list {
    display: flex;
    flex-direction: column;
    gap: 10px;
    margin-top: 12px;
  }
}

.mall-order-mobile {
  min-width: 0;
  padding: 12px;
  border: 1px solid #e5e7eb;
  border-radius: 12px;
  background: #fff;

  &__head {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }

  &__check {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 44px;
    height: 44px;
    flex-shrink: 0;

    input {
      width: 18px;
      height: 18px;
    }
  }

  &__no {
    flex: 1;
    min-width: 0;
    padding: 0;
    border: 0;
    background: transparent;
    color: #1d4ed8;
    font-size: 14px;
    font-weight: 700;
    text-align: left;
    word-break: break-all;
    cursor: pointer;
  }

  &__meta,
  &__sku,
  &__amount {
    margin: 0 0 6px;
    min-width: 0;
    word-break: break-word;
  }

  &__meta {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 10px;
    color: #64748b;
    font-size: 13px;
  }

  &__sku {
    color: #0f172a;
    font-size: 14px;
  }

  &__amount {
    color: #0f172a;
    font-size: 16px;
    font-weight: 700;
  }

  &__actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;

    :deep(.el-button) {
      margin-left: 0;
      min-height: 36px;
    }
  }
}

.mall-order-mobile .status-pill {
  flex-shrink: 0;
  max-width: 42%;
}
</style>
