import request from '@/utils/request'
import type {ApiResult, PageResult} from '@/types/api.ts'

export interface MailTemplateQuery {
  pageNum?: number
  pageSize?: number
  /** 模板名称 */
  mailTmpName?: string
  /** 模板编码 */
  mailTmpCode?: string
  /** 模板内容 */
  mailTmpContent?: string
}

export interface MailTemplateForm {
  id?: number
  mailTmpName?: string
  mailTmpCode?: string
  /** 邮件标题 */
  mailTmpTitle?: string
  mailTmpContent?: string
}

export interface MailTemplateRecord extends MailTemplateForm {
  id: number
  createTime?: string | null
  updateTime?: string | null
}

export function listMailTemplates(query: MailTemplateQuery) {
  return request.post<unknown, ApiResult<PageResult<MailTemplateRecord>>>('/adminapi/admin/mailTmp/list', query)
}

/** 新增与编辑共用 */
export function editMailTemplate(data: MailTemplateForm) {
  return request.post<unknown, ApiResult<MailTemplateRecord>>('/adminapi/admin/mailTmp/edit', data)
}

export function deleteMailTemplate(id: number) {
  return request.post<unknown, ApiResult<unknown>>('/adminapi/admin/mailTmp/delete', {id})
}
