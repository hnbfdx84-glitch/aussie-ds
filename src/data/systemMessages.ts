export type SystemMessageType = 'logistics' | 'holiday' | 'feature' | 'alert'

export interface SystemMessage {
  id: string
  title: string
  summary: string
  content: string
  type: SystemMessageType
  publishedAt: string
  /** 系统通知不可退订 */
  mandatory: true
}

export const SYSTEM_MESSAGES: SystemMessage[] = [
  {
    id: 'msg-001',
    title: '清明节假期发货安排',
    summary: '4 月 4–6 日仓库暂停出库，4 月 7 日起恢复正常。',
    content:
      '尊敬的分销商：澳新仓将于 4 月 4 日至 6 日暂停拣货出库，已付款订单将顺延至 4 月 7 日按序处理。紧急订单请联系客户经理。',
    type: 'holiday',
    publishedAt: '2026-03-28',
    mandatory: true,
  },
  {
    id: 'msg-002',
    title: '维多利亚州物流延误公告',
    summary: '受极端天气影响，墨尔本线路预计延迟 1–2 个工作日。',
    content:
      'StarTrack / Australia Post 墨尔本区域近期出现派送延误，平台订单状态将按承运商回传自动更新，请留意控制台订单跟踪号。',
    type: 'logistics',
    publishedAt: '2026-04-02',
    mandatory: true,
  },
  {
    id: 'msg-003',
    title: '新功能：批量下载产品信息',
    summary: '商品列表支持勾选后一键导出 ZIP（含 CSV 与高清图）。',
    content:
        '在「全部产品」页勾选商品后，点击「下载产品信息」即可打包下载。详情页仍支持单 SKU 导出。',
    type: 'feature',
    publishedAt: '2026-04-10',
    mandatory: true,
  },
]
