import CryptoJS from 'crypto-js'

/** 登录密码长度 */
export const PASSWORD_MIN_LENGTH = 8
export const PASSWORD_MAX_LENGTH = 20
/** 同一账号在本机保留的历史密码条数。后台不改，只能记在当前浏览器。 */
export const PASSWORD_HISTORY_LIMIT = 24

const HISTORY_STORAGE_KEY = 'ds_login_password_history'

export type PasswordIssue = 'required' | 'length' | 'complexity' | 'identity' | 'weak' | 'history'

export interface PasswordCheckInput {
  username?: string
  mobile?: string
  email?: string
  /** 额外指定的账号键，会和邮箱、用户名一起参与历史比对 */
  accountKey?: string
  /** 当前还能拿到明文的旧密码，例如正在修改的当前密码 */
  previousPasswords?: string[]
}

export const PASSWORD_POLICY_MESSAGE_ZH: Record<PasswordIssue, string> = {
  required: '请输入密码',
  length: '密码长度为 8–20 位',
  complexity: '密码须同时包含大写字母、小写字母、数字和特殊字符',
  identity: '密码不能包含用户名、手机号或邮箱',
  weak: '该密码过于简单，属于常见弱密码，请更换',
  history: '新密码不能与历史密码相同',
}

export const PASSWORD_POLICY_HINT_ZH =
  '密码长度为 8–20 位，须包含大写字母、小写字母、数字和特殊字符；不能包含用户名、手机号或邮箱；不能使用常见弱密码，也不能与历史密码相同。'

/** 不符合规则时，告诉用户正确密码如何组成 */
export const PASSWORD_COMPOSE_ZH =
  '正确密码由 8–20 位组成，须同时包含大写字母、小写字母、数字和特殊字符。'

export type PasswordStrength = 'weak' | 'strong' | 'excellent'

/** 未通过策略为弱；通过且不足 12 位为强；通过且达到 12 位为极佳。空密码不评级。 */
export function ratePasswordStrength(password: string, input?: PasswordCheckInput): PasswordStrength | null {
  if (!password) return null
  if (checkPasswordPolicy(password, input)) return 'weak'
  if (password.length >= 12) return 'excellent'
  return 'strong'
}

export function formatPasswordIssueZh(issue: PasswordIssue): string {
  if (issue === 'required') return PASSWORD_POLICY_MESSAGE_ZH.required
  return `${PASSWORD_POLICY_MESSAGE_ZH[issue]} ${PASSWORD_COMPOSE_ZH}`
}

const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
const LOWER = 'abcdefghjkmnpqrstuvwxyz'
const DIGIT = '23456789'
const SPECIAL = '@#$%&*!?'

/** 长度至少 5，避免把正常密码里的短词误判为弱密码 */
const WEAK_FRAGMENTS = [
  'password',
  'passw0rd',
  'p@ssw0rd',
  'p@ssword',
  'qwerty',
  'qwertyui',
  '123456',
  '12345678',
  '123456789',
  'abcdef',
  'abc123',
  'admin123',
  'admin@123',
  'letmein',
  'welcome',
  'iloveyou',
  'sunshine',
  'princess',
  'football',
  'baseball',
  'dragon',
  'master',
  'monkey',
  'shadow',
  'trustno1',
  'changeme',
  'default',
  '1qaz2wsx',
  '1q2w3e4r',
  'qwer1234',
  'asdf1234',
  'zxcvbn',
  '111111',
  '000000',
  '888888',
  '666666',
  'woaini',
  '5201314',
  'aa123456',
  'a123456',
  'root123',
  'test123',
  'guest123',
  'pass123',
  'login123',
  'dropship',
  'ausdrop',
  'qazwsx',
  'asdfgh',
  'zxcvbnm',
  'password1',
  'password123',
  'admin888',
]

type HistoryStore = Record<string, string[]>

function accountKeys(input?: PasswordCheckInput): string[] {
  const keys = [input?.accountKey, input?.email, input?.username]
    .map((value) => value?.trim().toLowerCase())
    .filter((value): value is string => Boolean(value))
  return [...new Set(keys)]
}

function fingerprint(password: string): string {
  return CryptoJS.SHA256(`ds-login-password:${password}`).toString(CryptoJS.enc.Hex)
}

function readStore(): HistoryStore {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as HistoryStore
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function writeStore(store: HistoryStore) {
  try {
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(store))
  } catch {
    // 隐私模式或配额满时，历史比对退化为本次明文比对
  }
}

function identityTokens(input?: PasswordCheckInput): string[] {
  if (!input) return []
  const tokens: string[] = []
  const username = input.username?.trim().toLowerCase()
  if (username && username.length >= 3) tokens.push(username)

  const email = input.email?.trim().toLowerCase()
  if (email?.includes('@')) {
    if (email.length >= 6) tokens.push(email)
    const local = email.split('@')[0]
    if (local && local.length >= 3) tokens.push(local)
  }

  const mobileDigits = (input.mobile || '').replace(/\D/g, '')
  if (mobileDigits.length >= 6) tokens.push(mobileDigits)
  const mobileGroups = (input.mobile || '').match(/\d{6,}/g) ?? []
  tokens.push(...mobileGroups)
  const mobileRaw = (input.mobile || '').replace(/\s+/g, '').toLowerCase()
  if (mobileRaw.length >= 6 && mobileRaw !== mobileDigits) tokens.push(mobileRaw)
  return tokens
}

function containsIdentity(password: string, input?: PasswordCheckInput): boolean {
  const lower = password.toLowerCase()
  const digits = password.replace(/\D/g, '')
  return identityTokens(input).some((token) => {
    if (/^\d+$/.test(token)) return digits.includes(token) || lower.includes(token)
    return lower.includes(token)
  })
}

function isWeakPassword(password: string): boolean {
  const lower = password.toLowerCase()
  const compact = lower.replace(/[^a-z0-9]/g, '')
  if (WEAK_FRAGMENTS.some((item) => lower.includes(item) || compact.includes(item.replace(/[^a-z0-9]/g, '')))) {
    return true
  }
  if (compact.length >= 6 && /^(.)\1+$/.test(compact)) return true
  if (compact.length >= 6 && compact.length >= password.length - 2) {
    let ascending = true
    let descending = true
    for (let index = 1; index < compact.length; index += 1) {
      const diff = compact.charCodeAt(index) - compact.charCodeAt(index - 1)
      if (diff !== 1) ascending = false
      if (diff !== -1) descending = false
    }
    if (ascending || descending) return true
  }
  return false
}

function matchesPlainHistory(password: string, previousPasswords?: string[]): boolean {
  return (previousPasswords ?? []).some((item) => Boolean(item) && item === password)
}

function matchesStoredHistory(password: string, input?: PasswordCheckInput): boolean {
  const keys = accountKeys(input)
  if (!password || !keys.length) return false
  const hash = fingerprint(password)
  const store = readStore()
  return keys.some((key) => (store[key] ?? []).includes(hash))
}

/** 同步校验。历史密码包含本次传入的旧密码，以及本机已记录的指纹。 */
export function checkPasswordPolicy(password: string, input?: PasswordCheckInput): PasswordIssue | null {
  if (!password) return 'required'
  if (password.length < PASSWORD_MIN_LENGTH || password.length > PASSWORD_MAX_LENGTH) return 'length'
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password) || !/[^A-Za-z0-9]/.test(password)) {
    return 'complexity'
  }
  if (containsIdentity(password, input)) return 'identity'
  if (isWeakPassword(password)) return 'weak'
  if (matchesPlainHistory(password, input?.previousPasswords) || matchesStoredHistory(password, input)) return 'history'
  return null
}

export function passwordPolicyError(password: string, input?: PasswordCheckInput): string | null {
  const issue = checkPasswordPolicy(password, input)
  return issue ? formatPasswordIssueZh(issue) : null
}

/** 密码设置成功后写入本机历史，供下次修改或重置时拒绝重复。 */
export function rememberPassword(password: string, input?: PasswordCheckInput) {
  const keys = accountKeys(input)
  if (!password || !keys.length) return
  const hash = fingerprint(password)
  const store = readStore()
  for (const key of keys) {
    const next = (store[key] ?? []).filter((item) => item !== hash)
    next.push(hash)
    store[key] = next.slice(-PASSWORD_HISTORY_LIMIT)
  }
  writeStore(store)
}

function randomChar(chars: string): string {
  const bytes = new Uint32Array(1)
  crypto.getRandomValues(bytes)
  return chars[bytes[0] % chars.length]
}

function shuffle(chars: string[]): string {
  const bytes = new Uint32Array(chars.length)
  crypto.getRandomValues(bytes)
  const next = [...chars]
  for (let index = next.length - 1; index > 0; index -= 1) {
    const swapIndex = bytes[index] % (index + 1)
    const current = next[index]
    next[index] = next[swapIndex]
    next[swapIndex] = current
  }
  return next.join('')
}

/** 生成满足长度和复杂度的初始密码，并避开身份信息和弱密码。 */
export function generateCompliantPassword(length = 12, input?: PasswordCheckInput): string {
  const size = Math.min(PASSWORD_MAX_LENGTH, Math.max(PASSWORD_MIN_LENGTH, length))
  const pool = UPPER + LOWER + DIGIT + SPECIAL
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const chars = [randomChar(UPPER), randomChar(LOWER), randomChar(DIGIT), randomChar(SPECIAL)]
    while (chars.length < size) chars.push(randomChar(pool))
    const password = shuffle(chars)
    if (!checkPasswordPolicy(password, input)) return password
  }
  return 'Kx9#mQp2zqzqzqzq'.slice(0, size)
}
