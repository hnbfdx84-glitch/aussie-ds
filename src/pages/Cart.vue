<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Delete, ShoppingCart } from '@element-plus/icons-vue'
import { useCartStore, persistCart } from '@/stores/cart'
import { createOrder } from '@/api/orders'
import { checkIsDistributor } from '@/api/auth'
import type { CartItem, ShippingAddress } from '@/types/order'
import CartCheckoutDialog from '@/components/cart/CartCheckoutDialog.vue'
import { useI18n } from 'vue-i18n'
import { productSeoLocation } from '@/utils/seoLinks'
import {
  isCartItemDelisted,
  isCartItemOutOfStock,
  isCartItemUnavailable,
  resolveCartItemStock,
} from '@/utils/cartAvailability'
import { formatOrderPrice } from '@/utils/orderPrice'

const { t } = useI18n()
const router = useRouter()
const cartStore = useCartStore()

const checkoutVisible = ref(false)
const submitting = ref(false)
const selectedIds = ref<number[]>([])

interface CheckoutSubmitPayload {
  shippingAddress: ShippingAddress
  buyerMessage?: string
  deliveryType: 0 | 1
  presale: 0 | 1
  plan_ship_date?: string
  last_deliver_time?: string
  third_buyer_id?: string
}

const cartRows = computed(() =>
  cartStore.items.map((item) => {
    const delisted = isCartItemDelisted(item)
    const outOfStock = isCartItemOutOfStock(item)
    const unavailable = delisted || outOfStock
    const stock = resolveCartItemStock(item)
    const quantity = item.quantity ?? item.qty ?? 1
    return {
      item,
      delisted,
      outOfStock,
      unavailable,
      qtyMax: unavailable ? Math.max(1, quantity) : Math.max(1, stock ?? 999),
    }
  }),
)

const selectableItems = computed(() =>
  cartRows.value.filter((row) => row.item.id !== null && !row.unavailable).map((row) => row.item),
)

const allSelected = computed({
  get: () => {
    const ids = selectableItems.value.map((i) => i.id as number)
    return ids.length > 0 && ids.every((id) => selectedIds.value.includes(id))
  },
  set: (val: boolean) => {
    allselect(val)
  },
})

const selectedItems = computed(() =>
  cartRows.value
    .filter((row) => row.item.id !== null && selectedIds.value.includes(row.item.id as number) && !row.unavailable)
    .map((row) => row.item),
)

const selectAllIndeterminate = computed(
  () => selectedIds.value.length > 0 && !allSelected.value,
)

const selectedTotal = computed(() =>
  selectedItems.value.reduce((s, i) => s + (i.price ?? 0) * (i.quantity ?? 1), 0),
)

function itemCurrency(item: CartItem) {
  const code = item.currency?.trim()
  return code || 'AUD'
}

const selectedCurrency = computed(() => {
  const codes = [...new Set(selectedItems.value.map(itemCurrency))]
  return codes[0] || 'AUD'
})

function formatPrice(amount: number, currency = selectedCurrency.value) {
  const value = Number(amount)
  return formatOrderPrice(Number.isFinite(value) ? value : 0, currency)
}

function formatItemPrice(item: CartItem, amount: number) {
  return formatPrice(amount, itemCurrency(item))
}

function productLocation(item: CartItem) {
  return productSeoLocation({
    id: item.mId ?? item.sku,
    sku: item.sku,
    name: item.name,
  })
}

function toMoney(value: unknown) {
  const num = Number(value)
  if (!Number.isFinite(num)) return 0
  return Number(num.toFixed(2))
}

function allselect(checked: boolean) {
  const nextIds: number[] = []
  for (const item of cartStore.items) {
    if (item.id === null || isCartItemUnavailable(item)) {
      item.selected = 0
      continue
    }
    item.selected = checked ? 1 : 0
    if (checked) nextIds.push(item.id)
  }
  selectedIds.value = nextIds
  persistCart(cartStore.items)
}

function toggleSelect(item: CartItem, checked: boolean) {
  if (item.id === null) {
    ElMessage.warning(t('cart.missingLineId'))
    return
  }
  if (checked && isCartItemUnavailable(item)) return
  if (checked) {
    if (!selectedIds.value.includes(item.id)) {
      selectedIds.value.push(item.id)
    }
  } else {
    selectedIds.value = selectedIds.value.filter((id) => id !== item.id)
  }
  item.selected = checked ? 1 : 0
  persistCart([item])
  initSelection()
}

async function confirmRemoveItem(itemId: number) {
  try {
    await ElMessageBox.confirm(t('cart.deleteConfirm'), t('common.tip'), {
      confirmButtonText: t('common.confirm'),
      cancelButtonText: t('common.cancel'),
      type: 'warning',
    })
    cartStore.removeItem(itemId)
  } catch {
    // 用户取消了删除操作，不做任何事情
  }
}

function initSelection() {
  selectedIds.value = cartStore.items
    .filter((e) => e.selected === 1 && e.id !== null && !isCartItemUnavailable(e))
    .map((i) => i.id as number)
}

initSelection()

watch(
  () => cartStore.items.map((i) => `${i.id}:${i.saleStatus}:${i.stock}:${i.stockQuantity}:${i.totalStock}`).join('|'),
  () => {
    selectedIds.value = selectedIds.value.filter((id) => {
      const item = cartStore.items.find((i) => i.id === id)
      return item != null && !isCartItemUnavailable(item)
    })
    if (!selectedIds.value.length && cartStore.items.length) initSelection()
  },
)

async function onCheckout() {
  if (!selectedItems.value.length) {
    ElMessage.warning(t('cart.pleaseSelectItems'))
    return
  }
  // 校验用户类型：仅分销商可下单，管理员等非分销商账号拦截
  if (!(await checkIsDistributor())) {
    ElMessage.warning(t('cart.distributorOnly'))
    return
  }
  checkoutVisible.value = true
}

async function submitOrder(checkoutPayload: CheckoutSubmitPayload) {
  submitting.value = true
  try {
    const order = await createOrder({
      items: selectedItems.value.map((i) => ({
        productId: i.productId,
        sku: i.sku,
        skuTitle: i.name,
        quantity: i.quantity ?? 1,
        price: toMoney(i.price ?? 0),
        salePrice: toMoney(i.price ?? 0),
        discount: toMoney(0),
        taxFee: toMoney(0),
        platformFee: toMoney(0),
        salesFreight: toMoney(0),
        orderAmount: toMoney((i.price ?? 0) * (i.quantity ?? 1)),
        currency: itemCurrency(i),
      })),
      ...checkoutPayload,
    })
    selectedItems.value.forEach((i) => {
      if (i.id !== null) {
        cartStore.removeItem(i.id)
      }
    })
    checkoutVisible.value = false
    const detailOrderId =
      order && typeof order === 'object'
        ? String((order as { orderId?: unknown }).orderId ?? '')
        : ''
    ElMessage.success(t('cart.orderCreated'))
    if (!detailOrderId) {
      void router.push({ name: 'Orders' })
      return
    }
    void router.push({ name: 'OrderDetail', params: { id: detailOrderId } })
  } catch (error: unknown) {
    const err = error as {
      message?: string
      response?: {
        data?: {
          message?: string
          msg?: string
        }
      }
    }
    const errorMessage =
      err?.response?.data?.message ||
      err?.response?.data?.msg ||
      err?.message ||
        t('cart.orderCreateFailed') + t('common.retryLater')
    ElMessage.error(errorMessage)
  } finally {
    submitting.value = false
  }
}

async function clearCart() {
  try {
    await ElMessageBox.confirm(t('cart.clearCartConfirm'), t('common.tip'), {
      confirmButtonText: t('common.confirm'),
      cancelButtonText: t('common.cancel'),
      type: 'warning',
    })
    cartStore.clear()
    selectedIds.value = []
  } catch {
    // 用户取消了操作，不做任何事情
  }
}
</script>

<template>
  <div class="cart-page">
    <div class="container cart-page__inner">
      <div class="cart-page__panel">
        <div class="cart-page__head">
          <div class="cart-page__title-wrap">
            <h1>{{ t('cart.title') }}</h1>
            <span v-if="cartStore.totalCount" class="cart-page__count">
              {{ cartStore.totalCount }} {{ t('cart.itemCount') }}
            </span>
          </div>
        </div>

        <div v-if="cartStore.isEmpty" class="cart-page__empty">
          <el-empty :description="t('cart.empty')">
            <template #image>
              <div class="cart-page__empty-icon">
                <el-icon :size="48"><ShoppingCart /></el-icon>
              </div>
            </template>
            <el-button type="primary" @click="router.push({ name: 'Products' })">
              {{ t('cart.browseProducts') }}
            </el-button>
          </el-empty>
        </div>

        <template v-else>
          <div class="cart-page__toolbar">
            <el-checkbox
              :model-value="allSelected"
              :indeterminate="selectAllIndeterminate"
              :disabled="!selectableItems.length"
              @change="(v: boolean) => allselect(v)"
            >
              {{ t('cart.selectAll') }}
            </el-checkbox>
            <el-button link type="danger" @click="clearCart">{{ t('cart.clearCart') }}</el-button>
          </div>


          <div class="cart-page__list">
            <div
              v-for="row in cartRows"
              :key="row.item.id ?? row.item.lineId ?? `${row.item.productId}-${row.item.sku ?? ''}`"
              class="cart-row"
              :class="{
                'cart-row--disabled': row.unavailable,
                'cart-row--selected': row.item.id !== null && selectedIds.includes(row.item.id) && !row.unavailable,
              }"
            >
              <div class="cart-row__check">
                <el-checkbox
                  :model-value="row.item.id !== null && selectedIds.includes(row.item.id) && !row.unavailable"
                  :disabled="row.unavailable"
                  @change="(v: boolean) => toggleSelect(row.item, v)"
                />
              </div>

              <div class="cart-row__product">
                <RouterLink
                  :to="productLocation(row.item)"
                  class="cart-row__img-link"
                  :class="{ 'is-disabled': row.unavailable }"
                >
                  <el-image
                    :src="row.item.imageUrl"
                    fit="cover"
                    class="cart-row__img"
                    :class="{ 'cart-row__img--disabled': row.unavailable }"
                  />
                </RouterLink>
                <div class="cart-row__info">
                  <RouterLink
                    :to="productLocation(row.item)"
                    class="cart-row__name"
                    :class="{ 'is-disabled': row.unavailable }"
                  >
                    {{ row.item.name }}
                  </RouterLink>
                  <p
                    v-if="row.item.variantSpecs"
                    class="cart-row__meta"
                    :class="{ 'is-disabled': row.unavailable }"
                  >
                    {{ row.item.variantSpecs }}
                  </p>
                  <p
                    v-if="row.item.sku"
                    class="cart-row__meta cart-row__sku"
                    :class="{ 'is-disabled': row.unavailable }"
                  >
                    SKU: {{ row.item.sku }}
                  </p>
                  <div class="cart-row__price-line">
                    <strong :class="{ 'is-disabled': row.unavailable }">
                      {{ formatItemPrice(row.item, row.item.price ?? 0) }}
                    </strong>
                    <span v-if="row.delisted" class="cart-row__status-tag">{{ t('cart.soldOut') }}</span>
                    <span v-else-if="row.outOfStock" class="cart-row__status-tag">{{ t('cart.outOfStock') }}</span>
                  </div>
                </div>
              </div>



              <div class="cart-row__qty">
                <span class="cart-row__mobile-label">{{ t('cart.quantity') }}</span>
                <el-input-number
                  :model-value="row.item.quantity ?? row.item.qty ?? 1"
                  :min="1"
                  :max="row.qtyMax"
                  :disabled="row.unavailable"
                  controls-position="right"
                  @update:model-value="(val: number | undefined) => {
                    const newQty = val ?? 1
                    cartStore.updateQuantity(row.item, newQty)
                  }"
                />
              </div>

              <div
                class="cart-row__subtotal"
                :class="{ 'is-disabled': row.unavailable }"
              >
                <span class="cart-row__mobile-label">{{ t('cart.subtotal') }}</span>
                <strong>{{ formatItemPrice(row.item, (row.item.price ?? 0) * (row.item.quantity ?? 1)) }}</strong>
              </div>

              <div class="cart-row__action">
                <el-button
                  link
                  type="danger"
                  :icon="Delete"
                  @click="row.item.id !== null && confirmRemoveItem(row.item.id)"
                >
                  {{ t('cart.delete') }}
                </el-button>
              </div>
            </div>
          </div>
        </template>
      </div>

      <div v-if="!cartStore.isEmpty" class="cart-page__footer">
        <div class="cart-page__footer-left">
          <span class="cart-page__footer-summary">
           {{ t('cart.total') }}：<strong class="cart-page__total">{{ formatPrice(selectedTotal) }}</strong>
          </span>
        </div>
        <el-button
          type="primary"
          size="large"
          class="cart-page__checkout-btn"
          :disabled="!selectedItems.length"
          @click="onCheckout"
        >
          {{ t('cart.checkout') }}
        </el-button>
      </div>
    </div>

    <CartCheckoutDialog
      v-model="checkoutVisible"
      :submitting="submitting"
      :selected-total="selectedTotal"
      :freight-items="selectedItems.map((item) => ({
        logiCode: item.logiCode,
        quantity: item.quantity ?? item.qty ?? 1,
      }))"
      :format-price="formatPrice"
      @submit="submitOrder"
    />
  </div>
</template>

<style scoped lang="scss">
.cart-page {
  background: #f9fafb;
  padding: 32px 0 120px;
  min-height: calc(100vh - 160px);

  &__inner {
    padding: 0 16px;
  }

  &__panel {
    border: 1px solid #e5e7eb;
    border-radius: 12px;
    background: #fff;
    box-shadow: 0 2px 10px rgba(15, 23, 42, 0.06);
    overflow: hidden;
  }

  &__head {
    padding: 18px 20px 14px;
  }

  &__title-wrap {
    display: flex;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
  }

  &__head h1 {
    margin: 0;
    color: var(--primary-blue);
    font-size: var(--font-size-lg);
    font-weight: 700;
    line-height: 1.2;
  }

  &__count {
    display: inline-flex;
    align-items: center;
    height: 26px;
    padding: 0 12px;
    border-radius: 999px;
    background: rgba(40, 38, 199, 0.08);
    color: var(--primary-blue);
    font-size: var(--font-size-xs);
    font-weight: 600;
  }

  &__subtitle {
    margin: 8px 0 0;
    color: #64748b;
    font-size: var(--font-size-xs);
  }

  &__empty {
    padding: 48px 20px 56px;
  }

  &__empty-icon {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 88px;
    height: 88px;
    margin: 0 auto;
    border-radius: 50%;
    background: linear-gradient(
      135deg,
      rgba(40, 38, 199, 0.1),
      rgba(70, 86, 228, 0.08)
    );
    color: var(--primary-blue);
  }

  &__toolbar {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 12px 20px;
    border-bottom: 1px solid #edf1f7;
  }



  &__col-subtotal,
  &__col-action {
    text-align: center;
  }

  &__list {
    display: flex;
    flex-direction: column;
  }

  &__footer {
    position: sticky;
    bottom: 16px;
    z-index: 20;
    margin-top: 16px;
    display: flex;
    align-items: center;
    justify-content: right;
    gap: 16px;
    padding: 14px 20px;
    border: 1px solid #e5e7eb;
    border-radius: 12px;
    background: rgba(255, 255, 255, 0.96);
    box-shadow: 0 8px 28px rgba(15, 23, 42, 0.1);
    backdrop-filter: blur(8px);
  }

  &__footer-left {
    display: flex;
    align-items: center;
    gap: 16px;
    min-width: 0;
    flex-wrap: wrap;
  }

  &__footer-summary {
    color: #334155;
    font-size: var(--font-size-sm);
  }

  &__total {
    margin-left: 6px;
    color: var(--primary-blue);
    font-family: var(--font-sans);
    font-size: var(--font-size-price-lg);
    font-weight: 700;
    line-height: 1.15;
  }

  &__checkout-btn {
    min-width: 132px;
    font-weight: 600;
  }
}

.cart-row {
  display: grid;
  grid-template-columns: 44px minmax(0, 1fr) 140px 120px 88px;
  gap: 12px;
  align-items: center;
  padding: 16px 20px;
  border-bottom: 1px solid #f1f5f9;
  transition: background-color 0.2s ease;

  &:last-child {
    border-bottom: none;
  }

  &:hover {
    background: #fafbff;
  }



  &--disabled {
    background: #f8fafc;

    &:hover {
      background: #f8fafc;
    }

    .cart-row__img {
      filter: grayscale(100%);
      opacity: 0.65;
    }

    .cart-row__check {
      pointer-events: none;
      opacity: 0.55;
    }

    :deep(.el-input-number) {
      opacity: 0.55;
    }
  }

  &__check {
    display: flex;
    justify-content: center;
  }

  &__product {
    display: flex;
    align-items: flex-start;
    gap: 14px;
    min-width: 0;
  }

  &__img-link {
    display: block;
    flex-shrink: 0;
    line-height: 0;

    &.is-disabled {
      pointer-events: none;
      cursor: default;
    }
  }

  &__img {
    width: 84px;
    height: 84px;
    border-radius: 10px;
    border: 1px solid #e8edf3;
    background: #f8fafc;
    cursor: pointer;
    overflow: hidden;
    transition: border-color 0.2s ease, box-shadow 0.2s ease;

    &:hover {
      border-color: rgba(40, 38, 199, 0.35);
      box-shadow: 0 4px 12px rgba(40, 38, 199, 0.12);
    }

    &--disabled {
      filter: grayscale(100%);
      opacity: 0.65;
      cursor: default;
      pointer-events: none;
    }
  }

  &__info {
    min-width: 0;
    flex: 1;
  }

  &__name {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    margin: 0;
    padding: 0;
    border: none;
    background: transparent;
    text-decoration: none;
    color: var(--text-primary);
    font-size: var(--font-size-sm);
    font-weight: 600;
    line-height: 1.45;
    text-align: left;
    cursor: pointer;
    transition: color 0.2s ease;

    &:hover {
      color: var(--primary-blue);
    }

    &.is-disabled {
      color: #94a3b8;
      text-decoration: line-through;
      cursor: default;
      pointer-events: none;
    }
  }

  &__meta {
    margin: 6px 0 0;
    color: #64748b;
    font-size: var(--font-size-xs);
    line-height: 1.4;

    &.is-disabled {
      color: #94a3b8;
      text-decoration: line-through;
    }
  }

  &__sku {
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  }

  &__price-line {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 8px;

    strong {
      color: var(--primary-blue);
      font-family: var(--font-sans);
      font-size: var(--font-size-price-sm);
      font-weight: 600;
      line-height: 1.2;

      &.is-disabled {
        color: #94a3b8;
        text-decoration: line-through;
      }
    }
  }

  &__status-tag {
    display: inline-flex;
    align-items: center;
    height: 22px;
    padding: 0 8px;
    border-radius: 6px;
    background: #e2e8f0;
    color: #64748b;
    font-size: 12px;
    font-weight: 600;
  }

  &__qty {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;

    :deep(.el-input-number) {
      width: 118px;
    }
  }

  &__subtotal {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    text-align: center;

    strong {
      color: var(--text-primary);
      font-family: var(--font-sans);
      font-size: var(--font-size-price-md);
      font-weight: 700;
      line-height: 1.2;
    }

    &.is-disabled strong {
      color: #94a3b8;
      text-decoration: line-through;
    }
  }

  &__action {
    display: flex;
    justify-content: center;
  }

  &__mobile-label {
    display: none;
    color: #94a3b8;
    font-size: 12px;
  }
}

@media (max-width: 992px) {

  .cart-row {
    grid-template-columns: 40px minmax(0, 1fr) 120px 100px 72px;

    &__img {
      width: 72px;
      height: 72px;
    }

    &__qty :deep(.el-input-number) {
      width: 108px;
    }
  }
}

@media (max-width: 768px) {
  .cart-page {
    padding-bottom: 140px;

    &__head {
      padding: 16px;
    }

    &__toolbar {
      padding: 12px 16px;
    }


    &__footer {
      bottom: 8px;
      flex-direction: column;
      align-items: stretch;
      padding: 12px 14px;
    }

    &__footer-left {
      justify-content: space-between;
    }

    &__footer-summary {
      font-size: var(--font-size-xs);
    }

    &__total {
      font-size: var(--font-size-md);
    }

    &__checkout-btn {
      width: 100%;
    }
  }

  .cart-row {
    grid-template-columns: 28px minmax(0, 1fr);
    grid-template-areas:
      'check product'
      'check qty'
      'check subtotal'
      'check action';
    gap: 10px 12px;
    padding: 14px 16px;
    align-items: start;

    &__check {
      grid-area: check;
      padding-top: 28px;
    }

    &__product {
      grid-area: product;
    }

    &__qty {
      grid-area: qty;
      flex-direction: row;
      justify-content: space-between;
      width: 100%;
    }

    &__subtotal {
      grid-area: subtotal;
      flex-direction: row;
      justify-content: space-between;
      width: 100%;
      text-align: left;
    }

    &__action {
      grid-area: action;
      justify-content: flex-end;
    }

    &__mobile-label {
      display: inline;
    }

    &__img {
      width: 64px;
      height: 64px;
      border-radius: 8px;
    }
  }
}
</style>
