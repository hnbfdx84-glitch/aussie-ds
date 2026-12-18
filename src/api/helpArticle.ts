import request from '@/utils/request'
import type {ApiResult, PageResult} from '@/types/api'
import {normalizePageResult} from '@/utils/page'

export interface HelpCategory {
    id: number
    code: string
    name: string
    subCategoryName: string
    icon: string
    iconColor: string
    articleCount: number
}

export interface HelpArticle {
    id: number
    title: string
    summary?: string
    content: string
    views?: number
    publishedAt?: string
    categoryCode: string
    categoryName: string
}

export interface HelpArticleQuery {
    categoryCode: string
  pageNum?: number
  pageSize?: number
}

export function fetchHelpCategories() {
    return request.get<unknown, ApiResult<HelpCategory[]>>('/mallapi/help/category/list', {silent: true}).then((res) => res.data)
}

export function fetchHelpArticles(query: HelpArticleQuery) {
    return request.get<unknown, ApiResult<PageResult<HelpArticle>>>('/mallapi/help/article/list', {
        params: query,
        silent: true,
    }).then((res) => normalizePageResult<HelpArticle>(res.data))
}

export function fetchHelpArticle(id: number) {
    return request.get<unknown, ApiResult<HelpArticle>>(`/mallapi/help/article/${id}`, {silent: true}).then((res) => res.data)
}
