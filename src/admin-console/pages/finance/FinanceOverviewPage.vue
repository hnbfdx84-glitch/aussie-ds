<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import FinanceTrendBoard from '@/components/dashboard/FinanceTrendBoard.vue'
import DateTimeRangePicker, { lastNDaysRange } from '@/components/DateTimeRangePicker.vue'
import {
  fetchAdminFinanceDistributorOptions,
  fetchAdminFinanceDistributors,
  fetchAdminFinanceSummary,
  type AdminFinanceDistributorStat,
  type AdminFinanceSummary,
} from '@/admin-console/api/finance'
import { formatOrderPrice } from '@/utils/orderPrice'

const loading = ref(false)
const rankingLoading = ref(false)
const summary = ref<AdminFinanceSummary | null>(null)
const distributors = ref<AdminFinanceDistributorStat[]>([])
const distributorOptions = ref<AdminFinanceDistributorStat[]>([])
const selectedUserId = ref<number | undefined>()
const chartLightboxVisible = ref(false)

const chartLightboxWidth = computed(() => {
  const n = Math.max(1, summary.value?.trend?.length ?? 1)
  const ideal = 560 + n * 28
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1200
  return `${Math.min(Math.max(ideal, 720), Math.floor(vw * 0.92))}px`
})

const dateRange = ref<string[]>(lastNDaysRange(7))

const periodText = computed(() => {
  if (!summary.value?.startTime || !summary.value?.endTime) return ''
  return `${summary.value.startTime} ~ ${summary.value.endTime}`
})

const maxPaid = computed(() => Math.max(1, ...distributors.value.map((d) => d.paidAmount || 0)))

function optionLabel(item: AdminFinanceDistributorStat) {
  const name = item.distributorName || '-'
  return item.buyerId ? `${item.buyerId}（${name}）` : name
}

function hasCompleteDateRange(value: string[] | null | undefined) {
  return Boolean(value?.[0] && value?.[1])
}

function buildQuery() {
  if (!hasCompleteDateRange(dateRange.value)) return null
  return {
    range: 'custom' as const,
    startDate: dateRange.value[0],
    endDate: dateRange.value[1],
    userId: selectedUserId.value,
  }
}

async function loadSummary() {
  const params = buildQuery()
  if (!params) return
  loading.value = true
  try {
    summary.value = await fetchAdminFinanceSummary(params)
  } catch (e: any) {
    summary.value = null
    ElMessage.error(e?.message || '加载资金概览失败')
  } finally {
    loading.value = false
  }
}

async function loadRanking() {
  const params = buildQuery()
  if (!params) return
  rankingLoading.value = true
  try {
    distributors.value = await fetchAdminFinanceDistributors(params)
  } catch (e: any) {
    distributors.value = []
    ElMessage.error(e?.message || '加载分销商排行失败')
  } finally {
    rankingLoading.value = false
  }
}

function loadPage() {
  void loadSummary()
  void loadRanking()
}

async function loadDistributorOptions(keyword = '') {
  try {
    distributorOptions.value = await fetchAdminFinanceDistributorOptions(keyword)
  } catch {
    distributorOptions.value = []
  }
}

function onSearch() {
  if (!hasCompleteDateRange(dateRange.value)) {
    ElMessage.warning('请选择完整的时间范围')
    return
  }
  loadPage()
}

function onReset() {
  dateRange.value = lastNDaysRange(7)
  selectedUserId.value = undefined
  loadPage()
}

watch(dateRange, (value) => {
  if (!hasCompleteDateRange(value)) return
  loadPage()
})

watch(selectedUserId, () => {
  if (!hasCompleteDateRange(dateRange.value)) return
  loadPage()
})

onMounted(() => {
  void loadDistributorOptions()
  loadPage()
})
</script>

<template>
  <div class="finance-overview-page">
    <el-card shadow="never" class="filter-card">
      <el-form :inline="true" class="filter-form" @submit.prevent="onSearch">
        <el-form-item label="时间">
          <DateTimeRangePicker v-model="dateRange" locale="zh-CN" />
        </el-form-item>
        <el-form-item label="分销商">
          <el-select
            v-model="selectedUserId"
            filterable
            remote
            clearable
            reserve-keyword
            placeholder="全部分销商"
            :remote-method="loadDistributorOptions"
            style="width: 280px"
          >
            <el-option
              v-for="item in distributorOptions"
              :key="item.userId"
              :label="optionLabel(item)"
              :value="item.userId"
            />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="onSearch">搜索</el-button>
          <el-button @click="onReset">重置</el-button>
        </el-form-item>
      </el-form>
<!--      <p v-if="periodText" class="filter-card__period">{{ periodText }}</p>-->
    </el-card>

    <section v-loading="loading" class="stat-grid">
      <el-card shadow="never" class="stat-card stat-card--revenue">
        <p>已支付</p>
        <h2>{{ formatOrderPrice(summary?.paidAmount ?? 0, 'AUD') }}</h2>
        <small>{{ summary?.paidCount ?? 0 }} 笔</small>
      </el-card>
      <el-card shadow="never" class="stat-card stat-card--refund">
        <p>退款</p>
        <h2>{{ formatOrderPrice(summary?.refundAmount ?? 0, 'AUD') }}</h2>
        <small>{{ summary?.refundCount ?? 0 }} 笔</small>
      </el-card>
      <el-card shadow="never" class="stat-card stat-card--net">
        <p>净收入</p>
        <h2>{{ formatOrderPrice(summary?.netAmount ?? 0, 'AUD') }}</h2>
        <small>已支付 − 退款</small>
      </el-card>
    </section>

    <div class="mid-grid">
      <el-card v-loading="rankingLoading" shadow="never" class="distributor-card">
        <div class="card-head">
          <h4>分销商支付排行</h4>
          <span>按已支付金额 Top {{ distributors.length || 0 }}</span>
        </div>
        <div v-if="!distributors.length" class="empty-tip">暂无分销商数据</div>
        <div v-else class="distributor-list">
          <div v-for="(item, index) in distributors" :key="item.userId" class="distributor-row">
            <div class="distributor-row__meta">
              <em :class="{ 'is-top': index < 3 }">{{ index + 1 }}</em>
              <div>
                <strong>{{ item.buyerId ? `${item.buyerId}（${item.distributorName}）` : item.distributorName }}</strong>
                <small>{{ item.paidCount }} 笔支付 · {{ item.refundCount }} 笔退款</small>
              </div>
              <b>{{ formatOrderPrice(item.paidAmount, 'AUD') }}</b>
            </div>
            <div class="distributor-row__bar">
              <i :style="{ width: `${(item.paidAmount / maxPaid) * 100}%` }" />
            </div>
            <div class="distributor-row__sub">
              <span>退款 {{ formatOrderPrice(item.refundAmount, 'AUD') }}</span>
              <span>净收入 {{ formatOrderPrice(item.netAmount, 'AUD') }}</span>
            </div>
          </div>
        </div>
      </el-card>

      <FinanceTrendBoard
        title="资金趋势"
        :period-text="periodText"
        :trend="summary?.trend ?? []"
        :loading="loading"
        :height="350"
        :show-expand="true"
        paid-label="已支付"
        refund-label="退款"
        @expand="chartLightboxVisible = true"
      />
    </div>

    <el-dialog
      v-model="chartLightboxVisible"
      :width="chartLightboxWidth"
      top="4vh"
      append-to-body
      destroy-on-close
    >
      <FinanceTrendBoard
        title="资金趋势"
        :period-text="periodText"
        :trend="summary?.trend ?? []"
        :loading="loading"
        :height="420"
        :show-expand="false"
        paid-label="已支付"
        refund-label="退款"
      />
    </el-dialog>
  </div>
</template>

<style scoped lang="scss">
.finance-overview-page {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.filter-form {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 0;
}

.filter-card {
  &__period {
    margin: 8px 0 0;
    font-size: 12px;
    color: #94a3b8;
  }
}

.stat-grid {
  display: grid;
  gap: 16px;
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.stat-card {
  p {
    margin: 0 0 8px;
    color: rgba(255, 255, 255, 0.82);
    font-size: 13px;
  }

  h2 {
    margin: 0;
    color: #fff;
    font-size: 28px;
    font-weight: 700;
  }

  small {
    display: block;
    margin-top: 8px;
    color: rgba(255, 255, 255, 0.75);
    font-size: 12px;
  }

  &--revenue {
    background: linear-gradient(135deg, #16a34a, #15803d);
  }

  &--refund {
    background: linear-gradient(135deg, #0ea5e9, #0284c7);
  }

  &--net {
    background: linear-gradient(135deg, #6366f1, #4f46e5);
  }
}

.mid-grid {
  display: grid;
  gap: 16px;
  grid-template-columns: minmax(280px, 0.8fr) minmax(0, 1.2fr);
  align-items: stretch;
}

.distributor-card {
  min-height: 100%;
}

.card-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 10px;

  h4 {
    margin: 0;
    font-size: 16px;
    color: #0f172a;
  }

  span {
    font-size: 12px;
    color: #94a3b8;
  }
}

.empty-tip {
  padding: 48px 0;
  text-align: center;
  color: #94a3b8;
  font-size: 14px;
}

.distributor-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
  max-height: 420px;
  overflow: auto;
  padding-right: 4px;
}

.distributor-row {
  padding: 5px 10px;
  border: 1px solid #eef2f7;
  border-radius: 12px;
  background: #f8fafc;

  &__meta {
    display: grid;
    grid-template-columns: 28px minmax(0, 1fr) auto;
    gap: 10px;
    align-items: center;

    em {
      width: 24px;
      height: 24px;
      border-radius: 8px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      background: #f1f5f9;
      color: #64748b;
      font-style: normal;
      font-size: 12px;
      font-weight: 700;

      &.is-top {
        background: #fff7ed;
        color: #ea580c;
      }
    }

    strong {
      display: block;
      font-size: 14px;
      color: #0f172a;
      line-height: 1.3;
    }

    small {
      display: block;
      margin-top: 2px;
      color: #94a3b8;
      font-size: 12px;
    }

    b {
      font-size: 14px;
      color: #15803d;
      white-space: nowrap;
    }
  }

  &__bar {
    margin-top: 8px;
    height: 6px;
    border-radius: 999px;
    background: #f1f5f9;
    overflow: hidden;

    i {
      display: block;
      height: 100%;
      border-radius: inherit;
      background: linear-gradient(90deg, #86efac, #16a34a);
    }
  }

  &__sub {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    margin-top: 6px;
    font-size: 12px;
    color: #64748b;
  }
}

@media (max-width: 1100px) {
  .mid-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 960px) {
  .stat-grid {
    grid-template-columns: 1fr;
  }
}
</style>
