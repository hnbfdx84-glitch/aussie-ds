/** 条款正文里的不换行空格改成普通空格，长句才能在详情页按词折行。 */
export function normalizePolicyHtml(html: string): string {
  return html.replace(/&nbsp;|&#160;|&#x0*a0;/gi, ' ').replace(/\u00A0/g, ' ')
}
