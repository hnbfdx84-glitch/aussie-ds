import { createApp, h, nextTick } from 'vue'
import { createI18n } from 'vue-i18n'
import jsPDF from 'jspdf'
import html2canvas from 'html2canvas'
import type { InvoiceDetail } from '@/types/bill'
import InvoiceDocument from '@/components/dashboard/InvoiceDocument.vue'
import zhCN from '@/i18n/locales/zh-CN'
import enUS from '@/i18n/locales/en-US'
import { getLocale } from '@/i18n'

function saveBlob(blob: Blob, filename: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = filename
  a.click()
  URL.revokeObjectURL(a.href)
}

/** 将发票 DOM 渲染为 PDF 并触发下载（纯前端，支持中文） */
export async function downloadInvoicePdfClient(invoice: InvoiceDetail, filename?: string) {
  const host = document.createElement('div')
  host.setAttribute('data-invoice-pdf-host', '1')
  Object.assign(host.style, {
    position: 'fixed',
    left: '-10000px',
    top: '0',
    width: '820px',
    background: '#ffffff',
    zIndex: '-1',
    pointerEvents: 'none',
  })
  document.body.appendChild(host)

  const locale = getLocale()
  const i18n = createI18n({
    legacy: false,
    locale,
    fallbackLocale: 'en-US',
    messages: {
      'zh-CN': zhCN,
      'en-US': enUS,
    },
  })

  const app = createApp({
    render: () => h(InvoiceDocument, { invoice }),
  })
  app.use(i18n)
  app.mount(host)

  try {
    await nextTick()
    // 等待字体/图片布局
    await new Promise((r) => setTimeout(r, 80))

    const target = host.querySelector('.invoice-doc') as HTMLElement | null
    if (!target) throw new Error('Invoice DOM not found')

    const canvas = await html2canvas(target, {
      scale: 2,
      useCORS: true,
      backgroundColor: '#ffffff',
      logging: false,
    })

    const imgData = canvas.toDataURL('image/jpeg', 0.95)
    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    })

    const pageWidth = pdf.internal.pageSize.getWidth()
    const pageHeight = pdf.internal.pageSize.getHeight()
    const margin = 10
    const contentWidth = pageWidth - margin * 2
    const contentHeight = (canvas.height * contentWidth) / canvas.width

    let heightLeft = contentHeight
    let position = margin

    pdf.addImage(imgData, 'JPEG', margin, position, contentWidth, contentHeight)
    heightLeft -= pageHeight - margin * 2

    while (heightLeft > 0) {
      position = margin - (contentHeight - heightLeft)
      pdf.addPage()
      pdf.addImage(imgData, 'JPEG', margin, position, contentWidth, contentHeight)
      heightLeft -= pageHeight - margin * 2
    }

    const name = (filename || `${invoice.invoiceNumber || 'invoice'}.pdf`).replace(/[\\/:*?"<>|]+/g, '_')
    const blob = pdf.output('blob')
    saveBlob(blob, name.endsWith('.pdf') ? name : `${name}.pdf`)
  } finally {
    app.unmount()
    host.remove()
  }
}

/** 从已挂载的发票节点导出 PDF（预览弹窗内下载） */
export async function downloadInvoicePdfFromElement(el: HTMLElement, filename: string) {
  const canvas = await html2canvas(el, {
    scale: 2,
    useCORS: true,
    backgroundColor: '#ffffff',
    logging: false,
  })

  const imgData = canvas.toDataURL('image/jpeg', 0.95)
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  })

  const pageWidth = pdf.internal.pageSize.getWidth()
  const pageHeight = pdf.internal.pageSize.getHeight()
  const margin = 10
  const contentWidth = pageWidth - margin * 2
  const contentHeight = (canvas.height * contentWidth) / canvas.width

  let heightLeft = contentHeight
  let position = margin

  pdf.addImage(imgData, 'JPEG', margin, position, contentWidth, contentHeight)
  heightLeft -= pageHeight - margin * 2

  while (heightLeft > 0) {
    position = margin - (contentHeight - heightLeft)
    pdf.addPage()
    pdf.addImage(imgData, 'JPEG', margin, position, contentWidth, contentHeight)
    heightLeft -= pageHeight - margin * 2
  }

  const name = filename.replace(/[\\/:*?"<>|]+/g, '_')
  const blob = pdf.output('blob')
  saveBlob(blob, name.endsWith('.pdf') ? name : `${name}.pdf`)
}
