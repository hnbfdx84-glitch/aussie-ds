<script setup lang="ts">
import { onMounted, ref } from 'vue'
import AdminPageShell from '@/admin-console/components/AdminPageShell.vue'
import AdminFilterCard from '@/admin-console/components/AdminFilterCard.vue'
import AdminTableCard from '@/admin-console/components/AdminTableCard.vue'
import AdminDistributorSelect from '@/admin-console/components/AdminDistributorSelect.vue'
import request from '@/utils/request'
import { formatOrderPrice } from '@/utils/orderPrice'

const sites = [
  { value: 'AU', label: '澳大利亚 AU / AUD' },
  { value: 'US', label: '美国 US / USD' },
  { value: 'UK', label: '英国 UK / GBP' },
  { value: 'EU', label: '欧盟 EU / EUR' },
]

const site = ref('AU')
const userId = ref<number | undefined>()
const rows = ref<any[]>([])
const summary = ref<any>({})
const loading = ref(false)
const pageNum = ref(1)
const pageSize = ref(20)
const total = ref(0)

function money(amount?: number, currency?: string) {
  return formatOrderPrice(amount ?? 0, currency || summary.value.currency || 'AUD')
}

function nameOf(row: any) {
  const name = String(row?.distributorName || '').trim()
  const buyerId = String(row?.buyerId || '').trim()
  if (name && buyerId) return `${buyerId}（${name}）`
  return name || buyerId || '—'
}

async function load() {
  loading.value = true
  try {
    const res: any = await request.get('/adminapi/admin/wallet/overview', {
      params: {
        site: site.value,
        userId: userId.value,
        pageNum: pageNum.value,
        pageSize: pageSize.value,
      },
    })
    const data = res?.data ?? res
    summary.value = data || {}
    rows.value = data?.records || []
    total.value = Number(data?.total || 0)
  } finally {
    loading.value = false
  }
}

function onSearch() {
  pageNum.value = 1
  void load()
}

function onReset() {
  site.value = 'AU'
  userId.value = undefined
  onSearch()
}

onMounted(() => {
  void load()
})
</script>

<template>
  <AdminPageShell>
    <div class="overview-page">
      <AdminFilterCard>
        <el-form :inline="true" class="search-form" @submit.prevent="onSearch">
          <el-form-item label="站点">
            <el-select v-model="site" style="width: 200px" @change="onSearch">
              <el-option v-for="item in sites" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="分销商">
            <AdminDistributorSelect v-model="userId" />
          </el-form-item>
          <el-form-item class="search-actions">
            <el-button type="primary" @click="onSearch">搜索</el-button>
            <el-button @click="onReset">重置</el-button>
          </el-form-item>
        </el-form>
      </AdminFilterCard>

      <section v-loading="loading" class="stat-grid">
        <article class="stat is-blue">
          <span>余额合计</span>
          <strong>{{ money(summary.balance) }}</strong>
        </article>
        <article class="stat is-green">
          <span>可用合计</span>
          <strong>{{ money(summary.available) }}</strong>
        </article>
        <article class="stat is-red">
          <span>冻结合计</span>
          <strong>{{ money(summary.frozenAmount) }}</strong>
        </article>
        <article class="stat is-teal">
          <span>已消费额度</span>
          <strong>{{ money(summary.consumed) }}</strong>
        </article>
        <article class="stat is-indigo">
          <span>已入账充值</span>
          <strong>{{ money(summary.approvedRecharge) }}</strong>
          <small>{{ summary.approvedRechargeCount || 0 }} 笔</small>
        </article>
        <article class="stat is-amber">
          <span>待审核充值</span>
          <strong>{{ money(summary.pendingRecharge) }}</strong>
          <small>{{ summary.pendingRechargeCount || 0 }} 笔</small>
        </article>
        <article class="stat is-slate">
          <span>已打款提现</span>
          <strong>{{ money(summary.approvedWithdraw) }}</strong>
          <small>{{ summary.approvedWithdrawCount || 0 }} 笔</small>
        </article>
        <article class="stat is-amber">
          <span>待审核提现</span>
          <strong>{{ money(summary.pendingWithdraw) }}</strong>
          <small>{{ summary.pendingWithdrawCount || 0 }} 笔</small>
        </article>
      </section>

      <AdminTableCard
        :total="total"
        :current-page="pageNum"
        :page-size="pageSize"
        @page-change="(page) => { pageNum = page; load() }"
        @page-size-change="(size) => { pageSize = size; pageNum = 1; load() }"
      >
        <el-table :data="rows" stripe border v-loading="loading">
          <el-table-column label="分销商" min-width="180" show-overflow-tooltip>
            <template #default="{ row }">{{ nameOf(row) }}</template>
          </el-table-column>
          <el-table-column label="余额" min-width="120" align="right">
            <template #default="{ row }">{{ money(row.balance, row.currency) }}</template>
          </el-table-column>
          <el-table-column label="可用" min-width="120" align="right">
            <template #default="{ row }">{{ money(row.available, row.currency) }}</template>
          </el-table-column>
          <el-table-column label="冻结" min-width="120" align="right">
            <template #default="{ row }">{{ money(row.frozenAmount, row.currency) }}</template>
          </el-table-column>
          <el-table-column label="已消费额度" min-width="130" align="right">
            <template #default="{ row }">{{ money(row.consumed, row.currency) }}</template>
          </el-table-column>
          <el-table-column label="已入账充值" min-width="140" align="right">
            <template #default="{ row }">{{ money(row.approvedRecharge, row.currency) }} · {{ row.approvedRechargeCount || 0 }} 笔</template>
          </el-table-column>
          <el-table-column label="待审核充值" min-width="140" align="right">
            <template #default="{ row }">{{ money(row.pendingRecharge, row.currency) }} · {{ row.pendingRechargeCount || 0 }} 笔</template>
          </el-table-column>
          <el-table-column label="已打款提现" min-width="140" align="right">
            <template #default="{ row }">{{ money(row.approvedWithdraw, row.currency) }} · {{ row.approvedWithdrawCount || 0 }} 笔</template>
          </el-table-column>
          <el-table-column label="待审核提现" min-width="140" align="right">
            <template #default="{ row }">{{ money(row.pendingWithdraw, row.currency) }} · {{ row.pendingWithdrawCount || 0 }} 笔</template>
          </el-table-column>
        </el-table>
      </AdminTableCard>
    </div>
  </AdminPageShell>
</template>

<style scoped lang="scss">
.overview-page {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.search-form {
  padding-top: 6px;
}

.search-actions {
  margin-left: auto;
}

.stat-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

.stat {
  padding: 14px 16px;
  border: 1px solid #e5e7eb;
  border-radius: 12px;
  background: #fff;

  span,
  small {
    display: block;
    font-size: 13px;
    color: #64748b;
  }

  strong {
    display: block;
    margin: 6px 0 2px;
    font-size: 24px;
    line-height: 1.2;
  }

  &.is-blue strong { color: #0369a1; }
  &.is-red strong { color: #be123c; }
  &.is-green strong { color: #15803d; }
  &.is-teal strong { color: #0f766e; }
  &.is-indigo strong { color: #4338ca; }
  &.is-amber strong { color: #b45309; }
  &.is-slate strong { color: #334155; }
}

@media (max-width: 1200px) {
  .stat-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
