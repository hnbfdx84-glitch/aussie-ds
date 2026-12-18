<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ElMessage } from 'element-plus'
import type { UploadProps } from 'element-plus'
import { InfoFilled, QuestionFilled, Tickets, UploadFilled } from '@element-plus/icons-vue'
import DashboardSidebar from '@/components/dashboard/DashboardSidebar.vue'
import FileViewer from '@/components/file/FileViewer.vue'
import { fetchOrderStatusSummary } from '@/api/orders'
import { useNoticeStore } from '@/stores/notice'
import {
  fetchMyCoupons,
  fetchMyRecharges,
  fetchMyWithdraws,
  fetchWalletLedgers,
  fetchPayoutAccount,
  fetchWalletSummary,
  submitRecharge,
  submitWithdraw,
  type PayoutAccount,
  type WalletCoupon,
  type WalletSummary,
} from '@/api/wallet'
import { displayCurrency } from '@/utils/currencyDisplay'
import { formatOrderPrice } from '@/utils/orderPrice'

const { t } = useI18n()
const noticeStore = useNoticeStore()
const pendingCount = ref(0)
const loading = ref(false)
const submittingRecharge = ref(false)
const submittingWithdraw = ref(false)
const rechargeVisible = ref(false)
const withdrawVisible = ref(false)
const summary = ref<WalletSummary | null>(null)
const siteCurrency = computed(() => summary.value?.currency || 'AUD')
const siteCurrencySymbol = computed(() => displayCurrency(siteCurrency.value))
const ledgers = ref<any[]>([])
const recharges = ref<any[]>([])
const withdraws = ref<any[]>([])
const walletTab = ref('coupons')
const recordsPanel = ref<HTMLElement | null>(null)
const coupons = ref<WalletCoupon[]>([])
const couponStatus = ref('AVAILABLE')
const couponPageNum = ref(1)
const couponPageSize = ref(10)
const couponTotal = ref(0)
const pageSizes = [10, 20, 50]
const rechargePageNum = ref(1)
const rechargePageSize = ref(10)
const rechargeTotal = ref(0)
const withdrawPageNum = ref(1)
const withdrawPageSize = ref(10)
const withdrawTotal = ref(0)
const ledgerPageNum = ref(1)
const ledgerPageSize = ref(10)
const ledgerTotal = ref(0)
const listStale = reactive({
  recharge: true,
  withdraw: true,
  ledgers: true,
  coupons: true,
})
const couponCountsReady = ref(false)
const availableCouponCount = computed(() => (
  couponCountsReady.value ? couponCounts.value.available : Number(summary.value?.couponAvailable ?? 0)
))
const couponCounts = ref({ available: 0, used: 0, expired: 0 })
const rechargeForm = reactive({
  amount: undefined as number | undefined,
  payerName: '',
  payerAccount: '',
  serialNo: '',
  voucherUrls: [] as string[],
})
const voucherUploading = ref(0)
const previewVisible = ref(false)
const previewIndex = ref(0)
const previewFiles = ref<string[]>([])
const withdrawForm = reactive({
  amount: undefined as number | undefined,
})
const payoutAccount = ref<PayoutAccount | null>(null)

async function loadCoupons() {
  const page = await fetchMyCoupons(couponStatus.value, couponPageNum.value, couponPageSize.value)
  coupons.value = page?.records || []
  couponTotal.value = Number(page?.total || 0)
  couponCounts.value = {
    available: Number(page?.counts?.available || 0),
    used: Number(page?.counts?.used || 0),
    expired: Number(page?.counts?.expired || 0),
  }
  couponCountsReady.value = true
  listStale.coupons = false
}

function switchCoupon(status: string) {
  couponStatus.value = status
  couponPageNum.value = 1
  void loadCoupons()
}

function onCouponPage(page: number) {
  couponPageNum.value = page
  void loadCoupons()
}

function onCouponSize(size: number) {
  couponPageSize.value = size
  couponPageNum.value = 1
  void loadCoupons()
}

function pageOf(res: any) {
  return {
    records: (res?.records || res?.list || []) as any[],
    total: Number(res?.total || 0),
  }
}

async function loadRecharges() {
  const page = pageOf(await fetchMyRecharges(rechargePageNum.value, rechargePageSize.value))
  if (!page.records.length && page.total > 0 && rechargePageNum.value > 1) {
    rechargePageNum.value = Math.max(1, Math.ceil(page.total / rechargePageSize.value))
    return loadRecharges()
  }
  recharges.value = page.records
  rechargeTotal.value = page.total
  listStale.recharge = false
}

async function loadWithdraws() {
  const page = pageOf(await fetchMyWithdraws(withdrawPageNum.value, withdrawPageSize.value))
  if (!page.records.length && page.total > 0 && withdrawPageNum.value > 1) {
    withdrawPageNum.value = Math.max(1, Math.ceil(page.total / withdrawPageSize.value))
    return loadWithdraws()
  }
  withdraws.value = page.records
  withdrawTotal.value = page.total
  listStale.withdraw = false
}

async function loadLedgers() {
  const page = pageOf(await fetchWalletLedgers('AU', ledgerPageNum.value, ledgerPageSize.value))
  if (!page.records.length && page.total > 0 && ledgerPageNum.value > 1) {
    ledgerPageNum.value = Math.max(1, Math.ceil(page.total / ledgerPageSize.value))
    return loadLedgers()
  }
  ledgers.value = page.records
  ledgerTotal.value = page.total
  listStale.ledgers = false
}

function onRechargePage(page: number) {
  rechargePageNum.value = page
  void loadRecharges()
}

function onRechargeSize(size: number) {
  rechargePageSize.value = size
  rechargePageNum.value = 1
  void loadRecharges()
}

function onWithdrawPage(page: number) {
  withdrawPageNum.value = page
  void loadWithdraws()
}

function onWithdrawSize(size: number) {
  withdrawPageSize.value = size
  withdrawPageNum.value = 1
  void loadWithdraws()
}

function onLedgerPage(page: number) {
  ledgerPageNum.value = page
  void loadLedgers()
}

function onLedgerSize(size: number) {
  ledgerPageSize.value = size
  ledgerPageNum.value = 1
  void loadLedgers()
}

function loadCurrentList() {
  if (walletTab.value === 'coupons') return loadCoupons()
  if (walletTab.value === 'withdraw') return loadWithdraws()
  if (walletTab.value === 'ledgers') return loadLedgers()
  return loadRecharges()
}

async function load() {
  loading.value = true
  try {
    summary.value = await fetchWalletSummary('AU')
    await loadCurrentList()
  } finally {
    loading.value = false
  }
}

watch(walletTab, (name) => {
  const key = name as keyof typeof listStale
  if (!listStale[key]) return
  void loadCurrentList()
})

function urlList(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((item) => String(item || '').trim()).filter(Boolean)
  if (typeof value === 'string' && value.trim()) {
    try {
      const parsed = JSON.parse(value)
      if (Array.isArray(parsed)) return parsed.map((item) => String(item || '').trim()).filter(Boolean)
    } catch {
      return [value.trim()]
    }
  }
  return []
}

function voucherList(row: any): string[] {
  return urlList(row?.voucherUrls ?? row?.voucherUrl)
}

function refundVoucherList(row: any): string[] {
  return urlList(row?.refundVoucherUrls)
}

function isPdf(url: string) {
  return /\.pdf(?:$|[?#])/i.test(url)
}

const beforeVoucher: UploadProps['beforeUpload'] = (file) => {
  if (rechargeForm.voucherUrls.length >= 9) {
    ElMessage.warning(t('wallet.voucherLimit'))
    return false
  }
  const pdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name)
  if (!file.type.startsWith('image/') && !pdf) {
    ElMessage.warning(t('wallet.voucherType'))
    return false
  }
  voucherUploading.value += 1
  return true
}

const onVoucherSuccess: UploadProps['onSuccess'] = (response: any) => {
  voucherUploading.value = Math.max(0, voucherUploading.value - 1)
  const url = typeof response?.data === 'string' ? response.data : response?.data?.url || response?.url
  if (!url || typeof url !== 'string') {
    ElMessage.error(t('wallet.uploadFailed'))
    return
  }
  if (rechargeForm.voucherUrls.length >= 9) {
    ElMessage.warning(t('wallet.voucherLimit'))
    return
  }
  if (!rechargeForm.voucherUrls.includes(url)) {
    rechargeForm.voucherUrls.push(url)
  }
}

const onVoucherError: UploadProps['onError'] = () => {
  voucherUploading.value = Math.max(0, voucherUploading.value - 1)
  ElMessage.error(t('wallet.uploadFailed'))
}

function removeVoucher(index: number) {
  rechargeForm.voucherUrls.splice(index, 1)
}

function previewVouchers(urls: string[], index = 0) {
  previewFiles.value = urls
  previewIndex.value = index
  previewVisible.value = true
}

function money(amount: number | undefined, currency?: string) {
  return formatOrderPrice(amount ?? 0, currency || summary.value?.currency || 'AUD')
}

function spendText(amount?: number, currency?: string) {
  if (!amount || amount <= 0) return t('wallet.noThreshold')
  return t('wallet.minSpend', { amount: money(amount, currency) })
}

function formatTime(value?: string) {
  if (!value) return '—'
  return String(value).replace('T', ' ').slice(0, 19)
}

function statusText(status?: string) {
  if (status === 'PENDING') return t('wallet.statusPending')
  if (status === 'APPROVED') return t('wallet.statusApproved')
  if (status === 'REJECTED') return t('wallet.statusRejected')
  if (status === 'AVAILABLE') return t('wallet.statusAvailable')
  if (status === 'USED') return t('wallet.statusUsed')
  if (status === 'INVALID') return t('wallet.statusVoid')
  if (status === 'EXPIRED') return t('wallet.statusExpired')
  return status || '—'
}

function couponSourceText(source?: string) {
  if (source === 'JOIN') return t('wallet.couponJoin')
  if (source === 'MANUAL') return t('wallet.couponManual')
  return t('wallet.couponGift')
}

function openCoupons() {
  walletTab.value = 'coupons'
  recordsPanel.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

function couponState(coupon: WalletCoupon) {
  if (coupon.status === 'USED' || coupon.status === 'INVALID') return coupon.status
  if (coupon.expireTime && new Date(coupon.expireTime).getTime() < Date.now()) return 'EXPIRED'
  return 'AVAILABLE'
}

function bizText(type?: string) {
  const key: Record<string, string> = {
    RECHARGE: 'wallet.bizRecharge',
    ORDER_PAY: 'wallet.bizOrderPay',
    REFUND: 'wallet.bizRefund',
    WITHDRAW_FREEZE: 'wallet.bizWithdrawFreeze',
    WITHDRAW_UNFREEZE: 'wallet.bizWithdrawUnfreeze',
    WITHDRAW: 'wallet.bizWithdraw',
  }
  return key[type || ''] ? t(key[type || '']) : type || '—'
}

function ledgerTone(type?: string) {
  if (type === 'RECHARGE' || type === 'REFUND') return 'in'
  if (type === 'ORDER_PAY' || type === 'WITHDRAW') return 'out'
  return 'hold'
}

function ledgerSign(type?: string) {
  if (ledgerTone(type) === 'in') return '+'
  if (ledgerTone(type) === 'out') return '−'
  return ''
}

async function openRecharge() {
  rechargeForm.amount = undefined
  rechargeForm.payerName = ''
  rechargeForm.payerAccount = ''
  rechargeForm.serialNo = ''
  rechargeForm.voucherUrls = []
  voucherUploading.value = 0
  payoutAccount.value = await fetchPayoutAccount()
  rechargeForm.payerName = payoutAccount.value?.payeeName?.trim() || ''
  rechargeForm.payerAccount = payoutAccount.value?.payeeAccount?.trim() || ''
  rechargeVisible.value = true
}

async function openWithdraw() {
  withdrawForm.amount = undefined
  payoutAccount.value = await fetchPayoutAccount()
  withdrawVisible.value = true
}

async function createRecharge() {
  if (!payoutAccount.value?.ready) {
    ElMessage.warning(t('wallet.rechargeBankMissing'))
    return
  }
  if (
    !rechargeForm.amount
    || !rechargeForm.payerName.trim()
    || !rechargeForm.payerAccount.trim()
    || !rechargeForm.serialNo.trim()
    || !rechargeForm.voucherUrls.length
  ) {
    ElMessage.warning(t('wallet.fillRequired'))
    return
  }
  if (voucherUploading.value > 0) return
  submittingRecharge.value = true
  try {
    await submitRecharge({ site: 'AU', ...rechargeForm })
    ElMessage.success(t('wallet.rechargeSubmitted'))
    rechargeVisible.value = false
    rechargePageNum.value = 1
    ledgerPageNum.value = 1
    listStale.recharge = true
    listStale.ledgers = true
    await load()
  } finally {
    submittingRecharge.value = false
  }
}

function payoutText(value?: string) {
  const text = value?.trim()
  return text || '—'
}

async function createWithdraw() {
  if (!payoutAccount.value?.ready) {
    ElMessage.warning(t('wallet.payoutMissing'))
    return
  }
  if (!withdrawForm.amount) {
    ElMessage.warning(t('wallet.fillRequired'))
    return
  }
  submittingWithdraw.value = true
  try {
    await submitWithdraw({ site: 'AU', amount: withdrawForm.amount })
    ElMessage.success(t('wallet.withdrawSubmitted'))
    withdrawVisible.value = false
    withdrawPageNum.value = 1
    ledgerPageNum.value = 1
    listStale.withdraw = true
    listStale.ledgers = true
    await load()
  } finally {
    submittingWithdraw.value = false
  }
}

onMounted(() => {
  void load()
  void noticeStore.loadUnreadCount()
  void fetchOrderStatusSummary()
    .then((statusSummary) => {
      pendingCount.value = statusSummary.PENDING
    })
    .catch(() => {
      pendingCount.value = 0
    })
})
</script>

<template>
  <div class="wallet-page">
    <div class="container wallet-page__inner">
      <div class="wallet-page__layout">
        <DashboardSidebar
          active-tab="overview"
          :order-badge="pendingCount"
          :message-badge="noticeStore.unreadCount"
        />
        <div v-loading="loading" class="wallet-page__content">
          <section class="panel">
            <div class="panel__head">
              <div>
                <h1>{{ t('wallet.title') }}</h1>
                <p>{{ t('wallet.subtitle') }}</p>
              </div>
              <div class="panel__actions">
                <el-button type="primary" @click="openRecharge">{{ t('wallet.recharge') }}</el-button>
                <el-button @click="openWithdraw">{{ t('wallet.withdraw') }}</el-button>
              </div>
            </div>
            <div v-if="summary" class="metrics">
              <article class="metric metric--blue">
                <span>{{ t('wallet.balance') }}</span>
                <strong>{{ money(summary.balance, summary.currency) }}</strong>
                <small>{{ t('wallet.balanceHint') }}</small>
              </article>
              <article class="metric metric--green">
                <span>{{ t('wallet.availableBalance') }}</span>
                <strong>{{ money(summary.available, summary.currency) }}</strong>
                <small>{{ t('wallet.availableHint') }} · {{ summary.currency }}</small>
              </article>
              <article class="metric metric--amber">
                <span>{{ t('wallet.frozen') }}</span>
                <strong>{{ money(summary.frozenAmount, summary.currency) }}</strong>
                <small>{{ t('wallet.frozenHint') }}</small>
              </article>
              <article class="metric metric--teal">
                <span>{{ t('wallet.consumed') }}</span>
                <strong>{{ money(summary.consumed, summary.currency) }}</strong>
                <small>{{ t('wallet.consumedHint') }}</small>
              </article>
              <article class="metric metric--sky">
                <span>{{ t('wallet.rechargedAmount') }}</span>
                <strong>{{ money(summary.recharged, summary.currency) }}</strong>
                <small>{{ t('wallet.rechargedHint') }}</small>
              </article>
              <article class="metric metric--slate">
                <span>{{ t('wallet.withdrawnAmount') }}</span>
                <strong>{{ money(summary.withdrawn, summary.currency) }}</strong>
                <small>{{ t('wallet.withdrawnHint') }}</small>
              </article>
              <button type="button" class="metric metric--coupon" @click="openCoupons">
                <span>{{ t('wallet.coupons') }}</span>
                <strong>{{ availableCouponCount }}</strong>
                <small>{{ t('wallet.statusAvailable') }}</small>
              </button>
            </div>
          </section>

          <section ref="recordsPanel" class="panel">
            <el-tabs v-model="walletTab">
              <el-tab-pane :label="t('wallet.coupons')" name="coupons">
                <div class="coupon-bar">
                <div class="coupon-tabs">
                  <button type="button" class="is-available" :class="{ 'is-active': couponStatus === 'AVAILABLE' }" @click="switchCoupon('AVAILABLE')">
                    {{ t('wallet.statusAvailable') }}<em>{{ couponCounts.available }}</em>
                  </button>
                  <button type="button" class="is-used" :class="{ 'is-active': couponStatus === 'USED' }" @click="switchCoupon('USED')">
                    {{ t('wallet.statusUsed') }}<em>{{ couponCounts.used }}</em>
                  </button>
                  <button type="button" class="is-expired" :class="{ 'is-active': couponStatus === 'EXPIRED' }" @click="switchCoupon('EXPIRED')">
                    {{ t('wallet.statusExpired') }}<em>{{ couponCounts.expired }}</em>
                  </button>
                </div>
                <p class="coupon-note">
                  <el-icon><QuestionFilled /></el-icon>
                  <span>
                    {{ t('wallet.couponNote') }}
                    <RouterLink class="coupon-note__link" :to="{ name: 'HelpArticleDetail', params: { id: 37 } }">
                      {{ t('wallet.couponRules') }}
                    </RouterLink>
                  </span>
                </p>
                </div>
                <div v-if="coupons.length" class="ticket-list">
                  <article
                    v-for="coupon in coupons"
                    :key="coupon.id"
                    class="ticket"
                    :class="`is-${couponState(coupon).toLowerCase()}`"
                  >
                    <div class="ticket__face">
                      <span>{{ coupon.currency || summary?.currency || 'AUD' }}</span>
                      <strong>{{ money(coupon.faceValue, coupon.currency) }}</strong>
                      <em>{{ spendText(coupon.useThreshold, coupon.currency) }}</em>
                    </div>
                    <div class="ticket__body">
                      <div class="ticket__top">
                        <b>{{ couponSourceText(coupon.grantSource) }}</b>
                      </div>
                      <span v-if="couponState(coupon) !== 'AVAILABLE'" class="ticket__badge">{{ statusText(couponState(coupon)) }}</span>
                      <p class="ticket__no">{{ t('wallet.couponNo') }} {{ coupon.couponNo || '—' }}</p>
                      <p v-if="couponState(coupon) === 'USED'">{{ t('wallet.redeemedAt') }} {{ formatTime(coupon.usedTime) }}</p>
                      <p v-else-if="couponState(coupon) === 'INVALID'">{{ t('wallet.voidedAt') }} {{ formatTime(coupon.voidTime) }}</p>
                      <p v-else>{{ t('wallet.expireTime') }} {{ formatTime(coupon.expireTime) }}</p>
                    </div>
                  </article>
                </div>
                <div v-else class="empty empty--block">
                  <el-icon><Tickets /></el-icon>
                  <span>{{ t('wallet.emptyCouponTab') }}</span>
                </div>
                <div v-if="couponTotal > 0" class="list-pager">
                  <el-pagination
                    layout="total, sizes, prev, pager, next"
                    :current-page="couponPageNum"
                    :page-size="couponPageSize"
                    :page-sizes="pageSizes"
                    :total="couponTotal"
                    @current-change="onCouponPage"
                    @size-change="onCouponSize"
                  />
                </div>
              </el-tab-pane>

              <el-tab-pane :label="t('wallet.rechargeRecords')" name="recharge">
                <el-table :data="recharges">
                  <el-table-column prop="applyNo" :label="t('wallet.applyNo')" min-width="170" />
                  <el-table-column :label="t('wallet.amount')" min-width="120">
                    <template #default="{ row }">{{ money(row.amount, row.currency) }}</template>
                  </el-table-column>
                  <el-table-column :label="t('wallet.status')" width="110">
                    <template #default="{ row }">
                      <span class="pill" :class="`is-${String(row.status || '').toLowerCase()}`">{{ statusText(row.status) }}</span>
                    </template>
                  </el-table-column>
                  <el-table-column :label="t('wallet.couponSummary')" width="110" align="center">
                    <template #default="{ row }">
                      <el-popover
                        v-if="row.couponCount"
                        placement="top"
                        :width="280"
                        trigger="hover"
                      >
                        <p class="coupon-pop">{{ row.couponSummary }}</p>
                        <template #reference>
                          <span class="pill is-available">{{ t('wallet.couponPieces', { count: row.couponCount }) }}</span>
                        </template>
                      </el-popover>
                      <span v-else>{{ t('wallet.noCouponIssued') }}</span>
                    </template>
                  </el-table-column>
                  <el-table-column :label="t('wallet.voucher')" width="140">
                    <template #default="{ row }">
                      <button
                        v-if="voucherList(row).length"
                        type="button"
                        class="link"
                        @click="previewVouchers(voucherList(row))"
                      >
                        {{ t('wallet.viewVoucher') }} ({{ voucherList(row).length }})
                      </button>
                      <span v-else>—</span>
                    </template>
                  </el-table-column>
                  <el-table-column prop="rejectReason" :label="t('wallet.rejectReason')" min-width="160" show-overflow-tooltip />
                  <el-table-column :label="t('wallet.refundVoucher')" width="150">
                    <template #default="{ row }">
                      <button
                        v-if="refundVoucherList(row).length"
                        type="button"
                        class="link"
                        @click="previewVouchers(refundVoucherList(row))"
                      >
                        {{ t('wallet.viewRefundVoucher') }} ({{ refundVoucherList(row).length }})
                      </button>
                      <span v-else>—</span>
                    </template>
                  </el-table-column>
                  <template #empty>
                    <div class="empty">{{ t('wallet.emptyRecords') }}</div>
                  </template>
                </el-table>
                <div v-if="rechargeTotal > 0" class="list-pager">
                  <el-pagination
                    layout="total, sizes, prev, pager, next"
                    :current-page="rechargePageNum"
                    :page-size="rechargePageSize"
                    :page-sizes="pageSizes"
                    :total="rechargeTotal"
                    @current-change="onRechargePage"
                    @size-change="onRechargeSize"
                  />
                </div>
              </el-tab-pane>

              <el-tab-pane :label="t('wallet.withdrawRecords')" name="withdraw">
                <el-table :data="withdraws">
                  <el-table-column prop="applyNo" :label="t('wallet.applyNo')" min-width="170" />
                  <el-table-column :label="t('wallet.amount')" min-width="120">
                    <template #default="{ row }">{{ money(row.amount, row.currency) }}</template>
                  </el-table-column>
                  <el-table-column :label="t('wallet.status')" width="110">
                    <template #default="{ row }">
                      <span class="pill" :class="`is-${String(row.status || '').toLowerCase()}`">{{ statusText(row.status) }}</span>
                    </template>
                  </el-table-column>
                  <el-table-column prop="payeeName" :label="t('wallet.payeeName')" min-width="120" />
                  <el-table-column prop="payeeAccount" :label="t('wallet.payeeAccount')" min-width="160" show-overflow-tooltip />
                  <el-table-column :label="t('wallet.payoutVoucher')" width="150">
                    <template #default="{ row }">
                      <button
                        v-if="voucherList(row).length"
                        type="button"
                        class="link"
                        @click="previewVouchers(voucherList(row))"
                      >
                        {{ t('wallet.viewPayoutVoucher') }} ({{ voucherList(row).length }})
                      </button>
                      <span v-else>—</span>
                    </template>
                  </el-table-column>
                  <el-table-column prop="rejectReason" :label="t('wallet.rejectReason')" min-width="160" show-overflow-tooltip />
                  <template #empty>
                    <div class="empty">{{ t('wallet.emptyRecords') }}</div>
                  </template>
                </el-table>
                <div v-if="withdrawTotal > 0" class="list-pager">
                  <el-pagination
                    layout="total, sizes, prev, pager, next"
                    :current-page="withdrawPageNum"
                    :page-size="withdrawPageSize"
                    :page-sizes="pageSizes"
                    :total="withdrawTotal"
                    @current-change="onWithdrawPage"
                    @size-change="onWithdrawSize"
                  />
                </div>
              </el-tab-pane>

              <el-tab-pane :label="t('wallet.ledgers')" name="ledgers">
                <el-table :data="ledgers">
                  <el-table-column :label="t('wallet.time')" min-width="170">
                    <template #default="{ row }">{{ formatTime(row.createTime) }}</template>
                  </el-table-column>
                  <el-table-column :label="t('wallet.bizType')" min-width="140">
                    <template #default="{ row }">
                      <span class="pill" :class="`is-${ledgerTone(row.bizType)}`">{{ bizText(row.bizType) }}</span>
                    </template>
                  </el-table-column>
                  <el-table-column :label="t('wallet.amount')" min-width="130">
                    <template #default="{ row }">
                      <span class="amount" :class="`is-${ledgerTone(row.bizType)}`">
                        {{ ledgerSign(row.bizType) }}{{ money(row.amount, row.currency) }}
                      </span>
                    </template>
                  </el-table-column>
                  <el-table-column :label="t('wallet.balanceAfter')" min-width="130">
                    <template #default="{ row }">{{ money(row.balanceAfter, row.currency) }}</template>
                  </el-table-column>
<!--                  <el-table-column prop="remark" :label="t('wallet.remark')" min-width="180" show-overflow-tooltip />-->
                  <template #empty>
                    <div class="empty">{{ t('wallet.emptyLedgers') }}</div>
                  </template>
                </el-table>
                <div v-if="ledgerTotal > 0" class="list-pager">
                  <el-pagination
                    layout="total, sizes, prev, pager, next"
                    :current-page="ledgerPageNum"
                    :page-size="ledgerPageSize"
                    :page-sizes="pageSizes"
                    :total="ledgerTotal"
                    @current-change="onLedgerPage"
                    @size-change="onLedgerSize"
                  />
                </div>
              </el-tab-pane>
            </el-tabs>
          </section>
        </div>
      </div>
    </div>

    <el-dialog
      v-model="rechargeVisible"
      width="560px"
      align-center
      :append-to-body="false"
      :close-on-click-modal="false"
      class="wallet-form-dialog"
    >
      <template #header>
        <div class="form-dialog__head">
          <strong>{{ t('wallet.recharge') }}</strong>
        </div>
      </template>
      <div class="dialog-fields">
        <div class="form-note">
          <el-icon><InfoFilled /></el-icon>
          <p>{{ t('wallet.rechargeHint', { currency: siteCurrency }) }}</p>
        </div>
        <label class="field">
          <span class="is-required">{{ t('wallet.amount') }}</span>
          <div class="amount-line">
            <em>{{ siteCurrencySymbol }}</em>
            <el-input-number v-model="rechargeForm.amount" :min="0.01" :precision="2" :step="100" controls-position="right" />
          </div>
        </label>
        <p v-if="payoutAccount && !payoutAccount.ready" class="payout-missing">{{ t('wallet.rechargeBankMissing') }}</p>
        <label class="field">
          <span class="is-required">{{ t('wallet.payerName') }}</span>
          <el-input v-model="rechargeForm.payerName" maxlength="80" disabled />
        </label>
        <label class="field">
          <span class="is-required">{{ t('wallet.payerAccount') }}</span>
          <el-input v-model="rechargeForm.payerAccount" maxlength="80" disabled />
        </label>
        <label class="field">
          <span class="is-required">{{ t('wallet.serialNo') }}</span>
          <el-input v-model="rechargeForm.serialNo" maxlength="80" />
        </label>
        <div class="field field--top">
          <span class="is-required">{{ t('wallet.voucher') }}</span>
          <div class="voucher-list">
            <button
              v-for="(url, index) in rechargeForm.voucherUrls"
              :key="`${url}-${index}`"
              type="button"
              class="voucher-thumb"
              @click="previewVouchers(rechargeForm.voucherUrls, index)"
            >
              <img v-if="!isPdf(url)" :src="url" alt="" />
              <span v-else class="voucher-thumb__pdf">PDF</span>
              <span class="voucher-thumb__remove" @click.stop="removeVoucher(index)">×</span>
            </button>
            <el-upload
              v-if="rechargeForm.voucherUrls.length < 9"
              multiple
              accept="image/*,.pdf,application/pdf"
              action="/ds/mallapi/common/uploadFile/upload"
              :show-file-list="false"
              :before-upload="beforeVoucher"
              :on-success="onVoucherSuccess"
              :on-error="onVoucherError"
            >
              <div class="voucher-add">
                <el-icon><UploadFilled /></el-icon>
                <span>{{ t('wallet.upload') }}</span>
              </div>
            </el-upload>
          </div>
        </div>
      </div>
      <template #footer>
        <el-button @click="rechargeVisible = false">{{ t('common.cancel') }}</el-button>
        <el-button type="primary" :loading="submittingRecharge || voucherUploading > 0" :disabled="!payoutAccount?.ready" @click="createRecharge">{{ t('wallet.submitRecharge') }}</el-button>
      </template>
    </el-dialog>

    <el-dialog
      v-model="withdrawVisible"
      width="560px"
      align-center
      :append-to-body="false"
      :close-on-click-modal="false"
      class="wallet-form-dialog"
    >
      <template #header>
        <div class="form-dialog__head">
          <strong>{{ t('wallet.withdraw') }}</strong>
        </div>
      </template>
      <div class="dialog-fields">
        <div class="form-note">
          <el-icon><InfoFilled /></el-icon>
          <p>{{ t('wallet.withdrawHint') }}</p>
        </div>
        <div v-if="summary" class="dialog-balance">
          <span>{{ t('wallet.availableBalance') }}</span>
          <strong>{{ money(summary.available, summary.currency) }}</strong>
        </div>
        <label class="field">
          <span class="is-required">{{ t('wallet.amount') }}</span>
          <div class="amount-line">
            <em>{{ siteCurrencySymbol }}</em>
            <el-input-number v-model="withdrawForm.amount" :min="0.01" :precision="2" :step="100" controls-position="right" />
          </div>
        </label>
        <div class="field field--top">
          <span>{{ t('wallet.payoutAccount') }}</span>
          <div class="payout-card">
            <p v-if="payoutAccount && !payoutAccount.ready" class="payout-missing">{{ t('wallet.payoutMissing') }}</p>
            <div class="payout-card__row">
              <span>{{ t('wallet.payeeName') }}</span>
              <strong>{{ payoutText(payoutAccount?.payeeName) }}</strong>
            </div>
            <div class="payout-card__row">
              <span>{{ t('wallet.payeeAccount') }}</span>
              <strong>{{ payoutText(payoutAccount?.payeeAccount) }}</strong>
            </div>
          </div>
        </div>
      </div>
      <template #footer>
        <el-button @click="withdrawVisible = false">{{ t('common.cancel') }}</el-button>
        <el-button type="primary" :loading="submittingWithdraw" :disabled="!payoutAccount?.ready" @click="createWithdraw">{{ t('wallet.submitWithdraw') }}</el-button>
      </template>
    </el-dialog>

    <FileViewer
      v-model="previewVisible"
      :file-array="previewFiles"
      :initial-index="previewIndex"
      @close="previewVisible = false"
    />
  </div>
</template>

<style scoped lang="scss">
.wallet-page {
  background: #f9fafb;
  min-height: calc(100vh - 160px);
  padding: 32px 0 64px;

  &__layout {
    display: flex;
    gap: 24px;
    align-items: flex-start;
  }

  &__content {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 16px;
  }
}

.panel {
  background: #fff;
  border: 1px solid #e5e7eb;
  border-radius: 12px;
  padding: 20px;
  box-shadow: 0 2px 10px rgba(15, 23, 42, 0.06);

  :deep(.el-tabs__header) {
    margin-bottom: 16px;
  }

  :deep(.el-tabs__item) {
    font-size: 14px;
    font-weight: 600;
  }

  :deep(.el-table) {
    --el-table-header-bg-color: #f8fafc;
    --el-table-header-text-color: #475569;
    border-radius: 8px;
  }

  &__head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 16px;
    margin-bottom: 16px;

    h1 {
      margin: 0;
      font-size: 24px;
      line-height: 1.3;
    }

    p {
      margin: 8px 0 0;
      max-width: 640px;
      font-size: 13px;
      line-height: 1.6;
      color: #667085;
    }
  }

  &__actions {
    display: flex;
    flex: none;
    gap: 8px;
  }
}

.metrics {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}

.metric {
  padding: 12px 14px;
  border-radius: 10px;

  span,
  small {
    display: block;
    font-size: 12px;
    line-height: 1.3;
    color: rgba(255, 255, 255, 0.82);
  }

  strong {
    display: block;
    margin: 4px 0 2px;
    font-size: 22px;
    line-height: 1.2;
    color: #fff;
  }

  &--green { background: linear-gradient(135deg, #16a34a, #15803d); }
  &--blue { background: linear-gradient(135deg, #1d4ed8, #1e3a8a); }
  &--amber { background: linear-gradient(135deg, #d97706, #b45309); }
  &--teal { background: linear-gradient(135deg, #0f766e, #115e59); }
  &--sky { background: linear-gradient(135deg, #0284c7, #0369a1); }
  &--slate { background: linear-gradient(135deg, #475569, #334155); }
  &--coupon {
    width: 100%; 
    border: 0;
    text-align: left;
    font: inherit;
    color: inherit;
    cursor: pointer;
    background: linear-gradient(135deg, #6366f1, #4f46e5);
  }
}

.wallet-form-dialog {
  border-radius: 16px;
  padding: 0;

  :deep(.el-dialog__header) {
    padding: 20px 24px 0;
    margin: 0;
  }

  :deep(.el-dialog__body) {
    padding: 16px 24px 4px;
  }

  :deep(.el-dialog__footer) {
    padding: 8px 24px 20px;
  }
}

.form-dialog__head {
  padding-right: 28px;

  strong {
    display: block;
    font-size: 16px;
    font-weight: 600;
    color: #1a1a1a;
  }
}

.form-note {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px 14px;
  border-radius: 12px;
  background: #eff6ff;

  .el-icon {
    flex: none;
    margin-top: 2px;
    font-size: 16px;
    color: #2563eb;
  }

  p {
    margin: 0;
    font-size: 13px;
    line-height: 1.65;
    color: #1e3a8a;
  }
}

.dialog-fields {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.dialog-balance {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  padding: 12px 14px;
  border-radius: 12px;
  background: #f0fdf4;

  span {
    font-size: 13px;
    color: #166534;
  }

  strong {
    font-size: 24px;
    line-height: 1.2;
    color: #15803d;
  }
}

.field {
  display: flex;
  align-items: center;
  gap: 12px;

  > span {
    width: 108px;
    flex: none;
    font-size: 14px;
    line-height: 1.4;
    text-align: right;
    color: #475569;
  }

  :deep(.el-input),
  :deep(.el-input-number),
  .amount-line {
    flex: 1;
    width: 100%;
    min-width: 0;
  }

  &--top {
    align-items: flex-start;

    > span {
      padding-top: 8px;
    }
  }
}

.is-required::before {
  content: '*';
  margin-right: 4px;
  color: #be123c;
}

.amount-line {
  display: flex;
  align-items: center;
  gap: 8px;

  :deep(.el-input-number) {
    flex: 1;
    width: auto;
  }

  em {
    flex: none;
    font-style: normal;
    font-size: 14px;
    font-weight: 600;
    color: #0f172a;
  }
}

.payout-card {
  flex: 1;
  min-width: 0;
  padding: 4px 14px;
  border: 1px solid #e5e7eb;
  border-radius: 12px;
  background: #f8fafc;

  &__row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 10px 0;
    border-bottom: 1px solid #e5e7eb;

    &:last-child {
      border-bottom: 0;
    }

    span {
      flex: none;
      font-size: 13px;
      color: #64748b;
    }

    strong {
      min-width: 0;
      font-size: 14px;
      font-weight: 600;
      text-align: right;
      color: #1a1a1a;
      word-break: break-all;
    }
  }
}

.payout-missing {
  margin: 8px 0 0;
  font-size: 13px;
  line-height: 1.6;
  color: #be123c;
}

.voucher-list {
  display: flex;
  flex: 1;
  flex-wrap: wrap;
  gap: 10px;

  :deep(.el-upload) {
    width: 96px;
    height: 96px;
  }
}

.voucher-add,
.voucher-thumb {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  width: 96px;
  height: 96px;
  padding: 0;
  border: 1px dashed #cbd5e1;
  border-radius: 12px;
  background: #f8fafc;
  color: var(--primary-blue);
  cursor: pointer;
  overflow: hidden;
}

.voucher-add {
  gap: 6px;
  font-size: 13px;
  line-height: 1.3;
  text-align: center;

  .el-icon {
    font-size: 22px;
  }
}

.voucher-thumb {
  border-style: solid;
  border-color: #e5e7eb;

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  &__pdf {
    font-size: 16px;
    font-weight: 600;
    color: #be123c;
  }

  &__remove {
    position: absolute;
    top: 4px;
    right: 4px;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    background: rgba(15, 23, 42, 0.72);
    color: #fff;
    font-size: 14px;
    line-height: 18px;
  }
}

:deep(.el-input-number) {
  width: 100%;
}

.link {
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--primary-blue);
  font-size: 13px;
  cursor: pointer;
}

.pill {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 999px;
  background: #f3f4f6;
  color: #4b5563;
  font-size: 13px;
  line-height: 1.6;

  &.is-pending,
  &.is-hold {
    background: #fff7ed;
    color: #c2410c;
  }

  &.is-approved,
  &.is-available,
  &.is-in {
    background: #ecfdf3;
    color: #067647;
  }

  &.is-rejected,
  &.is-void,
  &.is-invalid,
  &.is-out {
    background: #fef3f2;
    color: #b42318;
  }

  &.is-used {
    background: #f1f5f9;
    color: #334155;
  }

  &.is-expired {
    background: #fff7ed;
    color: #c2410c;
  }
}

.amount {
  font-size: 14px;
  font-weight: 700;

  &.is-in { color: #067647; }
  &.is-out { color: #b42318; }
  &.is-hold { color: #c2410c; }
}

.coupon-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px 20px;
  margin-bottom: 14px;
}

.coupon-note {
  display: flex;
  align-items: flex-start;
  justify-content: flex-end;
  flex: 1 1 240px;
  gap: 6px;
  min-width: 0;
  margin: 0;
  color: #64748b;
  font-size: 13px;
  font-weight: 400;
  line-height: 1.5;
  text-align: left;

  .el-icon {
    flex: none;
    margin-top: 2px;
    font-size: 15px;
    color: #94a3b8;
  }
}

.coupon-note__link {
  margin-left: 6px;
  color: #2563eb;
  font-weight: 500;
  text-decoration: none;
  white-space: nowrap;

  &:hover {
    text-decoration: underline;
    text-underline-offset: 2px;
  }
}

.coupon-tabs {
  display: inline-flex;
  flex: none;
  gap: 2px;
  padding: 4px;
  border-radius: 10px;
  background: #f1f5f9;

  button {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 6px 10px 6px 12px;
    border: 0;
    border-radius: 8px;
    background: transparent;
    color: #475569;
    font-size: 14px;
    cursor: pointer;

    em {
      min-width: 18px;
      padding: 0 6px;
      border-radius: 999px;
      background: #e2e8f0;
      font-style: normal;
      font-size: 12px;
      font-weight: 600;
      line-height: 18px;
      text-align: center;
      color: #475569;
    }

    &.is-available em { background: #d1fae5; color: #047857; }
    &.is-used em { background: #e2e8f0; color: #334155; }
    &.is-expired em { background: #ffedd5; color: #c2410c; }
    &.is-invalid em { background: #fee2e2; color: #b42318; }

    &.is-active {
      font-weight: 600;
      box-shadow: 0 1px 2px rgba(15, 23, 42, 0.08);
    }

    &.is-available.is-active { background: #ecfdf3; color: #047857; }
    &.is-used.is-active { background: #f1f5f9; color: #1e293b; }
    &.is-expired.is-active { background: #fff7ed; color: #c2410c; }
    &.is-invalid.is-active { background: #fef3f2; color: #b42318; }
  }
}

.list-pager {
  display: flex;
  justify-content: flex-end;
  margin-top: 14px;
}

.coupon-pop {
  margin: 0;
  font-size: 13px;
  line-height: 1.6;
  color: #334155;
}

.ticket-list {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.ticket {
  position: relative;
  display: grid;
  grid-template-columns: 148px 1fr;
  min-height: 96px;
  background: #fff;
  filter: drop-shadow(0 4px 10px rgba(40, 38, 199, 0.08));

  &__face {
    position: relative;
    display: flex;
    flex-direction: column;
    justify-content: center;
    padding: 10px 10px 10px 12px;
    background: linear-gradient(160deg, #2826c7, #4656e4);
    color: #fff;
    border-radius: 12px 0 0 12px;
    -webkit-mask-image:
      radial-gradient(circle at 100% 0, transparent 7px, #000 7.5px),
      radial-gradient(circle at 100% 100%, transparent 7px, #000 7.5px);
    -webkit-mask-size: 100% 100%, 100% 100%;
    -webkit-mask-repeat: no-repeat, no-repeat;
    -webkit-mask-composite: source-in;
    mask-image:
      radial-gradient(circle at 100% 0, transparent 7px, #000 7.5px),
      radial-gradient(circle at 100% 100%, transparent 7px, #000 7.5px);
    mask-size: 100% 100%, 100% 100%;
    mask-repeat: no-repeat, no-repeat;
    mask-composite: intersect;

    span,
    em {
      font-size: 13px;
      font-style: normal;
      line-height: 1.3;
      color: rgba(255, 255, 255, 0.86);
    }

    strong {
      margin: 2px 0;
      font-size: 16px;
      line-height: 1.2;
      color: #d2ff40;
    }
  }

  &__body {
    position: relative;
    display: flex;
    flex-direction: column;
    justify-content: center;
    min-width: 0;
    padding: 8px 18px 8px 14px;
    overflow: hidden;
    border: 1px solid #e5e7eb;
    border-left: 1px dashed #c7d2fe;
    border-radius: 0 12px 12px 0;
    -webkit-mask-image:
      radial-gradient(circle at 0 0, transparent 7px, #000 7.5px),
      radial-gradient(circle at 0 100%, transparent 7px, #000 7.5px);
    -webkit-mask-size: 100% 100%, 100% 100%;
    -webkit-mask-repeat: no-repeat, no-repeat;
    -webkit-mask-composite: source-in;
    mask-image:
      radial-gradient(circle at 0 0, transparent 7px, #000 7.5px),
      radial-gradient(circle at 0 100%, transparent 7px, #000 7.5px);
    mask-size: 100% 100%, 100% 100%;
    mask-repeat: no-repeat, no-repeat;
    mask-composite: intersect;

    p {
      margin: 2px 0 0;
      font-size: 13px;
      line-height: 1.4;
      color: #667085;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .ticket__no {
      white-space: normal;
      overflow: visible;
      text-overflow: unset;
      overflow-wrap: anywhere;
    }
  }

  &__top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;

    b {
      font-size: 14px;
      font-weight: 600;
      color: #1a1a1a;
    }
  }

  &.is-used,
  &.is-invalid,
  &.is-expired {
    filter: none;
  }

  &__badge {
    position: absolute;
    top: 14px;
    right: -32px;
    z-index: 1;
    width: 108px;
    background: #64748b;
    color: #fff;
    font-size: 12px;
    font-weight: 700;
    line-height: 22px;
    letter-spacing: 0.08em;
    text-align: center;
    transform: rotate(45deg);
    pointer-events: none;
  }

  &.is-used {
    .ticket__face {
      background: #64748b;
    }

    .ticket__body {
      background: #f8fafc;
      border-color: #e2e8f0;
      border-left-color: #cbd5e1;
    }

    .ticket__badge {
      background: #64748b;
    }
  }

  &.is-expired {
    .ticket__face {
      background: #d97706;
    }

    .ticket__body {
      background: #fffbeb;
      border-color: #fde68a;
      border-left-color: #fcd34d;
    }

    .ticket__badge {
      background: #d97706;
    }
  }

  &.is-invalid {
    .ticket__face {
      background: #b42318;
    }

    .ticket__body {
      background: #fef2f2;
      border-color: #fecaca;
      border-left-color: #fca5a5;
    }

    .ticket__badge {
      background: #b42318;
    }
  }

  &.is-used,
  &.is-expired,
  &.is-invalid {
    .ticket__face strong {
      color: #fff;
    }
  }
}

.empty {
  padding: 28px 0;
  color: #98a2b3;
  font-size: 14px;
  text-align: center;

  &--block {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    padding: 40px 0;
  }
}

@media (max-width: 1200px) {
  .metrics {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 992px) {
  .wallet-page {
    padding: 24px 0 48px;
  }

  .wallet-page__layout {
    flex-direction: column;
  }

  .panel__head {
    flex-direction: column;
  }

  .ticket-list {
    grid-template-columns: 1fr;
  }
}
</style>
