<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import BrandLogo from '@/components/BrandLogo.vue'
import type { InvoiceDetail } from '@/types/bill'
import { INVOICE_ISSUER } from '@/constants/invoice'

const props = defineProps<{
  invoice: InvoiceDetail
}>()

const { t, locale } = useI18n()

/** 截图样式：AU $1,234.56 */
function moneyAu(amount: number) {
  const formatted = new Intl.NumberFormat('en-AU', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount)
  return `AU $${formatted}`
}

const formatDisplayDate = (value?: string) => {
  if (!value) return '—'
  const date = new Date(value.includes('T') || value.includes(' ') ? value : `${value}T00:00:00`)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat(locale.value === 'zh-CN' ? 'en-US' : locale.value, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(date)
}

const issuer = computed(() => props.invoice.issuer ?? INVOICE_ISSUER)

function displayText(value?: string | number | null) {
  if (value == null || value === '') return '—'
  return String(value)
}

function moneyOrDash(amount?: number | null) {
  if (amount == null || !Number.isFinite(amount)) return '—'
  return moneyAu(amount)
}

function lineUnitPrice(item: InvoiceDetail['items'][number]) {
  if (item.unitPrice != null && Number.isFinite(item.unitPrice)) return item.unitPrice
  if (props.invoice.type === 'ENTRY_FEE') return item.net
  return undefined
}

function lineQuantity(item: InvoiceDetail['items'][number]) {
  if (item.quantity != null && Number.isFinite(item.quantity)) return item.quantity
  if (props.invoice.type === 'ENTRY_FEE') return 1
  return undefined
}

function lineFreight(item: InvoiceDetail['items'][number]) {
  if (item.freight != null && Number.isFinite(item.freight)) return item.freight
  if (props.invoice.type === 'ENTRY_FEE') return 0
  return undefined
}
</script>

<template>
  <article class="invoice-doc">
    <header class="invoice-doc__header">
      <div class="invoice-doc__logo" aria-hidden="true">
        <BrandLogo :alt="issuer.name" />
      </div>
      <div class="invoice-doc__meta">
        <h1 class="invoice-doc__title">{{ t('bills.invoice') }}</h1>
        <dl class="invoice-doc__kv">
          <div>
            <dt>{{ t('bills.invoiceNumber') }}</dt>
            <dd>{{ invoice.invoiceNumber }}</dd>
          </div>
          <div>
            <dt>{{ t('bills.issueDate') }}</dt>
            <dd>{{ invoice.issueTime }}</dd>
          </div>
          <div>
            <dt>{{ t('bills.paidDate') }}</dt>
            <dd>{{ invoice.paidTime }}</dd>
          </div>
        </dl>
      </div>
    </header>

    <section class="invoice-doc__parties">
      <div class="invoice-doc__party">
        <div class="invoice-doc__party-name">
          <strong>{{ issuer.name }}</strong>
        </div>
        <p v-if="issuer.companyName" class="invoice-doc__company">{{ issuer.companyName }}</p>
        <p v-for="(line, idx) in issuer.addressLines" :key="`issuer-${idx}`">{{ line }}</p>
        <p v-if="issuer.email">{{ issuer.email }}</p>
      </div>
      <div class="invoice-doc__party invoice-doc__party--billto">
        <div class="invoice-doc__party-label">{{ t('bills.billTo') }}</div>
        <p>{{ invoice.billTo.name || '—' }}</p>
        <p v-for="(line, idx) in invoice.billTo.addressLines" :key="`billto-${idx}`">{{ line }}</p>
        <p v-if="invoice.billTo.phone">{{ invoice.billTo.phone }}</p>
        <p v-if="invoice.billTo.email">{{ invoice.billTo.email }}</p>
        <p v-if="invoice.billTo.taxId">{{ invoice.billTo.taxId }}</p>
      </div>
    </section>

    <section class="invoice-doc__fees">
      <h2 class="invoice-doc__section-title">{{ t('bills.feesTitle') }}</h2>

      <table class="invoice-doc__table">
        <thead>
          <tr>
            <th>{{ t('bills.colOrderNo') }}</th>
            <th class="is-center">{{ t('bills.colSku') }}</th>
            <th class="is-center">{{ t('bills.colUnitPrice') }}</th>
            <th class="is-center">{{ t('bills.colQuantity') }}</th>
            <th class="is-center">{{ t('bills.colFreight') }}</th>
            <th class="is-num">{{ t('bills.colTotal') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(item, idx) in invoice.items" :key="idx">
            <td>{{ displayText(item.orderId || invoice.orderId) }}</td>
            <td class="is-center">{{ displayText(item.sku || (invoice.type === 'ENTRY_FEE' ? item.title : undefined)) }}</td>
            <td class="is-center">{{ moneyOrDash(lineUnitPrice(item)) }}</td>
            <td class="is-center">{{ displayText(lineQuantity(item)) }}</td>
            <td class="is-center">{{ moneyOrDash(lineFreight(item)) }}</td>
            <td class="is-num">{{ moneyAu(item.net) }}</td>
          </tr>
        </tbody>
        <tfoot>
          <tr class="invoice-doc__subtotal-row">
            <td colspan="5"><strong>{{ t('bills.subtotal') }}</strong></td>
            <td class="is-num"><strong>{{ moneyAu(invoice.subtotalNet) }}</strong></td>
          </tr>
        </tfoot>
      </table>
    </section>
  </article>
</template>

<style scoped lang="scss">
.invoice-doc {
  --invoice-col-gap: 32px;
  --invoice-split: 1fr 1fr;

  background: #fff;
  color: #111;
  font-family: ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Helvetica, Arial, sans-serif;
  padding: 48px 52px;
  max-width: 820px;
  margin: 0 auto;
  line-height: 1.45;

  &__header,
  &__parties {
    display: grid;
    grid-template-columns: var(--invoice-split);
    gap: var(--invoice-col-gap);
    align-items: start;
    margin-bottom: 36px;
  }

  &__meta {
    min-width: 0;
  }

  &__title {
    margin: 0 0 18px;
    font-size: 34px;
    font-weight: 700;
    letter-spacing: -0.02em;
    color: #000;
  }

  &__kv {
    margin: 0;
    display: grid;
    gap: 6px;

    div {
      display: grid;
      grid-template-columns: 130px 1fr;
      gap: 8px;
      font-size: 14px;
    }

    dt {
      margin: 0;
      color: #6b7280;
      font-weight: 400;
    }

    dd {
      margin: 0;
      color: #111;
    }
  }

  &__logo {
    width: 135px;
    height: 135px;
    flex-shrink: 0;
  }

  &__party {
    min-width: 0;
    font-size: 14px;
    color: #374151;

    p {
      margin: 0 0 2px;
    }

    &--billto {
      text-align: left;
    }
  }

  &__company {
    color: #111;
    font-weight: 500;
    margin-bottom: 4px !important;
  }

  &__party-label {
    color: #111;
    font-size: 16px;
    font-weight: 600;
    margin-bottom: 6px;
  }

  &__party-name {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
    margin-bottom: 6px;
    color: #111;

    strong {
      font-size: 16px;
      font-weight: 600;
    }
  }

  &__fees {
    font-size: 14px;
    margin-bottom: 28px;
  }

  &__section-title {
    margin: 0 0 14px;
    font-size: 16px;
    font-weight: 700;
    color: #111;
  }

  &__table {
    width: 100%;
    border-collapse: collapse;
    table-layout: fixed;
    color: #4b5563;

    th,
    td {
      padding: 10px 8px;
      vertical-align: middle;
      word-break: break-word;
    }

    thead th {
      color: #374151;
      font-weight: 700;
      border-bottom: 2px solid #d1d5db;
      padding-top: 0;
      text-align: left;
    }

    th.is-center,
    td.is-center {
      text-align: center;
      white-space: nowrap;
    }

    th.is-num,
    td.is-num {
      text-align: right;
      white-space: nowrap;
    }

    th:nth-child(1),
    td:nth-child(1) {
      width: 22%;
      padding-left: 0;
    }

    th:nth-child(2),
    td:nth-child(2) {
      width: 18%;
    }

    th:nth-child(3),
    td:nth-child(3),
    th:nth-child(5),
    td:nth-child(5),
    th:nth-child(6),
    td:nth-child(6) {
      width: 15%;
    }

    th:nth-child(4),
    td:nth-child(4) {
      width: 10%;
    }

    th:last-child,
    td:last-child {
      padding-right: 0;
    }
  }

  &__subtotal-row {
    color: #111;

    td {
      border-bottom: none;
      padding-top: 14px;
    }

    strong {
      font-weight: 700;
    }
  }
}

@media (max-width: 720px) {
  .invoice-doc {
    padding: 28px 20px;

    &__header,
    &__parties {
      grid-template-columns: 1fr;
      gap: 12px;
    }

    &__logo {
      justify-self: start;
    }

    &__kv div {
      grid-template-columns: 110px 1fr;
    }

    &__table {
      font-size: 12px;

      th,
      td {
        padding: 8px 4px;
      }
    }
  }
}

@media print {
  .invoice-doc {
    padding: 0;
    max-width: none;
  }
}
</style>
