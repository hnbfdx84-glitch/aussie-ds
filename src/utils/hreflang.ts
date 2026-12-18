export const SITE_ORIGIN = 'https://www.ausdropship.com.au'

export type PublicLocale = 'zh-CN' | 'en-US'

let preferredPublicLocale: PublicLocale | null = null

export function preferredLocale() {
  return preferredPublicLocale
}

export function lockPublicLocale(locale: PublicLocale) {
  preferredPublicLocale = locale
}

export function isAdminPath(path: string) {
  const pathname = pathnameOf(path)
  return pathname === '/admin' || pathname.startsWith('/admin/') || pathname.startsWith('/zh/admin')
}

export function isZhPublicPath(path: string) {
  const pathname = pathnameOf(path)
  return pathname === '/zh' || pathname.startsWith('/zh/')
}

export function pathnameOf(path: string) {
  const pathname = path.split(/[?#]/)[0] || '/'
  if (pathname.length > 1 && pathname.endsWith('/')) return pathname.slice(0, -1)
  return pathname || '/'
}

export function stripLocalePrefix(path: string) {
  const pathname = pathnameOf(path)
  if (pathname === '/zh') return '/'
  if (pathname.startsWith('/zh/')) return pathname.slice(3) || '/'
  return pathname
}

export function toZhPath(path: string) {
  const bare = stripLocalePrefix(path)
  if (bare === '/') return '/zh'
  return `/zh${bare}`
}

export function absoluteUrl(path: string) {
  const normalized = pathnameOf(path.startsWith('/') ? path : `/${path}`)
  return `${SITE_ORIGIN}${normalized === '/' ? '/' : normalized}`
}

/** 首次进入某棵语言树时记住语言；已经在中文树里时，无前缀跳转不会把语言打回英文。 */
export function notePublicPath(path: string) {
  if (isAdminPath(path)) return
  if (isZhPublicPath(path)) {
    preferredPublicLocale = 'zh-CN'
    return
  }
  if (preferredPublicLocale == null) preferredPublicLocale = 'en-US'
}

export function shouldPrefixZh(path: string) {
  return preferredPublicLocale === 'zh-CN' && !isAdminPath(path) && !isZhPublicPath(path)
}

function splitPath(path: string) {
  const [withoutHash] = path.split('#')
  const queryIndex = withoutHash.indexOf('?')
  const pathname = pathnameOf(queryIndex === -1 ? withoutHash : withoutHash.slice(0, queryIndex))
  const search = queryIndex === -1 ? '' : withoutHash.slice(queryIndex)
  return { pathname, search }
}

export function resolvePublicPath(explicitPath?: string) {
  const source = explicitPath || (typeof window !== 'undefined' ? `${window.location.pathname}${window.location.search}` : '/')
  const { pathname, search } = splitPath(source)
  if (isAdminPath(pathname)) return `${pathname}${search}`
  const zh = preferredPublicLocale === 'zh-CN' || isZhPublicPath(pathname)
  const bare = stripLocalePrefix(pathname)
  return `${zh ? toZhPath(bare) : bare}${search}`
}

export function canonicalUrl(explicitPath?: string) {
  const { pathname, search } = splitPath(resolvePublicPath(explicitPath))
  return `${absoluteUrl(pathname)}${search}`
}

export function hreflangUrls(explicitPath?: string) {
  const { pathname, search } = splitPath(resolvePublicPath(explicitPath))
  const bare = stripLocalePrefix(pathname)
  const english = `${absoluteUrl(bare)}${search}`
  return {
    'en-AU': english,
    'zh-CN': `${absoluteUrl(toZhPath(bare))}${search}`,
    'x-default': english,
  }
}
