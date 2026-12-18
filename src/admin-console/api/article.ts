import request from '@/utils/request'
import type {ApiResult, PageResult} from '@/types/api'

export interface ArticleQuery {
    pageNum?: number
    pageSize?: number
    title?: string
    categoryId?: number
    publishStatus?: string
}

export interface ArticleRecord {
    id: number
    title: string
    categoryId: number
    categoryName?: string
    categoryCode?: string
    content: string
    views: number
    publishStatus: string
    publishedAt: string
    needLogin: number
    sort: number
    local: string
    createTime: string
    updateTime: string
    updateBy?: number
}

export function listArticles(query: ArticleQuery) {
    return request.get<unknown, ApiResult<PageResult<ArticleRecord>>>('/adminapi/admin/article/list', {
        params: query,
    }).then((res) => res.data)
}

export function getArticle(id: number) {
    return request.get<unknown, ArticleRecord>(`/adminapi/admin/article/${id}`)
}

export function addArticle(data: Partial<ArticleRecord>) {
    return request.post('/adminapi/admin/article', data)
}

export function updateArticle(data: Partial<ArticleRecord>) {
    return request.put('/adminapi/admin/article', data)
}

export function publishArticle(id: number) {
    return request.put(`/adminapi/admin/article/${id}/publish`)
}

export function deleteArticle(id: number) {
    return request.delete(`/adminapi/admin/article/${id}`)
}
