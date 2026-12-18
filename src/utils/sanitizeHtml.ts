import DOMPurify from 'dompurify'

export function sanitizeHtml(value?: string | null): string {
    return DOMPurify.sanitize(value ?? '', {
        ADD_ATTR: ['target'],
    })
}
