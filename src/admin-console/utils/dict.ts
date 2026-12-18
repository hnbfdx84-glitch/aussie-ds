import {type DictItemOption, listDictItemOptions} from '@/admin-console/api/dict'

export type {DictItemOption}

const EMPTY_OPTIONS: DictItemOption[] = []

/** 字典编码 -> 请求 Promise，同时用于并发去重与结果缓存 */
const cache = new Map<string, Promise<DictItemOption[]>>()

/**
 * 按字典编码查询该字典下所有启用状态的数据项。
 *
 * 返回 [{key: 数据项值, value: 数据项名称}]，按后端排序（sort_order, id）返回。
 * 结果会缓存，重复调用不会重复请求；同一编码的并发调用只发一次请求。
 *
 * @param dictCode 字典编码，如 rma_work_order_status
 * @param options.force 为 true 时跳过缓存，强制重新拉取
 */
export function getDictOptions(dictCode: string, options?: { force?: boolean }): Promise<DictItemOption[]> {
    const code = dictCode?.trim()
    if (!code) {
        return Promise.resolve(EMPTY_OPTIONS)
    }

    if (options?.force) {
        cache.delete(code)
    }

    const cached = cache.get(code)
    if (cached) {
        return cached
    }

    const pending = listDictItemOptions(code)
        .then((options) => options ?? EMPTY_OPTIONS)
        .catch((error) => {
            // 失败不缓存，便于下次调用重试
            cache.delete(code)
            throw error
        })

    cache.set(code, pending)
    return pending
}

/**
 * 按数据项值取数据项名称，取不到时返回空串。
 *
 * 注意 options 需要是 {@link getDictOptions} 的返回值（例如 await 后再传入），
 * 便于同一份选项复用多次查找，避免在模板里反复请求。
 */
export function getDictLabel(
    options: DictItemOption[] | null | undefined,
    value: string | number | null | undefined,
): string {
    if (value === null || value === undefined || !options?.length) {
        return ''
    }
    const target = String(value)
    return options.find((item) => item.key === target)?.value ?? ''
}

/**
 * 清空字典缓存。不传 dictCode 时清空全部。
 *
 * 在管理后台新增/编辑/删除字典数据项后调用，避免页面继续使用旧选项。
 */
export function clearDictCache(dictCode?: string) {
    if (dictCode === undefined) {
        cache.clear()
        return
    }
    cache.delete(dictCode.trim())
}
