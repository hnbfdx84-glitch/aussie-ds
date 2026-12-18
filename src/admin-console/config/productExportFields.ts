/**
 * 商品自定义导出字段。
 * 列与导入模板 upload_sku_temp.csv 的模板字段保持一致，
 * 自定义导出只输出勾选的列，避免和后端导出的固定列不一致。
 */
export type ProductExportField = {
  /** 提交给后端的字段标识（对应导入模板列） */
  key: string
  /** 展示名称，与导入模板列名一致 */
  label: string
}

export const PRODUCT_EXPORT_FIELDS: ProductExportField[] = [
  { key: 'name', label: '标题' },
  { key: 'cateName', label: '分类' },
  { key: 'currency', label: '币种' },
  { key: 'site', label: '站点' },
  { key: 'Brand', label: '品牌' },
  { key: 'upc', label: 'UPC/EAN' },
  { key: 'warranty', label: '质保期(年)' },
  { key: 'Price (A)', label: '价格' },
  { key: 'Length (Shipping)', label: '长' },
  { key: 'Width (Shipping)', label: '宽' },
  { key: 'Height (Shipping)', label: '高' },
  { key: 'Weight (Shipping)', label: '重量' },
  { key: 'logiCode', label: '运费模版' },
  { key: 'skuDesc', label: '商品描述' },
  { key: 'techSpecs', label: '技术规格' }
]

/** 默认勾选全部字段 */
export const PRODUCT_EXPORT_FIELD_KEYS: string[] = PRODUCT_EXPORT_FIELDS.map((field) => field.key)
