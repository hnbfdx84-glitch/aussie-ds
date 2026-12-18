import type {RouteLocationRaw} from 'vue-router'
import {isReturnsPolicyTitle, isTermsPolicyTitle, resolvePolicyDisplayTitle} from '@/utils/policyTitle'
import {toSeoSlug} from '@/utils/seoLinks'

export interface PolicySeoRef {
  id: number
  title?: string | null
}

/** slug 仅接受 ASCII：中文标题走 policy-{id} 兜底，避免生成百分号编码的 URL */
const ASCII_SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/**
 * 标题语义稳定绑定的固定 slug：不随标题文案、中英文差异变化，避免已收录链接失效。
 * 新增条款只需补充一行规则。
 */
const FIXED_POLICY_SLUGS: Array<{slug: string; match: (title?: string | null) => boolean}> = [
  {slug: 'return-refund', match: isReturnsPolicyTitle},
  {slug: 'terms-conditions', match: isTermsPolicyTitle},
]

function resolveFixedPolicySlug(policy: PolicySeoRef): string {
  return FIXED_POLICY_SLUGS.find((rule) => rule.match(policy.title))?.slug || ''
}

/** 由英文标准标题生成的 slug（历史链接形态，匹配时仍兼容） */
function resolveTitlePolicySlug(policy: PolicySeoRef): string {
  const englishTitle = resolvePolicyDisplayTitle(policy.title, 'en-US')
  const slug = toSeoSlug(englishTitle)
  return slug && ASCII_SLUG_RE.test(slug) ? slug : ''
}

/**
 * 法律条款 slug：固定语义优先（退货退款 → return-refund，条款条件 → terms-conditions），
 * 其余按英文标准标题生成，中英文界面同一条款得到同一个 URL。
 */
export function resolvePolicySlug(policy: PolicySeoRef): string {
  return resolveFixedPolicySlug(policy) || resolveTitlePolicySlug(policy) || `policy-${policy.id}`
}

/** 语义化链接：/legal/policy/privacy-policy */
export function buildPolicySeoPath(policy: PolicySeoRef): string {
  return `/legal/policy/${resolvePolicySlug(policy)}`
}

/** 供 router.push / router.resolve 使用 */
export function policySeoLocation(policy: PolicySeoRef): RouteLocationRaw {
  return {name: 'LegalPolicy', params: {policyKey: resolvePolicySlug(policy)}}
}

/**
 * 路由参数匹配条款：数字 id（历史链接）、当前 slug、按标题生成的历史 slug，
 * 以及去掉 -policy 的短别名（/legal/policy/privacy）都能命中。
 */
export function policyMatchesSeoKey(policy: PolicySeoRef, key?: string | null): boolean {
  const raw = String(key || '').trim()
  if (!raw) return false
  let decoded = raw
  try {
    decoded = decodeURIComponent(raw)
  } catch {
    decoded = raw
  }
  if (decoded === String(policy.id)) return true

  const candidates = new Set<string>()
  candidates.add(resolvePolicySlug(policy))
  const titleSlug = resolveTitlePolicySlug(policy)
  if (titleSlug) candidates.add(titleSlug)
  for (const value of [...candidates]) {
    if (value.endsWith('-policy')) candidates.add(value.slice(0, -'-policy'.length))
  }
  return candidates.has(decoded)
}

export function findPolicyBySeoKey<T extends PolicySeoRef>(
  policies: T[] | undefined,
  key?: string | null,
): T | undefined {
  if (!policies?.length || !key) return undefined
  return policies.find((policy) => policyMatchesSeoKey(policy, key))
}
