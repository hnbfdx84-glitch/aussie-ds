export type Locale = 'zh-CN' | 'en-US'

export interface LocaleOption {
  label: string
  value: Locale
}

export const LOCALE_OPTIONS: LocaleOption[] = [
  { label: '简体中文', value: 'zh-CN' },
  { label: 'English', value: 'en-US' }
]
