import { onMounted, onUnmounted, ref } from 'vue'

const now = ref(Date.now())
let timer: ReturnType<typeof setInterval> | null = null
let users = 0

function startPayClock() {
  users += 1
  if (!timer) {
    now.value = Date.now()
    timer = setInterval(() => {
      now.value = Date.now()
    }, 1000)
  }
}

function stopPayClock() {
  users = Math.max(0, users - 1)
  if (users === 0 && timer) {
    clearInterval(timer)
    timer = null
  }
}

export function usePayClock() {
  onMounted(startPayClock)
  onUnmounted(stopPayClock)
  return now
}

export function isPayExpired(expireAt?: number | null, current = Date.now()) {
  return typeof expireAt === 'number' && Number.isFinite(expireAt) && expireAt > 0 && current >= expireAt
}

export function splitPayCountdown(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000))
  const days = Math.floor(total / 86400)
  const hours = Math.floor((total % 86400) / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  const clock = [hours, minutes, seconds].map((part) => String(part).padStart(2, '0')).join(':')
  return { days, clock }
}

type PayTimeoutRow = {
  id?: number | string
  status?: string
  payStatus?: string
  payExpireAt?: number | null
}

/** 倒计时归零后只改当前行，不重新请求列表。待支付页签下直接移出。 */
export function applyLocalPayTimeout<T extends PayTimeoutRow>(rows: T[], expiredId: string, pendingOnly: boolean): T[] {
  if (pendingOnly) {
    return rows.filter((row) => String(row.id) !== expiredId)
  }
  return rows.map((row) => {
    if (String(row.id) !== expiredId) return row
    return { ...row, status: 'CANCELLED', payStatus: 'CLOSED', payExpireAt: null }
  })
}
