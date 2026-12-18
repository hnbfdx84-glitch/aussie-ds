const POLICY_TITLE_EN: Record<string, string> = {
  '隐私协议': 'Privacy Policy',
  '隐私政策': 'Privacy Policy',
  '条款条件': 'Terms and Conditions',
  '服务条款': 'Terms of Service',
  '退货退款与保修政策': 'Returns, Refunds and Warranty Policy',
}

function decodeHtmlText(value: string) {
  return value
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim()
}

function isEnglishTitle(text: string) {
  const letters = text.replace(/[^A-Za-z]/g, '')
  const cjk = text.replace(/[^\u4e00-\u9fff]/g, '')
  return letters.length >= 3 && letters.length >= cjk.length && text.length <= 80
}

export function extractEnglishPolicyTitle(html?: string) {
  if (!html) return ''
  const headingRe = /<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/gi
  let match: RegExpExecArray | null
  while ((match = headingRe.exec(html))) {
    const text = decodeHtmlText(match[1])
    if (text && isEnglishTitle(text)) return text
  }
  return ''
}

/** 英文界面不直接展示后台存的中文条款标题。 */
export function resolvePolicyDisplayTitle(
  title: string | undefined | null,
  locale: string,
  html?: string,
) {
  const raw = title?.trim() || ''
  if (locale.toLowerCase().startsWith('zh')) return raw

  const fromHtml = extractEnglishPolicyTitle(html)
  if (fromHtml) return fromHtml
  if (raw && POLICY_TITLE_EN[raw]) return POLICY_TITLE_EN[raw]
  if (raw && isEnglishTitle(raw)) return raw
  return raw
}

export function isReturnsPolicyTitle(title?: string | null) {
  const raw = title?.trim() || ''
  if (!raw) return false
  if (POLICY_TITLE_EN[raw] === 'Returns, Refunds and Warranty Policy') return true
  return /returns?,?\s*(refunds?|warranty)/i.test(raw)
}

/** 识别「条款与条件」类条款，用于固定语义化 slug（/legal/policy/terms-conditions） */
export function isTermsPolicyTitle(title?: string | null) {
  const raw = title?.trim() || ''
  if (!raw) return false
  const mapped = POLICY_TITLE_EN[raw] || ''
  if (/\bterms\b.*\b(conditions|service|use)\b/i.test(mapped)) return true
  return /\bterms\b.*\b(conditions|service|use)\b/i.test(raw) || /条款|服务协议/.test(raw)
}
