import axios, {type AxiosInstance, type InternalAxiosRequestConfig} from 'axios'
import {ElMessage} from 'element-plus'
import {ADMIN_TOKEN_KEY, DS_TOKEN_ID, TOKEN_KEY} from '@/constants/auth'
import type {ApiResult} from '@/types/api'
import AESEncryptionUtil from '@/utils/aes-encryption';
import {getLocale} from '@/i18n'
function serializeParams(params: Record<string, unknown>) {
    const searchParams = new URLSearchParams()
    Object.entries(params).forEach(([key, value]) => {
        if (value === null || value === undefined || value === '') return
        if (Array.isArray(value)) {
            value.forEach((item) => {
                if (item !== null && item !== undefined && item !== '') {
                    searchParams.append(key, String(item))
                }
            })
            return
        }
        searchParams.append(key, String(value))
    })
    return searchParams.toString()
}

declare module 'axios' {
  interface AxiosRequestConfig {
    /** 为 true 时不弹出错误 Toast（如首页可选数据降级 mock） */
    silent?: boolean
    /** 为 true 时不解包 AjaxResult，返回原始 body */
    raw?: boolean
    /** 前端定义导出文件名称 */
    fileName?: string
  }
}

function isApiResult(value: unknown): value is ApiResult {
  return (
    typeof value === 'object' &&
    value !== null &&
    'code' in value &&
    'message' in value &&
    'data' in value
  )
}

const request: AxiosInstance = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/ds',
  timeout: 120000,
  headers: {
    'Content-Type': 'application/json',
  },
})

request.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  config.headers.set('locale', getLocale())

  let tokenId = localStorage.getItem(DS_TOKEN_ID);
  const token = !config || !config.url ? null : config.url.indexOf('/adminapi') > -1 ? localStorage.getItem(ADMIN_TOKEN_KEY) : localStorage.getItem(TOKEN_KEY);
  if (token){
    config.headers.Authorization = `Bearer ${token}`
  }
  if (tokenId){
      let tokenX = tokenId +"_"+ new Date().getTime();
      config.headers.tokenx = AESEncryptionUtil.encrypt(tokenX);
  }
  if (config.params && typeof config.params === 'object' && !Array.isArray(config.params)) {
      config.paramsSerializer = {serialize: serializeParams}
  }
  if (typeof FormData !== 'undefined' && config.data instanceof FormData) {
      delete config.headers['Content-Type']
  }
  return config
})

request.interceptors.response.use(
  async (response) => {
      const contentType = String(response.headers['content-type'] || '')
      const body = response.data
      if (body instanceof Blob && contentType.includes('application/json')) {
          try {
              const json = JSON.parse(await body.text())
              if (isApiResult(json) && json.code !== 0 && json.code !== 200) {
                  if (!response.config?.silent) {
                      ElMessage.error(json.message || '请求失败')
                  }
                  return Promise.reject(new Error(json.message || '请求失败'))
              }
          } catch {
              // ignore non-json blob
          }
      }
      if (contentType.includes('application/octet-stream') ||
          contentType.includes('application/zip') ||
          contentType.includes('text/csv;charset=UTF-8') ||
          contentType.includes('application/vnd.ms-excel') ||
          contentType.includes('application/vnd.openxmlformats-officedocument') ||
          contentType.includes('application/zip')) {
          const blob = body instanceof Blob ? body : new Blob([body])
          return downloadFile(response , blob,response.config.fileName)
      }
      if (body instanceof Blob && body.type === 'application/json') {
          return body.text().then((text) => {
              try {
                  const json = JSON.parse(text)
                  if (isApiResult(json) && json.code !== 0 && json.code !== 200) {
                      if (!response.config?.silent) {
                          ElMessage.error(json.message || '请求失败')
                      }
                      return Promise.reject(new Error(json.message || '请求失败'))
                  }
                  return json
              } catch {
                  return body
              }
          })
      }
      if (response.config.raw) {
          return body
      }
      if (isApiResult(body)) {
      if (body.code !== 0 && body.code !== 200) {
        if (!response.config?.silent) {
          ElMessage.error(body.message || '请求失败')
        }
        const err = new Error(body.message || '请求失败') as Error & { apiCode?: number }
        err.apiCode = body.code
        return Promise.reject(err)
      }
      return body
    }
    if (body.code === 401){
      handleUnauthorized(response.config?.url)
      return Promise.reject(new Error(body.message || '未登录或登录已过期'))
    }
    return body
  },
  async (error) => {
    const status = error.response?.status
    let data = error.response?.data
    if (data instanceof Blob) {
      try {
        data = JSON.parse(await data.text())
      } catch {
        // ignore non-json blob
      }
    }
    if (status === 401) {
      await handleUnauthorized(error.config?.url)
    } else if (!error.config?.silent) {
      const message =
        (isApiResult(data) ? data.message : null) ||
        data?.message ||
        data?.msg ||
        error.message ||
        '请求失败'
      ElMessage.error(message)
    }
    return Promise.reject(error)
  },
)

async function downloadFile(response: any, body: Blob,fileName:string=''){
    const disposition = response.headers['content-disposition'] || ''
    const match = disposition.match(/filename\*?=(?:UTF-8''|")?([^";\n]+)/i)
    const filename = fileName ? fileName:  match ? decodeURIComponent(match[1]) : `download_${Date.now()}`
    const a = document.createElement('a')
    a.href = URL.createObjectURL(body)
    a.download = filename
    a.click()
    URL.revokeObjectURL(a.href)
    return
}

async function handleUnauthorized(url?: string) {
  const isAdminRequest = url?.includes('/adminapi')
  if (isAdminRequest) {
    localStorage.removeItem(ADMIN_TOKEN_KEY)
  } else {
    localStorage.removeItem(TOKEN_KEY)
  }
  const { default: router } = await import('@/router')
  const { useUserStore } = await import('@/stores/user')
  const userStore = useUserStore()
  userStore.clearAuth()
  userStore.distributorInitialized = true
  userStore.adminInitialized = true

  const currentRoute = router.currentRoute.value
  const loginRouteName = isAdminRequest ? 'AdminLogin' : 'Login'
  const onProtectedRoute = currentRoute.matched.some(
    (record) => record.meta.requiresAuth === true,
  )

  // 公开页面（首页、登录页等）：仅清除过期 token，保持访客浏览
  if (!onProtectedRoute) {
    return
  }

  if (currentRoute.name !== loginRouteName) {
    void router.push({
      name: loginRouteName,
      query: { redirect: currentRoute.fullPath },
    })
  }
}

export default request
