<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Box, Lock, Message, View } from '@element-plus/icons-vue'
import RegisterShellHeader from '@/components/register/RegisterShellHeader.vue'
import {validateEmailCode, sendEmailRestPasswordEmail, toRestPassword} from '@/api/auth'
import type { ApiResult } from '@/types/api'
import { isApiSuccess } from '@/utils/apiResult'
import { checkPasswordPolicy, PASSWORD_MAX_LENGTH, rememberPassword, type PasswordIssue } from '@/utils/passwordPolicy'
import PasswordStrengthMeter from '@/components/PasswordStrengthMeter.vue'
import { useI18n } from 'vue-i18n'

const { t, locale } = useI18n()
const router = useRouter()

const loading = ref(false)
const sendingCode = ref(false)
const showPassword = ref(false)
const showConfirmPassword = ref(false)
const countdown = ref(0)
let countdownTimer: ReturnType<typeof setInterval> | null = null

const captchaBtnDisabled = computed(() => countdown.value > 0)
const captchaBtnText = computed(() => {
  void locale.value
  if (sendingCode.value) return t('forgotPassword.sending')
  if (countdown.value > 0) return t('forgotPassword.resendCountdown', { seconds: countdown.value })
  return t('forgotPassword.sendCode')
})

const form = reactive({
  email: '',
  captcha: '',
  password: '',
  confirmPassword: '',
})

function startCountdown() {
  countdown.value = 60
  if (countdownTimer) clearInterval(countdownTimer)
  countdownTimer = setInterval(() => {
    countdown.value -= 1
    if (countdown.value <= 0) {
      if (countdownTimer) clearInterval(countdownTimer)
      countdownTimer = null
      countdown.value = 0
    }
  }, 1000)
}


async function onSendCode() {
  const email = form.email.trim()
  if (!email) {
    ElMessage.warning(t('forgotPassword.fillEmail'))
    return
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    ElMessage.warning(t('forgotPassword.invalidEmail'))
    return
  }

  sendingCode.value = true
  try {
    await sendEmailRestPasswordEmail(email)
    ElMessage.success(t('forgotPassword.codeSent'))
    startCountdown()
  } catch (err: unknown) {
    const msg =
        (err as { response?: { data?: { message?: string } }; message?: string })?.response?.data
            ?.message ||
        (err as { message?: string })?.message ||
        t('forgotPassword.sendFailed')
    ElMessage.error(msg)
  } finally {
    sendingCode.value = false
  }
}

function passwordIssueText(issue: PasswordIssue) {
  if (issue === 'required') return t('passwordPolicy.required')
  return `${t(`passwordPolicy.${issue}`)} ${t('passwordPolicy.compose')}`
}

async function onSubmit() {
  const email = form.email.trim()
  if (!email) {
    ElMessage.warning(t('forgotPassword.fillEmailSubmit'))
    return
  }
  if (!form.captcha || form.captcha.length !== 6) {
    ElMessage.warning(t('forgotPassword.fillCaptcha'))
    return
  }
  const issue = checkPasswordPolicy(form.password, { email })
  if (issue) {
    ElMessage.warning(passwordIssueText(issue))
    return
  }
  if (form.password !== form.confirmPassword) {
    ElMessage.warning(t('forgotPassword.passwordMismatch'))
    return
  }

  loading.value = true
  try {
    const res: ApiResult = await toRestPassword({ email, code: form.captcha,password:form.password })
    if (!isApiSuccess(res.code)) {
      ElMessage.error(res.message || t('forgotPassword.verifyFailed'))
      return
    }
    rememberPassword(form.password, { email })
    ElMessage.success(t('forgotPassword.resetSubmitted'))
    await router.push({ name: 'Login' })
  } catch (err: unknown) {
    const msg =
        (err as { response?: { data?: { message?: string } }; message?: string })?.response?.data
            ?.message ||
        (err as { message?: string })?.message ||
        t('forgotPassword.resetFailed')
    ElMessage.error(msg)
  } finally {
    loading.value = false
  }
}

function goLogin() {
  void router.push({ name: 'Login' })
}
</script>

<template>
  <div class="auth-layout">
    <RegisterShellHeader />

    <main class="auth-page">
      <div class="auth-card">
        <div class="card-icon">
          <el-icon :size="32" color="#2563eb"><Lock /></el-icon>
        </div>


        <h1>{{ t('forgotPassword.pageTitle') }}</h1>
        <p>{{ t('forgotPassword.pageSubtitle') }}</p>

        <form class="login-form" @submit.prevent="onSubmit">
          <div class="form-group">
            <label>{{ t('forgotPassword.emailLabel') }}</label>
            <div class="input-wrapper">
              <span class="input-icon">
                <el-icon><Message /></el-icon>
              </span>
              <input
                v-model="form.email"
                type="email"
                required
                :placeholder="t('forgotPassword.emailPlaceholder')"
                class="form-input"
                autocomplete="off"
              />
            </div>
          </div>

          <div class="form-group">
            <label>{{ t('forgotPassword.captchaLabel') }}</label>
            <div class="input-wrapper captcha-row">
              <span class="input-icon">
                <el-icon><Box /></el-icon>
              </span>
              <input
                v-model="form.captcha"
                maxlength="6"
                :placeholder="t('forgotPassword.captchaPlaceholder')"
                class="form-input captcha-input"
                autocomplete="off"
              />
              <button
                type="button"
                class="captcha-btn"
                :disabled="captchaBtnDisabled || sendingCode"
                @click="onSendCode"
              >
                {{ captchaBtnText }}
              </button>
            </div>
          </div>

          <div class="form-group">
            <label>{{ t('forgotPassword.newPasswordLabel') }}</label>
            <div class="input-wrapper">
              <span class="input-icon">
                <el-icon><Lock /></el-icon>
              </span>
              <input
                  v-model="form.password"
                  :type="showPassword ? 'text' : 'password'"
                  :maxlength="PASSWORD_MAX_LENGTH"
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
            <PasswordStrengthMeter :password="form.password" :email="form.email" />
          </div>

          <div class="form-group">
            <label>{{ t('forgotPassword.confirmPasswordLabel') }}</label>
            <div class="input-wrapper">
              <span class="input-icon">
                <el-icon><Lock /></el-icon>
              </span>
              <input
                  v-model="form.confirmPassword"
                  :type="showConfirmPassword ? 'text' : 'password'"
                  :placeholder="t('forgotPassword.confirmPasswordPlaceholder')"
                  :maxlength="PASSWORD_MAX_LENGTH"
                  class="form-input"
                  autocomplete="new-password"
              />
              <button
                type="button"
                class="toggle-password"
                @click="showConfirmPassword = !showConfirmPassword"
              >
                <el-icon><View /></el-icon>
              </button>
            </div>
          </div>

          <button type="submit" class="submit-btn" :disabled="loading">
            {{ loading ? t('forgotPassword.submitLoading') : t('forgotPassword.submitBtn') }}
          </button>
        </form>

        <div class="card-footer">
          <p class="register-link">
            {{ t('forgotPassword.backToLogin') }}
            <a href="javascript:void(0)" @click="goLogin">{{ t('forgotPassword.backToLoginLink') }}</a>
          </p>
        </div>
      </div>
    </main>
  </div>
</template>

<style scoped lang="scss">
$primary: #2563eb;
$primary-dark: #1d4ed8;
$primary-light: #eef0ff;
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
  width: 100%;
  max-width: 560px;
  background: #fff;
  border-radius: $radius;
  padding: 32px;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.08);

  h1 {
    text-align: center;
    margin-bottom: 6px;
  }

  > p {
    text-align: center;
    color: var(--text-secondary);
    margin-bottom: 24px;
  }
}

.card-icon {
  width: 64px;
  height: 64px;
  margin: 0 auto 16px;
  border-radius: 50%;
  background: $primary-light;
  display: grid;
  place-items: center;
}

.login-form {
  .form-group {
    margin-bottom: 16px;

    label {
      display: block;
      margin-bottom: 6px;
      font-size: 14px;
      font-weight: 500;
    }

    .password-policy-hint {
      margin: 8px 0 0;
      font-size: 12px;
      line-height: 1.5;
      color: #64748b;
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

    .captcha-row {
      display: flex;
      gap: 10px;

      .captcha-input {
        flex: 1;
        padding-right: 12px;
      }

      .captcha-btn {
        flex-shrink: 0;
        min-width: 110px;
        height: 44px;
        padding: 0 12px;
        border: 1px solid $primary;
        border-radius: $radius;
        background: #fff;
        color: $primary;
        font-size: 13px;
        font-weight: 600;
        cursor: pointer;
        transition: all 0.2s ease;

        &:hover:not(:disabled) {
          background: $primary-light;
        }

        &:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }
      }
    }
  }

  .submit-btn {
    width: 100%;
    height: 44px;
    margin-top: 8px;
    background: $primary;
    color: #fff;
    border: none;
    border-radius: $radius;
    font-size: 16px;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.25s ease;
    letter-spacing: 4px;

    &:hover:not(:disabled) {
      background: #d2ff40;
      color: #000;
    }

    &:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }
  }
}

.card-footer {
  margin-top: 20px;
  text-align: center;
  font-size: 14px;

  a {
    color: $primary;
    font-weight: 600;
    transition: all 0.2s ease;

    &:hover {
      color: $primary-dark;
      text-decoration: underline;
    }
  }
}
</style>
