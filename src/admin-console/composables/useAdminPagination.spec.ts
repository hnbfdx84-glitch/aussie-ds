import {describe, expect, it, vi} from 'vitest'
import type {PageResult} from '@/types/api'
import {useAdminServerPagination} from './useAdminPagination'

type Deferred<T> = {
    promise: Promise<T>
    resolve: (value: T) => void
    reject: (reason?: unknown) => void
}

function deferred<T>(): Deferred<T> {
    let resolve!: (value: T) => void
    let reject!: (reason?: unknown) => void
    const promise = new Promise<T>((resolvePromise, rejectPromise) => {
        resolve = resolvePromise
        reject = rejectPromise
    })
    return {promise, resolve, reject}
}

function pageResult(records: number[], pageNum: number, pageSize = 20): PageResult<number> {
    return {
        records,
        list: records,
        total: records.length,
        pageNum,
        pageSize,
    }
}

describe('useAdminServerPagination', () => {
    it('clears loading when the fetcher rejects', async () => {
        const error = new Error('network error')
        const fetcher = vi.fn().mockRejectedValue(error)
        const pager = useAdminServerPagination(fetcher)

        await expect(pager.load()).rejects.toBe(error)
        expect(pager.loading.value).toBe(false)
    })

    it('does not let an older response overwrite the latest response', async () => {
        const requests: Array<Deferred<PageResult<number>>> = []
        const fetcher = vi.fn((_pageNum: number, _pageSize: number) => {
            const request = deferred<PageResult<number>>()
            requests.push(request)
            return request.promise
        })
        const pager = useAdminServerPagination(fetcher)

        const olderLoad = pager.load()
        pager.pageNum.value = 2
        const latestLoad = pager.load()

        const latestResponse = pageResult([2], 2)
        requests[1].resolve(latestResponse)
        await expect(latestLoad).resolves.toBe(latestResponse)
        expect(pager.records.value).toEqual([2])
        expect(pager.total.value).toBe(1)
        expect(pager.pageNum.value).toBe(2)
        expect(pager.loading.value).toBe(true)

        const olderResponse = pageResult([1], 1)
        requests[0].resolve(olderResponse)
        await expect(olderLoad).resolves.toBe(olderResponse)
        expect(pager.records.value).toEqual([2])
        expect(pager.total.value).toBe(1)
        expect(pager.pageNum.value).toBe(2)
        expect(pager.loading.value).toBe(false)
    })

    it('keeps loading until all concurrent requests complete', async () => {
        const requests: Array<Deferred<PageResult<number>>> = []
        const fetcher = vi.fn((_pageNum: number, _pageSize: number) => {
            const request = deferred<PageResult<number>>()
            requests.push(request)
            return request.promise
        })
        const pager = useAdminServerPagination(fetcher)

        const firstLoad = pager.load()
        const secondLoad = pager.load()
        expect(pager.loading.value).toBe(true)

        const firstError = new Error('first request failed')
        requests[0].reject(firstError)
        await expect(firstLoad).rejects.toBe(firstError)
        expect(pager.loading.value).toBe(true)

        const secondResponse = pageResult([2], 1)
        requests[1].resolve(secondResponse)
        await expect(secondLoad).resolves.toBe(secondResponse)
        expect(pager.loading.value).toBe(false)
    })
})
