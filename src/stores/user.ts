import {computed, ref} from 'vue'
import {defineStore} from 'pinia'
import type {UserInfo} from '@/api/auth'
import * as authApi from '@/api/auth'
import type {AdminMeResult} from '@/admin-console/api/auth'
import * as adminAuthApi from '@/admin-console/api/auth'
import {ADMIN_PROFILE_KEY, ADMIN_TOKEN_KEY, DS_M_TOKEN_ID, DS_TOKEN_ID, TOKEN_KEY} from '@/constants/auth'
import {firstAdminPath, hasAdminPath, normalizeAdminMenus} from '@/admin-console/utils/admin-menu'
import {clearOnboardingUser, isMerchantApproved, persistOnboardingUser, onOnboardingSessionChange, readStoredRegisterUser} from '@/constants/onboarding'
import type {RegisterUserItem} from "@/types/user.ts";

type CachedProfile = AdminMeResult | UserInfo | null

function readJson<T>(key: string, fallback: T): T {
  const raw = localStorage.getItem(key)
  if (!raw) return fallback
  try {
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

/** 管理员预览模式：后台点商品标题携 ?adminPreview=1 打开的前台窗口，me 校验失败/审核状态异常时保留 token */
export function isAdminPreviewMode(): boolean {
  return new URLSearchParams(window.location.search).get('adminPreview') === '1'
}

function writeJson(key: string, value: unknown) {
  localStorage.setItem(key, JSON.stringify(value))
}

export const useUserStore = defineStore('user', () => {
  const token = ref<string | null>(localStorage.getItem(TOKEN_KEY))
  const adminToken = ref<string | null>(localStorage.getItem(ADMIN_TOKEN_KEY))
  const user = ref<UserInfo | null>(null)
  const admin = ref<AdminMeResult | null>(readJson<AdminMeResult | null>(ADMIN_PROFILE_KEY, null))
  const distributorInitialized = ref(false)
  // 始终以 false 初始化，确保首次进入 admin 路由时调用 fetchAdminMe 完成动态路由注册。
  // 否则当从非 admin 页面（如 /login）带缓存 token 启动时，adminInitialized 为 true 会跳过
  // fetchAdminMe，导致 admin 动态路由未注册，跳转 /admin/dashboard 后白屏。
  const adminInitialized = ref(false)

  const adminMenus = computed(() => normalizeAdminMenus(admin.value?.menus ?? []))
  const adminPermissions = computed(() => admin.value?.permissions ?? [])
  const adminRoleNames = computed(() => admin.value?.roleNames ?? [])
  const adminRoleIds = computed(() => admin.value?.roleIds ?? [])

  const userLogined = computed(() => Boolean(token.value))
  const isAuthenticated = computed(() => Boolean(token.value || adminToken.value))
  const isDistributorAuthenticated = computed(() => Boolean(token.value))
  const isAdminAuthenticated = computed(() => Boolean(adminToken.value))

  const onboardingToken = ref(readStoredRegisterUser().onboardingToken?.trim() || '')
  const onboardingAuditStatus = ref<number | null>(
    readStoredRegisterUser().auditStatus ?? readStoredRegisterUser().infoAuditStatus ?? null,
  )

  function syncOnboardingSession() {
    const stored = readStoredRegisterUser()
    onboardingToken.value = stored.onboardingToken?.trim() || ''
    onboardingAuditStatus.value = stored.auditStatus ?? stored.infoAuditStatus ?? null
  }

  onOnboardingSessionChange(syncOnboardingSession)

  const isDistributorActive = computed(() => {
    if (!token.value) return false
    const status = user.value?.auditStatus
    if (status == null) return true
    return isMerchantApproved(status)
  })
  /** 有未完成入驻会话；不依赖商城登录 token，浏览态与游客一致 */
  const isOnboardingIncomplete = computed(() => {
    if (isDistributorActive.value) return false
    const status = user.value?.auditStatus ?? onboardingAuditStatus.value
    if (status != null && isMerchantApproved(status)) return false
    if (token.value && status != null && !isMerchantApproved(status)) return true
    return Boolean(onboardingToken.value)
  })

  const registerUser = ref<RegisterUserItem | null>(null)

  function persistAdminProfile(profile: AdminMeResult | null) {
    admin.value = profile
    if (profile) {
      writeJson(ADMIN_PROFILE_KEY, profile)
    } else {
      localStorage.removeItem(ADMIN_PROFILE_KEY)
    }
  }

  function setAuth(newToken: string, userInfo?: CachedProfile,tokenId?: string) {
    const currentPath = window.location.pathname
    if (currentPath.indexOf('/admin') > -1) {
      adminToken.value = newToken
      localStorage.setItem(ADMIN_TOKEN_KEY, newToken)
      if (tokenId) localStorage.setItem(DS_M_TOKEN_ID, tokenId)
      if (userInfo) {
        persistAdminProfile(userInfo as AdminMeResult)
      }
    } else {
      token.value = newToken
      localStorage.setItem(TOKEN_KEY, newToken)
      if (tokenId) localStorage.setItem(DS_TOKEN_ID, tokenId)
      if (userInfo) {
        user.value = userInfo as UserInfo
      }
    }
  }

  function clearAuth() {
    const currentPath = window.location.pathname
    if (currentPath.indexOf('/admin') > -1) {
      adminToken.value = null
      persistAdminProfile(null)
      localStorage.removeItem(ADMIN_TOKEN_KEY)
      adminInitialized.value = false
    } else {
      token.value = null
      user.value = null
      localStorage.removeItem(TOKEN_KEY)
      localStorage.removeItem(DS_TOKEN_ID)
      distributorInitialized.value = false
    }
  }

  function clearMallSession() {
    token.value = null
    user.value = null
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(DS_TOKEN_ID)
  }

  function hasAdminPermission(permission: string) {
    if (!permission) return false
    if (admin.value?.adminFlag && admin.value.adminFlag > 0) return true
    return adminPermissions.value.includes(permission)
  }

  function canAccessAdminPath(path: string) {
    if (!path) return false
    if (admin.value?.adminFlag && admin.value.adminFlag > 0) return true
    return hasAdminPath(adminMenus.value, path)
  }

  function getFirstAdminPath() {
    if (admin.value?.adminFlag && admin.value.adminFlag > 0) {
      return '/admin/dashboard'
    }
    return firstAdminPath(adminMenus.value)
  }

  // ======================= Admin 管理员登录 =============================

  async function fetchAdminMe() {
    if (!adminToken.value) {
      adminInitialized.value = true
      return
    }
    try {
      const profile = await adminAuthApi.fetchMe()
      persistAdminProfile(profile)

      const [{ default: router }, { registerAdminDynamicRoutes }] = await Promise.all([
        import('@/router'),
        import('@/admin-console/utils/admin-dynamic-routes'),
      ])
      registerAdminDynamicRoutes(router, profile.menus ?? [])
    } catch (e) {
      console.log(e)
      clearAuth()
    } finally {
      adminInitialized.value = true
    }
  }

  async function refreshAdminMenus() {
    if (!adminToken.value) return
    const profile = await adminAuthApi.fetchMe()
    persistAdminProfile(profile)
    const [{ default: router }, { registerAdminDynamicRoutes }] = await Promise.all([
      import('@/router'),
      import('@/admin-console/utils/admin-dynamic-routes'),
    ])
    registerAdminDynamicRoutes(router, profile.menus ?? [])
  }

  async function adminLogin(account: string, password: string, verifyToken?: string) {
    const result = await adminAuthApi.login({ email: account, password, verifyToken })
    setAuth(result.token, undefined, result.tokenId)
    await fetchAdminMe()
  }

  async function adminLogout() {
    try {
      await adminAuthApi.logout()
    } catch {
      // ignore network errors on logout
    } finally {
      adminToken.value = null
      admin.value = null
      localStorage.removeItem(ADMIN_TOKEN_KEY)
      localStorage.removeItem(DS_M_TOKEN_ID)
      adminInitialized.value = true
    }
  }

  // ======================  Mall 分销商登录 ============================

  async function fetchMe() {
    const currentPath = window.location.pathname
    if (currentPath.indexOf('/admin') > -1) {
      if (!adminToken.value) {
        adminInitialized.value = true
        return
      }
      await fetchAdminMe()
      return
    }

    if (!token.value) {
      syncOnboardingSession()
      distributorInitialized.value = true
      return
    }

    try {
      const me = await authApi.fetchMe()
      if (me.auditStatus != null && !isMerchantApproved(me.auditStatus)) {
        // 管理员预览：后端 me 把管理员档案判为未通过审核时，不清理 token、不采用档案，保留预览会话
        if (isAdminPreviewMode()) {
          return
        }
        persistOnboardingUser({
          email: me.email,
          userId: me.userId != null ? String(me.userId) : undefined,
          auditStatus: me.auditStatus,
          infoAuditStatus: me.auditStatus,
          onboardingToken: me.onboardingToken,
        })
        clearMallSession()
        syncOnboardingSession()
        return
      }
      user.value = me
    } catch (e) {
      console.log(e)
      // 管理员预览：me 接口不接受管理员 token 时保留 token，详情页等接口继续带管理员身份请求
      if (!isAdminPreviewMode()) {
        clearAuth()
      }
    } finally {
      distributorInitialized.value = true
    }
  }

  async function login(account: string, password: string, verifyToken?: string) {
    const result = await authApi.login({ email: account, password, verifyToken })
    if (result.onboardingRequired) {
      const auditStatus = result.auditStatus ?? result.user?.auditStatus
      persistOnboardingUser({
        email: result.user?.email || account,
        userId: result.user?.userId != null ? String(result.user.userId) : undefined,
        auditStatus,
        infoAuditStatus: auditStatus,
        onboardingToken: result.onboardingToken,
      })
      clearMallSession()
      syncOnboardingSession()
      distributorInitialized.value = true
      return result
    }
    if (result.token) {
      clearOnboardingUser()
      syncOnboardingSession()
      setAuth(result.token, result.user, result.tokenId)
      if (!result.user) {
        await fetchMe()
      } else {
        distributorInitialized.value = true
      }
    }
    return result
  }

  async function logout() {
    try {
      if (token.value) {
        await authApi.logout()
      }
    } catch {
      // ignore network errors on logout
    } finally {
      clearAuth()
      registerUser.value = null
      clearOnboardingUser()
      localStorage.removeItem(DS_TOKEN_ID)
      syncOnboardingSession()
    }
  }

  function register(payload: RegisterUserItem) {
    registerUser.value = payload;
  }

  return {
    token,
    adminToken,
    user,
    admin,
    registerUser,
    adminMenus,
    adminPermissions,
    adminRoleNames,
    adminRoleIds,
    distributorInitialized,
    adminInitialized,
    initialized: computed(() => distributorInitialized.value && adminInitialized.value),
    isAuthenticated,
    userLogined,
    isDistributorAuthenticated,
    isOnboardingIncomplete,
    isDistributorActive,
    isAdminAuthenticated,
    hasAdminPermission,
    canAccessAdminPath,
    getFirstAdminPath,
    fetchAdminMe,
    refreshAdminMenus,
    adminLogout,
    adminLogin,
    clearAuth,
    fetchMe,
    login,
    logout,
    register,
  }
})
