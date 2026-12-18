<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ElDialog, ElCard, ElMessage } from 'element-plus'
import {CopyDocument, Edit} from '@element-plus/icons-vue'
import AdminStatusTag from '@/admin-console/components/AdminStatusTag.vue'
import OrderLogTimeline from '@/components/order/OrderLogTimeline.vue'
import Track718MoreDrawer from '@/components/order/Track718MoreDrawer.vue'
import type { Fulfillment, Order } from '@/types/order'
import { formatOrderPrice as formatOrderPriceByCurrency, calcItemPayableAmount, hasPositiveAmount } from '@/utils/orderPrice'
import { getOrderStatusDisplay } from '@/utils/orderStatusDisplay'
import { formatTrack718Time, getTrack718StatusText, getTrack718StatusTone } from '@/utils/track718'
import { copyToClipboard } from '@/utils/clipboard'
import PayCountdown from '@/components/order/PayCountdown.vue'

import { useI18n } from 'vue-i18n'
import { tInLocale } from '@/i18n'
import type { Locale } from '@/i18n/types'

interface Props {
  visible: boolean
  order: Order | null
  /** 日志接口来源：admin 全量 / mall 仅公开 */
  logSource?: 'admin' | 'mall'
}

interface Emits {
  (e: 'update:visible', value: boolean): void
  (e: 'edit', order: Order): void
  (e: 'pay-expired'): void
}

const props = withDefaults(defineProps<Props>(), {
  logSource: 'admin',
})
const emit = defineEmits<Emits>()

const { t: i18nT, locale } = useI18n()
const uiLocale = computed<Locale>(() => (props.logSource === 'admin' ? 'zh-CN' : (locale.value === 'en-US' ? 'en-US' : 'zh-CN')))

function t(key: string, named?: Record<string, unknown>) {
  if (props.logSource === 'admin') {
    return tInLocale(key, 'zh-CN', named)
  }
  return named ? i18nT(key, named) : i18nT(key)
}

const track718DrawerVisible = ref(false)
const track718TrackingNumber = ref('')

const dialogVisible = computed({
  get: () => props.visible,
  set: (value) => emit('update:visible', value),
})

watch(dialogVisible, (visible) => {
  if (!visible) {
    track718DrawerVisible.value = false
  }
})

const logOrderId = computed(() => {
  if (!props.order) return ''
  return String(props.order.orderId || props.order.id || '')
})

function formatDate(iso?: string) {
  if (!iso) return '—'
  const date = new Date(iso)
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  const seconds = String(date.getSeconds()).padStart(2, '0')
  return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`
}

function formatOrderPrice(amount: number, currency?: string) {
  return formatOrderPriceByCurrency(amount, currency || 'AUD')
}

function payStatusText(status: Order['payStatus']) {
  if (status === 'SUCCESS' || status === '1') return t('orderDetail.payStatusPaid')
  if (status === 'FAILED' || status === '2') return t('orderDetail.payStatusFailed')
  if (status === 'CLOSED' || status === '3') return t('orderDetail.payStatusClosed')
  return t('orderDetail.payStatusUnpaid')
}

function refundStatusText(status: Order['refundStatus']) {
  if (!status || status === 'NONE' || status === '0') return t('orderDetail.refundStatusNone')
  if (status === 'FULL' || status === '2') return t('orderDetail.refundStatusFull')
  if (status === 'PARTIAL' || status === '1') return t('orderDetail.refundStatusPartial')
  return t('orderDetail.refundStatusNone')
}


function itemShippingStatusText(item: Order['items'][number]) {
  if (item.cancelFlag === true || item.cancelFlag === 1 || item.cancelFlag === '1') return t('orderDetail.shippingCancelled')
  const status = item.shippingStatus
  if (status === true || status === 1 || status === '1') return t('orderDetail.shippingShipped')
  if (status === false || status === 0 || status === '0') return t('orderDetail.shippingUnshipped')
  return t('orderDetail.shippingUnshipped')
}

function itemCancelledQty(item: Order['items'][number]) {
  const qty = Number(item.cancelledQty ?? 0)
  return Number.isFinite(qty) && qty > 0 ? Math.floor(qty) : 0
}

function itemShippingStatusClass(item: Order['items'][number]) {
  const text = itemShippingStatusText(item)
  if (text === t('orderDetail.shippingCancelled')) return 'is-cancelled'
  return text === t('orderDetail.shippingShipped') ? 'is-shipped' : 'is-unshipped'
}

function fulfillmentPackageLabel(fulfillment: Fulfillment, index: number) {
  return fulfillment.packageId || fulfillment.trackId || index + 1
}

function fulfillmentStatusText(fulfillment: Fulfillment) {
  return getTrack718StatusText(
    fulfillment.track718LastStatusCode,
    fulfillment.track718LastStatus,
    props.logSource === 'admin' ? 'zh-CN' : uiLocale.value,
  )
}

function openTrack718More(fulfillment: Fulfillment) {
  const trackingNumber = fulfillment.trackingNumber?.trim()
  if (!trackingNumber) {
    ElMessage.warning(t('orderDetail.noTrackingNumberForTrack'))
    return
  }
  track718TrackingNumber.value = trackingNumber
  track718DrawerVisible.value = true
}

const orderDisplayNo = computed(() => {
  if (!props.order) return ''
  return props.order.orderId || `DSO-${props.order.id}`
})

const orderStatusLabel = computed(() => {
  if (!props.order) return ''
  return getOrderStatusDisplay(String(props.order.status || ''), uiLocale.value).label
})

const totalFreight = computed(() => {
  if (!props.order) return 0
  if (props.order.totalSalesFreight != null && Number.isFinite(Number(props.order.totalSalesFreight))) {
    return Number(props.order.totalSalesFreight)
  }
  if (props.order.freight != null && Number.isFinite(Number(props.order.freight))) {
    return Number(props.order.freight)
  }
  return (props.order.items ?? []).reduce((sum, item) => sum + Number(item.salesFreight ?? 0), 0)
})

const itemCount = computed(() => props.order?.items?.length ?? 0)

const canEdit = computed(() => {
  const status = String(props.order?.status || '')
  return status === 'PENDING' || status === '0'
})

const isOrderCancelled = computed(() => {
  const status = String(props.order?.status || '')
  return status === 'CANCELLED' || status === '5'
})

async function copyText(value?: string | null, label = 'content') {
  const content = String(value ?? '').trim()
  if (!content) {
    ElMessage.warning(t('orderDetail.copyEmpty', { label }))
    return
  }
  try {
    await copyToClipboard(content)
    ElMessage.success(t('orderDetail.copied', { label }))
  } catch {
    ElMessage.error(t('orderDetail.copyFailed'))
  }
}
</script>

<template>
  <ElDialog 
    v-model="dialogVisible"
    :title="t('orderDetail.orderDetailTitle')"
    width="92vw"
    top="3vh"
    :close-on-click-modal="true"
    class="order-detail-dialog"
    destroy-on-close
  >
    <div v-if="order" class="order-detail-container" :class="{ 'is-en': uiLocale === 'en-US' }">
      <div class="order-detail-main">
      <div class="detail-top-grid">
          <!-- 订单信息卡片 -->
          <ElCard shadow="never" class="detail-card">
            <template #header>
              <div class="card-header colored-header order-header">
                <span class="header-icon">📦</span>
                <span class="card-title">{{ t('orderDetail.orderInfo') }}</span>
              </div>
            </template>
            <div class="card-content">
              <div class="info-list">
                <div v-if="orderDisplayNo" class="info-row">
                  <span class="label">{{ t('orderDetail.orderNo') }}</span>
                  <span class="value">
                    {{ orderDisplayNo }}
                    <el-button
                      link
                      type="primary"
                      size="small"
                      :icon="CopyDocument"
                      :title="t('orderDetail.copyOrderId')"
                      @click.stop="copyText(orderDisplayNo, t('orderDetail.copyOrderId'))"
                    />
                  </span>
                </div>
                <div v-if="orderStatusLabel" class="info-row">
                  <span class="label">{{ t('orderDetail.orderStatus') }}</span>
                  <span class="value">
                    <AdminStatusTag :text="orderStatusLabel" />
                  </span>
                </div>
                <div v-if="logSource === 'admin' && order.salesChannel" class="info-row">
                  <span class="label">{{ t('orderDetail.salesChannel') }}</span>
                  <span class="value">{{ order.salesChannel }}</span>
                </div>
                <div v-if="logSource === 'admin' && order.distributorName" class="info-row">
                  <span class="label">{{ t('orderDetail.distributor') }}</span>
                  <span class="value">{{ order.distributorName }}</span>
                </div>
                <div v-if="order.platformOrderId" class="info-row">
                  <span class="label">{{ t('orderDetail.platformOrderId') }}</span>
                  <span class="value">
                    {{ order.platformOrderId }}
                      <el-button
                          link
                          type="primary"
                          size="small"
                          :icon="CopyDocument"
                          :title="t('orderDetail.copyPlatformOrderId')"
                          @click.stop="copyText(order.platformOrderId, t('orderDetail.copyPlatformOrderId'))"
                      />
                  </span>
                </div>
                <div v-if="order.createTime || order.createdAt" class="info-row">
                  <span class="label">{{ t('orderDetail.orderTime') }}</span>
                  <span class="value">{{ formatDate(order.createTime) }}</span>
                </div>
                <div v-if="order.payExpireAt" class="info-row">
                  <span class="label">{{ t('dashboard.payCountdownLabel') }}</span>
                  <span class="value"><PayCountdown :expire-at="order.payExpireAt" @expired="emit('pay-expired')" /></span>
                </div>
                <div v-if="order.totalAmount" class="info-row">
                  <span class="label">{{ t('orderDetail.orderTotalAmount') }}</span>
                  <span class="value highlight amount-unified-text">{{ formatOrderPrice(order.totalAmount, order.currency) }}</span>
                </div>
                <div v-if="order.updateTime || order.updatedAt" class="info-row">
                  <span class="label">{{ t('orderDetail.updateTime') }}</span>
                  <span class="value">{{ formatDate(order.updateTime) }}</span>
                </div>
                <div class="info-row">
                  <span class="label">{{ t('orderDetail.totalFreight') }}</span>
                  <span class="value highlight amount-unified-text amount-freight-text">{{ formatOrderPrice(totalFreight, order.currency) }}</span>
                </div>
                <div v-if="order.totalPayAmount" class="info-row">
                  <span class="label">{{ t('orderDetail.paidAmount') }}</span>
                  <span class="value highlight amount-unified-text">{{ formatOrderPrice(order.totalPayAmount, order.currency) }}</span>
                </div>
                <div v-if="hasPositiveAmount(order.totalDiscount)" class="info-row">
                  <span class="label">{{ t('orderDetail.discount') }}</span>
                  <span class="value">{{ formatOrderPrice(order.totalDiscount, order.currency) }}</span>
                </div>
                <div v-if="hasPositiveAmount(order.totalTax)" class="info-row">
                  <span class="label">{{ t('orderDetail.tax') }}</span>
                  <span class="value">{{ formatOrderPrice(order.totalTax, order.currency) }}</span>
                </div>
                <div v-if="hasPositiveAmount(order.totalPlatformFee)" class="info-row">
                  <span class="label">{{ t('orderDetail.platformFee') }}</span>
                  <span class="value">{{ formatOrderPrice(order.totalPlatformFee, order.currency) }}</span>
                </div>
                <div v-if="order.currency" class="info-row">
                  <span class="label">{{ t('orderDetail.currency') }}</span>
                  <span class="value">{{ order.currency }}</span>
                </div>
                <div v-if="order.totalPayRefundAmount && order.totalPayRefundAmount > 0" class="info-row">
                  <span class="label">{{ t('orderDetail.refundAmount') }}</span>
                  <span class="value refund-highlight">{{ formatOrderPrice(order.totalPayRefundAmount, order.currency) }}</span>
                </div>
                <div class="info-row">
                  <span class="label">{{ t('orderDetail.tradeStatus') }}</span>
                  <span class="value">{{ payStatusText(order.payStatus) }} / {{ refundStatusText(order.refundStatus) }}</span>
                </div>
                <div v-if="order.payLog?.payName" class="info-row">
                  <span class="label">{{ t('orderDetail.payMethod') }}</span>
                  <span class="value">{{ order.payLog.payName }}</span>
                </div>
                <div v-if="logSource === 'admin' && order.payLog?.transactionId" class="info-row">
                  <span class="label">{{ t('orderDetail.transactionId') }}</span>
                  <span class="value">{{ order.payLog.transactionId }}</span>
                </div>
                <div v-if="hasPositiveAmount(order.couponDeduct)" class="info-row">
                  <span class="label">{{ t('orderDetail.couponDeduct') }}</span>
                  <span class="value">{{ formatOrderPrice(order.couponDeduct, order.currency) }}</span>
                </div>
                <div v-if="order.payRefundLog" class="info-row">
                  <span class="label">{{ t('orderDetail.refundOrderNo') }}</span>
                  <span class="value">{{ order.payRefundLog.refundSn || order.payRefundLog.refundId || '—' }}</span>
                </div>
                <div v-if="order.payRefundLog?.createTime" class="info-row">
                  <span class="label">{{ t('orderDetail.refundTime') }}</span>
                  <span class="value">{{ formatDate(order.payRefundLog.createTime) }}</span>
                </div>
                <div v-if="order.buyerMessage" class="info-row">
                  <span class="label">{{ t('orderDetail.buyerMessage') }}</span>
                  <span class="value">{{ order.buyerMessage }}</span>
                </div>
              </div>
            </div>
          </ElCard>

          <!-- 收货信息卡片 -->
          <ElCard shadow="never" class="detail-card">
            <template #header>
              <div class="card-header colored-header address-header">
                <span class="header-icon">📍</span>
                <span class="card-title">{{ t('orderDetail.addressInfo') }}</span>
                <el-button
                    v-if="canEdit"
                    class="header-edit-btn"
                    link
                    type="primary"
                    size="small"
                    :icon="Edit"
                    @click.stop="emit('edit', order)"
                >
                  {{ t('orderDetail.edit') }}
                </el-button>
              </div>
            </template>
            <div class="card-content">
              <div class="info-list">
                <div v-if="order.shippingAddress" class="info-row">
                  <span class="label">{{ t('orderDetail.receiver') }}</span>
                  <span class="value">
                    {{ order.shippingAddress.fullName || order.shippingAddress.name || `${order.shippingAddress.firstName || ''} ${order.shippingAddress.lastName || ''}`.trim() || '—' }}
                    <template v-if="order.shippingAddress.phone">({{ order.shippingAddress.phone }})</template>
                  </span>
                </div>
                <div v-if="order.shippingAddress?.email" class="info-row">
                  <span class="label">{{ t('orderDetail.email') }}</span>
                  <span class="value">{{ order.shippingAddress.email || '—' }}</span>
                </div>
                <div v-if="order.shippingAddress?.company" class="info-row">
                  <span class="label">{{ t('orderDetail.company') }}</span>
                  <span class="value">{{ order.shippingAddress.company }}</span>
                </div>
                <div v-if="order.shippingAddress?.street1" class="info-row">
                  <span class="label">{{ t('orderDetail.address1') }}</span>
                  <span class="value">{{ order.shippingAddress.street1 }}</span>
                </div>
                <div v-if="order.shippingAddress?.street2" class="info-row">
                  <span class="label">{{ t('orderDetail.address2') }}</span>
                  <span class="value">{{ order.shippingAddress.street2 }}</span>
                </div>
                <div v-if="order.shippingAddress?.city" class="info-row">
                  <span class="label">{{ t('orderDetail.city') }}</span>
                  <span class="value">{{ order.shippingAddress.city }}</span>
                </div>
                <div v-if="order.shippingAddress?.province" class="info-row">
                  <span class="label">{{ t('orderDetail.province') }}</span>
                  <span class="value">{{ order.shippingAddress.province }}</span>
                </div>
                <div v-if="order.shippingAddress?.zipcode" class="info-row">
                  <span class="label">{{ t('orderDetail.postcode') }}</span>
                  <span class="value">{{ order.shippingAddress.zipcode }}</span>
                </div>
                <div v-if="order.shippingAddress?.country || order.shippingAddress?.countryCode" class="info-row">
                  <span class="label">{{ t('orderDetail.country') }}</span>
                  <span class="value">
                    {{ order.shippingAddress.country || '—' }}
                    <template v-if="order.shippingAddress.countryCode">({{ order.shippingAddress.countryCode }})</template>
                  </span>
                </div>
              </div>
            </div>
          </ElCard>
        </div>

        <!-- 商品与物流详情卡片 -->
        <ElCard shadow="never" class="detail-card detail-card--full">
          <template #header>
            <div class="card-header colored-header product-header">
              <span class="header-icon">🛒</span>
              <span class="card-title">{{ t('orderDetail.productAndLogistics') }}</span>
              <span class="card-sub">{{ t('orderDetail.productCount', { count: itemCount }) }}</span>
            </div>
          </template>
          <div class="card-content">
            <div class="sku-detail-list">
              <div
                v-for="(item, index) in order.items"
                :key="`${item.lineOrderId}-${item.lineItemId ?? index}`"
                class="sku-detail-item"
              >
                <div class="sku-detail-item__product">
                  <div class="sku-detail-item__main-row">
                    <img
                      v-if="item.skuImageUrl || item.imageUrl"
                      :src="item.skuImageUrl || item.imageUrl"
                      :alt="item.skuTitle || item.name"
                      class="product-detail-image"
                    />
                    <div v-else class="no-image-placeholder">{{ t('orderDetail.noImage') }}</div>
                    <div class="sku-detail-info">
                      <div v-if="item.skuTitle || item.name" class="product-title">{{ item.skuTitle || item.name }}</div>
                      <div v-if="item.sku" class="product-sku">SKU: {{ item.sku }} × {{ item.quantity }}
                        <span v-if="!isOrderCancelled && itemCancelledQty(item)">（{{ t('orderDetail.cancelledQtyHint', { n: itemCancelledQty(item) }) }}）</span>
                      </div>
                      <div v-if="item.lineOrderId" class="product-line-order">
                        {{ t('orderDetail.subOrderId') }}: {{ item.lineOrderId }}
                        <el-button
                            link
                            type="primary"
                            size="small"
                            :icon="CopyDocument"
                            :title="t('orderDetail.copySubOrderId')"
                            @click.stop="copyText(item.lineOrderId, t('orderDetail.copySubOrderId'))"
                        />
                      </div>
                    </div>
                    <div class="sku-subtotal">
                      <span>{{ t('orderDetail.subtotal') }}</span>
                      <strong>{{ formatOrderPrice(calcItemPayableAmount(item), item.currency) }}</strong>
                    </div>
                  </div>

                  <div class="sku-price-grid">
                    <div v-if="item.salePrice !== undefined || item.price !== undefined || item.unitPrice !== undefined" class="price-item">
                      <span class="price-label">{{ t('orderDetail.unitPrice') }}</span>
                      <strong class="price-value">{{ formatOrderPrice(item.salePrice ?? item.price ?? item.unitPrice, item.currency) }}</strong>
                    </div>
                    <div class="price-item">
                      <span class="price-label">{{ t('orderDetail.quantity') }}</span>
                      <strong class="price-value">{{ item.quantity }}</strong>
                    </div>
                    <div v-if="hasPositiveAmount(item.discount)" class="price-item">
                      <span class="price-label">{{ t('orderDetail.discount') }}</span>
                      <strong class="price-value">{{ formatOrderPrice(item.discount, item.currency) }}</strong>
                    </div>
                    <div v-if="hasPositiveAmount(item.taxFee)" class="price-item">
                      <span class="price-label">{{ t('orderDetail.tax') }}</span>
                      <strong class="price-value">{{ formatOrderPrice(item.taxFee, item.currency) }}</strong>
                    </div>
                    <div v-if="hasPositiveAmount(item.platformFee)" class="price-item">
                      <span class="price-label">{{ t('orderDetail.platformFee') }}</span>
                      <strong class="price-value">{{ formatOrderPrice(item.platformFee, item.currency) }}</strong>
                    </div>
                    <div class="price-item">
                      <span class="price-label">{{ t('orderDetail.freight') }}</span>
                      <strong class="price-value amount-freight-text">{{ formatOrderPrice(item.salesFreight, item.currency) }}</strong>
                    </div>
                    <div v-if="item.payAmount" class="price-item">
                      <span class="price-label">{{ t('orderDetail.actualPaid') }}</span>
                      <strong class="price-value">{{ formatOrderPrice(item.payAmount, item.currency) }}</strong>
                    </div>
                    <div v-if="item.refundAmount" class="price-item">
                      <span class="price-label">{{ t('orderDetail.refund') }}</span>
                      <strong class="price-value refund-highlight">{{ formatOrderPrice(item.refundAmount, item.currency) }}</strong>
                    </div>
                  </div>
                </div>

                <div class="sku-detail-item__shipping">
                  <div class="fulfillment-title">
                    <span>{{ t('orderDetail.logisticsInfoShort') }}</span>
                    <span class="shipping-badge" :class="itemShippingStatusClass(item)">
                      {{ itemShippingStatusText(item) }}
                    </span>
                  </div>
                  <div v-if="item.fulfillments && item.fulfillments.length > 0" class="fulfillment-list">
                    <div
                      v-for="(fulfillment, fIndex) in item.fulfillments"
                      :key="fIndex"
                      class="fulfillment-item"
                    >
                      <div class="fulfillment-header">
                        <span>{{ t('orderDetail.packageLabel', { id: fulfillmentPackageLabel(fulfillment, fIndex) }) }}</span>
                        <el-button
                          v-if="fulfillment.trackingNumber"
                          link
                          type="primary"
                          size="small"
                          @click="openTrack718More(fulfillment)"
                        >
                          {{ t('orderDetail.viewMoreTrack') }}
                        </el-button>
                      </div>
                      <div v-if="fulfillment.trackingNumber" class="fulfillment-row">
                        <span class="fulfillment-label">{{ t('orderDetail.trackingNumber') }}</span>
                        <span class="fulfillment-value">
                          <a
                            v-if="fulfillment.trackingUrl"
                            class="fulfillment-tracking-link"
                            :href="fulfillment.trackingUrl"
                            target="_blank"
                            rel="noopener noreferrer"
                          >{{ fulfillment.trackingNumber }}</a>
                          <strong v-else>{{ fulfillment.trackingNumber }}</strong>
                          <el-button
                            link
                            type="primary"
                            size="small"
                            :icon="CopyDocument"
                            :title="t('orderDetail.copyTrackingNumber')"
                            @click.stop="copyText(fulfillment.trackingNumber, t('orderDetail.copyTrackingNumber'))"
                          />
                        </span>
                      </div>
                      <div v-if="fulfillment.carrierCode || fulfillment.carrierName" class="fulfillment-row">
                        <span class="fulfillment-label">{{ t('orderDetail.carrier') }}</span>
                        <span class="fulfillment-value">
                          <strong>{{ fulfillment.carrierName || fulfillment.carrierCode }}</strong>
                          <el-button
                            link
                            type="primary"
                            size="small"
                            :icon="CopyDocument"
                            :title="t('orderDetail.copyCarrier')"
                            @click.stop="copyText(fulfillment.carrierName || fulfillment.carrierCode, t('orderDetail.copyCarrier'))"
                          />
                        </span>
                      </div>
                      <div v-if="fulfillment.shippingService" class="fulfillment-row">
                        <span class="fulfillment-label">{{ t('orderDetail.shippingService') }}</span>
                        <span class="fulfillment-value">{{ fulfillment.shippingService }}</span>
                      </div>
                      <div v-if="fulfillment.createTime" class="fulfillment-row">
                        <span class="fulfillment-label">{{ t('orderDetail.shippingTime') }}</span>
                        <span class="fulfillment-value">{{ formatDate(fulfillment.createTime) }}</span>
                      </div>
                      <div v-if="fulfillmentStatusText(fulfillment)" class="fulfillment-row">
                        <span class="fulfillment-label">{{ t('orderDetail.logisticsStatus') }}</span>
                        <span class="fulfillment-value">
                          <strong
                            class="fulfillment-status"
                            :class="`is-${getTrack718StatusTone(fulfillment.track718LastStatusCode, fulfillment.track718LastStatus)}`"
                          >{{ fulfillmentStatusText(fulfillment) }}</strong>
                        </span>
                      </div>
                      <div v-if="fulfillment.track718FirstOnlineTime" class="fulfillment-row">
                        <span class="fulfillment-label">{{ t('orderDetail.firstOnlineTime') }}</span>
                        <span class="fulfillment-value">{{ formatTrack718Time(fulfillment.track718FirstOnlineTime) }}</span>
                      </div>
                      <div v-if="fulfillment.track718EstimatedDelivery" class="fulfillment-row">
                        <span class="fulfillment-label">{{ t('orderDetail.estimatedDelivery') }}</span>
                        <span class="fulfillment-value">{{ formatTrack718Time(fulfillment.track718EstimatedDelivery) }}</span>
                      </div>
                      <div v-if="fulfillment.track718DeliveredTime" class="fulfillment-row">
                        <span class="fulfillment-label">{{ t('orderDetail.deliveredTime') }}</span>
                        <span class="fulfillment-value">{{ formatTrack718Time(fulfillment.track718DeliveredTime) }}</span>
                      </div>
                    </div>
                  </div>
                  <div v-else class="no-fulfillment">
                    <p>{{ t('orderDetail.noLogisticsAlt') }}</p>
                  </div>
                </div>
              </div>
            </div>

            <!-- 订单总额 -->
            <div class="order-total-section">
              <div class="total-row">
                <span class="total-label">{{ t('orderDetail.orderTotal') }}</span>
                <strong class="total-value">{{ formatOrderPrice(order.totalAmount, order.currency) }}</strong>
              </div>
              <div v-if="order.totalPayAmount && order.totalPayAmount !== order.totalAmount" class="paid-row">
                {{ t('orderDetail.paidSuffix', { amount: formatOrderPrice(order.totalPayAmount, order.currency) }) }}
              </div>
              <div v-if="order.totalPayRefundAmount && order.totalPayRefundAmount > 0" class="refund-row">
                {{ t('orderDetail.refundSuffix', { amount: formatOrderPrice(order.totalPayRefundAmount, order.currency) }) }}
              </div>
            </div>
          </div>
        </ElCard>
      </div>

      <aside class="order-detail-aside">
        <ElCard shadow="never" class="detail-card detail-card--log">
          <template #header>
            <div class="card-header colored-header log-header">
              <span class="header-icon">📝</span>
              <span class="card-title">{{ t('orderDetail.operationLog') }}</span>
            </div>
          </template>
          <div class="card-content card-content--log">
            <OrderLogTimeline
              :order-id="logOrderId"
              :source="logSource"
              :active="dialogVisible && !!logOrderId"
            />
          </div>
        </ElCard>
      </aside>
    </div>
  </ElDialog>
  <Track718MoreDrawer
    v-model:visible="track718DrawerVisible"
    :order-id="String(order?.orderId || '')"
    :tracking-number="track718TrackingNumber"
    :source="logSource"
  />
</template>

<style scoped lang="scss">
/* 订单详情弹窗样式 */
.order-detail-container {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 300px;
  grid-template-rows: auto auto;
  gap: 10px 12px;
  align-items: stretch;

  &.is-en {
    .info-row .label::after,
    .fulfillment-label::after,
    .total-label::after {
      content: ':';
    }
  }
}

.order-detail-main {
  display: contents;
}

.order-detail-aside {
  grid-column: 2;
  grid-row: 1 / 3;
  min-width: 0;
  min-height: 0;
  position: relative;
  overflow: hidden;
}

.detail-card--log {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.detail-card--log :deep(.el-card__body) {
  flex: 1;
  min-height: 0;
  padding: 0;
  overflow: hidden;
}

.card-content--log {
  height: 100%;
  min-height: 0;
  overflow: auto;
  padding: 10px 12px;
}

@media (max-width: 960px) {
  .order-detail-container {
    grid-template-columns: 1fr;
    grid-template-rows: auto;
  }

  .detail-top-grid,
  .detail-card--full,
  .order-detail-aside {
    grid-column: 1;
    grid-row: auto;
  }

  .order-detail-aside {
    position: static;
    max-height: 360px;
  }

  .detail-card--log {
    position: relative;
    inset: auto;
    max-height: 360px;
  }
}

.detail-top-grid {
  grid-column: 1;
  grid-row: 1;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

@media (max-width: 720px) {
  .detail-top-grid {
    grid-template-columns: 1fr;
  }
}

.detail-card {
  border-radius: 8px;
  border: 1px solid #e2e8f0;
  overflow: hidden;
}

.detail-card--full {
  grid-column: 1;
  grid-row: 2;
  width: 100%;
  min-width: 0;
}

/* 彩色表头样式 */
:deep(.el-card__header) {
  padding: 0;
  border-bottom: none;
}

.colored-header {
  display: flex;
  align-items: center;
  padding: 8px 12px;
}

.header-icon {
  margin-right: 8px;
  font-size: 15px;
}

.card-title {
  font-size: 15px;
  font-weight: 600;
  color: white;
}

.header-edit-btn {
  margin-left: auto;
  color: #fff !important;
}

.card-sub {
  margin-left: auto;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.86);
}

/* 不同卡片的表头颜色 */
.order-header {
  background: linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%);
}

.address-header {
  background: linear-gradient(135deg, #10b981 0%, #059669 100%);
}

.product-header {
  background: linear-gradient(135deg, #8b5cf6 0%, #7c3aed 100%);
}

.log-header {
  background: linear-gradient(135deg, #0ea5e9 0%, #0284c7 100%);
}

.card-content {
  padding: 10px 12px;
}

/* 属性字段和值在同一列 */
.info-list {
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr) max-content minmax(0, 1fr);
  column-gap: 12px;
  row-gap: 8px;
}

.info-row {
  display: contents;
}

.info-row .label {
  width: 100%;
  font-size: 13px;
  color: #64748b;
  font-weight: 500;
  white-space: nowrap;
  text-align: right;
  line-height: 1.35;
  justify-self: stretch;

  &::after {
    content: '：';
  }
}

.info-row .value {
  font-size: 14px;
  color: #475569;
  font-weight: 500;
  min-width: 0;
  word-break: break-word;
}

.info-row .value.highlight {
  color: #2563eb;
  font-weight: 600;
  font-size: 15px;
}

.info-row .value.refund-highlight {
  color: #dc2626;
  font-weight: 600;
  font-size: 15px;
}

.amount-unified-text {
  color: #2563eb !important;
  font-weight: 600;
}

.amount-freight-text {
  color: #0d9488 !important;
}

/* SKU详情列表 */
.sku-detail-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.sku-detail-item {
  display: grid;
  grid-template-columns: minmax(0, 1.45fr) minmax(280px, 1fr);
  gap: 16px;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  padding: 14px;
  background: #f8fafc;
}

.sku-detail-item__product,
.sku-detail-item__shipping {
  min-width: 0;
}

.sku-detail-item__shipping {
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  background: #fff;
  padding: 12px;
}

.shipping-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 64px;
  height: 24px;
  padding: 0 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;

  &.is-shipped {
    color: #166534;
    background: #dcfce7;
    border: 1px solid #86efac;
  }

  &.is-unshipped {
    color: #475569;
    background: #f1f5f9;
    border: 1px solid #cbd5e1;
  }

  &.is-cancelled {
    color: #64748b;
    background: #f8fafc;
    border: 1px solid #cbd5e1;
  }
}

.sku-detail-item__main-row {
  display: grid;
  grid-template-columns: 80px minmax(0, 1fr) auto;
  gap: 12px;
  align-items: center;
  margin-bottom: 12px;
}

.product-detail-image {
  width: 80px;
  height: 80px;
  object-fit: cover;
  border-radius: 8px;
  border: 1px solid #e2e8f0;
}

.no-image-placeholder {
  width: 80px;
  height: 80px;
  border-radius: 8px;
  background: #f3f4f6;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #9ca3af;
  font-size: 12px;
  border: 1px solid #e2e8f0;
}

.sku-subtotal {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 96px;
  padding: 8px 10px;
  border: 1px solid #dbe7fb;
  border-radius: 8px;
  background: #f8fbff;

  span {
    font-size: 12px;
    color: #64748b;
  }

  strong {
    font-size: 16px;
    font-weight: 700;
    color: #1d4ed8;
    line-height: 1.2;
  }
}

.sku-detail-info {
  min-width: 0;
}

.product-title {
  font-size: 15px;
  font-weight: 600;
  color: #1e293b;
  margin-bottom: 6px;
  line-height: 1.4;
}

.product-sku,
.product-line-order {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 13px;
  color: #6b7280;
  margin-bottom: 2px;
}

/* 价格网格 */
.sku-price-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

.price-item {
  border: 1px solid #eceff5;
  border-radius: 6px;
  background: #fff;
  padding: 8px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.price-item-highlight {
  background: #eff6ff;
  border-color: #bfdbfe;
}

.price-label {
  color: #6b7280;
  font-size: 12px;
}

.price-value {
  color: #1f2937;
  font-size: 14px;
  font-weight: 600;
}

.price-item-highlight .price-value {
  color: #2563eb;
}

.price-value.refund-highlight {
  color: #dc2626;
}

.fulfillment-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 14px;
  font-weight: 600;
  color: #1f2937;
  margin-bottom: 10px;
}

.fulfillment-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.fulfillment-item {
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  gap: 6px 8px;
  padding: 10px 12px;
  background: #f8fafc;
  border: 1px solid #eef2f7;
  border-left: 3px solid #93c5fd;
  border-radius: 6px;
  min-width: 0;
}

.fulfillment-header {
  grid-column: 1 / -1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-weight: 600;
  color: #374151;
  margin-bottom: 2px;
  font-size: 13px;

  :deep(.el-button) {
    padding: 0;
    height: auto;
    line-height: 1.2;
    flex-shrink: 0;
  }
}

.fulfillment-row {
  display: contents;
}

.fulfillment-label {
  color: #6b7280;
  white-space: nowrap;
  text-align: right;
  width: 100%;
  justify-self: stretch;

  &::after {
    content: '：';
  }
}

.fulfillment-value {
  display: flex;
  align-items: center;
  gap: 4px;
  color: #1f2937;
  min-width: 0;
  word-break: break-word;

  strong {
    font-weight: 600;
  }
}

.fulfillment-tracking-link {
  color: #1d4ed8;
  font-weight: 600;
  text-decoration: none;
  word-break: break-word;

  &:hover {
    text-decoration: underline;
  }
}

.fulfillment-status {
  display: inline-flex;
  align-items: center;
  width: fit-content;
  padding: 0 8px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  line-height: 1.7;
  white-space: nowrap;
  color: #64748b;
  background: #f1f5f9;
  border: 1px solid #e2e8f0;

  &.is-success {
    color: #166534;
    background: #ecfdf3;
    border-color: #bbf7d0;
  }

  &.is-primary {
    color: #1d4ed8;
    background: #eff6ff;
    border-color: #bfdbfe;
  }

  &.is-warning {
    color: #9a3412;
    background: #fff7ed;
    border-color: #fed7aa;
  }

  &.is-danger {
    color: #b42318;
    background: #fef3f2;
    border-color: #fecdca;
  }
}

.no-fulfillment {
  text-align: center;
  padding: 24px 8px;
  color: #9ca3af;
  font-size: 13px;
}

/* 订单总额 */
.order-total-section {
  text-align: right;
  padding-top: 16px;
  border-top: 1px solid #e2e8f0;
  margin-top: 12px;
}

.total-row {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 16px;
}

.total-label {
  color: #475569;

  &::after {
    content: '：';
  }
}

.total-value {
  color: #2563eb;
  font-size: 20px;
  font-weight: 700;
}

.paid-row,
.refund-row {
  margin-left: 8px;
  font-size: 14px;
  color: #6b7280;
}

.refund-row {
  color: #dc2626;
  font-weight: 600;
}

@media (max-width: 1100px) {
  .sku-detail-item {
    grid-template-columns: 1fr;
  }

  .sku-detail-item__main-row {
    grid-template-columns: 80px minmax(0, 1fr);
  }

  .sku-subtotal {
    grid-column: 1 / -1;
  }
}

@media (max-width: 900px) {
  .detail-top-grid {
    grid-template-columns: 1fr;
  }

  .info-list {
    grid-template-columns: max-content minmax(0, 1fr);
  }

  .sku-price-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>

<style lang="scss">
.order-detail-dialog {
  max-width: 1600px;

  .el-dialog__body {
    overflow: visible;
  }
}
</style>
