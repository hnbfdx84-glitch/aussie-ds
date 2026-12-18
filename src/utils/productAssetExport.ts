import JSZip from 'jszip'
import i18n from '@/i18n'
import type { ProductDetail } from '@/types/catalog'

export interface ProductExportInput {
  product: ProductDetail
  imageUrls: string[]
  supplyPrice: string
  retailPrice: string
  shippingFee: string
  currencyCode?: string
}

function escapeCsvCell(value: string | number | undefined | null): string {
  const s = value == null ? '' : String(value)
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`
  }
  return s
}

function getProductDimensions(product: ProductDetail): string {
  const fromBox = product.boxSpecs?.find(
    (s) => s.label.includes('尺寸') || s.label.includes('规格'),
  )
  if (fromBox) return fromBox.value

  const parts = product.techSpecs?.filter((s) =>
    /尺寸|规格|重量|长|宽|高/.test(s.label),
  )
  if (parts?.length) {
    return parts.map((p) => `${p.label}: ${p.value}`).join('；')
  }
  return '—'
}

function buildDescription(product: ProductDetail): string {
  return (
    product.descriptionDetail?.summary ??
    product.description ??
    product.name
  )
}

export function buildProductCsvRow(input: ProductExportInput): string {
  const { product, supplyPrice, retailPrice, shippingFee } = input
  const imageUrls = input.imageUrls.map(toHdImageUrl)
  const headers = [
    'SKU',
    i18n.global.t('products.exportName'),
    i18n.global.t('products.exportDescription'),
    i18n.global.t('products.exportSupplyPrice'),
    i18n.global.t('products.exportRetailPrice'),
    i18n.global.t('products.exportDimensions'),
    i18n.global.t('products.exportStock'),
    i18n.global.t('products.exportShipping'),
    i18n.global.t('products.exportImages'),
  ]
  const row = [
    product.sku ?? '',
    product.name,
    buildDescription(product),
    product.supplyPrice != null ? String(product.supplyPrice) : supplyPrice,
    product.retailPrice != null ? String(product.retailPrice) : retailPrice,
    getProductDimensions(product),
    product.stock != null ? String(product.stock) : '',
    shippingFee,
    imageUrls.join(' | '),
  ]
  return (
    '\uFEFF' +
    headers.map(escapeCsvCell).join(',') +
    '\n' +
    row.map(escapeCsvCell).join(',')
  )
}

function triggerDownload(blob: Blob, filename: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = filename
  a.click()
  URL.revokeObjectURL(a.href)
}

function toHdImageUrl(url: string): string {
  try {
    const u = new URL(url)
    if (u.searchParams.has('w')) {
      u.searchParams.set('w', '1200')
      return u.toString()
    }
  } catch {
    /* ignore */
  }
  return url
}

function buildProductCsv(input: ProductExportInput): string {
  const csv = buildProductCsvRow(input)
  return csv
}

function extensionFromUrl(url: string): string {
  try {
    const path = new URL(url).pathname
    const match = path.match(/\.(jpe?g|png|webp|gif)(\?|$)/i)
    if (match) return match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase()
  } catch {
    /* ignore */
  }
  return 'jpg'
}

async function fetchImageBlob(url: string): Promise<Blob | null> {
  try {
    const res = await fetch(url, { mode: 'cors' })
    if (!res.ok) return null
    return await res.blob()
  } catch {
    return null
  }
}

async function downloadImageViaCanvas(url: string): Promise<Blob | null> {
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas')
        canvas.width = img.naturalWidth
        canvas.height = img.naturalHeight
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          resolve(null)
          return
        }
        ctx.drawImage(img, 0, 0)
        canvas.toBlob((blob) => {
          if (blob) {
            resolve(blob)
          } else {
            resolve(null)
          }
        }, 'image/jpeg', 0.92)
      } catch {
        resolve(null)
      }
    }
    img.onerror = () => resolve(null)
    img.src = url.includes('?') ? `${url}&_t=${Date.now()}` : `${url}?_t=${Date.now()}`
  })
}

async function getImageBlob(url: string): Promise<Blob | null> {
  const blob = await fetchImageBlob(url)
  if (blob) return blob
  return downloadImageViaCanvas(url)
}

function fileNameFromUrl(url: string): string {
  try {
    const u = new URL(url)
    const seg = u.pathname.split('/').filter(Boolean)
    return seg.at(-1)?.replace(/\?.*$/, '') ?? ''
  } catch {
    return ''
  }
}

/** 导出 ZIP（含 CSV 与图片文件夹） */
export async function exportProductAssets(input: ProductExportInput): Promise<{
  zipOk: boolean
  imagesOk: number
  imagesTotal: number
  failedImages: string[]
}> {
  const sku = input.product.sku ?? 'product'
  const zip = new JSZip()
  const root = zip.folder(`${sku}_assets`)
  if (!root) {
    return {
      zipOk: false,
      imagesOk: 0,
      imagesTotal: 0,
      failedImages: [],
    }
  }
  const imageFolder = root.folder('images')
  if (!imageFolder) {
    return {
      zipOk: false,
      imagesOk: 0,
      imagesTotal: 0,
      failedImages: [],
    }
  }

  const csv = buildProductCsv(input)
  root.file(`${sku}-product-info.csv`, csv)

  const mainImage = input.product.imageUrl ? [input.product.imageUrl] : []
  const carouselImages = input.imageUrls
  const detailImages = input.product.images?.slice(1) ?? []
  const imageUrl:string[] = []
  if (detailImages.length > 0){
    imageUrl.push(detailImages[0].url)
  }
  const urls = [...new Set([...mainImage, ...carouselImages, ...imageUrl].filter(Boolean).map(toHdImageUrl))]
  let imagesOk = 0
  const failedImages: string[] = []

  for (let i = 0; i < urls.length; i++) {
    const url = urls[i]!
    const ext = extensionFromUrl(url)
    const baseName = fileNameFromUrl(url).replace(/\.(jpe?g|png|webp|gif)$/i, '')
    const name = baseName
      ? `${String(i + 1).padStart(2, '0')}-${baseName}.${ext}`
      : `${sku}-${String(i + 1).padStart(2, '0')}.${ext}`
    const blob = await getImageBlob(url)
    if (blob) {
      imageFolder.file(name, blob)
      imagesOk++
    } else {
      failedImages.push(url)
    }
    await new Promise((r) => setTimeout(r, 160))
  }

  if (failedImages.length) {
    root.file('failed-image-links.txt', failedImages.join('\n'))
  }

  const zipBlob = await zip.generateAsync({ type: 'blob' })
  triggerDownload(zipBlob, `${sku}-assets.zip`)

  return {
    zipOk: true,
    imagesOk,
    imagesTotal: urls.length,
    failedImages,
  }
}
