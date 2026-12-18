import type { App, Directive, DirectiveBinding } from 'vue'
import { useUserStore } from '@/stores/user.ts'

/**
 * v-hasPerm 支持的绑定值：
 * - string：单个权限码，例如 v-hasPerm="'member:edit'"
 * - string[]：多个权限码，默认任一命中即显示；使用 .all 修饰符时要求全部命中
 */
export type HasPermValue = string | string[]

function normalize(value: HasPermValue | undefined | null): string[] {
  if (value == null) return []
  const list = Array.isArray(value) ? value : [value]
  return list.filter((item): item is string => typeof item === 'string' && item.length > 0)
}

function hasPermission(binding: DirectiveBinding<HasPermValue>): boolean {
  const codes = normalize(binding.value)
  // 未传值时不做限制，避免误伤
  if (codes.length === 0) return true

  const userStore = useUserStore()
  const requireAll = Boolean(binding.modifiers?.all)
  return requireAll
    ? codes.every((code) => userStore.hasAdminPermission(code))
    : codes.some((code) => userStore.hasAdminPermission(code))
}

function applyVisibility(el: HTMLElement, binding: DirectiveBinding<HasPermValue>) {
  if (hasPermission(binding)) return
  // 通过占位注释保留位置，方便 Vue 复用节点；同时兼容已卸载场景
  const parent = el.parentNode
  if (parent) {
    parent.removeChild(el)
  } else {
    el.style.display = 'none'
  }
}

export const hasPerm: Directive<HTMLElement, HasPermValue> = {
  mounted(el, binding) {
    applyVisibility(el, binding)
  },
  updated(el, binding) {
    // 权限动态变化时（例如切换账号）再次校验；若已移除则不会再触发 updated
    applyVisibility(el, binding)
  },
}

/**
 * 全局注册 v-hasPerm 指令
 * 使用：app.use(hasPermDirective) 或 installHasPermDirective(app)
 */
export const hasPermDirective = {
  install(app: App) {
    app.directive('hasPerm', hasPerm)
  },
}

export default hasPerm