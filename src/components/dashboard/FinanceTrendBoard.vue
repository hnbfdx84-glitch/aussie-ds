<script setup lang="ts">
import { computed, ref } from 'vue'
import { FullScreen } from '@element-plus/icons-vue'
import { formatOrderPrice } from '@/utils/orderPrice'

import { useI18n } from 'vue-i18n'
const { t } = useI18n()

export interface FinanceTrendPoint {
  date: string
  paidAmount: number
  refundAmount: number
  netAmount?: number
  paidCount?: number
  refundCount?: number
}

const props = withDefaults(
    defineProps<{
      title?: string
      periodText?: string
      trend?: FinanceTrendPoint[]
      loading?: boolean
      height?: number
      paidLabel?: string
      refundLabel?: string
      showExpand?: boolean
    }>(),
    {
      periodText: '',
      trend: () => [],
      loading: false,
      height: 300,
      showExpand: false,
    },
)

const resolvedTitle = computed(() => props.title ?? t('finance.trendTitle'))
const resolvedPaidLabel = computed(() => props.paidLabel ?? t('finance.paidLabel'))
const resolvedRefundLabel = computed(() => props.refundLabel ?? t('finance.refundLabel'))


const emit = defineEmits<{ expand: [] }>()

const showPaid = ref(true)
const showRefund = ref(true)
const hoveredIndex = ref<number | null>(null)

type Pt = { x: number; y: number }

const points = computed(() => props.trend ?? [])

const paidTotal = computed(() => points.value.reduce((s, d) => s + (d.paidAmount || 0), 0))
const refundTotal = computed(() => points.value.reduce((s, d) => s + (d.refundAmount || 0), 0))

const axisMax = computed(() =>
  niceCeil(
    Math.max(
      0,
      ...points.value.map((d) => d.paidAmount || 0),
      ...points.value.map((d) => d.refundAmount || 0),
    ),
  ),
)

const ticks = computed(() => buildTicks(axisMax.value, 5))

const paidPath = computed(() =>
  smoothSvgPath(buildSeriesPoints(points.value.map((d) => d.paidAmount || 0), axisMax.value)),
)
const refundPath = computed(() =>
  smoothSvgPath(buildSeriesPoints(points.value.map((d) => d.refundAmount || 0), axisMax.value)),
)
const paidMarkers = computed(() =>
  buildSeriesPoints(points.value.map((d) => d.paidAmount || 0), axisMax.value),
)
const refundMarkers = computed(() =>
  buildSeriesPoints(points.value.map((d) => d.refundAmount || 0), axisMax.value),
)

const hovered = computed(() => {
  const i = hoveredIndex.value
  if (i == null || i < 0 || i >= points.value.length) return null
  return points.value[i]
})

const hoverLeft = computed(() => {
  const n = points.value.length
  const i = hoveredIndex.value
  if (i == null || n <= 0) return '50%'
  return `${((i + 0.5) / n) * 100}%`
})

const tooltipStyle = computed(() => {
  const n = points.value.length
  const i = hoveredIndex.value ?? 0
  const pct = n > 0 ? ((i + 0.5) / n) * 100 : 50
  if (pct < 18) return { left: '0%', transform: 'translateX(0)' }
  if (pct > 82) return { left: '100%', transform: 'translateX(-100%)' }
  return { left: `${pct}%`, transform: 'translateX(-50%)' }
})

const TILT_AFTER = 7
const SCROLL_AFTER = 14
const COL_PX = 56

const tiltLabels = computed(() => points.value.length > TILT_AFTER)
const scrollable = computed(() => points.value.length > SCROLL_AFTER)

const xLabels = computed(() => {
  const short = tiltLabels.value || points.value.length > 12
  return points.value.map((d) => (short ? d.date.slice(5) : d.date))
})

const chartInnerStyle = computed(() => ({
  width: '100%',
  minWidth: scrollable.value ? `${points.value.length * COL_PX}px` : '100%',
}))

function niceCeil(value: number) {
  if (value <= 0) return 1
  const exp = Math.pow(10, Math.floor(Math.log10(value)))
  const f = value / exp
  const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10
  return nice * exp
}

function buildTicks(max: number, count: number) {
  const ticks: number[] = []
  for (let i = count; i >= 0; i -= 1) ticks.push((max * i) / count)
  return ticks
}

function buildSeriesPoints(values: number[], max: number): Pt[] {
  const n = values.length
  if (!n) return []
  const axis = max > 0 ? max : 1
  return values.map((v, i) => ({
    x: ((i + 0.5) / n) * 100,
    y: 100 - (Math.max(0, v) / axis) * 100,
  }))
}

function smoothSvgPath(pts: Pt[]) {
  if (!pts.length) return ''
  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`
  if (pts.length === 2) return `M ${pts[0].x} ${pts[0].y} L ${pts[1].x} ${pts[1].y}`

  const n = pts.length
  const dx: number[] = []
  const dy: number[] = []
  const slope: number[] = []
  for (let i = 0; i < n - 1; i += 1) {
    dx[i] = pts[i + 1].x - pts[i].x
    dy[i] = pts[i + 1].y - pts[i].y
    slope[i] = dy[i] / (dx[i] || 1)
  }

  const tan: number[] = new Array(n)
  tan[0] = slope[0]
  tan[n - 1] = slope[n - 2]
  for (let i = 1; i < n - 1; i += 1) {
    tan[i] = slope[i - 1] * slope[i] <= 0 ? 0 : (slope[i - 1] + slope[i]) / 2
  }

  for (let i = 0; i < n - 1; i += 1) {
    if (Math.abs(slope[i]) < 1e-12) {
      tan[i] = 0
      tan[i + 1] = 0
      continue
    }
    const a = tan[i] / slope[i]
    const b = tan[i + 1] / slope[i]
    const s = a * a + b * b
    if (s > 9) {
      const t = 3 / Math.sqrt(s)
      tan[i] = t * a * slope[i]
      tan[i + 1] = t * b * slope[i]
    }
  }

  const clampY = (y: number) => Math.min(100, Math.max(0, y))
  let d = `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`
  for (let i = 0; i < n - 1; i += 1) {
    const p0 = pts[i]
    const p1 = pts[i + 1]
    const h = dx[i]
    const cp1x = p0.x + h / 3
    const cp1y = clampY(p0.y + (tan[i] * h) / 3)
    const cp2x = p1.x - h / 3
    const cp2y = clampY(p1.y - (tan[i + 1] * h) / 3)
    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`
  }
  return d
}

function formatAxisMoney(value: number) {
  if (value >= 1000000) return `${(value / 1000000).toFixed(1)}M`
  if (value >= 1000) return `${(value / 1000).toFixed(value >= 10000 ? 0 : 1)}k`
  return String(Math.round(value))
}

function formatMoney(amount: number) {
  return formatOrderPrice(amount ?? 0, 'AUD')
}

function onEnter(index: number) {
  hoveredIndex.value = index
}

function onLeave() {
  hoveredIndex.value = null
}
</script>

<template>
  <div v-loading="loading" class="finance-trend">
    <div class="finance-trend__head">
      <div class="finance-trend__title-row">
        <h3>{{ resolvedTitle }}</h3>
        <p v-if="periodText" class="finance-trend__period">{{ periodText }}</p>
      </div>
      <button
          v-if="showExpand"
          type="button"
          class="finance-trend__expand"
          :title="t('finance.viewLarge')"
          @click="emit('expand')"
      >
        <el-icon><FullScreen /></el-icon>
        <span>{{ t('finance.expandBtn') }}</span>
      </button>
    </div>

    <div class="finance-trend__kpis">
      <label class="finance-kpi finance-kpi--paid" :class="{ 'is-off': !showPaid }">
        <input v-model="showPaid" type="checkbox" />
        <span class="finance-kpi__line" aria-hidden="true" />
        <span class="finance-kpi__meta">
          <em>{{ resolvedPaidLabel }}</em>
          <strong>{{ formatMoney(paidTotal) }}</strong>
        </span>
      </label>
      <label class="finance-kpi finance-kpi--refund" :class="{ 'is-off': !showRefund }">
        <input v-model="showRefund" type="checkbox" />
        <span class="finance-kpi__line" aria-hidden="true" />
        <span class="finance-kpi__meta">
          <em>{{ resolvedRefundLabel }}</em>
          <strong>{{ formatMoney(refundTotal) }}</strong>
        </span>
      </label>
    </div>

    <div v-if="!points.length" class="finance-trend__empty">{{ t('finance.noData') }}</div>
    <div
      v-else
      class="finance-trend__chart"
      :class="{ 'is-tilt': tiltLabels, 'is-scroll': scrollable }"
      :style="{ '--plot-h': `${height}px` }"
      @mouseleave="onLeave"
    >
      <div class="finance-trend__axis-label">{{ t('finance.amountAud') }}</div>
      <div class="finance-trend__y">
        <span v-for="tick in ticks" :key="`t-${tick}`">{{ formatAxisMoney(tick) }}</span>
      </div>

      <div class="finance-trend__scroll" :class="{ 'is-scroll': scrollable }">
        <div class="finance-trend__scroll-inner" :style="chartInnerStyle">
          <div class="finance-trend__plot">
        <div class="finance-trend__grid" aria-hidden="true">
          <i v-for="tick in ticks" :key="`g-${tick}`" />
        </div>

        <svg class="finance-trend__svg" viewBox="0 0 100 100" preserveAspectRatio="none">
          <path
            v-if="showPaid && paidPath"
            class="finance-trend__path finance-trend__path--paid"
            fill="none"
            :d="paidPath"
          />
          <path
            v-if="showRefund && refundPath"
            class="finance-trend__path finance-trend__path--refund"
            fill="none"
            :d="refundPath"
          />
        </svg>

        <div class="finance-trend__dots">
          <i
            v-for="(p, idx) in (showPaid ? paidMarkers : [])"
            :key="`pm-${idx}`"
            class="finance-trend__dot finance-trend__dot--paid"
            :style="{ left: `${p.x}%`, top: `${p.y}%` }"
          />
          <i
            v-for="(p, idx) in (showRefund ? refundMarkers : [])"
            :key="`rm-${idx}`"
            class="finance-trend__dot finance-trend__dot--refund"
            :style="{ left: `${p.x}%`, top: `${p.y}%` }"
          />
        </div>

        <div
          v-if="hoveredIndex != null"
          class="finance-trend__crosshair"
          :style="{ left: hoverLeft }"
        />

        <div v-if="hovered" class="finance-trend__tooltip" :style="tooltipStyle">
          <div class="finance-trend__tooltip-date">{{ hovered.date }}</div>
          <div v-if="showPaid" class="finance-trend__tooltip-row">
            <i class="finance-trend__swatch finance-trend__swatch--paid" />
            <span>{{ resolvedPaidLabel }}</span>
            <strong>{{ formatMoney(hovered.paidAmount) }}</strong>
          </div>
          <div v-if="showRefund" class="finance-trend__tooltip-row">
            <i class="finance-trend__swatch finance-trend__swatch--refund" />
            <span>{{ resolvedRefundLabel }}</span>
            <strong>{{ formatMoney(hovered.refundAmount) }}</strong>
          </div>
        </div>

        <div class="finance-trend__hit">
          <button
            v-for="(d, idx) in points"
            :key="`hit-${d.date}`"
            type="button"
            class="finance-trend__hit-col"
            @mouseenter="onEnter(idx)"
          />
        </div>
      </div>

          <div class="finance-trend__x" :class="{ 'is-tilt': tiltLabels }">
            <span v-for="(label, idx) in xLabels" :key="`x-${idx}`">{{ label }}</span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.finance-trend {
  background: #fff;
  border: 1px solid #e5e7eb;
  border-radius: 12px;
  padding: 20px 20px 16px;
  box-shadow: 0 2px 10px rgba(15, 23, 42, 0.04);

  &__head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 14px;
  }

  &__expand {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    border: 1px solid #e5e7eb;
    background: #fff;
    color: #4b5563;
    border-radius: 8px;
    padding: 4px 10px;
    font-size: 12px;
    cursor: pointer;
    line-height: 1.4;
    flex: 0 0 auto;

    &:hover {
      color: #1d4ed8;
      border-color: #93c5fd;
      background: #eff6ff;
    }
  }

  &__title-row {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 10px 14px;

    h3 {
      margin: 0;
      font-size: 18px;
      font-weight: 700;
      color: #111827;
    }
  }

  &__period {
    margin: 0;
    font-size: 12px;
    color: #9ca3af;
  }

  &__kpis {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    margin-bottom: 16px;
  }

  &__empty {
    padding: 56px 0;
    text-align: center;
    color: #9ca3af;
    font-size: 14px;
  }

  &__chart {
    display: grid;
    grid-template-columns: 14px 42px minmax(0, 1fr);
    grid-template-rows: var(--plot-h, 250px) auto;
    column-gap: 4px;
    row-gap: 8px;
  }

  &__scroll {
    grid-column: 3;
    grid-row: 1 / span 2;
    min-width: 0;
    overflow-x: hidden;
    overflow-y: hidden;

    &.is-scroll {
      overflow-x: auto;
      scrollbar-width: thin;
      scrollbar-color: #cbd5e1 transparent;

      &::-webkit-scrollbar {
        height: 8px;
      }

      &::-webkit-scrollbar-thumb {
        background: #cbd5e1;
        border-radius: 999px;
      }
    }
  }

  &__scroll-inner {
    display: grid;
    grid-template-rows: var(--plot-h, 300px) auto;
    row-gap: 8px;
    min-width: 100%;
    box-sizing: border-box;
  }

  &.is-tilt &__scroll-inner,
  &__chart.is-tilt &__scroll-inner {
    padding-right: 18px;
  }

  &__axis-label {
    grid-column: 1;
    grid-row: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 11px;
    color: #9ca3af;
    writing-mode: vertical-rl;
    text-orientation: mixed;
    white-space: nowrap;
  }

  &__y {
    grid-column: 2;
    grid-row: 1;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: 2px 0;
    font-size: 11px;
    color: #9ca3af;
    text-align: right;
    line-height: 1;
  }

  &__plot {
    position: relative;
    border-bottom: 1px solid #e5e7eb;
    min-width: 0;
    overflow: hidden;
  }

  &__grid {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    pointer-events: none;

    i {
      display: block;
      height: 0;
      border-top: 1px solid #f1f5f9;
    }
  }

  &__svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    z-index: 2;
  }

  &__path {
    stroke-width: 1.75;
    stroke-linecap: round;
    stroke-linejoin: round;
    vector-effect: non-scaling-stroke;

    &--paid {
      stroke: #22c55e;
    }

    &--refund {
      stroke: #0ea5e9;
    }
  }

  &__dots {
    position: absolute;
    inset: 0;
    z-index: 3;
    pointer-events: none;
  }

  &__dot {
    position: absolute;
    width: 8px;
    height: 8px;
    margin: -4px 0 0 -4px;
    border-radius: 50%;
    background: #fff;
    box-sizing: border-box;

    &--paid {
      border: 2px solid #22c55e;
    }

    &--refund {
      border: 2px solid #0ea5e9;
    }
  }

  &__crosshair {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 0;
    border-left: 1px dashed #94a3b8;
    transform: translateX(-50%);
    z-index: 4;
    pointer-events: none;
  }

  &__tooltip {
    position: absolute;
    top: 12px;
    z-index: 5;
    min-width: 176px;
    padding: 10px 12px;
    border-radius: 8px;
    background: #fff;
    border: 1px solid #e5e7eb;
    box-shadow: 0 8px 24px rgba(15, 23, 42, 0.12);
    pointer-events: none;
  }

  &__tooltip-date {
    margin-bottom: 8px;
    font-size: 12px;
    font-weight: 600;
    color: #334155;
  }

  &__tooltip-row {
    display: grid;
    grid-template-columns: 10px 1fr auto;
    align-items: center;
    gap: 8px;
    margin-top: 6px;
    font-size: 12px;
    color: #64748b;

    strong {
      color: #0f172a;
      font-weight: 700;
    }
  }

  &__swatch {
    width: 8px;
    height: 8px;
    border-radius: 50%;

    &--paid {
      background: #22c55e;
    }

    &--refund {
      background: #0ea5e9;
    }
  }

  &__hit {
    position: absolute;
    inset: 0;
    display: flex;
    z-index: 6;
  }

  &__hit-col {
    flex: 1 1 0;
    min-width: 0;
    border: 0;
    padding: 0;
    margin: 0;
    background: transparent;
    cursor: crosshair;
  }

  &__x {
    display: flex;
    justify-content: space-between;
    gap: 0;
    min-width: 0;

    span {
      flex: 1 1 0;
      min-width: 0;
      text-align: center;
      font-size: 11px;
      color: #9ca3af;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    &.is-tilt {
      height: 52px;
      padding: 8px 8px 0 0;
      overflow: visible;

      span {
        overflow: visible;
        text-overflow: clip;
        transform: rotate(-42deg);
        transform-origin: 18px 2px;
        font-size: 10px;
        line-height: 1;
      }
    }
  }
}

.finance-kpi {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  min-width: 188px;
  padding: 10px 14px;
  border-radius: 10px;
  border: 1px solid transparent;
  cursor: pointer;
  user-select: none;

  input {
    width: 15px;
    height: 15px;
    cursor: pointer;
  }

  &__line {
    position: relative;
    width: 28px;
    height: 2px;
    border-radius: 999px;
    background: currentColor;

    &::after {
      content: '';
      position: absolute;
      top: 50%;
      left: 50%;
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: #fff;
      border: 2px solid currentColor;
      transform: translate(-50%, -50%);
      box-sizing: border-box;
    }
  }

  &__meta {
    display: flex;
    flex-direction: column;
    gap: 2px;

    em {
      font-style: normal;
      font-size: 12px;
      font-weight: 600;
    }

    strong {
      font-size: 18px;
      font-weight: 700;
      color: #111827;
    }
  }

  &--paid {
    color: #22c55e;
    background: #f0fdf4;
    border-color: #dcfce7;

    em {
      color: #16a34a;
    }

    input {
      accent-color: #22c55e;
    }
  }

  &--refund {
    color: #0ea5e9;
    background: #f0f9ff;
    border-color: #e0f2fe;

    em {
      color: #0284c7;
    }

    input {
      accent-color: #0ea5e9;
    }
  }

  &.is-off {
    opacity: 0.48;
    filter: grayscale(0.35);
  }
}
</style>
