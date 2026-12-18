<script setup lang="ts">
import {computed, onMounted, onUnmounted, reactive, ref, watch} from 'vue'
import {useRoute, useRouter} from 'vue-router'
import {ElMessage} from 'element-plus'
import {Document, Lock, Upload, Wallet} from '@element-plus/icons-vue'
import RegisterShellHeader from '@/components/register/RegisterShellHeader.vue'
import RegisterShellFooter from '@/components/register/RegisterShellFooter.vue'
import {useUserStore} from '@/stores/user'
import {
  clearOnboardingUser,
  isAlreadyOnboardedMessage,
  MERCHANT_AUDIT_STATUS,
  ONBOARDING_STATUS_KEY,
  onboardingRouteQuery,
  persistOnboardingUser,
  readQueryEmail,
  readQueryToken,
  readStoredRegisterUser,
  resolveMerchantAuditStatus,
  resolveRejectReason
} from '@/constants/onboarding'

import {fetchOnboardingStatus, register, type RegisterPayload, sendEmail, validateEmailCode,} from '@/api/auth.ts'
import type {ApiResult} from '@/types/api.ts'
import type {idDocType, MerchantRegion, RegisterUserItem, TaxIdType, UploadUserFile,} from '@/types/user.ts'
import {isApiSuccess} from '@/utils/apiResult'
import {checkPasswordPolicy, PASSWORD_MAX_LENGTH, rememberPassword, type PasswordIssue} from '@/utils/passwordPolicy'
import PasswordStrengthMeter from '@/components/PasswordStrengthMeter.vue'

import DocUploadBox from '@/components/register/DocUploadBox.vue'
import FileViewer from '@/components/file/FileViewer.vue'
import {fetchPublishedPrivacyPolicies, type PrivacyPolicy} from '@/api/privacyPolicy'
import {resolvePolicyDisplayTitle} from '@/utils/policyTitle'
import {policySeoLocation} from '@/utils/legalPolicySeo'
import {useI18n} from 'vue-i18n'
import {useJoinFee} from '@/composables/useJoinFee'

const {joinFeeText} = useJoinFee()

type UploadKind =
  | 'idCardFront'
  | 'idCardBack'
  | 'businessLicense'
  | 'addressProof'
  | 'biometric'
const { t, locale } = useI18n()
const router = useRouter()
const route = useRoute()
const userStore = useUserStore()
const submitting = ref(false)
/** 入驻协议勾选：须同意条款、隐私与费用取消政策后方可提交 */
const acceptTerms = ref(0)
const emailValidatePass = ref(false)
const resumeHint = ref(false)
const resumeChoiceVisible = ref(false)
const pendingResumeToken = ref('')
const pendingResumeEmail = ref('')
const onboardingToken = ref('')

const rejectReasonText = computed(() => {
  if (!emailValidatePass.value) return ''
  if (resolveMerchantAuditStatus(form) !== MERCHANT_AUDIT_STATUS.REJECTED) return ''
  return resolveRejectReason(form)
})

const dialogVisible = ref(false)
const fileViewerFiles = ref<Array<{ fileUrl: string; fileName?: string; fileType?: 'image' | 'pdf' }>>([])

function isPdfUrl(url: string) {
  return /\.pdf(?:$|[?#])/i.test(url)
}

function openUploadPreview(url: string) {
  if (!url) return
  if (isPdfUrl(url)) {
    window.open(url, '_blank', 'noopener,noreferrer')
    return
  }
  fileViewerFiles.value = [
    {
      fileUrl: url,
      fileName: decodeURIComponent(url.split('/').pop()?.split('?')[0] || '') || t('fileViewer.attachmentPreview'),
      fileType: 'image',
    },
  ]
  dialogVisible.value = true
}

/** 入驻协议条款：标题列表来自后台已发布的隐私政策，详情在新标签页打开 */
const policies = ref<PrivacyPolicy[]>([])
let policyRequestSequence = 0
let disposed = false

async function loadPolicies() {
  const sequence = ++policyRequestSequence
  try {
    const records = await fetchPublishedPrivacyPolicies()
    if (!disposed && sequence === policyRequestSequence) {
      policies.value = records
    }
  } catch {
    if (!disposed && sequence === policyRequestSequence) {
      policies.value = []
    }
  }
}

function policyHref(policy: PrivacyPolicy) {
  return router.resolve(policySeoLocation(policy)).href
}

function policyLabel(policy: PrivacyPolicy) {
  return resolvePolicyDisplayTitle(policy.title, String(locale.value)) || policy.title
}

const policySeparator = computed(() => (String(locale.value).toLowerCase().startsWith('zh') ? '、' : ', '))

const uploadedFiles = ref({
  idCardFront: [] as UploadUserFile[],
  idCardBack: [] as UploadUserFile[],
  businessLicense: [] as UploadUserFile[],
  addressProof: [] as UploadUserFile[],
  biometric: [] as UploadUserFile[],
})

// 邮箱验证码
const captchaSending = ref(false)
const countdown = ref(0)
let captchaTimer: ReturnType<typeof setInterval> | null = null

function clearCaptchaTimer() {
  if (captchaTimer) {
    clearInterval(captchaTimer)
    captchaTimer = null
  }
}

function startCaptchaCountdown(seconds = 60) {
  clearCaptchaTimer()
  countdown.value = seconds
  captchaTimer = setInterval(() => {
    countdown.value -= 1
    if (countdown.value <= 0) {
      clearCaptchaTimer()
      countdown.value = 0
    }
  }, 1000)
}

onUnmounted(() => {
  clearCaptchaTimer()
  disposed = true
  policyRequestSequence++
})

onMounted(() => {
  void loadPolicies()
})

/** 身份证需正反面；护照/驾驶证仅需个人信息页 */
const idDocReady = computed(() => {
  if (form.idDocType === 'cn_id_card') {
    return Boolean(form.idCardFrontUrl && form.idCardBackUrl)
  }
  return Boolean(form.idCardFrontUrl)
})
const licenseReady = computed(() => Boolean(form.businessLicenseUrl && form.addressProofUrl))
const needIdCardBack = computed(() => form.idDocType === 'cn_id_card')

const form = reactive({
  userId: 0,
  username: '',
  email: '',
  mobile: '',
  password: '',
  auditStatus: 2,
  infoAuditStatus: 2,
  confirmPassword: '',
  captcha: '',
  captchaSentAt: 0,
  auditRejectRemark: '',
  remark: '',
  /** 由注册国家/地区推导：CN → 中国，其他 → 海外 */
  merchantRegion: 'OVERSEAS' as MerchantRegion,
  companyName: '',
  legalPerson: '',
  /** 证件号码 */
  legalIdNumber: '',
  taxIdType: 'ABN' as TaxIdType,
  abnCode: '',
  gstCode: '',
  companyAddr: '',
  city: '',
  province: '',
  postcode: '',
  country: 'AU',
  idDocType: 'passport' as idDocType,
  businessLicenseUrl: '',
  idCardFrontUrl: '',
  idCardBackUrl: '',
  addressProofUrl: '',
  biometricUrl: '',
  bankAccountName: '',
  bankName: '',
  bankBranch: '',
  bankBsb: '',
  bankSwift: '',
  bankAccountNumber: '',
  companyWebsite: '',
})

const captchaBtnDisabled = computed(() => countdown.value > 0)
const captchaBtnText = computed(() => {
  void locale.value
  if (captchaSending.value) return t('register.sending')
  if (countdown.value > 0) return t('register.captchaCountdown', { seconds: countdown.value })
  if (form.captchaSentAt) return t('register.resendCaptcha')
  return t('register.sendCaptcha')
})

/** 以注册国家/地区分流中国 / 海外业务字段 */
const isChinaMerchant = computed(() => form.country === 'CN')

const taxIdLabel = computed(() => {
  if (form.taxIdType === 'ACN') return t('register.taxIdLabelACN')
  if (form.taxIdType === 'CN_LICENSE') return t('register.taxIdLabelLicense')
  return t('register.taxIdLabelABN')
})

const taxIdPlaceholder = computed(() => {
  if (form.taxIdType === 'ACN') return t('register.taxIdPlaceholderACN')
  if (form.taxIdType === 'CN_LICENSE') return t('register.taxIdPlaceholderLicense')
  return t('register.taxIdPlaceholderABN')
})



const legalIdNumberPlaceholder = computed(() => {
  if (form.idDocType === 'cn_id_card') return t('register.legalIdPlaceholderCN')
  if (form.idDocType === 'au_driver_license') return t('register.legalIdPlaceholderLicense')
  return t('register.legalIdPlaceholderPassport')
})


const idFrontLabel = computed(() => {
  if (form.idDocType === 'cn_id_card') return t('register.idFrontLabelCN')
  if (form.idDocType === 'au_driver_license') return t('register.idFrontLabelLicense')
  return t('register.idFrontLabelPassport')
})


const idBackLabel = computed(() => t('register.idBackLabel'))

/** 选择注册国家/地区时：推导入驻区域，并自动切换税号类型 */
function onCountryChange(country: string) {
  form.merchantRegion = country === 'CN' ? 'CN' : 'OVERSEAS'
  if (country === 'CN') {
    form.taxIdType = 'CN_LICENSE'
  } else {
    // 澳大利亚及其他海外默认 ABN，可再手动改选 ACN / 营业执照
    form.taxIdType = 'ABN'
  }
}

/** 切换证件类型时清理不适用的反面上传 */
watch(
  () => form.idDocType,
  (type) => {
    if (type !== 'cn_id_card') {
      form.idCardBackUrl = ''
      uploadedFiles.value.idCardBack = []
    }
  },
)

function sameEmail(a?: string, b?: string) {
  return Boolean(a?.trim() && b?.trim() && a.trim().toLowerCase() === b.trim().toLowerCase())
}

onMounted(async () => {
  const stored = readStoredRegisterUser()
  const queryToken = readQueryToken(route.query)
  const queryEmail = readQueryEmail(route.query)

  if (queryToken) {
    if (queryEmail) form.email = queryEmail
    else if (stored.email) form.email = stored.email
    await hydrateFromOnboardingToken(queryToken)
    return
  }

  const storedToken = stored.onboardingToken?.trim() || ''
  if (storedToken) {
    const ownSession =
      !userStore.isDistributorAuthenticated &&
      (!stored.email || !userStore.user?.email || sameEmail(userStore.user?.email, stored.email))
    if (ownSession) {
      if (stored.email) form.email = stored.email
      await hydrateFromOnboardingToken(storedToken)
      return
    }
    pendingResumeToken.value = storedToken
    pendingResumeEmail.value = stored.email || ''
    resumeChoiceVisible.value = true
    return
  }

  if (queryEmail) form.email = queryEmail
  else if (stored.email) form.email = stored.email
  resumeHint.value = Boolean(form.email)
})

function persistFromRegisterUser(registerUser: RegisterUserItem, extras?: { captcha?: string }) {
  const token = registerUser.onboardingToken || onboardingToken.value
  if (token) onboardingToken.value = token
  persistOnboardingUser({
    userId: registerUser.userId != null ? String(registerUser.userId) : undefined,
    email: registerUser.email || form.email,
    onboardingToken: token,
    captcha: extras?.captcha,
    captchaSentAt: extras?.captcha ? Date.now() : undefined,
    auditStatus: registerUser.auditStatus,
    infoAuditStatus: registerUser.infoAuditStatus ?? registerUser.auditStatus,
    auditStatusName: registerUser.auditStatusName,
    auditRejectRemark: registerUser.auditRejectRemark,
    remark: registerUser.remark,
  })
}

function fillFormFromRegisterUser(registerUser: RegisterUserItem) {
  form.userId = registerUser.userId || 0
  form.email = registerUser.email || form.email
  form.mobile = registerUser.mobile || ''
  form.username = registerUser.username || ''
  form.province = registerUser.province || ''
  form.companyName = registerUser.companyName || ''
  form.legalPerson = registerUser.legalPerson || ''
  form.legalIdNumber = registerUser.legalIdNumber || ''
  form.country = registerUser.country || form.country
  form.merchantRegion = registerUser.merchantRegion || (form.country === 'CN' ? 'CN' : 'OVERSEAS')
  form.taxIdType = registerUser.taxIdType || (form.country === 'CN' ? 'CN_LICENSE' : 'ABN')
  form.abnCode = registerUser.abnCode || ''
  form.companyAddr = registerUser.companyAddr || ''
  form.companyWebsite = registerUser.companyWebsite || ''
  form.city = registerUser.city || ''
  form.postcode = registerUser.postcode || ''
  form.auditStatus = registerUser.auditStatus || 0
  form.infoAuditStatus = registerUser.infoAuditStatus || 0
  form.auditRejectRemark = registerUser.auditRejectRemark || ''
  form.remark = registerUser.remark || ''
  form.businessLicenseUrl = registerUser.businessLicenseUrl || ''
  form.idCardFrontUrl = registerUser.idCardFrontUrl || ''
  form.idCardBackUrl = registerUser.idCardBackUrl || ''
  form.idDocType = registerUser.idDocType || (form.country === 'CN' ? 'cn_id_card' : 'passport')
  form.addressProofUrl = registerUser.addressProofUrl || ''
  form.biometricUrl = registerUser.biometricUrl || ''
  form.bankAccountName = registerUser.bankAccountName || ''
  form.bankName = registerUser.bankName || ''
  form.bankBranch = registerUser.bankBranch || ''
  form.bankBsb = registerUser.bankBsb || ''
  form.bankSwift = registerUser.bankSwift || ''
  form.bankAccountNumber = registerUser.bankAccountNumber || ''
}

async function goLoginBecauseOnboarded(email?: string) {
  const account = (email || form.email || '').trim()
  clearOnboardingUser()
  userStore.registerUser = null
  ElMessage.success(t('register.emailAlreadyOnboarded'))
  await router.push({
    name: 'Login',
    query: account ? { email: account } : undefined,
  })
}

async function goOnboardingNext(registerUser: RegisterUserItem) {
  if (registerUser.auditStatus === MERCHANT_AUDIT_STATUS.APPROVED) {
    await goLoginBecauseOnboarded(registerUser.email || form.email)
    return
  }
  persistFromRegisterUser(registerUser)
  if (registerUser.auditStatus && registerUser.auditStatus >= 2) {
    userStore.register(registerUser)
    await router.push({
      name: 'RegisterStatus',
      query: onboardingRouteQuery(onboardingToken.value),
    })
  }
}

function resetRegisterForm() {
  onboardingToken.value = ''
  emailValidatePass.value = false
  resumeHint.value = false
  acceptTerms.value = 0
  form.userId = 0
  form.username = ''
  form.email = ''
  form.mobile = ''
  form.password = ''
  form.confirmPassword = ''
  form.captcha = ''
  form.captchaSentAt = 0
  countdown.value = 0
  clearCaptchaTimer()
  form.auditStatus = 2
  form.infoAuditStatus = 2
  form.auditRejectRemark = ''
  form.remark = ''
  form.companyName = ''
  form.legalPerson = ''
  form.legalIdNumber = ''
  form.abnCode = ''
  form.gstCode = ''
  form.companyAddr = ''
  form.companyWebsite = ''
  form.city = ''
  form.province = ''
  form.postcode = ''
  form.country = 'AU'
  form.merchantRegion = 'OVERSEAS'
  form.taxIdType = 'ABN'
  form.idDocType = 'passport'
  form.businessLicenseUrl = ''
  form.idCardFrontUrl = ''
  form.idCardBackUrl = ''
  form.addressProofUrl = ''
  form.biometricUrl = ''
  form.bankAccountName = ''
  form.bankName = ''
  form.bankBranch = ''
  form.bankBsb = ''
  form.bankSwift = ''
  form.bankAccountNumber = ''
  uploadedFiles.value = {
    idCardFront: [],
    idCardBack: [],
    businessLicense: [],
    addressProof: [],
    biometric: [],
  }
}

async function continueStoredOnboarding() {
  const token = pendingResumeToken.value
  resumeChoiceVisible.value = false
  if (!token) return
  await hydrateFromOnboardingToken(token)
}

async function startFreshOnboarding() {
  resumeChoiceVisible.value = false
  pendingResumeToken.value = ''
  pendingResumeEmail.value = ''
  clearOnboardingUser()
  resetRegisterForm()
  userStore.registerUser = null
  if (userStore.isDistributorAuthenticated) {
    await userStore.logout()
  }
  if (route.query.token || route.query.email) {
    await router.replace({ name: 'Register' })
  }
}

async function hydrateFromOnboardingToken(token: string) {
  onboardingToken.value = token
  try {
    const res = await fetchOnboardingStatus(token)
    if (!isApiSuccess(res.code) || !res.data) {
      resumeHint.value = true
      ElMessage.warning(t('register.tokenInvalid'))
      return
    }
    emailValidatePass.value = true
    fillFormFromRegisterUser(res.data)
    persistFromRegisterUser(res.data)
    await goOnboardingNext(res.data)
  } catch {
    resumeHint.value = true
    ElMessage.warning(t('register.tokenInvalid'))
  }
}

function resolveCaptchaError(raw?: string) {
  const text = (raw || '').trim()
  if (!text || text === 'EMAIL_EMPTY' || text === 'CAPTCHA_SEND_FAILED') {
    return t('register.captchaSendFailed')
  }
  if (text.includes('过期') || /expired/i.test(text)) return t('register.captchaExpired')
  if (text.includes('错误') || /incorrect|invalid/i.test(text)) return t('register.captchaWrong')
  return text
}

async function handleAlreadyOnboarded(raw?: string, email?: string, apiCode?: number) {
  if (!isAlreadyOnboardedMessage(raw, apiCode)) return false
  await goLoginBecauseOnboarded(email)
  return true
}

function errorApiCode(error: unknown) {
  return (error as { apiCode?: number } | null)?.apiCode
}

async function validateEmailCaptcha() {
  emailValidatePass.value = false
  if (!form.captcha) return
  if (form.captcha.length != 6) {
    ElMessage.warning(t('register.captchaLengthError'))
    return
  }
  try {
    const res: ApiResult<RegisterUserItem> = await validateEmailCode({
      email: form.email,
      code: form.captcha,
    })
    if (isApiSuccess(res.code)) {
      emailValidatePass.value = true
      const registerUser: RegisterUserItem = res.data
      if (registerUser) {
        fillFormFromRegisterUser(registerUser)
        persistFromRegisterUser(registerUser, { captcha: form.captcha })
        await goOnboardingNext(registerUser)
      }
      return
    }
    if (await handleAlreadyOnboarded(res.message, form.email, res.code)) return
    ElMessage.error(resolveCaptchaError(res.message))
  } catch (error) {
    const message = error instanceof Error ? error.message : ''
    if (await handleAlreadyOnboarded(message, form.email, errorApiCode(error))) return
    ElMessage.error(resolveCaptchaError(message))
  }
}

async function sendEmailCaptcha() {
  if (captchaSending.value || captchaBtnDisabled.value) return

  const email = form.email.trim()
  if (!email) {
    ElMessage.warning(t('register.fillEmail'))
    return
  }
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  if (!emailRegex.test(email)) {
    ElMessage.warning(t('register.invalidEmail'))
    return
  }

  captchaSending.value = true
  try {
    await sendEmail(email)
    form.email = email
    form.captchaSentAt = Date.now()
    startCaptchaCountdown(60)
    ElMessage.success(t('register.captchaSent'))
  } catch (error) {
    const message = error instanceof Error ? error.message : ''
    ElMessage.error(resolveCaptchaError(message) || t('register.captchaSendFailed'))
  } finally {
    captchaSending.value = false
  }
}

function passwordIssueText(issue: PasswordIssue) {
  if (issue === 'required') return t('passwordPolicy.required')
  return `${t(`passwordPolicy.${issue}`)} ${t('passwordPolicy.compose')}`
}

function validateAll(): boolean {
  if (!emailValidatePass.value) {
    ElMessage.warning(t('register.verifyEmailFirst'))
    return false
  }

  if (!form.username ) {
    ElMessage.warning(t('register.fillUsername'))
    return false
  }
  if (!form.email){
    ElMessage.warning(t('register.fillEmailSubmit'))
    return false
  }
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  if (!emailRegex.test(form.email)) {
    ElMessage.warning(t('register.invalidEmail'))
    return false
  }
  if (form.password) {
    const issue = checkPasswordPolicy(form.password, {
      username: form.username,
      email: form.email,
      mobile: form.mobile,
    })
    if (issue) {
      ElMessage.warning(passwordIssueText(issue))
      return false
    }
    if (form.password !== form.confirmPassword) {
      ElMessage.warning(t('register.passwordMismatch'))
      return false
    }
  } else if (!form.userId) {
    ElMessage.warning(t('passwordPolicy.required'))
    return false
  }

  if (!form.country) {
    ElMessage.warning(t('register.selectCountry'))
    return false
  }

  form.merchantRegion = form.country === 'CN' ? 'CN' : 'OVERSEAS'

  if (
      !form.companyName ||
      !form.legalPerson ||
      !form.legalIdNumber ||
      !form.taxIdType ||
      !form.abnCode ||
      !form.companyAddr ||
      !form.companyWebsite.trim() ||
      !form.city ||
      !form.province ||
      !form.postcode
  ) {
    ElMessage.warning(t('register.fillBusinessInfo'))
    return false
  }
  if (form.companyWebsite.trim().length > 500) {
    ElMessage.warning(t('register.invalidCompanyWebsite'))
    return false
  }

  if (form.idDocType === 'cn_id_card') {
    const idCard = form.legalIdNumber.trim()
    if (!/^\d{17}[\dXx]$/.test(idCard)) {
      ElMessage.warning(t('register.invalidIdCard'))
      return false
    }
  }

  if (!form.bankAccountName || !form.bankName || !form.bankAccountNumber) {
    ElMessage.warning(t('register.fillBankInfo'))
    return false
  }
  const accountName = form.bankAccountName.trim()
  if (accountName !== form.companyName.trim() && accountName !== form.legalPerson.trim()) {
    ElMessage.warning(t('register.bankNameMismatch'))
    return false
  }
  if (form.country === 'CN' && !form.bankBranch) {
    ElMessage.warning(t('register.fillBankBranch'))
    return false
  }
  if (form.country === 'AU' && !form.bankBsb) {
    ElMessage.warning(t('register.fillBankBsb'))
    return false
  }

  if (!form.idDocType) {
    ElMessage.warning(t('register.selectIdDocType'))
    return false
  }
  if (!form.idCardFrontUrl) {
    ElMessage.warning(t('register.uploadIdFront', { label: idFrontLabel.value }))
    return false
  }
  if (needIdCardBack.value && !form.idCardBackUrl) {
    ElMessage.warning(t('register.uploadIdBack', { label: idBackLabel.value }))
    return false
  }
  if (!form.businessLicenseUrl) {
    ElMessage.warning(t('register.uploadBusinessLicense'))
    return false
  }
  if (!form.addressProofUrl) {
    ElMessage.warning(t('register.uploadAddressProof'))
    return false
  }

  if (!acceptTerms.value) {
    ElMessage.warning(t('register.agreeTermsRequired'))
    return false
  }

  return true
}
function syncUploadList(url: string | undefined, key: UploadKind, fileName: string) {
  if (url) {
    if (!uploadedFiles.value[key].some((file) => file.url === url)) {
      uploadedFiles.value[key] = [{ name: fileName, url }]
    }
  } else {
    uploadedFiles.value[key] = []
  }
}

watch(() => form.idCardFrontUrl, (v) => syncUploadList(v, 'idCardFront', 'idCardFront.jpg'))
watch(() => form.idCardBackUrl, (v) => syncUploadList(v, 'idCardBack', 'idCardBack.jpg'))
watch(() => form.businessLicenseUrl, (v) => syncUploadList(v, 'businessLicense', 'businessLicense.jpg'))
watch(() => form.addressProofUrl, (v) => syncUploadList(v, 'addressProof', 'addressProof.jpg'))
watch(() => form.biometricUrl, (v) => syncUploadList(v, 'biometric', 'biometric.jpg'))

async function submitRegister() {
  if (!validateAll()) return
  submitting.value = true
  try {
    let auditStatus: number = 2
    const payload: RegisterPayload = {
      username: form.username,
      email: form.email,
      mobile: form.mobile,
      password: form.password,
      merchantRegion: form.merchantRegion,
      companyName: form.companyName,
      legalPerson: form.legalPerson,
      legalIdNumber: form.legalIdNumber,
      taxIdType: form.taxIdType,
      abnCode: form.abnCode,
      companyAddr: form.companyAddr,
      city: form.city,
      province: form.province,
      captcha: form.captcha,
      postcode: form.postcode,
      country: form.country,
      auditStatus: auditStatus,
      acceptMarketing: 0,
      acceptTerms: acceptTerms.value,
      businessLicenseUrl: form.businessLicenseUrl,
      idCardFrontUrl: form.idCardFrontUrl,
      idCardBackUrl: form.idCardBackUrl,
      idDocType: form.idDocType,
      addressProofUrl: form.addressProofUrl,
      biometricUrl: form.biometricUrl,
      bankAccountName: form.bankAccountName,
      bankName: form.bankName,
      bankBranch: form.bankBranch || undefined,
      bankBsb: form.bankBsb || undefined,
      bankSwift: form.bankSwift || undefined,
      bankAccountNumber: form.bankAccountNumber,
      onboardingToken: onboardingToken.value || undefined,
      companyWebsite: form.companyWebsite.trim(),
    }
    let res: ApiResult<RegisterUserItem> = await register(payload)
    if (!isApiSuccess(res.code)){
      if (await handleAlreadyOnboarded(res.message, form.email, res.code)) return
      ElMessage.warning(res.message)
      return
    }

    const issuedToken = res.data?.onboardingToken || onboardingToken.value
    if (issuedToken) onboardingToken.value = issuedToken

    const registerUser: RegisterUserItem = {
      ...payload,
      merchantRegion: form.merchantRegion,
      taxIdType: form.taxIdType,
      idDocType: form.idDocType,
      auditStatus: res.data?.auditStatus ?? auditStatus,
      userId: res.data?.userId ?? form.userId,
      onboardingToken: issuedToken,
    }
    await userStore.register(registerUser)

    persistOnboardingUser({
      userId: registerUser.userId != null ? String(registerUser.userId) : undefined,
      email: form.email,
      onboardingToken: issuedToken,
      captcha: form.captcha,
      captchaSentAt: form.captchaSentAt || Date.now(),
      infoAuditStatus: registerUser.auditStatus,
      auditStatus: registerUser.auditStatus,
    })

    if (form.password) {
      rememberPassword(form.password, {
        username: form.username,
        email: form.email,
        mobile: form.mobile,
      })
    }

    ElMessage.success(t('register.submitSuccess'))
    await router.push({ name: 'RegisterStatus', query: onboardingRouteQuery(issuedToken) })
  } catch (error) {
    const message = error instanceof Error ? error.message : ''
    if (await handleAlreadyOnboarded(message, form.email, errorApiCode(error))) return
    if (import.meta.env.DEV) {
      persistOnboardingUser({
        email: form.email,
        onboardingToken: onboardingToken.value || undefined,
        captcha: form.captcha,
        captchaSentAt: form.captchaSentAt || Date.now(),
        infoAuditStatus: 2,
        auditStatus: 2,
      })
      localStorage.setItem(ONBOARDING_STATUS_KEY, 'pending_review')
      ElMessage.success(t('register.devModeSuccess'))
      await router.push({ name: 'RegisterStatus', query: onboardingRouteQuery(onboardingToken.value) })
    } else {
      ElMessage.error(message || t('common.fail'))
    }
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div class="auth-layout">
    <div class="auth-layout__bg" aria-hidden="true" />
    <RegisterShellHeader />
    <main class="register-page">
      <div class="register-page__shell">
        <div class="register-page__hero">
          <h1>{{ t('register.pageTitle') }}</h1>
          <p v-html="t('register.pageSubtitle', { amount: `${joinFeeText}` })"></p>
        </div>

        <div class="register-page__card">
          <el-alert
            v-if="rejectReasonText"
            type="error"
            :closable="false"
            show-icon
            class="register-page__banner"
            :title="t('register.rejectedTitle')"
          >
            <p>{{ t('register.rejectedHint') }}</p>
            <p>{{ rejectReasonText }}</p>
          </el-alert>
          <el-alert
            v-else-if="resumeHint && !emailValidatePass"
            type="info"
            :closable="false"
            show-icon
            class="register-page__banner"
            :title="t('register.verifyToResume')"
          />
          <p v-if="emailValidatePass || onboardingToken" class="register-page__switch">
            <button type="button" class="register-page__switch-btn" @click="startFreshOnboarding">
              {{ t('register.switchEmail') }}
            </button>
          </p>
          <!-- 个人信息 -->
          <section class="register-section">
            <h2><el-icon><Lock /></el-icon> {{ t('register.sectionPersonal') }}</h2>
            <el-form label-position="right" label-width="188px" class="register-form">
            <el-row :gutter="20">
              <el-col :span="12">
                <el-form-item>
                  <template #label>
                    {{ t('register.emailLabel') }}  <span class="required-star">*</span>
                  </template>
                  <el-input v-model="form.email" type="email" placeholder="your@email.com" :disabled="emailValidatePass" />
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item>
                  <template #label>
                    {{ t('register.captchaLabel') }}  <span class="required-star">*</span>
                  </template>
                  <div class="captcha-wrapper">
                    <el-input
                      v-model="form.captcha"
                      type="text"
                      maxlength="6"
                      @blur="validateEmailCaptcha"
                      :placeholder="t('register.captchaPlaceholder')"
                      class="captcha-input"
                    />
                    <el-button
                      class="captcha-btn"
                      native-type="button"
                      :loading="captchaSending"
                      :disabled="captchaBtnDisabled || captchaSending"
                      @click="sendEmailCaptcha"
                    >
                      {{ captchaBtnText }}
                    </el-button>
                  </div>
                </el-form-item>
              </el-col>
            </el-row>

            <el-row :gutter="20">
              <el-col :span="12">
                <el-form-item>
                  <template #label>
                    {{ t('register.usernameLabel') }} <span class="required-star">*</span>
                  </template>
                  <el-input :disabled="!emailValidatePass" v-model="form.username" :placeholder="t('register.usernamePlaceholder')" />
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item :label="t('register.phoneLabel')">
                  <el-input
                      :disabled="!emailValidatePass"
                    v-model="form.mobile"
                    :placeholder="isChinaMerchant ? t('register.phonePlaceholderCN') : t('register.phonePlaceholderOther')"                  />
                </el-form-item>
              </el-col>
            </el-row>

            <el-row :gutter="20">
              <el-col :span="12">
                <el-form-item>
                  <template #label>
                    {{ t('register.passwordLabel') }}
                    <span class="required-star">*</span>
                  </template>
                  <el-input
                    :disabled="!emailValidatePass"
                    v-model="form.password"
                    type="password"
                    show-password
                    :maxlength="PASSWORD_MAX_LENGTH"
                  />
                  <PasswordStrengthMeter
                    :password="form.password"
                    :username="form.username"
                    :email="form.email"
                    :mobile="form.mobile"
                  />
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item>
                  <template #label>
                    {{ t('register.confirmPasswordLabel') }}
                    <span class="required-star">*</span>
                  </template>
                  <el-input
                    :disabled="!emailValidatePass"
                    v-model="form.confirmPassword"
                    type="password"
                    show-password
                    :maxlength="PASSWORD_MAX_LENGTH"
                  />
                </el-form-item>
              </el-col>
            </el-row>
          </el-form>
        </section>

        <!-- 企业信息 -->
        <section class="register-section">
          <h2><el-icon><Document /></el-icon> {{ t('register.sectionBusiness') }}</h2>
          <el-form label-position="right" :disabled="!emailValidatePass" label-width="188px" class="register-form">
            <el-form-item>
              <template #label>
                {{ t('register.countryLabel') }} <span class="required-star">*</span>
              </template>
              <el-select
                v-model="form.country"
                :placeholder="t('register.countryPlaceholder')"
                style="width: 100%"
                @change="onCountryChange"
              >
                <el-option :label="t('register.countryCN')" value="CN" />
                <el-option :label="t('register.countryAU')" value="AU" />
                <el-option :label="t('register.countryNZ')" value="NZ" />
                <el-option :label="t('register.countryOther')" value="OTHER" />
              </el-select>
            </el-form-item>

            <el-row :gutter="20">
              <el-col :span="12">
                <el-form-item>
                  <template #label>
                    {{ t('register.companyNameLabel') }} <span class="required-star">*</span>
                  </template>
                  <el-input v-model="form.companyName" :placeholder="t('register.companyNamePlaceholder')" />
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item>
                  <template #label>
                    {{ t('register.legalPersonLabel') }} <span class="required-star">*</span>
                  </template>
                  <el-input v-model="form.legalPerson" :placeholder="t('register.legalPersonPlaceholder')" />                </el-form-item>
              </el-col>
            </el-row>

            <el-row :gutter="20">
              <el-col :span="12">
                <el-form-item>
                  <template #label>
                    {{ t('register.idDocTypeLabel') }}  <span class="required-star">*</span>
                  </template>
                  <el-select v-model="form.idDocType" :placeholder="t('register.idDocTypePlaceholder')" style="width: 100%">
                    <el-option :label="t('register.idDocTypeCN')" value="cn_id_card" />
                    <el-option :label="t('register.idDocTypePassport')" value="passport" />
                    <el-option :label="t('register.idDocTypeLicense')" value="au_driver_license" />
                  </el-select>
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item>
                  <template #label>
                    {{ t('register.legalIdNumberLabel') }} <span class="required-star">*</span>
                  </template>
                  <el-input v-model="form.legalIdNumber" :placeholder="legalIdNumberPlaceholder" />
                </el-form-item>
              </el-col>
            </el-row>

            <el-row :gutter="20">
              <el-col :span="12">
                <el-form-item>
                  <template #label>
                    {{ t('register.taxIdTypeLabel') }} <span class="required-star">*</span>
                  </template>
                  <el-select v-model="form.taxIdType" :placeholder="t('register.taxIdTypePlaceholder')" style="width: 100%">
                    <el-option :label="t('register.taxIdTypeLicense')" value="CN_LICENSE" />
                    <el-option :label="t('register.taxIdTypeABN')" value="ABN" />
                    <el-option :label="t('register.taxIdTypeACN')" value="ACN" />
                  </el-select>
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item>
                  <template #label>
                    {{ taxIdLabel }} <span class="required-star">*</span>
                  </template>
                  <el-input v-model="form.abnCode" :placeholder="taxIdPlaceholder" />
                </el-form-item>
              </el-col>
            </el-row>

            <el-form-item class="register-form__addr-item">
              <template #label>
                {{ isChinaMerchant ? t('register.provinceLabelCN') : t('register.provinceLabelOther') }} <span class="required-star">*</span>
              </template>
              <div class="register-form__addr-fields">
                <div class="register-form__addr-control">
                  <el-select
                      v-if="!isChinaMerchant"
                      v-model="form.province"
                      :placeholder="t('register.provincePlaceholder')"
                      filterable
                      allow-create
                  >
                    <el-option label="NSW" value="NSW" />
                    <el-option label="VIC" value="VIC" />
                    <el-option label="QLD" value="QLD" />
                    <el-option label="WA" value="WA" />
                    <el-option label="SA" value="SA" />
                    <el-option label="TAS" value="TAS" />
                    <el-option label="ACT" value="ACT" />
                    <el-option label="NT" value="NT" />
                    <el-option :label="t('register.provinceOther')" value="OTHER" />
                  </el-select>
                  <el-input
                      v-else
                      v-model="form.province"
                      :placeholder="t('register.provinceLabelCN')"
                  />
                </div>
                <span class="register-form__addr-mini-label">
                  {{ t('register.cityLabel') }} <span class="required-star">*</span>
                </span>
                <div class="register-form__addr-control">
                  <el-input v-model="form.city" />
                </div>
                <span class="register-form__addr-mini-label">
                  {{ t('register.postcodeLabel') }} <span class="required-star">*</span>
                </span>
                <div class="register-form__addr-control">
                  <el-input v-model="form.postcode" />
                </div>
              </div>
            </el-form-item>

            <el-form-item>
              <template #label>
                {{ t('register.companyAddrLabel') }} <span class="required-star">*</span>
              </template>
              <el-input v-model="form.companyAddr" :placeholder="t('register.companyAddrPlaceholder')" />
            </el-form-item>

            <el-form-item>
              <template #label>
                {{ t('register.companyWebsite') }} <span class="required-star">*</span>
              </template>
              <el-input v-model="form.companyWebsite" :placeholder="t('register.companyWebsitePlaceholder')" />
            </el-form-item>
          </el-form>
        </section>

        <!-- 银行账户 -->
        <section class="register-section">
          <h2><el-icon><Wallet /></el-icon> {{ t('register.sectionBank') }}</h2>
          <el-form label-position="right" :disabled="!emailValidatePass" label-width="188px" class="register-form">
            <el-row :gutter="20">
              <el-col :span="12">
                <el-form-item>
                  <template #label>
                    {{ t('register.bankAccountNameLabel') }} <span class="required-star">*</span>
                  </template>
                  <el-input v-model="form.bankAccountName" :placeholder="t('register.bankAccountNamePlaceholder')" />                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item>
                  <template #label>
                    {{ t('register.bankNameLabel') }} <span class="required-star">*</span>
                  </template>
                  <el-input
                    v-model="form.bankName"
                    :placeholder="isChinaMerchant ? t('register.bankNamePlaceholderCN') : t('register.bankNamePlaceholderOther')"
                  />
                </el-form-item>
              </el-col>
            </el-row>

            <el-row :gutter="20">
              <el-col :span="12">
                <el-form-item>
                  <template #label>
                    {{ t('register.bankAccountNumberLabel') }} <span class="required-star">*</span>
                  </template>
                  <el-input v-model="form.bankAccountNumber" :placeholder="t('register.bankAccountNumberPlaceholder')" />
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item>
                  <template #label>
                    BSB <span v-if="form.country === 'AU'" class="required-star">*</span>
                  </template>
                  <el-input v-model="form.bankBsb" :placeholder="t('register.bankBsbPlaceholder')" />
                </el-form-item>
              </el-col>
            </el-row>

            <el-row :gutter="20">
              <el-col :span="12">
                <el-form-item>
                  <template #label>
                    {{ t('register.bankBranchLabel') }} <span v-if="form.country === 'CN'" class="required-star">*</span>
                  </template>
                  <el-input v-model="form.bankBranch" :placeholder="t('register.bankBranchPlaceholder')" />
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item label="SWIFT / BIC">
                  <el-input v-model="form.bankSwift" :placeholder="t('register.bankSwiftPlaceholder')" />
                </el-form-item>
              </el-col>
            </el-row>
          </el-form>
        </section>

        <!-- 文件验证 -->
        <section class="register-section">
          <h2><el-icon><Upload /></el-icon> {{ t('register.sectionUpload') }}</h2>
          <div class="verify-stack">
            <!-- 身份证件 -->
            <div class="verify-panel" :class="{ 'is-done': idDocReady }">
              <div class="verify-panel__head">
                <div class="verify-panel__title">
                  <span class="verify-panel__index">1</span>
                  <div>
                    <h3>{{ t('register.idDocTitle') }} <span class="required-star">*</span></h3>
                  </div>
                </div>
                <el-tag v-if="idDocReady" type="success" effect="plain" size="small">{{ t('register.uploadDone') }}</el-tag>
                <el-tag v-else type="info" effect="plain" size="small">{{ t('register.uploadPending') }}</el-tag>
              </div>
              <div class="upload-grid" :class="{ 'upload-grid--single': !needIdCardBack }">
                <DocUploadBox
                  :disabled="!emailValidatePass"
                  v-model="form.idCardFrontUrl"
                  :label="idFrontLabel"
                  @preview="openUploadPreview"
                />
                <DocUploadBox
                  v-if="needIdCardBack"
                  :disabled="!emailValidatePass"
                  v-model="form.idCardBackUrl"
                  :label="idBackLabel"
                  @preview="openUploadPreview"
                />
              </div>
            </div>

            <!-- 企业执照 -->
            <div class="verify-panel" :class="{ 'is-done': licenseReady }">
              <div class="verify-panel__head">
                <div class="verify-panel__title">
                  <span class="verify-panel__index">2</span>
                  <div>
                    <h3>{{ t('register.businessLicenseTitle') }} <span class="required-star">*</span></h3>                  </div>
                </div>
                <el-tag v-if="licenseReady" type="success" effect="plain" size="small">{{ t('register.uploadDone') }}</el-tag>
                <el-tag v-else type="info" effect="plain" size="small">{{ t('register.uploadPending') }}</el-tag>
              </div>
              <div class="upload-grid">
                <DocUploadBox
                    :disabled="!emailValidatePass"
                    v-model="form.businessLicenseUrl"
                    :label="t('register.businessLicenseTitle')"
                    :hint="t('register.businessLicenseHint')"
                    @preview="openUploadPreview"
                />
                <DocUploadBox
                    :disabled="!emailValidatePass"
                    v-model="form.addressProofUrl"
                    :label="t('register.addressProofTitle')"
                    :hint="t('register.addressProofHint')"
                    @preview="openUploadPreview"
                />
              </div>
            </div>

            <!-- 生物验证 -->
<!--            <div class="verify-panel" :class="{ 'is-done': biometricReady }">-->
<!--              <div class="verify-panel__head">-->
<!--                <div class="verify-panel__title">-->
<!--                  <span class="verify-panel__index">3</span>-->
<!--                  <div>-->
<!--                    <h3>生物验证（人脸） <span class="required-star">*</span></h3>-->
<!--                  </div>-->
<!--                </div>-->
<!--                <el-tag v-if="biometricReady" type="success" effect="plain" size="small">已通过</el-tag>-->
<!--                <el-tag v-else type="warning" effect="plain" size="small">待验证</el-tag>-->
<!--              </div>-->
<!--              <FaceBiometricVerify-->
<!--                v-model="form.biometricUrl"-->
<!--                @clear="uploadedFiles.biometric = []"-->
<!--                @success="(url) => { uploadedFiles.biometric = [{ name: 'biometric.jpg', url }] }"-->
<!--              />-->
<!--            </div>-->
          </div>

          <div class="register-page__upload-note">
            <strong>{{ t('register.uploadNote').split('：')[0] }}：</strong>
            {{ t('register.uploadNote').split('：')[1] }}
          </div>
        </section>

        <div class="register-page__agreement">
          <el-checkbox
            v-model="acceptTerms"
            :true-value="1"
            :false-value="0"
            :disabled="!emailValidatePass"
          >
            <span class="register-page__agreement-text">
              {{ t('register.agreeTerms') }}
              <template v-for="(policy, index) in policies" :key="policy.id">
                <span v-if="index > 0">{{ policySeparator }}</span>
                <a
                    class="register-page__agreement-link"
                    :href="policyHref(policy)"
                    target="_blank"
                    rel="noopener noreferrer"
                    @click.stop
                >{{ policyLabel(policy) }}</a>
              </template>
              <span class="required-star">*</span>
            </span>

          </el-checkbox>
        </div>

        <div class="register-page__nav">
          <RouterLink to="/">
            <el-button>{{ t('register.cancelBtn') }}</el-button>
          </RouterLink>
          <el-button
            type="success"
            :disabled="!emailValidatePass || !acceptTerms"
            :loading="submitting"
            @click="submitRegister"
          >
            {{ t('register.submitBtn') }}
          </el-button>
        </div>
        </div>
        <p class="register-page__login">
          {{ t('register.hasAccount') }} <RouterLink to="/login" target="_blank">{{ t('register.loginNow') }}</RouterLink>
        </p>
      </div>
    </main>

    <el-dialog
      v-model="resumeChoiceVisible"
      :title="t('register.resumeSessionTitle')"
      width="440px"
      align-center
      :close-on-click-modal="false"
      :close-on-press-escape="false"
      :show-close="false"
    >
      <p class="register-page__resume-desc">
        {{
          pendingResumeEmail
            ? t('register.resumeSessionDesc', { email: pendingResumeEmail })
            : t('register.resumeSessionDescNoEmail')
        }}
      </p>
      <template #footer>
        <el-button @click="startFreshOnboarding">{{ t('register.resumeSessionSwitch') }}</el-button>
        <el-button type="primary" @click="continueStoredOnboarding">
          {{ t('register.resumeSessionContinue') }}
        </el-button>
      </template>
    </el-dialog>
    <FileViewer
      v-model="dialogVisible"
      :file-array="fileViewerFiles"
      @close="dialogVisible = false"
    />
    <RegisterShellFooter />
  </div>
</template>

<style scoped lang="scss">
.required-star {
  color: #ef4444;
  margin-left: 2px;
}

.password-policy-hint {
  margin: 0 0 8px 188px;
  font-size: 12px;
  line-height: 1.5;
  color: #64748b;
}

.auth-layout {
  --reg-accent: #2563eb;
  --reg-accent-deep: #1d4ed8;
  --reg-ink: #1a1a1a;
  --reg-muted: #333;
  --reg-line: rgba(148, 163, 184, 0.28);
  --reg-surface: rgba(255, 255, 255, 0.88);
  --reg-soft: #f1f5f9;

  position: relative;
  min-height: 100vh;
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
  background: #e8eef7;
  color: var(--reg-ink);

  &__bg {
    pointer-events: none;
    position: absolute;
    inset: 0;
    background:
      radial-gradient(ellipse 80% 50% at 12% -10%, rgba(59, 130, 246, 0.22), transparent 55%),
      radial-gradient(ellipse 70% 45% at 90% 8%, rgba(14, 165, 233, 0.14), transparent 50%),
      linear-gradient(180deg, #eef4fb 0%, #e7eef8 42%, #eef2f7 100%);
  }
}

.register-page {
  position: relative;
  z-index: 1;
  flex: 1;
  width: 100%;
  padding: 8px 16px 24px;

  &__shell {
    max-width: 920px;
    margin: 0 auto;
  }

  &__hero {
    padding: 8px 8px 18px;
    text-align: center;

    h1 {
      margin: 0 0 8px;
      font-size: clamp(28px, 4vw, 36px);
      font-weight: 750;
      letter-spacing: -0.02em;
      color: var(--reg-ink);
      line-height: 1.15;
    }

    p {
      margin: 0 auto;
      max-width: 520px;
      font-size: 14px;
      line-height: 1.6;
      color: var(--reg-muted);

      strong {
        color: var(--reg-accent-deep);
        font-weight: 700;
      }
    }
  }

  &__banner {
    margin: 16px 0 8px;

    p {
      margin: 0 0 4px;
      line-height: 1.55;
    }
  }

  &__switch {
    margin: 0 0 8px;
  }

  &__switch-btn {
    padding: 0;
    border: 0;
    background: none;
    color: var(--reg-accent);
    font-size: 13px;
    cursor: pointer;

    &:hover {
      text-decoration: underline;
    }
  }

  &__resume-desc {
    margin: 0;
    line-height: 1.6;
    color: #475569;
    word-break: break-all;
  }

  &__card {
    background: var(--reg-surface);
    backdrop-filter: blur(14px);
    border: 1px solid rgba(255, 255, 255, 0.75);
    border-radius: 22px;
    padding: 8px 28px 24px;
    box-shadow:
      0 1px 0 rgba(255, 255, 255, 0.8) inset,
      0 18px 48px rgba(15, 23, 42, 0.08);
  }

  &__upload-note {
    margin-top: 18px;
    padding: 14px 16px;
    border-radius: 12px;
    background: linear-gradient(90deg, rgba(37, 99, 235, 0.08), rgba(37, 99, 235, 0.02));
    border: 1px solid rgba(37, 99, 235, 0.12);
    font-size: 13px;
    color: #334155;
    line-height: 1.6;

    strong {
      color: var(--reg-accent-deep);
    }
  }

  &__agreement {
    margin-top: 8px;
    padding: 4px 4px 0;
    border-top: 1px solid var(--reg-line);
    padding-top: 18px;

    :deep(.el-checkbox) {
      align-items: flex-start;
      height: auto;
      white-space: normal;
    }

    :deep(.el-checkbox__label) {
      white-space: normal;
      line-height: 1.55;
      color: var(--reg-muted);
      font-size: 13px;
      font-weight: 400;
    }

    :deep(.el-checkbox__input) {
      margin-top: 2px;
    }
  }

  &__agreement-text {
    display: inline;
  }

  &__agreement-link {
    color: var(--reg-accent-deep);
    font-weight: 600;
    text-decoration: none;
    cursor: pointer;

    &:hover {
      text-decoration: underline;
    }
  }

  &__nav {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-top: 8px;
    padding: 16px 4px 8px;

    .el-button--success {
      min-width: 160px;
      background: var(--reg-accent);
      border-color: var(--reg-accent);
      border-radius: 10px;

      &:hover:not(:disabled) {
        background: var(--reg-accent-deep);
        border-color: var(--reg-accent-deep);
      }

      &:disabled {
        opacity: 0.55;
      }
    }
  }

  &__login {
    text-align: center;
    margin: 18px 0 0;
    font-size: 14px;
    color: var(--reg-muted);

    a {
      color: var(--reg-accent-deep);
      font-weight: 650;
      text-decoration: none;

      &:hover {
        text-decoration: underline;
      }
    }
  }
}

.register-section {
  padding: 22px 4px;
  border-bottom: 1px solid var(--reg-line);

  &:last-of-type {
    border-bottom: none;
    padding-bottom: 8px;
  }

  h2 {
    display: flex;
    align-items: center;
    gap: 10px;
    margin: 0 0 18px;
    font-size: 16px;
    font-weight: 700;
    color: var(--reg-ink);

    .el-icon {
      width: 30px;
      height: 30px;
      border-radius: 9px;
      background: rgba(37, 99, 235, 0.1);
      color: var(--reg-accent);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 16px;
    }
  }
}

.register-form {
  .el-form-item {
    margin-bottom: 16px;
  }

  &__addr-item {
    :deep(.el-form-item__content) {
      flex-wrap: nowrap;
    }
  }

  &__addr-fields {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
    width: 100%;
  }

  &__addr-mini-label {
    flex-shrink: 0;
    white-space: nowrap;
    font-size: 14px;
    color: var(--el-text-color-regular);
    line-height: 32px;
  }

  &__addr-control {
    flex: 1 1 0;
    min-width: 0;
    width: 0;

    :deep(.el-select),
    :deep(.el-input) {
      width: 100%;
    }
  }

  :deep(.el-input__wrapper),
  :deep(.el-select__wrapper) {
    border-radius: 6px;
    box-shadow: 0 0 0 1px #dbe3ee inset;
    background: #fff;
  }

  :deep(.el-input__wrapper:hover),
  :deep(.el-select__wrapper:hover) {
    box-shadow: 0 0 0 1px #93c5fd inset;
  }

  :deep(.el-input__wrapper.is-focus),
  :deep(.el-select__wrapper.is-focused) {
    box-shadow: 0 0 0 1px var(--reg-accent) inset !important;
  }
}

.captcha-wrapper {
  display: flex;
  align-items: center;
  gap: 8px;
  position: relative;

  .captcha-input {
    flex: 1;
  }

  .captcha-btn {
    min-width: 110px;
    white-space: nowrap;
    border-radius: 6px;
    background: var(--reg-accent);
    color: #fff;
    border: none;

    &:hover:not(:disabled) {
      background: var(--reg-accent-deep);
    }

    &:disabled {
      background: #94a3b8;
    }

    &.is-loading {
      background: var(--reg-accent);
      color: #fff;
      opacity: 1;
    }
  }

}

.verify-stack {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.verify-panel {
  border: 1px solid rgba(148, 163, 184, 0.22);
  border-radius: 16px;
  background: linear-gradient(180deg, #f8fafc 0%, #fff 100%);
  padding: 16px;
  transition: border-color 0.2s, box-shadow 0.2s, background 0.2s;

  &.is-done {
    border-color: rgba(34, 197, 94, 0.35);
    background: linear-gradient(180deg, #f0fdf4 0%, #fff 70%);
  }

  &__head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 14px;
    padding-bottom: 12px;
    border-bottom: 1px solid var(--reg-line);
  }

  &__title {
    display: flex;
    align-items: flex-start;
    gap: 12px;
    min-width: 0;

    h3 {
      margin: 3px 0px 0px 0px;
      font-size: 14px;
      font-weight: 700;
      color: var(--reg-ink);
      line-height: 1.35;
    }

    p {
      margin: 0;
      font-size: 13px;
      color: var(--reg-muted);
      line-height: 1.45;
    }
  }

  &__index {
    flex-shrink: 0;
    width: 26px;
    height: 26px;
    border-radius: 50%;
    background: var(--reg-accent);
    color: #fff;
    font-size: 13px;
    font-weight: 700;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    margin-top: 1px;
  }

  &.is-done &__index {
    background: #16a34a;
  }
}

.upload-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;

  &--single {
    grid-template-columns: 1fr;
    max-width: 50%;
  }
}

@media (max-width: 768px) {
  .password-policy-hint {
    margin-left: 0;
  }

  .register-page {
    padding: 4px 12px 20px;

    &__card {
      padding: 4px 14px 16px;
      border-radius: 18px;
    }

    &__hero {
      padding: 4px 4px 14px;

      h1 {
        font-size: 24px;
      }
    }

    .register-form {
      :deep(.el-form-item) {
        display: flex;
        flex-direction: column;
        align-items: stretch;
      }

      :deep(.el-form-item__label) {
        width: auto !important;
        height: auto;
        justify-content: flex-start;
        text-align: left;
        line-height: 1.4;
        padding: 0 0 6px;
      }

      :deep(.el-form-item__content) {
        margin-left: 0 !important;
      }

      .el-row {
        margin-left: 0 !important;
        margin-right: 0 !important;

        .el-col {
          padding-left: 0 !important;
          padding-right: 0 !important;
          margin-bottom: 4px;
          width: 100%;
          flex: 0 0 100%;
          max-width: 100%;
        }
      }

      &__addr-fields {
        flex-wrap: wrap;
      }

      &__addr-control {
        flex: 1 1 140px;
        width: auto;
      }
    }

    .captcha-wrapper {
      flex-wrap: wrap;

      .captcha-btn {
        width: 100%;
        min-width: unset;
      }
    }

    .upload-grid {
      grid-template-columns: 1fr;

      &--single {
        max-width: 100%;
      }
    }

    &__nav {
      flex-direction: column;
      gap: 10px;

      .el-button {
        width: 100%;
      }
    }
  }
}
</style>
