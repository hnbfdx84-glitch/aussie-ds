<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import type { FormInstance, FormRules } from 'element-plus'
import { ElMessage } from 'element-plus'
import { Hide, Lock, User, View } from '@element-plus/icons-vue'
import { useUserStore } from '@/stores/user'
import { useRoute, useRouter } from 'vue-router'
import BrandLogo from '@/components/BrandLogo.vue'
import CaptchaClick from '@/components/captcha/CaptchaClick.vue'
import CaptchaSlider from '@/components/captcha/CaptchaSlider.vue'

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()
const formRef = ref<FormInstance>()
const loading = ref(false)
const showPassword = ref(false)
const showCaptchaDialog = ref(false)
// 服务端未开启点选验证时自动降级为滑块，当前页面会话内保持降级状态
const captchaMode = ref<'click' | 'slider'>('click')
const form = reactive({
  account: '',
  password: '',
})

const rules: FormRules = {
  account: [{ required: true, message: '请输入账号或邮箱', trigger: 'blur' }],
  password: [{ required: true, message: '请输入密码', trigger: 'blur' }],
}

const canSubmit = computed(() => Boolean(form.account.trim() && form.password) && !loading.value)

function goHome() {
  void router.push({ name: 'Home' })
}

function onBrandKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    goHome()
  }
}

function resolveErrorMessage(e: unknown) {
  if (e instanceof Error && e.message) return e.message
  if (typeof e === 'object' && e && 'response' in e) {
    const data = (e as { response?: { data?: { message?: string } } }).response?.data
    if (data?.message) return data.message
  }
  return '登录失败，请检查账号或密码'
}

function resolveRedirectPath() {
  const redirect = route.query.redirect
  if (
    typeof redirect === 'string' &&
    redirect.startsWith('/admin') &&
    userStore.canAccessAdminPath(redirect)
  ) {
    return redirect
  }
  return userStore.getFirstAdminPath()
}

async function onSubmit() {
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid || loading.value) return
  showCaptchaDialog.value = true
}

function onCaptchaSuccess(verifyToken: string) {
  showCaptchaDialog.value = false
  void doLogin(verifyToken)
}

function onCaptchaUnavailable() {
  captchaMode.value = 'slider'
}

async function doLogin(verifyToken: string) {
  loading.value = true
  try {
    await userStore.adminLogin(form.account.trim(), form.password, verifyToken)
    ElMessage.success('登录成功')
    await router.push(resolveRedirectPath())
  } catch (e: unknown) {
    ElMessage.error(resolveErrorMessage(e))
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="admin-login">
    <div class="admin-login__bg" aria-hidden="true" />

<!--    <header class="admin-login__header">-->
<!--      <div-->
<!--        class="admin-login__brand-bar"-->
<!--        role="link"-->
<!--        tabindex="0"-->
<!--        @click="goHome"-->
<!--        @keydown="onBrandKeydown"-->
<!--      >-->
<!--        <div class="admin-login__brand-logo">-->
<!--          <BrandLogo />-->
<!--        </div>-->
<!--        <div>-->
<!--          <div class="admin-login__brand-title">分销中心</div>-->
<!--          <div class="admin-login__brand-subtitle">AusDropship</div>-->
<!--        </div>-->
<!--      </div>-->
<!--    </header>-->

    <main class="admin-login__main">
      <div class="admin-login__card">
        <div class="admin-login__brand"
             role="link"
             tabindex="0"
             @click="goHome"
             @keydown="onBrandKeydown">
          <BrandLogo />
        </div>

        <p class="admin-login__hint">仅限平台管理员与运营人员，支持账号或邮箱登录。提交后需按提示点选文字与图案。</p>

        <el-form
          ref="formRef"
          :model="form"
          :rules="rules"
          label-position="top"
          class="admin-login__form"
          @submit.prevent="onSubmit"
        >
          <el-form-item prop="account">
            <el-input
              v-model="form.account"
              placeholder="账号或邮箱"
              size="large"
              autocomplete="username"
              autofocus
              clearable
            >
              <template #prefix>
                <el-icon class="admin-login__input-icon"><User /></el-icon>
              </template>
            </el-input>
          </el-form-item>
          <el-form-item prop="password">
            <el-input
              v-model="form.password"
              :type="showPassword ? 'text' : 'password'"
              placeholder="请输入密码"
              size="large"
              autocomplete="current-password"
              @keyup.enter="onSubmit"
            >
              <template #prefix>
                <el-icon class="admin-login__input-icon"><Lock /></el-icon>
              </template>
              <template #suffix>
                <button
                  type="button"
                  class="admin-login__eye"
                  :aria-label="showPassword ? '隐藏密码' : '显示密码'"
                  @click="showPassword = !showPassword"
                >
                  <el-icon>
                    <Hide v-if="showPassword" />
                    <View v-else />
                  </el-icon>
                </button>
              </template>
            </el-input>
          </el-form-item>
          <div class="admin-login__forgot-row">
            <RouterLink :to="{ name: 'AdminForgotPassword' }" class="admin-login__forgot">
              忘记密码？
            </RouterLink>
          </div>
          <el-button
            type="primary"
            native-type="submit"
            :loading="loading"
            :disabled="!canSubmit"
            size="large"
            class="admin-login__submit"
          >
            {{ loading ? '登录中...' : '进入管理后台' }}
          </el-button>
        </el-form>

        <p class="admin-login__footer">
          分销商请使用
          <RouterLink :to="{ name: 'Login' }">前台登录</RouterLink>
        </p>
        <RouterLink class="admin-login__back" to="/">← 返回商城首页</RouterLink>
      </div>
    </main>

    <el-dialog
      v-model="showCaptchaDialog"
      title="安全验证"
      width="min(460px, calc(100vw - 32px))"
      align-center
      append-to-body
      :close-on-click-modal="false"
      :destroy-on-close="true"
    >
      <CaptchaClick
        v-if="showCaptchaDialog && captchaMode === 'click'"
        @success="onCaptchaSuccess"
        @unavailable="onCaptchaUnavailable"
      />
      <CaptchaSlider
        v-else-if="showCaptchaDialog"
        scope="admin"
        @success="onCaptchaSuccess"
        @close="showCaptchaDialog = false"
      />
    </el-dialog>
  </div>
</template>

<style scoped lang="scss">
.admin-login {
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
    padding: 24px 8px 0;

    @media (min-width: 768px) {
      padding: 40px 24px 0;
    }
  }

  &__brand-bar {
    display: flex;
    align-items: center;
    gap: 12px;
    cursor: pointer;
    user-select: none;
    border-radius: 12px;
    outline: none;

    &:focus-visible {
      box-shadow: 0 0 0 2px rgba(165, 180, 252, 0.7);
    }
  }

  &__brand-logo {
    width: 48px;
    height: 48px;
    border-radius: 12px;
    overflow: hidden;
    flex-shrink: 0;
    background: #fff;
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
    padding: 28px 24px;
    box-shadow: 0 24px 48px rgba(0, 0, 0, 0.4);
    backdrop-filter: blur(12px);

    @media (min-width: 768px) {
      padding: 36px 32px;
    }
  }

  &__brand {
    width: 168px;
    height: 168px;
    margin: 0 auto 20px;
    border-radius: 20px;
    overflow: hidden;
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
    :deep(.el-form-item) {
      margin-bottom: 16px;
    }

    :deep(.el-form-item__label) {
      color: #cbd5e1;
      font-weight: 500;
    }

    :deep(.el-input__wrapper) {
      background: #1e293b;
      box-shadow: 0 0 0 1px #334155 inset;
      padding-left: 12px;

      &:hover {
        box-shadow: 0 0 0 1px #64748b inset;
      }

      &.is-focus {
        box-shadow: 0 0 0 1px #818cf8 inset;
      }
    }

    :deep(.el-input__inner) {
      color: #f1f5f9;

      &::placeholder {
        color: #64748b;
      }
    }

    :deep(.el-form-item__error) {
      color: #fca5a5;
    }
  }

  &__input-icon {
    color: #a5b4fc;
  }

  &__eye {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 0;
    border: 0;
    background: transparent;
    color: #94a3b8;
    cursor: pointer;

    &:hover {
      color: #e2e8f0;
    }
  }

  &__forgot-row {
    display: flex;
    justify-content: flex-end;
    margin: -4px 0 16px;
  }

  &__forgot {
    font-size: 13px;
    color: #a5b4fc;
    text-decoration: none;

    &:hover {
      color: #c7d2fe;
      text-decoration: underline;
    }
  }

  &__submit {
    width: 100%;
    height: 44px;
    font-weight: 600;
    background: linear-gradient(90deg, #4f39f6, #7c3aed) !important;
    border: none !important;

    &:disabled {
      opacity: 0.55;
    }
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
