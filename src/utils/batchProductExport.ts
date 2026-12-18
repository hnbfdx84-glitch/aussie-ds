import JSZip from 'jszip'
import i18n from '@/i18n'
import type { ProductSummary } from '@/types/catalog'
import { enrichProductDetail } from '@/data/productDetailContent'
import { getMockProductById } from '@/data/mockProducts'
import {
  buildProductCsvRow,
  type ProductExportInput,
} from '@/utils/productAssetExport'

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

async function fetchImageBlob(url: string): Promise<Blob | null> {
  try {
    const res = await fetch(url, { mode: 'cors' })
    if (!res.ok) return null
    return await res.blob()
  } catch {
    return null
  }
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

async function resolveDetail(product: ProductSummary) {
  const detail = getMockProductById(product.id) ?? {
    ...product,
    description: product.name,
  }
  return enrichProductDetail(detail)
}

/** 批量导出：每个 SKU 一个子目录 + 根目录汇总 CSV */
export async function exportBatchProductAssets(products: ProductSummary[]): Promise<{
  productCount: number
}> {
  const zip = new JSZip()
  const summaryRows: string[] = []

  for (const item of products) {
    const detail = await resolveDetail(item)
    const sku = detail.sku ?? `product-${detail.id}`
    const folder = zip.folder(sku)
    if (!folder) continue

    const imageUrls = (detail.images?.length
      ? detail.images
      : [detail.imageUrl]
    ).map((item) => (typeof item === 'string' ? item : item.url)).filter(Boolean)

    const input: ProductExportInput = {
      product: detail,
      imageUrls,
      supplyPrice: detail.supplyPrice != null ? String(detail.supplyPrice) : '',
      retailPrice: detail.retailPrice != null ? String(detail.retailPrice) : '',
      shippingFee: '8',
    }

    folder.file(`${sku}-product-info.csv`, buildProductCsvRow(input))

    const imagesDir = folder.folder('images')
    const urls = [...new Set(imageUrls.filter(Boolean).map(toHdImageUrl))]
    for (let i = 0; i < urls.length; i++) {
      const url = urls[i]!
      const ext = extensionFromUrl(url)
      const blob = await fetchImageBlob(url)
      if (blob && imagesDir) {
        imagesDir.file(`${sku}-${String(i + 1).padStart(2, '0')}.${ext}`, blob)
      }
    }

    summaryRows.push(
      [sku, detail.name, detail.stock ?? '', detail.shippingFrom ?? ''].join(','),
    )
  }

  const summaryCsv =
    `\uFEFFSKU,${i18n.global.t('products.exportName')},${i18n.global.t('products.exportStock')},${i18n.global.t('products.exportShipFrom')}\n` +
    summaryRows.join('\n')
  zip.file('batch-summary.csv', summaryCsv)

  const blob = await zip.generateAsync({ type: 'blob' })
  triggerDownload(blob, `batch-products-${Date.now()}.zip`)

  return { productCount: products.length }
}
