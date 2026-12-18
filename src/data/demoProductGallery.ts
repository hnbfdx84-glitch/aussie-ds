import type { ImageItem } from '@/types/catalog'

/** 详情页演示用完整图册（后端未返回 images 时兜底） */
export const DEMO_PRODUCT_GALLERY: Record<string, ImageItem[]> = {
  'FT-2024-045': [
    { id: 1, url: 'https://images.unsplash.com/photo-1572635196237-14b3f281503f?w=800', defaultFlag: 1 },
    { id: 2, url: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=800', defaultFlag: 0 },
    { id: 3, url: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=800', defaultFlag: 0 },
    { id: 4, url: 'https://images.unsplash.com/photo-1484704849700-f032a568e944?w=800', defaultFlag: 0 },
    { id: 5, url: 'https://images.unsplash.com/photo-1546435770-a3e426bf472b?w=800', defaultFlag: 0 },
    { id: 6, url: 'https://images.unsplash.com/photo-1579586337278-3befd96fd17f?w=800', defaultFlag: 0 },
    { id: 7, url: 'https://images.unsplash.com/photo-1555617981-6477d2dcce3f?w=800', defaultFlag: 0 },
    { id: 8, url: 'https://images.unsplash.com/photo-1516574187841-8e1b0b4e0b0e?w=800', defaultFlag: 0 },
  ],
  'WH-2024-001': [
    { id: 1, url: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=800', defaultFlag: 1 },
    { id: 2, url: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=800', defaultFlag: 0 },
    { id: 3, url: 'https://images.unsplash.com/photo-1484704849700-f032a568e944?w=800', defaultFlag: 0 },
    { id: 4, url: 'https://images.unsplash.com/photo-1546435770-a3e426bf472b?w=800', defaultFlag: 0 },
    { id: 5, url: 'https://images.unsplash.com/photo-1583394838336-acd977736f90?w=800', defaultFlag: 0 },
    { id: 6, url: 'https://images.unsplash.com/photo-1590658268037-6bf12165a8df?w=800', defaultFlag: 0 },
  ],
}

export const DEMO_GALLERY_DEFAULT: ImageItem[] = [
  { id: 1, url: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=800', defaultFlag: 1 },
  { id: 2, url: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=800', defaultFlag: 0 },
  { id: 3, url: 'https://images.unsplash.com/photo-1572635196237-14b3f281503f?w=800', defaultFlag: 0 },
  { id: 4, url: 'https://images.unsplash.com/photo-1491553895911-0055eca6402d?w=800', defaultFlag: 0 },
  { id: 5, url: 'https://images.unsplash.com/photo-1616486338812-3dadae4b4ace?w=800', defaultFlag: 0 },
  { id: 6, url: 'https://images.unsplash.com/photo-1596462502278-27bfdc403348?w=800', defaultFlag: 0 },
]

export function getDemoGalleryForProduct(sku?: string, fallbackUrl?: string): ImageItem[] {
  if (sku && DEMO_PRODUCT_GALLERY[sku]) {
    return DEMO_PRODUCT_GALLERY[sku].map((item) => ({ ...item }))
  }
  if (fallbackUrl) {
    return [
      { id: 1, url: fallbackUrl, defaultFlag: 1 },
      ...DEMO_GALLERY_DEFAULT.slice(1).map((item, index) => ({
        ...item,
        id: index + 2,
        defaultFlag: 0,
      })),
    ]
  }
  return DEMO_GALLERY_DEFAULT.map((item) => ({ ...item }))
}
