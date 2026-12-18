<script setup lang="ts">
import { computed, ref } from 'vue'
import { FullScreen } from '@element-plus/icons-vue'
import type { DashboardTrendPoint } from '@/api/dashboard'
import { formatOrderPrice } from '@/utils/orderPrice'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

const props = withDefaults(
  defineProps<{
    title?: string
    periodText?: string
    trend?: DashboardTrendPoint[]
    loading?: boolean
    height?: number
    showExpand?: boolean
  }>(),
  {
    title: undefined,
    periodText: '',
    trend: () => [],
    loading: false,
    height: 280,
    showExpand: true,
  },
)

const resolvedTitle = computed(() => props.title ?? t('dashboard.trendTitle'))

const emit = defineEmits<{ expand: [] }>()

const showOrderSeries = ref(true)
const showExpenditureSeries = ref(true)
const hoveredIndex = ref<number | null>(null)

type Pt = { x: number; y: number }

const points = computed(() => props.trend ?? [])

const orderTotal = computed(() => points.value.reduce((s, d) => s + (d.orderCount || 0), 0))
const expenditureTotal = computed(() =>
  points.value.reduce((s, d) => s + (d.expenditureAmount || 0), 0),
)

const orderAxisMax = computed(() => niceCeil(Math.max(0, ...points.value.map((d) => d.orderCount))))
const expenditureAxisMax = computed(() =>
  niceCeil(Math.max(0, ...points.value.map((d) => d.expenditureAmount))),
)

const leftTicks = computed(() => buildTicks(orderAxisMax.value, 5))
const rightTicks = computed(() => buildTicks(expenditureAxisMax.value, 5))

const orderPath = computed(() =>
  smoothSvgPath(buildSeriesPoints(points.value.map((d) => d.orderCount), orderAxisMax.value)),
)
const moneyPath = computed(() =>
  smoothSvgPath(
    buildSeriesPoints(points.value.map((d) => d.expenditureAmount), expenditureAxisMax.value),
  ),
)
const orderMarkers = computed(() =>
  buildSeriesPoints(points.value.map((d) => d.orderCount), orderAxisMax.value),
)
const moneyMarkers = computed(() =>
  buildSeriesPoints(points.value.map((d) => d.expenditureAmount), expenditureAxisMax.value),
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

function buildSeriesPoints(values: number[], axisMax: number): Pt[] {
  const n = values.length
  if (!n) return []
  const max = axisMax > 0 ? axisMax : 1
  return values.map((v, i) => ({
    x: ((i + 0.5) / n) * 100,
    y: 100 - (Math.max(0, v) / max) * 100,
  }))
}

/** 单调三次样条：避免 Catmull-Rom 在 0 附近过冲穿出 X 轴 */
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

function formatNum(value: number) {
  return value.toLocaleString('en-US')
}

function onEnter(index: number) {
  hoveredIndex.value = index
}

function onLeave() {
  hoveredIndex.value = null
}
</script>

<template>
  <div v-loading="loading" class="trend-board">
    <div class="trend-board__head">
      <div class="trend-board__title-row">
        <h3>{{ resolvedTitle }}</h3>
        <p v-if="periodText" class="trend-board__period">{{ periodText }}</p>
      </div>
      <button
        v-if="showExpand"
        type="button"
        class="trend-board__expand"
        :title="t('dashboard.trendViewLarge')"
        @click="emit('expand')"
      >
        <el-icon><FullScreen /></el-icon>
        <span>{{ t('dashboard.trendExpandBtn') }}</span>
      </button>
    </div>

    <div class="trend-board__kpis">
      <label class="trend-kpi trend-kpi--order" :class="{ 'is-off': !showOrderSeries }">
        <input v-model="showOrderSeries" type="checkbox" />
        <span class="trend-kpi__line" aria-hidden="true" />
        <span class="trend-kpi__meta">
          <em>{{ t('dashboard.trendOrderCount') }}</em>
          <strong>{{ formatNum(orderTotal) }}</strong>
        </span>
      </label>
      <label class="trend-kpi trend-kpi--money" :class="{ 'is-off': !showExpenditureSeries }">
        <input v-model="showExpenditureSeries" type="checkbox" />
        <span class="trend-kpi__line" aria-hidden="true" />
        <span class="trend-kpi__meta">
          <em>{{ t('dashboard.trendExpenditure') }}</em>
          <strong>{{ formatMoney(expenditureTotal) }}</strong>
        </span>
      </label>
    </div>

    <div v-if="!points.length" class="trend-board__empty">{{ t('dashboard.trendNoData') }}</div>
    <div
      v-else
      class="trend-board__chart"
      :class="{ 'is-tilt': tiltLabels, 'is-scroll': scrollable }"
      :style="{ '--plot-h': `${height}px` }"
      @mouseleave="onLeave"
    >
      <div class="trend-board__axis-label trend-board__axis-label--left">{{ t('dashboard.trendOrderCount') }}</div>
      <div class="trend-board__y trend-board__y--left">
        <span v-for="tick in leftTicks" :key="`l-${tick}`">{{ formatNum(tick) }}</span>
      </div>

      <div class="trend-board__scroll" :class="{ 'is-scroll': scrollable }">
        <div class="trend-board__scroll-inner" :style="chartInnerStyle">
          <div class="trend-board__plot">
        <div class="trend-board__grid" aria-hidden="true">
          <i v-for="tick in leftTicks" :key="`g-${tick}`" />
        </div>

        <svg class="trend-board__svg" viewBox="0 0 100 100" preserveAspectRatio="none">
          <path
            v-if="showOrderSeries && orderPath"
            class="trend-board__path trend-board__path--order"
            fill="none"
            :d="orderPath"
          />
          <path
            v-if="showExpenditureSeries && moneyPath"
            class="trend-board__path trend-board__path--money"
            fill="none"
            :d="moneyPath"
          />
        </svg>

        <div class="trend-board__dots">
          <i
            v-for="(p, idx) in (showOrderSeries ? orderMarkers : [])"
            :key="`om-${idx}`"
            class="trend-board__dot trend-board__dot--order"
            :style="{ left: `${p.x}%`, top: `${p.y}%` }"
          />
          <i
            v-for="(p, idx) in (showExpenditureSeries ? moneyMarkers : [])"
            :key="`em-${idx}`"
            class="trend-board__dot trend-board__dot--money"
            :style="{ left: `${p.x}%`, top: `${p.y}%` }"
          />
        </div>

        <div
          v-if="hoveredIndex != null"
          class="trend-board__crosshair"
          :style="{ left: hoverLeft }"
        />

            <div v-if="hovered" class="trend-board__tooltip" :style="tooltipStyle">
              <div class="trend-board__tooltip-date">{{ hovered.date }}</div>
              <div v-if="showOrderSeries" class="trend-board__tooltip-row">
                <i class="trend-board__swatch trend-board__swatch--order" />
                <span>{{ t('dashboard.trendOrderCount') }}</span>
                <strong>{{ formatNum(hovered.orderCount) }}</strong>
              </div>
              <div v-if="showExpenditureSeries" class="trend-board__tooltip-row">
                <i class="trend-board__swatch trend-board__swatch--money" />
                <span>{{ t('dashboard.trendExpenditureShort') }}</span>
                <strong>{{ formatMoney(hovered.expenditureAmount) }}</strong>
              </div>
            </div>

        <div class="trend-board__hit">
          <button
            v-for="(d, idx) in points"
            :key="`hit-${d.date}`"
            type="button"
            class="trend-board__hit-col"
            @mouseenter="onEnter(idx)"
          />
        </div>
          </div>
          <div class="trend-board__x" :class="{ 'is-tilt': tiltLabels }">
            <span v-for="(label, idx) in xLabels" :key="`x-${idx}`">{{ label }}</span>
          </div>
        </div>
      </div>

      <div class="trend-board__y trend-board__y--right">
        <span v-for="tick in rightTicks" :key="`r-${tick}`">{{ formatAxisMoney(tick) }}</span>
      </div>
      <div class="trend-board__axis-label trend-board__axis-label--right">{{ t('dashboard.trendExpenditure') }}</div>    </div>
  </div>
</template>

<style scoped lang="scss">
.trend-board {
  background: #fff;
  border: 1px solid #e5e7eb;
  border-radius: 12px;
  padding: 20px 24px 16px 20px;
  box-shadow: 0 2px 10px rgba(15, 23, 42, 0.04);
  overflow: visible;

  &__head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 14px;
  }

  &__title-row {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 10px 14px;
    min-width: 0;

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
    line-height: 1.4;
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

    &:hover {
      color: #1d4ed8;
      border-color: #93c5fd;
      background: #eff6ff;
    }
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
    grid-template-columns: 24px 56px minmax(0, 1fr) 64px 28px;
    grid-template-rows: var(--plot-h, 280px) auto;
    column-gap: 8px;
    row-gap: 8px;
    overflow: visible;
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
    grid-template-rows: var(--plot-h, 280px) auto;
    row-gap: 8px;
    min-width: 100%;
    box-sizing: border-box;
  }

  &__chart.is-tilt &__scroll-inner {
    padding-right: 18px;
  }

  &__axis-label {
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 11px;
    color: #9ca3af;
    letter-spacing: 0.04em;
    user-select: none;
    writing-mode: vertical-rl;
    text-orientation: mixed;
    white-space: nowrap;

    &--left {
      grid-column: 1;
      grid-row: 1;
    }

    &--right {
      grid-column: 5;
      grid-row: 1;
    }
  }

  &__y {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: 2px 0;
    font-size: 11px;
    color: #9ca3af;
    line-height: 1;
    user-select: none;

    &--left {
      grid-column: 2;
      grid-row: 1;
      text-align: right;
    }

    &--right {
      grid-column: 4;
      grid-row: 1;
      text-align: left;
      padding-left: 2px;
      white-space: nowrap;
      overflow: visible;
    }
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
    overflow: visible;
    z-index: 2;
  }

  &__path {
    stroke-width: 1.75;
    stroke-linecap: round;
    stroke-linejoin: round;
    vector-effect: non-scaling-stroke;

    &--order {
      stroke: #f97316;
    }

    &--money {
      stroke: #22c55e;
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

    &--order {
      border: 2px solid #f97316;
    }

    &--money {
      border: 2px solid #22c55e;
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

    &--order {
      background: #f97316;
    }

    &--money {
      background: #22c55e;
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
    gap: 2px;
    padding: 0 2px;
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

.trend-kpi {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  min-width: 188px;
  padding: 10px 14px;
  border-radius: 10px;
  border: 1px solid transparent;
  cursor: pointer;
  user-select: none;
  transition: opacity 0.15s ease, filter 0.15s ease;

  input {
    width: 15px;
    height: 15px;
    accent-color: #f97316;
    cursor: pointer;
    flex: 0 0 auto;
  }

  &__line {
    position: relative;
    width: 28px;
    height: 2px;
    border-radius: 999px;
    background: currentColor;
    flex: 0 0 auto;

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
    min-width: 0;

    em {
      font-style: normal;
      font-size: 12px;
      font-weight: 600;
      line-height: 1.2;
    }

    strong {
      font-size: 18px;
      font-weight: 700;
      color: #111827;
      line-height: 1.2;
    }
  }

  &--order {
    color: #f97316;
    background: #fff7ed;
    border-color: #ffedd5;

    em {
      color: #ea580c;
    }
  }

  &--money {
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

  &.is-off {
    opacity: 0.48;
    filter: grayscale(0.35);
  }
}
</style>
