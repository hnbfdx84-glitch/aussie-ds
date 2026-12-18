export interface FrontendPageResult<T> {
    records: T[]
  list: T[]
  total: number
  pageNum: number
  pageSize: number
}

function readTotal(raw: Record<string, unknown>, fallback = 0) {
  const value = Number(raw.total ?? raw.totalCount ?? raw.count ?? fallback)
  return Number.isFinite(value) ? value : fallback
}

/** 兼容后端 MyBatis PageResult(records) 与前端 list 字段 */
export function normalizePageResult<T>(data: unknown): FrontendPageResult<T> {
  if (!data) {
    return { records: [], list: [], total: 0, pageNum: 1, pageSize: 10 }
  }
  if (Array.isArray(data)) {
    const records = data as T[]
    return {
      records,
      list: records,
      total: records.length,
      pageNum: 1,
      pageSize: records.length || 10,
    }
  }
  if (typeof data !== 'object') {
    return { records: [], list: [], total: 0, pageNum: 1, pageSize: 10 }
  }
  const raw = data as Record<string, unknown>

  if (Array.isArray(raw.list)) {
    const records = raw.list as T[]
    return {
      records,
      list: records,
      total: readTotal(raw, 0),
      pageNum: Number(raw.page ?? raw.pageNum ?? raw.current ?? 1),
      pageSize: Number(raw.pageSize ?? raw.size ?? 10),
    }
  }
  if (Array.isArray(raw.records)) {
    const records = raw.records as T[]
    return {
      records,
      list: records,
      total: readTotal(raw, 0),
      pageNum: Number(raw.pageNum ?? raw.page ?? raw.current ?? 1),
      pageSize: Number(raw.pageSize ?? raw.size ?? 10),
    }
  }
  return { records: [], list: [], total: 0, pageNum: 1, pageSize: 10 }
}
