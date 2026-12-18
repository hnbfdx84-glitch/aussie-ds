import type {AdminMenuNode} from '@/admin-console/api/auth'

export function normalizeAdminPath(path?: string) {
  if (!path) return ''
  let next = path.trim().replace(/\\/g, '/')
  if (!next) return ''
  next = next.replace(/\/+$/, '')
  if (!next.startsWith('/')) next = `/${next}`
  if (next !== '/admin' && !next.startsWith('/admin/')) {
    next = `/admin${next}`
  }
  if (next === '/admin/admin' || next.startsWith('/admin/admin/')) {
    next = next.replace(/^\/admin\/admin/, '/admin')
  }
  return next
}

function menuRoutePath(node: AdminMenuNode) {
  return node.path || node.apppath || ''
}

export function flattenAdminPaths(nodes: AdminMenuNode[] = []) {
  const paths: string[] = []
  const walk = (list: AdminMenuNode[]) => {
    list.forEach((node) => {
      const path = normalizeAdminPath(menuRoutePath(node))
      if (path) {
        paths.push(path)
      }
      if (node.children?.length) {
        walk(node.children)
      }
    })
  }
  walk(nodes)
  return paths
}

export function firstAdminPath(nodes: AdminMenuNode[] = []): string {
  for (const node of nodes) {
    // 目录（CATALOG）本身不是可访问页面，落到它下面的第一个菜单
    if (node.type !== 'CATALOG') {
      const path = normalizeAdminPath(menuRoutePath(node))
      if (path) return path
    }
    if (node.children?.length) {
      const child = firstAdminPath(node.children)
      if (child) return child
    }
  }
  return '/admin/dashboard'
}

export function hasAdminPath(nodes: AdminMenuNode[] = [], path: string) {
  const target = normalizeAdminPath(path)
  return flattenAdminPaths(nodes).includes(target)
}

export const TRANSLATE_STORAGE_MENU: AdminMenuNode = {
  name: '多语言翻译',
  path: '/admin/settings/translate',
  component: 'AdminSettingsTranslate',
  type: 'MENU',
  visible: true,
}

export const SEO_SETTINGS_MENU: AdminMenuNode = {
  name: 'SEO设置',
  path: '/admin/settings/seo',
  component: 'AdminSettingsSeo',
  type: 'MENU',
  visible: true,
}

export function normalizeAdminMenus(menus: AdminMenuNode[] = []): AdminMenuNode[] {
  return ensureSeoSettingsMenu(ensureTranslateStorageMenu(menus))
}

function injectSettingsChild(menus: AdminMenuNode[], child: AdminMenuNode): AdminMenuNode[] {
  const path = normalizeAdminPath(child.path)
  if (hasAdminPath(menus, path)) return menus

  let injected = false
  const next = menus.map((menu) => {
    const isSettings =
      menu.name === '设置' ||
      menu.children?.some((item) => normalizeAdminPath(menuRoutePath(item)).startsWith('/admin/settings/'))
    if (!isSettings) return menu
    injected = true
    return {
      ...menu,
      children: [...(menu.children ?? []), {...child}],
    }
  })

  if (injected) return next
  return [...menus, {...child}]
}

/** 后端菜单尚未配置时，把「翻译存储」挂到【设置】下，保证侧栏与路由可用 */
export function ensureTranslateStorageMenu(menus: AdminMenuNode[] = []): AdminMenuNode[] {
  return injectSettingsChild(menus, TRANSLATE_STORAGE_MENU)
}

/** 后端菜单尚未配置时，把「SEO设置」挂到【设置】下，保证侧栏与路由可用 */
export function ensureSeoSettingsMenu(menus: AdminMenuNode[] = []): AdminMenuNode[] {
  return injectSettingsChild(menus, SEO_SETTINGS_MENU)
}
