<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { Check, RefreshRight } from '@element-plus/icons-vue'
import AdminPageShell from '@/admin-console/components/AdminPageShell.vue'
import AdminHeaderCard from '@/admin-console/components/AdminHeaderCard.vue'
import {
  getCardPayChannel,
  saveCardPayChannel,
  type CardPayChannelSetting,
} from '@/admin-console/api/cardPayChannel'

type CardChannel = CardPayChannelSetting['channel']

const loading = ref(false)
const saving = ref(false)
const selected = ref<CardChannel>('STRIPE')
const saved = ref<CardChannel>('STRIPE')
const airwallexReady = ref(false)
const stripeReady = ref(false)

const dirty = computed(() => selected.value !== saved.value)

const options: Array<{
  value: CardChannel
  title: string
  mark: string
  meta: string
  summary: string
  ready: () => boolean
}> = [
  {
    value: 'AIRWALLEX',
    title: 'Airwallex',
    mark: 'A',
    meta: '多币种归集',
    summary: '澳元、美元、英镑、欧元进同一个收款账户。新订单和入驻费都走这家。',
    ready: () => airwallexReady.value,
  },
  {
    value: 'STRIPE',
    title: 'Stripe',
    mark: 'S',
    meta: '原有收银台',
    summary: '沿用现有 Stripe 收银台。已经用 Airwallex 付过的订单，退款仍回到 Airwallex。',
    ready: () => stripeReady.value,
  },
]

function channelLabel(channel: CardChannel) {
  return channel === 'AIRWALLEX' ? 'Airwallex' : 'Stripe'
}

function footLabel(channel: CardChannel) {
  const option = options.find((item) => item.value === channel)
  if (!option?.ready()) return '密钥未配置，不能选用'
  if (selected.value === channel && saved.value !== channel) return '待保存'
  if (saved.value === channel) return '正在使用'
  return '点击选用'
}

function applySetting(setting: CardPayChannelSetting) {
  airwallexReady.value = setting.airwallexReady
  stripeReady.value = setting.stripeReady
  const channel = setting.channel === 'AIRWALLEX' ? 'AIRWALLEX' : 'STRIPE'
  selected.value = channel
  saved.value = channel
}

async function loadSettings() {
  loading.value = true
  try {
    applySetting(await getCardPayChannel())
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : '读取支付渠道失败')
  } finally {
    loading.value = false
  }
}

function choose(channel: CardChannel) {
  const option = options.find((item) => item.value === channel)
  if (!option?.ready()) {
    ElMessage.warning(channel === 'AIRWALLEX' ? 'Airwallex 密钥未配置' : 'Stripe 密钥未配置')
    return
  }
  selected.value = channel
}

async function handleSave() {
  if (!dirty.value) return
  saving.value = true
  try {
    applySetting(await saveCardPayChannel(selected.value))
    ElMessage.success('已更新银行卡收款渠道')
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : '保存支付渠道失败')
  } finally {
    saving.value = false
  }
}

onMounted(loadSettings)
</script>

<template>
  <AdminPageShell>
    <AdminHeaderCard
      title="支付设置"
      subtitle="设置银行卡的收款渠道。用户端仍是只有一个「银行卡支付」选项。切换收款渠道不影响原渠道退款，已支付订单仍按原渠道退款。"
    >
      <template #actions>
        <el-button :icon="RefreshRight" :loading="loading" @click="loadSettings">刷新</el-button>
        <el-button type="primary" :loading="saving" :disabled="!dirty" @click="handleSave">
          {{ dirty ? '保存更改' : '已保存' }}
        </el-button>
      </template>
    </AdminHeaderCard>

    <div v-loading="loading" class="pay-board">
      <div class="pay-status" :class="{ 'is-dirty': dirty }">
        <span class="pay-status__label">{{ dirty ? '待保存' : '当前收款渠道' }}</span>
        <strong>{{ channelLabel(dirty ? selected : saved) }}</strong>
        <span class="pay-status__hint">
          {{ dirty ? '保存后，新的订单支付和入驻费支付改走该渠道。' : '新的订单支付和入驻费支付都使用该渠道。' }}
        </span>
      </div>

      <div class="pay-grid">
        <button
          v-for="item in options"
          :key="item.value"
          type="button"
          class="pay-option"
          :class="[
            `is-${item.value.toLowerCase()}`,
            {
              'is-selected': selected === item.value,
              'is-live': saved === item.value,
              'is-disabled': !item.ready(),
            },
          ]"
          @click="choose(item.value)"
        >
          <span class="pay-option__top">
            <span class="pay-mark" aria-hidden="true">{{ item.mark }}</span>
            <span class="pay-option__name">
              <span class="pay-option__title">{{ item.title }}</span>
              <span class="pay-option__meta">{{ item.meta }}</span>
            </span>
            <span class="pay-pill">{{ item.ready() ? '已配置' : '未配置' }}</span>
          </span>

          <span class="pay-option__summary">{{ item.summary }}</span>

          <span class="pay-option__foot">
            <el-icon v-if="selected === item.value"><Check /></el-icon>
            <span>{{ footLabel(item.value) }}</span>
          </span>
        </button>
      </div>
    </div>
  </AdminPageShell>
</template>

<style scoped>
.pay-board {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.pay-status {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 18px;
  background: #fff;
  border: 1px solid #e7eaf0;
  border-radius: 14px;
}

.pay-status.is-dirty {
  background: #fffaf3;
  border-color: #f3d7b0;
}

.pay-status__label {
  flex-shrink: 0;
  padding: 2px 8px;
  border-radius: 999px;
  background: #eef2ff;
  color: #4338ca;
  font-size: 12px;
  font-weight: 600;
}

.pay-status.is-dirty .pay-status__label {
  background: #ffedd5;
  color: #c2410c;
}

.pay-status strong {
  font-size: 16px;
  color: #111827;
}

.pay-status__hint {
  color: #6b7280;
  font-size: 13px;
}

.pay-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.pay-option {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-height: 210px;
  padding: 18px 18px 14px;
  text-align: left;
  font: inherit;
  color: inherit;
  background: #fff;
  border: 1px solid #e7eaf0;
  border-radius: 16px;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
  cursor: pointer;
  transition: border-color 0.15s ease, box-shadow 0.15s ease, transform 0.15s ease;
}

.pay-option:hover:not(.is-disabled) {
  transform: translateY(-1px);
  box-shadow: 0 8px 20px rgba(15, 23, 42, 0.06);
}

.pay-option.is-selected.is-airwallex {
  border-color: #fb923c;
  box-shadow: 0 0 0 3px rgba(251, 146, 60, 0.18);
}

.pay-option.is-selected.is-stripe {
  border-color: #635bff;
  box-shadow: 0 0 0 3px rgba(99, 91, 255, 0.16);
}

.pay-option.is-disabled {
  cursor: not-allowed;
  background: #f8fafc;
  box-shadow: none;
}

.pay-option.is-disabled .pay-mark,
.pay-option.is-disabled .pay-option__title,
.pay-option.is-disabled .pay-option__summary {
  opacity: 0.55;
}

.pay-option__top {
  display: flex;
  align-items: center;
  gap: 12px;
}

.pay-mark {
  display: grid;
  place-items: center;
  width: 42px;
  height: 42px;
  flex-shrink: 0;
  border-radius: 12px;
  color: #fff;
  font-size: 18px;
  font-weight: 700;
}

.is-airwallex .pay-mark {
  background: linear-gradient(145deg, #fb923c, #ea580c);
}

.is-stripe .pay-mark {
  background: linear-gradient(145deg, #818cf8, #4f46e5);
}

.pay-option__name {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1;
}

.pay-option__title {
  font-size: 18px;
  font-weight: 600;
  letter-spacing: -0.02em;
  color: #111827;
}

.pay-option__meta {
  color: #6b7280;
  font-size: 12px;
}

.pay-pill {
  flex-shrink: 0;
  padding: 3px 8px;
  border-radius: 999px;
  background: #ecfdf3;
  color: #047857;
  font-size: 12px;
  font-weight: 600;
}

.is-disabled .pay-pill {
  background: #f3f4f6;
  color: #6b7280;
  opacity: 1;
}

.pay-option__summary {
  color: #374151;
  font-size: 14px;
  line-height: 1.65;
}

.pay-option__foot {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: auto;
  padding-top: 12px;
  border-top: 1px solid #f1f5f9;
  color: #6b7280;
  font-size: 13px;
  font-weight: 600;
}

.is-selected.is-airwallex .pay-option__foot {
  color: #c2410c;
}

.is-selected.is-stripe .pay-option__foot {
  color: #4338ca;
}

.pay-facts {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 18px;
  margin: 0;
  padding: 0;
  list-style: none;
  color: #6b7280;
  font-size: 13px;
}

.pay-facts li {
  position: relative;
  padding-left: 12px;
}

.pay-facts li::before {
  content: '';
  position: absolute;
  left: 0;
  top: 0.55em;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #cbd5e1;
}

@media (max-width: 800px) {
  .pay-grid,
  .pay-status {
    grid-template-columns: 1fr;
  }

  .pay-status {
    flex-wrap: wrap;
  }
}
</style>
