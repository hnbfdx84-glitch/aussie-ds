import type {MarketingCategoryItem} from '@/types/catalog'

function nonEmpty(value?: string | null): string | undefined {
    const normalized = value?.trim()
    return normalized ? normalized : undefined
}

function translationForLocale(translations: Record<string, string>, locale: string): string | undefined {
    const exact = nonEmpty(translations[locale])
    if (exact) return exact
    const lang = locale.split('-')[0]?.toLowerCase()
    if (!lang) return undefined
    const fuzzy = Object.entries(translations).find(([code, value]) =>
        code.toLowerCase().startsWith(lang) && nonEmpty(value),
    )
    return fuzzy ? nonEmpty(fuzzy[1]) : undefined
}

/** 按当前语言取营销分类标题。cateName 存的是中文名，不能压过语种译文。 */
export function resolveMarketingCategoryLabel(item: MarketingCategoryItem, locale: string): string {
    const translations = item.translations || {}
    const localized = translationForLocale(translations, locale)
    if (localized) return localized

    const prefersZh = locale.toLowerCase().startsWith('zh')
    if (!prefersZh) {
        const english = nonEmpty(translations['en-US']) || nonEmpty(translations.en)
        if (english) return english
    }

    return (
        nonEmpty(item.cateName) ||
        nonEmpty(translations['zh-CN']) ||
        nonEmpty(translations['en-US']) ||
        nonEmpty(item.cateCode) ||
        ''
    )
}
