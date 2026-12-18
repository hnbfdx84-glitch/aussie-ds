<script setup lang="ts">
import {reactive, ref,onMounted} from 'vue'
import {useRoute, useRouter} from 'vue-router'
import {ElMessage} from 'element-plus'
import {useUserStore} from '@/stores/user'
import BrandLogo from '@/components/BrandLogo.vue'
import LocaleSwitcher from '@/components/LocaleSwitcher.vue'
import {useI18n} from 'vue-i18n'
import {Lock, User, View} from '@element-plus/icons-vue'
import CaptchaSlider from '@/components/captcha/CaptchaSlider.vue'
import { defaultAESEncryptionUtil } from '@/utils/aes-encryption'
import {
  MERCHANT_AUDIT_STATUS,
  onboardingRouteName,
  persistOnboardingUser,
  onboardingRouteQuery,
  readQueryEmail,
} from '@/constants/onboarding'
const REMEMBER_KEY = 'LOGIN_REMEMBER_ME'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const userStore = useUserStore()

const loading = ref(false)
const showPassword = ref(false)
const showCaptchaDialog = ref(false)
const captchaToken = ref('')

const form = reactive({
  account: '',
  password: '',
  remember: false,
})

function goGuestHome() {
  void router.push({ name: 'Home' })
}

function goForgotPassword() {
  void router.push({ name: 'ForgotPassword' })
}



function onSubmit() {
  if (!form.account || !form.password) {
    ElMessage.warning(t('login.fillAccountAndPassword'))
    return
  }
  showCaptchaDialog.value = true
}

function onCaptchaSuccess(token: string) {
  captchaToken.value = token
  showCaptchaDialog.value = false
  void doLogin()
}

function onCaptchaClose() {
  showCaptchaDialog.value = false
}

onMounted(() => {
  const queryEmail = readQueryEmail(route.query)
  const saved = defaultAESEncryptionUtil.loadAndDecrypt<{ account: string; password: string }>(REMEMBER_KEY)
  if (queryEmail) {
    form.account = queryEmail
    if (saved && saved.account?.trim().toLowerCase() === queryEmail.toLowerCase()) {
      form.password = saved.password || ''
      form.remember = true
    }
    return
  }
  if (saved) {
    try {
      form.account = saved.account || ''
      form.password = saved.password || ''
      form.remember = true
    } catch {
      localStorage.removeItem(REMEMBER_KEY)
    }
  }
})


async function doLogin() {
  loading.value = true
  try {
    const result = await userStore.login(form.account.trim(), form.password, captchaToken.value)
    if (form.remember) {
      defaultAESEncryptionUtil.encryptAndSave(REMEMBER_KEY, {
        account: form.account.trim(),
        password: form.password,
      })
    } else {
      localStorage.removeItem(REMEMBER_KEY)
    }

    if (result.onboardingRequired) {
      const email = result.user?.email || form.account.trim()
      const auditStatus = result.auditStatus ?? result.user?.auditStatus ?? MERCHANT_AUDIT_STATUS.REVIEWING
      persistOnboardingUser({
        email,
        userId: result.user?.userId != null ? String(result.user.userId) : undefined,
        auditStatus,
        infoAuditStatus: auditStatus,
        onboardingToken: result.onboardingToken,
      })
      const target = onboardingRouteName(auditStatus)
      if (auditStatus === MERCHANT_AUDIT_STATUS.APPROVED_UNPAID) {
        ElMessage.success(t('login.onboardingUnpaid'))
      } else if (auditStatus === MERCHANT_AUDIT_STATUS.REJECTED) {
        ElMessage.warning(t('login.onboardingRejected'))
      } else {
        ElMessage.info(t('login.onboardingReviewing'))
      }
      await router.push({
        name: target,
        query: onboardingRouteQuery(result.onboardingToken),
      })
      return
    }

    if (!result.token) {
      ElMessage.error(t('login.loginFailed'))
      return
    }

    ElMessage.success(t('login.loginSuccess'))
    await router.push({ name: 'Home' })
  } catch (err: any) {
    captchaToken.value = ''
    showCaptchaDialog.value = false
  } finally {
    loading.value = false
  }
}


</script>

<template>
  <div class="auth-layout">
    <main class="auth-page">
      <div class="auth-card">
        <div class="auth-card__locale">
          <LocaleSwitcher />
        </div>
        <div
            class="auth-card__logo"
            role="link"
            tabindex="0"
            :aria-label="t('login.backToHome')"
            @click="goGuestHome"
            @keyup.enter="goGuestHome"
        >
          <BrandLogo />
        </div>
        <form class="login-form" @submit.prevent="onSubmit">
          <div class="form-group">
            <div class="input-wrapper">
              <span class="input-icon">
                <el-icon><User /></el-icon>
              </span>
              <input
                  v-model="form.account"
                  required
                  :placeholder="t('login.accountPlaceholder')"
                  class="form-input"
                  autocomplete="off"
              />
            </div>
          </div>

          <div class="form-group">
            <div class="input-wrapper">
              <span class="input-icon">
                <el-icon><Lock /></el-icon>
              </span>
              <input
                  v-model="form.password"
                  :type="showPassword ? 'text' : 'password'"
                  :placeholder="t('login.passwordPlaceholder')"
                  class="form-input"
                  autocomplete="new-password"
              />
              <button
                  type="button"
                  class="toggle-password"
                  @click="showPassword = !showPassword"
              >
                <el-icon><View /></el-icon>
              </button>
            </div>
          </div>

          <div class="form-row">
            <label class="remember-me">
              <input type="checkbox" v-model="form.remember" />
              <span>{{ t('login.rememberMe') }}</span>
            </label>
            <a href="javascript:void(0)" @click="goForgotPassword" class="forgot-link">
              {{ t('login.forgotPassword') }}
            </a>
          </div>

          <button
              type="submit"
              class="submit-btn"
              :disabled="loading"
          >
            {{ loading ? t('login.loginLoading') : t('login.loginBtn') }}
          </button>
        </form>

        <div class="card-footer">
          <p class="register-link">
            {{ t('login.noAccount') }}
            <router-link to="/register">{{ t('login.registerNow') }}</router-link>
          </p>
        </div>
      </div>
    </main>
  </div>
  <el-dialog v-model="showCaptchaDialog" :title="t('login.captchaTitle')" width="390px" :close-on-click-modal="false" :destroy-on-close="true">
    <CaptchaSlider v-if="showCaptchaDialog" @success="onCaptchaSuccess" @close="onCaptchaClose" />
  </el-dialog>
</template>

<style scoped lang="scss">
$primary: #2563eb;
$primary-dark: #1d4ed8;
$bg: #f5f6fa;
$radius: 8px;

.auth-layout {
  min-height: 100vh;
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
  background: $bg;
}

.auth-page {
  flex: 1;
  display: grid;
  place-items: center;
  padding: 48px 16px;
}

.auth-card {
  position: relative;
  width: 100%;
  max-width: 560px;
  background: #fff;
  border-radius: $radius;
  padding: 32px;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.08);

  &__locale {
    position: absolute;
    top: 16px;
    right: 20px;
    z-index: 2;
  }

  &__logo {
    width: 160px;
    height: 160px;
    margin: 0 auto 24px;
    border-radius: 12px;
    overflow: hidden;
    cursor: pointer;
  }
}

/* Form */
.login-form {
  .form-group {
    margin-bottom: 16px;

    label {
      display: block;
      margin-bottom: 6px;
      font-size: 14px;
      font-weight: 500;
    }

    .input-wrapper {
      position: relative;

      .input-icon {
        position: absolute;
        left: 12px;
        top: 50%;
        transform: translateY(-50%);
        color: $primary;
      }

      .form-input {
        width: 100%;
        height: 44px;
        padding: 0 42px;
        border: 1px solid #ddd;
        border-radius: $radius;
        font-size: 14px;
        outline: none;
        transition: all 0.2s ease;

        &:focus {
          border-color: $primary;
          box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.15);
        }
      }

      .toggle-password {
        position: absolute;
        right: 10px;
        top: 50%;
        transform: translateY(-50%);
        background: none;
        border: none;
        cursor: pointer;
        color: var(--text-secondary);
        transition: color 0.2s;

        &:hover {
          color: $primary;
        }
      }
    }
  }

  .form-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 18px;
    font-size: 14px;

    .remember-me {
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .forgot-link {
      color: $primary;
      text-decoration: none;
      transition: color 0.2s;

      &:hover {
        color: $primary-dark;
        text-decoration: underline;
      }
    }
  }

  /* ✅ 登录按钮 hover */
  .submit-btn {
    width: 100%;
    height: 44px;
    background: $primary;
    color: #fff;
    border: none;
    border-radius: $radius;
    font-size: 16px;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.25s ease;

    &:hover {
      background: #d2ff40;
      color: #000000;
    }

    &:disabled {
      opacity: 0.6;
      cursor: not-allowed;
      transform: none;
    }
  }
}

/* Footer Links */
.card-footer {
  margin-top: 20px;
  text-align: center;
  font-size: 14px;

  a {
    color: $primary;
    font-weight: 600;
    transition: all 0.2s ease;
  }

  /* ✅ 立即注册 hover */
  .register-link a:hover {
    color: $primary-dark;
    text-decoration: underline;
  }

  /* ✅ 管理后台登录 hover */
  .admin-link a:hover {
    color: $primary-dark;
    text-decoration: underline;
  }
}

</style>