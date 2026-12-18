<script setup lang="ts">
import { reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { Lock, Setting } from '@element-plus/icons-vue'
import { useRouter } from 'vue-router'
import BrandLogo from '@/components/BrandLogo.vue'
import {
  checkPasswordPolicy,
  formatPasswordIssueZh,
  PASSWORD_MAX_LENGTH,
  rememberPassword,
} from '@/utils/passwordPolicy'
import PasswordStrengthMeter from '@/components/PasswordStrengthMeter.vue'

const router = useRouter()
const loading = ref(false)
const sendingCode = ref(false)
const showPassword = ref(false)
const showConfirmPassword = ref(false)
const captchaBtnDisabled = ref(false)
const captchaBtnText = ref('发送验证码')
const countdown = ref(0)
let countdownTimer: ReturnType<typeof setInterval> | null = null

const form = reactive({
  email: '',
  captcha: '',
  password: '',
  confirmPassword: '',
})

function goHome() {
  void router.push({ name: 'Home' })
}

function goLogin() {
  void router.push({ name: 'AdminLogin' })
}

function startCountdown() {
  countdown.value = 60
  captchaBtnDisabled.value = true
  captchaBtnText.value = `${countdown.value}s 后重发`
  if (countdownTimer) clearInterval(countdownTimer)
  countdownTimer = setInterval(() => {
    countdown.value -= 1
    if (countdown.value <= 0) {
      if (countdownTimer) clearInterval(countdownTimer)
      countdownTimer = null
      captchaBtnDisabled.value = false
      captchaBtnText.value = '发送验证码'
      return
    }
    captchaBtnText.value = `${countdown.value}s 后重发`
  }, 1000)
}

async function onSendCode() {
  const email = form.email.trim()
  if (!email) {
    ElMessage.warning('请先填写管理员账号邮箱')
    return
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    ElMessage.warning('请输入有效的邮箱地址')
    return
  }

  sendingCode.value = true
  try {
    // 管理端自助重置密码验证码接口待对接
    await new Promise((resolve) => setTimeout(resolve, 400))
    ElMessage.success('验证码已发送（待对接后端）')
    startCountdown()
  } finally {
    sendingCode.value = false
  }
}

async function onSubmit() {
  const email = form.email.trim()
  if (!email) {
    ElMessage.warning('请填写管理员账号邮箱')
    return
  }
  if (!form.captcha || form.captcha.length !== 6) {
    ElMessage.warning('请输入 6 位邮箱验证码')
    return
  }
  const issue = checkPasswordPolicy(form.password, { email })
  if (issue) {
    ElMessage.warning(formatPasswordIssueZh(issue))
    return
  }
  if (form.password !== form.confirmPassword) {
    ElMessage.warning('两次密码不一致')
    return
  }

  loading.value = true
  try {
    // 管理端自助重置密码接口待对接
    await new Promise((resolve) => setTimeout(resolve, 400))
    rememberPassword(form.password, { email })
    ElMessage.success('密码重置请求已提交（待对接后端）')
    await router.push({ name: 'AdminLogin' })
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : '重置失败，请稍后重试'
    ElMessage.error(message)
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="admin-forgot">
    <div class="admin-forgot__bg" aria-hidden="true" />

    <header class="admin-forgot__header">
      <div
        class="admin-forgot__brand-bar"
        role="link"
        tabindex="0"
        @click="goHome"
        @keyup.enter="goHome"
      >
        <div class="admin-forgot__brand-logo">
          <BrandLogo />
        </div>
        <div>
          <div class="admin-forgot__brand-title">分销中心</div>
          <div class="admin-forgot__brand-subtitle">AusDropship</div>
        </div>
      </div>
    </header>

    <main class="admin-forgot__main">
      <div class="admin-forgot__card">
        <div class="admin-forgot__brand">
          <span class="admin-forgot__logo">
            <el-icon :size="28"><Setting /></el-icon>
          </span>
          <div>
            <h1>忘记密码</h1>
            <p>Admin Password Reset</p>
          </div>
        </div>

        <p class="admin-forgot__hint">通过邮箱验证码重置管理员账户密码</p>

        <el-form label-position="top" class="admin-forgot__form" @submit.prevent="onSubmit">
          <el-form-item label="管理员账号">
            <el-input
              v-model="form.email"
              type="email"
              placeholder="admin@example.com"
              size="large"
            />
          </el-form-item>

          <el-form-item label="邮箱验证码">
            <div class="admin-forgot__captcha">
              <el-input
                v-model="form.captcha"
                maxlength="6"
                placeholder="6 位验证码"
                size="large"
              />
              <el-button
                :loading="sendingCode"
                :disabled="captchaBtnDisabled"
                size="large"
                @click="onSendCode"
              >
                {{ captchaBtnText }}
              </el-button>
            </div>
          </el-form-item>

          <el-form-item label="新密码">
            <el-input
              v-model="form.password"
              :type="showPassword ? 'text' : 'password'"
              :maxlength="PASSWORD_MAX_LENGTH"
              size="large"
            >
              <template #suffix>
                <el-button style="color: #ffffff;" link type="primary" @click="showPassword = !showPassword">
                  {{ showPassword ? '隐藏' : '显示' }}
                </el-button>
              </template>
            </el-input>
            <PasswordStrengthMeter :password="form.password" :email="form.email" tone="dark" />
          </el-form-item>

          <el-form-item label="确认新密码">
            <el-input
              v-model="form.confirmPassword"
              :type="showConfirmPassword ? 'text' : 'password'"
              placeholder="再次输入新密码"
              :maxlength="PASSWORD_MAX_LENGTH"
              size="large"
            >
              <template #suffix>
                <el-button
                  style="color: #ffffff;"
                  link
                  type="primary"
                  @click="showConfirmPassword = !showConfirmPassword"
                >
                  {{ showConfirmPassword ? '隐藏' : '显示' }}
                </el-button>
              </template>
            </el-input>
          </el-form-item>

          <el-button
            type="primary"
            native-type="submit"
            :loading="loading"
            size="large"
            class="admin-forgot__submit"
          >
            <el-icon class="admin-forgot__submit-icon"><Lock /></el-icon>
            重置密码
          </el-button>
        </el-form>

        <p class="admin-forgot__footer">
          想起密码了？
          <a href="javascript:void(0)" @click="goLogin">返回管理登录</a>
        </p>
        <RouterLink class="admin-forgot__back" to="/">← 返回商城首页</RouterLink>
      </div>
    </main>
  </div>
</template>

<style scoped lang="scss">
.admin-forgot {
  min-height: 100vh;
  position: relative;
  display: flex;
  flex-direction: column;
  padding: 0 16px 32px;
  background: #0f172a;

  &__bg {
    position: absolute;
    inset: 0;
    background:
      radial-gradient(ellipse 80% 50% at 20% 0%, rgba(79, 57, 246, 0.35), transparent),
      radial-gradient(ellipse 60% 40% at 100% 100%, rgba(168, 85, 247, 0.2), transparent);
    pointer-events: none;
  }

  &__header {
    position: relative;
    z-index: 1;
    display: flex;
    align-items: center;
    justify-content: flex-start;
    padding: 40px 40px 0;
  }

  &__brand-bar {
    display: flex;
    align-items: center;
    gap: 12px;
    cursor: pointer;
    user-select: none;
  }

  &__brand-logo {
    width: 48px;
    height: 48px;
    border-radius: 12px;
    overflow: hidden;
    flex-shrink: 0;
    background: #0b0b0b;
  }

  &__brand-title {
    font-size: 16px;
    font-weight: 700;
    color: #f8fafc;
    line-height: 1.15;
    letter-spacing: 0.01em;
  }

  &__brand-subtitle {
    margin-top: 2px;
    font-size: 13px;
    color: #94a3b8;
    line-height: 1.2;
  }

  &__main {
    position: relative;
    z-index: 1;
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    max-width: 480px;
    margin: 0 auto;
  }

  &__card {
    width: 100%;
    background: rgba(30, 41, 59, 0.92);
    border: 1px solid rgba(148, 163, 184, 0.2);
    border-radius: 16px;
    padding: 36px 32px;
    box-shadow: 0 24px 48px rgba(0, 0, 0, 0.4);
    backdrop-filter: blur(12px);
  }

  &__brand {
    display: flex;
    align-items: center;
    gap: 14px;
    margin-bottom: 8px;

    h1 {
      margin: 0;
      font-size: 24px;
      font-weight: 700;
      color: #f8fafc;
    }

    p {
      margin: 4px 0 0;
      font-size: 13px;
      color: #94a3b8;
      letter-spacing: 0.02em;
    }
  }

  &__logo {
    width: 52px;
    height: 52px;
    border-radius: 12px;
    background: linear-gradient(135deg, #4f39f6, #7c3aed);
    color: #fff;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }

  .password-policy-hint {
    margin: 8px 0 0;
    font-size: 12px;
    line-height: 1.5;
    color: #94a3b8;
  }

  &__hint {
    margin: 0 0 24px;
    padding: 10px 12px;
    border-radius: 8px;
    background: rgba(79, 57, 246, 0.15);
    border: 1px solid rgba(129, 140, 248, 0.25);
    font-size: 13px;
    color: #c7d2fe;
    line-height: 1.5;
  }

  &__form {
    :deep(.el-form-item__label) {
      color: #cbd5e1;
      font-weight: 500;
    }

    :deep(.el-input__wrapper) {
      background: #1e293b;
      box-shadow: 0 0 0 1px #334155 inset;
    }

    :deep(.el-input__inner) {
      color: #f1f5f9;
    }
  }

  &__captcha {
    display: flex;
    gap: 10px;
    width: 100%;

    .el-input {
      flex: 1;
    }

    .el-button {
      flex-shrink: 0;
      background: #1e293b;
      border-color: #475569;
      color: #e2e8f0;

      &:hover:not(:disabled) {
        border-color: #818cf8;
        color: #c7d2fe;
      }
    }
  }

  &__submit {
    width: 100%;
    margin-top: 8px;
    height: 44px;
    font-weight: 600;
    background: linear-gradient(90deg, #4f39f6, #7c3aed) !important;
    border: none !important;
  }

  &__submit-icon {
    margin-right: 6px;
  }

  &__footer {
    margin: 20px 0 0;
    text-align: center;
    font-size: 13px;
    color: #94a3b8;

    a {
      color: #a5b4fc;
      font-weight: 600;
      margin-left: 4px;

      &:hover {
        color: #c7d2fe;
      }
    }
  }

  &__back {
    display: block;
    margin-top: 16px;
    text-align: center;
    font-size: 13px;
    color: #64748b;

    &:hover {
      color: #94a3b8;
    }
  }
}
</style>
