/** 与后端 AjaxResult 对齐 */
export interface ApiResult<T = unknown> {
  code?: number
  message?: string
  data: T
}

export interface PageResult<T> {
  records: T[]
  /** 与 records 同义，兼容旧代码 */
  list: T[]
  total: number
  pageNum: number
  pageSize: number
}
