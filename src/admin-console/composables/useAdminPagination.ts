import {computed, type MaybeRefOrGetter, ref, toValue, watch} from 'vue'
import {getSupportTickets} from "@/api/support.ts";
import type {PageResult} from "@/types/api.ts";

export const ADMIN_PAGE_SIZES = [1, 10, 20, 50, 100] as const
export const ADMIN_DEFAULT_PAGE_SIZE = 20

export interface QueryParams {
  pageNum?: number
  pageSize?: number
  name?: string
  email?: string
  status?: number | null
  company?: string
  dateRange?: []
}

export interface AdminServerPageResult<T> {
  records?: T[]
  list?: T[]
  total?: number
  pageNum?: number
  pageSize?: number
}

/** 本地列表分页（筛选后的 rows） */
export function useAdminPagination<T>(
  source: MaybeRefOrGetter<T[]>,
  options?: { pageSize?: number },
) {
  const loading = ref(false)
  const pageNum = ref(1)
  const pageSize = ref(options?.pageSize ?? ADMIN_DEFAULT_PAGE_SIZE)

  const total = computed(() => toValue(source).length)

  const pageRows = computed(() => {
    const list = toValue(source)
    const start = (pageNum.value - 1) * pageSize.value
    return list.slice(start, start + pageSize.value)
  })

  watch([total, pageSize], () => {
    const maxPage = Math.max(1, Math.ceil(total.value / pageSize.value) || 1)
    if (pageNum.value > maxPage) {
      pageNum.value = maxPage
    }
  })

  function onPageChange(page: number) {
    pageNum.value = page
  }

  function onSizeChange(size: number) {
    pageSize.value = size
    pageNum.value = 1
  }

  function resetPage() {
    pageNum.value = 1
  }

  return {
    loading,
    pageNum,
    pageSize,
    total,
    pageRows,
    onPageChange,
    onSizeChange,
    resetPage,
  }
}

/** 服务端分页（请求携带 pageNum / pageSize） */
export function useAdminServerPagination<T>(query:QueryParams,options?: { pageSize?: number },) {
  const loading = ref(false)
  const pageNum = ref(1)
  const pageSize = ref(options?.pageSize ?? ADMIN_DEFAULT_PAGE_SIZE)
  const records = ref<T[]>([]) as { value: T[] }
  const total = ref(0)

  let latestRequestId = 0
  let activeRequestCount = 0

  async function load() {
    const requestId = ++latestRequestId
    activeRequestCount += 1
    loading.value = true
    try {
      const res = await getSupportTickets(query)
      if (requestId === latestRequestId) {
        records.value = res.records ?? res.list ?? []
        total.value = Number(res.total ?? 0)
      }
      return res
    } finally {
      activeRequestCount -= 1
      loading.value = activeRequestCount > 0
    }
  }

  function onPageChange(page: number) {
    pageNum.value = page
    void load()
  }

  function onSizeChange(size: number) {
    pageSize.value = size
    pageNum.value = 1
    void load()
  }

  function resetPage() {
    pageNum.value = 1
    void load()
  }

  return {
    loading,
    pageNum,
    pageSize,
    records,
    total,
    load,
    onPageChange,
    onSizeChange,
    resetPage,
  }
}

/** 服务端分页（请求携带 pageNum / pageSize） */
export function adminServerPagination<T>(
    fetcher: (pageNum: number, pageSize: number) => Promise<PageResult<T>>,
    options?: { pageSize?: number },
) {
  const loading = ref(false)
  const pageNum = ref(1)
  const pageSize = ref(options?.pageSize ?? ADMIN_DEFAULT_PAGE_SIZE)
  const records = ref<T[]>([])
  const total = ref(0)

  let latestRequestId = 0
  let activeRequestCount = 0

  async function load() {
    const requestId = ++latestRequestId
    const requestPageNum = pageNum.value
    const requestPageSize = pageSize.value
    activeRequestCount += 1
    loading.value = true

    try {
      const res = await fetcher(requestPageNum, requestPageSize)
      if (requestId === latestRequestId) {
        records.value = res.records ?? []
        total.value = Number(res.total ?? 0)
        if (res.pageNum) pageNum.value = res.pageNum
        if (res.pageSize) pageSize.value = res.pageSize
      }
      return res
    } finally {
      activeRequestCount -= 1
      loading.value = activeRequestCount > 0
    }
  }

  function onPageChange(page: number) {
    pageNum.value = page
    void load()
  }

  function onSizeChange(size: number) {
    pageSize.value = size
    pageNum.value = 1
    void load()
  }

  function resetPage() {
    pageNum.value = 1
    void load()
  }

  return {
    loading,
    pageNum,
    pageSize,
    records,
    total,
    load,
    onPageChange,
    onSizeChange,
    resetPage,
  }
}
