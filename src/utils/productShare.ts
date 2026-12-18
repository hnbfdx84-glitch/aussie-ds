/** 生成可分享到海外社交平台的产品文案与链接 */
export function buildProductSharePayload(params: {
  name: string
  sku?: string
  supplyPrice?: string
  retailPrice?: string
  description?: string
  imageUrls: string[]
  pageUrl: string
}) {
  const lines = [
    `🛒 ${params.name}`,
    params.sku ? `SKU: ${params.sku}` : '',
    params.supplyPrice ? `Supply: ${params.supplyPrice}` : '',
    params.retailPrice ? `MSRP: ${params.retailPrice}` : '',
    '',
    params.description ?? '',
    '',
    'Images:',
    ...params.imageUrls.map((u) => u),
    '',
    params.pageUrl,
  ].filter(Boolean)

  return {
    text: lines.join('\n'),
    shortText: `${params.name} | ${params.supplyPrice ?? ''} — AusDropship`,
    url: params.pageUrl,
    image: params.imageUrls[0] ?? '',
  }
}

export function openShareWindow(url: string) {
  window.open(url, '_blank', 'noopener,noreferrer,width=600,height=520')
}

export function facebookShareUrl(pageUrl: string) {
  return `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(pageUrl)}`
}

export function twitterShareUrl(text: string, pageUrl: string) {
  return `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(pageUrl)}`
}

export function linkedInShareUrl(pageUrl: string) {
  return `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(pageUrl)}`
}

export function whatsAppShareUrl(text: string) {
  return `https://wa.me/?text=${encodeURIComponent(text)}`
}

export function pinterestShareUrl(pageUrl: string, imageUrl: string, description: string) {
  const q = new URLSearchParams({
    url: pageUrl,
    media: imageUrl,
    description,
  })
  return `https://pinterest.com/pin/create/button/?${q.toString()}`
}

export function redditShareUrl(title: string, pageUrl: string) {
  return `https://www.reddit.com/submit?title=${encodeURIComponent(title)}&url=${encodeURIComponent(pageUrl)}`
}

/** TikTok 无官方 Web 分享 URL，使用复制文案引导粘贴发布 */
export function tikTokShareHint(text: string, pageUrl: string) {
  return `${text}\n${pageUrl}\n\n#AusDropship #dropshipping`
}
