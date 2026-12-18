<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { CircleCheck } from '@element-plus/icons-vue'
import AppHeader from '@/components/Header/index.vue'
import { applyJoinPayment, fetchOnboardingStatus } from '@/api/auth'
import { hasCardCheckout, parseCardCheckout, startCardCheckout } from '@/utils/cardCheckout'
import {
  MERCHANT_AUDIT_STATUS,
  ONBOARDING_STATUS_KEY,
  ONBOARDING_STATUS_POLL_INTERVAL_MS,
  qualificationAuditI18nKey,
  persistOnboardingUser,
  readQueryToken,
  readStoredRegisterUser,
  resolveMerchantAuditStatus,
  resolveRejectReason,
  onboardingRouteQuery,
  clearOnboardingUser,
  type StoredRegisterUser,
} from '@/constants/onboarding'
import { useUserStore } from '@/stores/user'
import { useI18n } from 'vue-i18n'
import { useJoinFee } from '@/composables/useJoinFee'

const { t } = useI18n()
const { joinFee } = useJoinFee()
type OnboardingPhase = 'reviewing' | 'payment' | 'success' | 'rejected'

const router = useRouter()
const route = useRoute()
const userStore = useUserStore()

const initialQueryToken = readQueryToken(route.query)
const registerUser = ref<StoredRegisterUser>(
  initialQueryToken
    ? { ...readStoredRegisterUser(), onboardingToken: initialQueryToken }
    : readStoredRegisterUser(),
)
const paying = ref(false)
const qualificationApprovedNotified = ref(false)
const rejectedNotified = ref(false)

let pollTimer: ReturnType<typeof setInterval> | null = null

const hasIdentity = computed(() => Boolean(registerUser.value.onboardingToken?.trim()))

/** 单一真相：本地缓存中的入驻审核状态 */
const auditStatus = computed(() => resolveMerchantAuditStatus(registerUser.value))

const currentPhase = computed<OnboardingPhase>(() => {
  if (auditStatus.value === MERCHANT_AUDIT_STATUS.APPROVED) return 'success'
  if (auditStatus.value === MERCHANT_AUDIT_STATUS.APPROVED_UNPAID) return 'payment'
  if (auditStatus.value === MERCHANT_AUDIT_STATUS.REJECTED) return 'rejected'
  return 'reviewing'
})

const isTerminal = computed(
  () =>
    currentPhase.value === 'success' || currentPhase.value === 'rejected',
)

/** 对用户可见的驳回原因：优先 auditRejectRemark，其次 remark */
const rejectReason = computed(() => resolveRejectReason(registerUser.value))

const headerNotice = computed(() => {
  if (currentPhase.value === 'rejected') {
    return {
      type: 'danger' as const,
      title: t('registerStatus.rejectedTitle'),
      description: t('registerStatus.rejectedDesc'),
    }
  }
  if (currentPhase.value === 'reviewing') {
    return {
      type: 'info' as const,
      title: t('registerStatus.reviewingTitle'),
      description: t('registerStatus.reviewingDesc'),
    }
  }
  if (currentPhase.value === 'payment') {
    return {
      type: 'success' as const,
      title: t('registerStatus.approvedTitle'),
      description: t('registerStatus.approvedDesc'),
    }
  }
  return {
    type: 'success' as const,
    title: t('registerStatus.successTitle'),
    description: t('registerStatus.successDesc'),
  }
})

/** 状态标题：驳回时将驳回原因拼接在标题后 */
const noticeTitle = computed(() => {
  if (currentPhase.value !== 'rejected') return headerNotice.value.title
  return `${headerNotice.value.title}：${rejectReason.value || t('registerStatus.noReason')}`
})

const steps = computed(() => {
  const status = auditStatus.value
  const rejected = status === MERCHANT_AUDIT_STATUS.REJECTED
  const reviewing = status === MERCHANT_AUDIT_STATUS.REVIEWING
  const unpaid = status === MERCHANT_AUDIT_STATUS.APPROVED_UNPAID
  const approved = status === MERCHANT_AUDIT_STATUS.APPROVED

  return [
    {
      key: 2,
      title: t('registerStatus.stepQualification'),
      desc: rejected
          ? t('registerStatus.stepQualificationRejectedDesc')
          : t('registerStatus.stepQualificationDesc'),
      statusLabel: t(
          qualificationAuditI18nKey(status) ??
          (rejected
            ? 'registerStatus.statusRejected'
            : reviewing
              ? 'registerStatus.statusReviewing'
              : 'registerStatus.statusApproved'),
      ),
      done: unpaid || approved,
      active: reviewing,
      failed: rejected,
    },
    {
      key: 3,
      title: t('registerStatus.stepPayment'),
      desc: `${t('registerStatus.stepPaymentDesc')} ${joinFee.value.toFixed(2)} ${t('registerStatus.stepPaymentDescSuffix')}`,
      statusLabel: approved ? t('registerStatus.statusPaid') : unpaid ? t('registerStatus.statusPending') : '',
      done: approved,
      active: unpaid,
      failed: false,
    },
    {
      key: 4,
      title: t('registerStatus.stepSuccess'),
      desc: t('registerStatus.stepSuccessDesc'),
      statusLabel: approved ? t('registerStatus.statusActivated') : '',
      done: approved,
      active: false,
      failed: false,
    },
  ]
})

function persistRegisterUser(patch: Partial<StoredRegisterUser>) {
  registerUser.value = persistOnboardingUser({ ...registerUser.value, ...patch })
}

function syncOnboardingStatusKey() {
  if (currentPhase.value === 'success') {
    localStorage.setItem(ONBOARDING_STATUS_KEY, 'approved')
    return
  }
  if (currentPhase.value === 'payment') {
    localStorage.setItem(ONBOARDING_STATUS_KEY, 'unpaid')
    return
  }
  if (currentPhase.value === 'rejected') {
    localStorage.setItem(ONBOARDING_STATUS_KEY, 'rejected')
    return
  }
  localStorage.setItem(ONBOARDING_STATUS_KEY, 'pending_review')
}

function notifyQualificationApproved() {
  if (qualificationApprovedNotified.value) return
  if (currentPhase.value !== 'payment') return
  qualificationApprovedNotified.value = true
  ElMessage.success(t('registerStatus.auditPassed'))
}


function notifyRejected() {
  if (rejectedNotified.value) return
  if (currentPhase.value !== 'rejected') return
  rejectedNotified.value = true
  ElMessage.warning(t('registerStatus.auditRejected'))
}

function applyStatusFromApi(
  email: string,
  nextStatus: number,
  extras?: {
    auditStatusName?: string
    auditRejectRemark?: string
    remark?: string
  },
) {
  const previousStatus = resolveMerchantAuditStatus(registerUser.value)
  persistRegisterUser({
    email,
    infoAuditStatus: nextStatus,
    auditStatus: nextStatus,
    ...(extras?.auditStatusName ? { auditStatusName: extras.auditStatusName } : {}),
    ...(extras?.auditRejectRemark !== undefined
      ? { auditRejectRemark: extras.auditRejectRemark }
      : {}),
    ...(extras?.remark !== undefined ? { remark: extras.remark } : {}),
  })
  syncOnboardingStatusKey()

  if (nextStatus === MERCHANT_AUDIT_STATUS.APPROVED && userStore.isDistributorAuthenticated) {
    void userStore.fetchMe()
  }

  if (
    previousStatus === MERCHANT_AUDIT_STATUS.REVIEWING &&
    nextStatus === MERCHANT_AUDIT_STATUS.APPROVED_UNPAID
  ) {
    notifyQualificationApproved()
  }
  if (
    previousStatus !== MERCHANT_AUDIT_STATUS.REJECTED &&
    nextStatus === MERCHANT_AUDIT_STATUS.REJECTED
  ) {
    notifyRejected()
  }
}

/** @param force 终态也拉一次（用于驳回后刷新原因） */
async function pollAuditStatus(force = false) {
  const token = registerUser.value.onboardingToken
  if (!token) return
  if (!force && isTerminal.value) return
  try {
    const res = await fetchOnboardingStatus(token)
    if ((res.code === 0 || res.code === 200) && res.data) {
      applyStatusFromApi(
        res.data.email || registerUser.value.email || '',
        res.data.auditStatus ?? res.data.infoAuditStatus ?? MERCHANT_AUDIT_STATUS.REVIEWING,
        {
          auditStatusName: res.data.auditStatusName,
          auditRejectRemark: res.data.auditRejectRemark,
          remark: res.data.remark,
        },
      )
    }
  } catch {
    // 轮询失败静默忽略，下一轮继续
  }
}

/** 发起入驻费支付：跳转支付网关（结果页以接口状态为准） */
async function startEntryFeePayment() {
  if (paying.value || currentPhase.value !== 'payment') return
  paying.value = true
  try {
    const token = registerUser.value.onboardingToken || readStoredRegisterUser().onboardingToken
    if (!token) {
      ElMessage.error(t('registerStatus.cannotPay'))
      return
    }
    const res: any = await applyJoinPayment({ onboardingToken: token })
    const checkout = parseCardCheckout(res)
    if (!hasCardCheckout(checkout)) {
      ElMessage.error(t('registerStatus.payFailed'))
      return
    }
    await startCardCheckout(checkout)
  } catch {
    ElMessage.error(t('registerStatus.retryFailed'))
  } finally {
    paying.value = false
  }
}

function goLogin() {
  void router.push({
    name: 'Login',
    query: route.query.redirect ? { redirect: String(route.query.redirect) } : undefined,
  })
}

async function goAfterActivated() {
  if (userStore.isDistributorAuthenticated) {
    await userStore.fetchMe()
    if (userStore.isDistributorActive) {
      await router.push({ name: 'Home' })
      return
    }
    ElMessage.info(t('registerStatus.activating'))
    return
  }
  await router.push({
    name: 'Login',
    query: { redirect: '/' },
  })
}

function goRegister() {
  void router.push({
    name: 'Register',
    query: onboardingRouteQuery(registerUser.value.onboardingToken),
  })
}

async function startFreshOnboarding() {
  if (pollTimer) {
    clearInterval(pollTimer)
    pollTimer = null
  }
  clearOnboardingUser()
  registerUser.value = {}
  userStore.registerUser = null
  if (userStore.isDistributorAuthenticated) {
    await userStore.logout()
  }
  await router.push({ name: 'Register' })
}

onMounted(() => {
  const queryToken = readQueryToken(route.query)
  if (queryToken) {
    persistRegisterUser({ onboardingToken: queryToken })
  }
  if (userStore.registerUser) {
    const fromStore = userStore.registerUser
    persistRegisterUser({
      email: fromStore.email ?? registerUser.value.email,
      onboardingToken: fromStore.onboardingToken ?? registerUser.value.onboardingToken,
      userId:
        fromStore.userId != null
          ? String(fromStore.userId)
          : registerUser.value.userId,
      auditStatus:
        fromStore.auditStatus ??
        fromStore.infoAuditStatus ??
        registerUser.value.auditStatus,
      infoAuditStatus:
        fromStore.infoAuditStatus ??
        fromStore.auditStatus ??
        registerUser.value.infoAuditStatus,
      auditStatusName:
        fromStore.auditStatusName ?? registerUser.value.auditStatusName,
      auditRejectRemark:
        fromStore.auditRejectRemark ?? registerUser.value.auditRejectRemark,
      remark: fromStore.remark ?? registerUser.value.remark,
    })
  }

  syncOnboardingStatusKey()

  // 终态也强制拉一次，确保驳回原因等最新字段落库
  void pollAuditStatus(true)
  if (!isTerminal.value) {
    pollTimer = setInterval(() => {
      void pollAuditStatus()
    }, ONBOARDING_STATUS_POLL_INTERVAL_MS)
  }
})

onUnmounted(() => {
  if (pollTimer) clearInterval(pollTimer)
})
</script>

<template>
  <div class="auth-layout">
    <AppHeader />
    <main class="register-status">
      <div class="register-status__shell">
        <header class="register-status__hero">
          <div class="register-status__title-row">
            <h1>{{ t('registerStatus.pageTitle') }}</h1>
          </div>
          <p class="register-status__lead">
            {{ t('registerStatus.pageLead') }}
          </p>
        </header>

        <section v-if="!hasIdentity" class="register-status__board">
          <div class="register-status__notice is-info">
            <div class="register-status__notice-copy">
              <p class="register-status__notice-label">{{ t('registerStatus.currentStatus') }}</p>
              <h2>{{ t('registerStatus.missingIdentityTitle') }}</h2>
              <p>{{ t('registerStatus.missingIdentityDesc') }}</p>
            </div>
            <div class="register-status__cta-group">
              <button type="button" class="register-status__cta" @click="goLogin">
                {{ t('registerStatus.goLogin') }}
              </button>
              <button
                type="button"
                class="register-status__cta register-status__cta--secondary"
                @click="goRegister"
              >
                {{ t('register.verifyToResume') }}
              </button>
            </div>
          </div>
        </section>

        <section v-else class="register-status__board">
          <div class="register-status__notice" :class="`is-${headerNotice.type}`">
            <div class="register-status__notice-copy">
              <p class="register-status__notice-label">{{ t('registerStatus.currentStatus') }}</p>
              <h2>{{ noticeTitle }}</h2>
              <p>{{ headerNotice.description }}</p>
            </div>
            <button
              v-if="currentPhase === 'payment'"
              type="button"
              class="register-status__cta"
              :disabled="paying"
              @click="startEntryFeePayment"
            >
              {{ paying ? t('registerStatus.paying') : t('registerStatus.payEntryFee') }}
            </button>
            <button
              v-else-if="currentPhase === 'success'"
              type="button"
              class="register-status__cta"
              @click="goAfterActivated"
            >
              {{ userStore.isDistributorAuthenticated ? t('registerStatus.enterDashboard') : t('registerStatus.goLogin') }}
            </button>
            <button
              v-else-if="currentPhase === 'rejected'"
              type="button"
              class="register-status__cta register-status__cta--secondary"
              @click="goRegister"
            >
              {{ t('registerStatus.goRegister') }}
            </button>
          </div>
          <p v-if="hasIdentity" class="register-status__switch">
            <button type="button" class="register-status__switch-btn" @click="startFreshOnboarding">
              {{ t('registerStatus.switchEmail') }}
            </button>
          </p>

          <div class="register-status__divider" aria-hidden="true" />

          <ol class="register-status__track" :aria-label="t('registerStatus.pageTitle')">
            <li
              v-for="(step, index) in steps"
              :key="step.key"
              class="register-status__row"
              :class="{
                'is-active': step.active,
                'is-done': step.done,
                'is-failed': step.failed,
              }"
            >
              <div class="register-status__rail" aria-hidden="true">
                <div class="register-status__dot">
                  <el-icon v-if="step.done"><CircleCheck /></el-icon>
                  <span v-else>{{ index + 1 }}</span>
                </div>
                <div v-if="index < steps.length - 1" class="register-status__line" />
              </div>

              <article class="register-status__card">
                <div class="register-status__card-head">
                  <h3>{{ step.title }}</h3>
                  <span
                    v-if="step.statusLabel"
                    class="register-status__badge"
                    :class="{
                      'is-done': step.done,
                      'is-active': step.active,
                      'is-failed': step.failed,
                    }"
                  >
                    {{ step.statusLabel }}
                  </span>
                </div>
                <p>{{ step.desc }}</p>
              </article>
            </li>
          </ol>
        </section>
      </div>
    </main>
  </div>
</template>

<style scoped lang="scss">
.auth-layout {
  --rs-ink: #0b1220;
  --rs-muted: #667085;
  --rs-line: #e8ecf1;
  --rs-soft: #f4f6f9;
  --rs-accent: var(--primary-blue, #2826c7);
  --rs-teal: var(--dark-teal, #064448);
  --rs-green: #0f766e;
  --rs-danger: #b42318;

  min-height: 100vh;
  display: flex;
  flex-direction: column;
  background:
    radial-gradient(ellipse 70% 40% at 50% -8%, rgba(40, 38, 199, 0.07), transparent 60%),
    linear-gradient(180deg, #f7f8fb 0%, #eef1f6 100%);
  color: var(--rs-ink);
}

.register-status {
  flex: 1;
  width: 100%;
  padding: 56px 20px 80px;

  &__shell {
    max-width: 920px;
    margin: 0 auto;
  }

  &__hero {
    margin-bottom: 28px;
  }

  &__title-row {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 16px;
    margin-bottom: 10px;
  }

  h1 {
    margin: 0;
    font-size: clamp(30px, 4.2vw, 38px);
    font-weight: 650;
    letter-spacing: -0.035em;
    line-height: 1.15;
    color: var(--rs-ink);
  }

  &__lead {
    margin: 0;
    max-width: 34em;
    font-size: 14px;
    line-height: 1.7;
    color: var(--rs-muted);
  }

  &__board {
    background: #fff;
    border: 1px solid rgba(15, 23, 42, 0.06);
    border-radius: 20px;
    box-shadow:
      0 1px 2px rgba(15, 23, 42, 0.03),
      0 18px 40px rgba(15, 23, 42, 0.05);
    overflow: hidden;
  }

  &__notice {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 18px 24px;
    padding: 28px 32px;
    background: linear-gradient(180deg, #fbfcfe 0%, #fff 100%);

    &.is-info {
      box-shadow: inset 3px 0 0 var(--rs-accent);
    }

    &.is-success {
      box-shadow: inset 3px 0 0 var(--rs-green);
    }

    &.is-danger {
      box-shadow: inset 3px 0 0 var(--rs-danger);

      h2 {
        color: var(--rs-danger);
      }
    }
  }

  &__notice-copy {
    flex: 1;
    min-width: 240px;

    h2 {
      margin: 0 0 8px;
      font-size: 24px;
      font-weight: 650;
      letter-spacing: -0.02em;
      color: var(--rs-green);
      word-break: break-word;
    }

    > p:last-child {
      margin: 0;
      font-size: 14px;
      line-height: 1.7;
      color: var(--rs-muted);
    }
  }

  &__notice-label {
    margin: 0 0 8px !important;
    font-size: 13px !important;
    font-weight: 600;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: #98a2b3 !important;
  }

  &__cta {
    appearance: none;
    border: none;
    cursor: pointer;
    min-width: 136px;
    height: 44px;
    padding: 0 22px;
    border-radius: 999px;
    background: var(--rs-accent);
    color: #fff;
    font-size: 14px;
    font-weight: 600;
    letter-spacing: 0.01em;
    box-shadow: 0 8px 20px rgba(40, 38, 199, 0.22);
    transition:
      transform 0.15s ease,
      box-shadow 0.15s ease,
      filter 0.15s ease,
      opacity 0.15s ease;

    &:hover:not(:disabled) {
      filter: brightness(1.05);
      box-shadow: 0 10px 24px rgba(40, 38, 199, 0.28);
    }

    &:active:not(:disabled) {
      transform: translateY(1px);
    }

    &:disabled {
      cursor: not-allowed;
      opacity: 0.7;
    }

    &--secondary {
      background: #fff;
      color: var(--rs-ink);
      border: 1px solid #d0d5dd;
      box-shadow: none;

      &:hover:not(:disabled) {
        filter: none;
        background: var(--rs-soft);
        box-shadow: none;
      }
    }
  }

  &__cta-group {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }

  &__switch {
    margin: 0;
    padding: 0 32px 20px;
  }

  &__switch-btn {
    padding: 0;
    border: 0;
    background: none;
    color: var(--rs-muted);
    font-size: 13px;
    cursor: pointer;

    &:hover {
      color: var(--rs-accent);
      text-decoration: underline;
    }
  }

  &__divider {
    height: 1px;
    margin: 0 32px;
    background: var(--rs-line);
  }

  &__track {
    list-style: none;
    margin: 0;
    padding: 28px 32px 20px;
  }

  &__row {
    display: grid;
    grid-template-columns: 32px minmax(0, 1fr);
    gap: 18px;
    align-items: stretch;

    &:last-child {
      .register-status__line {
        display: none;
      }

      .register-status__card {
        margin-bottom: 0;
      }
    }
  }

  &__rail {
    display: flex;
    flex-direction: column;
    align-items: center;
    padding-top: 14px;
  }

  &__dot {
    width: 32px;
    height: 32px;
    border-radius: 50%;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    font-size: 13px;
    font-weight: 650;
    color: #98a2b3;
    background: #fff;
    border: 1.5px solid #d0d5dd;
    position: relative;
    z-index: 1;
    transition:
      background 0.2s ease,
      border-color 0.2s ease,
      color 0.2s ease,
      box-shadow 0.2s ease;

    .el-icon {
      font-size: 16px;
    }

    .is-done & {
      color: #fff;
      background: var(--rs-green);
      border-color: var(--rs-green);
    }

    .is-active & {
      color: #fff;
      background: var(--rs-accent);
      border-color: var(--rs-accent);
      box-shadow: 0 0 0 4px rgba(40, 38, 199, 0.12);
    }

    .is-failed & {
      color: #fff;
      background: var(--rs-danger);
      border-color: var(--rs-danger);
      box-shadow: 0 0 0 4px rgba(180, 35, 24, 0.12);
    }
  }

  &__line {
    flex: 1;
    width: 1px;
    min-height: 28px;
    margin: 10px 0;
    background: var(--rs-line);

    .is-done & {
      background: rgba(15, 118, 110, 0.35);
    }
  }

  &__card {
    margin-bottom: 14px;
    padding: 14px 16px;
    border-radius: 14px;
    border: 1px solid transparent;
    background: transparent;
    transition:
      background 0.2s ease,
      border-color 0.2s ease;

    .is-active & {
      background: rgba(40, 38, 199, 0.04);
      border-color: rgba(40, 38, 199, 0.1);
    }

    .is-done & {
      background: rgba(15, 118, 110, 0.04);
      border-color: rgba(15, 118, 110, 0.1);
    }

    .is-failed & {
      background: rgba(180, 35, 24, 0.04);
      border-color: rgba(180, 35, 24, 0.12);
    }

    &-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 6px;
    }

    h3 {
      margin: 0;
      font-size: 16px;
      font-weight: 650;
      letter-spacing: -0.01em;
      color: var(--rs-ink);
    }

    p {
      margin: 0;
      font-size: 14px;
      line-height: 1.7;
      color: var(--rs-muted);
    }
  }

  &__badge {
    flex-shrink: 0;
    padding: 3px 10px;
    border-radius: 999px;
    font-size: 13px;
    font-weight: 550;
    color: #667085;
    background: var(--rs-soft);

    &.is-active {
      color: var(--rs-accent);
      background: rgba(40, 38, 199, 0.08);
    }

    &.is-done {
      color: var(--rs-green);
      background: rgba(15, 118, 110, 0.1);
    }

    &.is-failed {
      color: var(--rs-danger);
      background: rgba(180, 35, 24, 0.1);
    }
  }
}

@media (max-width: 640px) {
  .register-status {
    padding: 32px 16px 56px;

    &__title-row {
      flex-direction: column;
      align-items: flex-start;
      gap: 10px;
    }

    &__notice,
    &__track {
      padding-left: 20px;
      padding-right: 20px;
    }

    &__notice {
      padding-top: 22px;
      padding-bottom: 22px;
      flex-direction: column;
      align-items: stretch;
    }

    &__divider {
      margin: 0 20px;
    }

    &__cta {
      width: 100%;
    }

    &__rail {
      padding-top: 12px;
    }

    &__row {
      gap: 14px;
    }
  }
}
</style>
