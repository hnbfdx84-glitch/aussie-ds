export interface ModuleFilter {
  label: string
  key: string
  type: 'input' | 'select' | 'daterange'
  placeholder?: string
  options?: { label: string; value: string }[]
}

export interface ModuleSchema {
  key: string
  title: string
  subtitle: string
  tabs?: string[]
  filters?: ModuleFilter[]
  actions?: string[]
  columns: string[]
}

export const adminModuleSchemas: Record<string, ModuleSchema> = {
  'products.related': {
    key: 'products.related',
    title: '关联类似商品',
    subtitle: '维护商品关联关系，支持快速推荐与替代商品配置。',
    filters: [
      { label: '标题', key: 'title', type: 'input', placeholder: '输入商品标题' },
      { label: 'SKU', key: 'sku', type: 'input', placeholder: '输入 SKU' },
    ],
    actions: ['新增关联', '批量删除', '导出'],
    columns: ['主商品', '关联商品', '关联类型', '权重', '更新时间', '操作'],
  },
  'products.categories': {
    key: 'products.categories',
    title: '商品类目列表',
    subtitle: '支持父子分类树维护（新增分类、编辑、显示开关、排序）。',
    actions: ['添加分类'],
    columns: ['名称', '是否显示', '排序', '操作'],
  },
  'products.import': {
    key: 'products.import',
    title: '批量导入商品',
    subtitle: '下载模板并上传 xls/xlsx 文件，查看导入结果。',
    actions: ['下载导入模板', '上传 Excel'],
    columns: ['文件名', '上传时间', '导入状态', '操作'],
  },
  'products.stockAdjust': {
    key: 'products.stockAdjust',
    title: '库存调整',
    subtitle: '临时调整库存用于清理尾货，记录调整原因与结果。',
    filters: [
      { label: '名称/SKU', key: 'keyword', type: 'input', placeholder: '搜索商品名称或 SKU' },
      {
        label: '分类',
        key: 'category',
        type: 'select',
        options: [
          { label: '全部', value: '' },
          { label: '电子产品', value: 'electronics' },
          { label: '家居用品', value: 'home' },
        ],
      },
    ],
    actions: ['批量提交'],
    columns: ['标题', 'SKU', '当前库存', '调整数量', '调整后库存', '调整原因', '操作'],
  },
  'marketing.new': {
    key: 'marketing.new',
    title: '首页新品上架',
    subtitle: '选择新品进入首页 Banner 上方新品分组。',
    actions: ['添加商品', '批量移除'],
    columns: ['标题', 'SKU', '价格', '上架时间', '操作'],
  },
  'marketing.hot': {
    key: 'marketing.hot',
    title: '首页热销款',
    subtitle: '挑选销量高商品，维护首页热销展示池。',
    actions: ['添加商品', '批量移除'],
    columns: ['标题', 'SKU', '价格', '销量', '操作'],
  },
  'marketing.profit': {
    key: 'marketing.profit',
    title: '首页高利润款',
    subtitle: '挑选高利润商品，维护首页高利润专区。',
    actions: ['添加商品', '批量移除'],
    columns: ['标题', 'SKU', '价格', '利润率', '操作'],
  },
  'marketing.clearance': {
    key: 'marketing.clearance',
    title: '清仓特卖',
    subtitle: '配置清仓商品与折扣策略。',
    actions: ['添加商品', '批量移除'],
    columns: ['标题', '原价', '现价', '折扣', '操作'],
  },
  'orders.afterSale': {
    key: 'orders.afterSale',
    title: '售后订单',
    subtitle: '处理仅退款、退货退款、补发等售后流程。',
    tabs: ['全部', '仅退款', '退货退款', '补发'],
    filters: [
      { label: '订单编号', key: 'orderNo', type: 'input' },
      { label: '商品名称', key: 'title', type: 'input' },
    ],
    columns: ['标题', '售后原因', '售后类型', '售后状态', '申请金额', '申请人', '申请时间', '操作'],
  },
  'content.agreements': {
    key: 'content.agreements',
    title: '协议管理',
    subtitle: '维护用户协议、商家协议、分销合作协议（富文本）。',
    actions: ['新增协议', '编辑', '删除'],
    columns: ['标题', '协议类型', '版本号', '状态', '操作'],
  },
  'content.articles': {
    key: 'content.articles',
    title: '文章管理',
    subtitle: '维护帮助文档与操作指南。',
    filters: [
      { label: '标题', key: 'title', type: 'input' },
      {
        label: '分类',
        key: 'category',
        type: 'select',
        options: [
          { label: '全部', value: '' },
          { label: '帮助文档', value: 'help' },
          { label: '操作文档', value: 'guide' },
        ],
      },
    ],
    actions: ['新增文章', '编辑', '删除'],
    columns: ['标题', '分类', '阅读量', '发布状态', '发布时间', '操作'],
  },
  'content.notices': {
    key: 'content.notices',
    title: '公告管理',
    subtitle: '维护平台公告（范围、状态、置顶）。',
    filters: [{ label: '标题', key: 'title', type: 'input' }],
    actions: ['新增公告', '编辑', '删除'],
    columns: ['标题', '发布范围', '发布状态', '置顶', '发布时间', '操作'],
  },
  'content.privacy': {
    key: 'content.privacy',
    title: '隐私政策',
    subtitle: '维护平台隐私政策（富文本）。',
    actions: ['编辑隐私政策'],
    columns: ['标题', '版本号', '最后更新日期', '状态', '操作'],
  },
  'finance.overview': {
    key: 'finance.overview',
    title: '资金概览',
    subtitle: '展示总成交、退款、TOP 会员、交易趋势与资金趋势。',
    filters: [{ label: '统计时间', key: 'range', type: 'daterange' }],
    columns: ['会员名称', '成交金额'],
  },
  'finance.transactions': {
    key: 'finance.transactions',
    title: '交易流水',
    subtitle: '按购买、退款、部分退款等类型查询流水。',
    tabs: ['全部', '购买', '退款', '部分退款'],
    columns: ['时间', '交易单号', '类型', '金额', '账户余额', '备注', '操作'],
  },
  'members.list': {
    key: 'members.list',
    title: '会员列表',
    subtitle: '会员查询、认证、启停、角色与客户经理分配，关联企业信息。',
    filters: [
      { label: '名称', key: 'name', type: 'input' },
      { label: '手机', key: 'phone', type: 'input' },
      { label: '邮箱', key: 'email', type: 'input' },
      { label: '客户经理', key: 'csManagerId', type: 'select' },
    ],
    columns: ['名称', '手机', '邮箱', '认证状态', '是否启用', '注册时间', '分配角色', '客户经理', '企业信息', '操作'],
  },
  'members.distributorAudit': {
    key: 'members.distributorAudit',
    title: '分销商入驻审核',
    subtitle: '审核分销商资质，支持通过/驳回。',
    filters: [
      { label: '邮箱', key: 'email', type: 'input' },
      { label: '手机', key: 'phone', type: 'input' },
      { label: '企业名称', key: 'company', type: 'input' },
    ],
    actions: ['批量通过', '批量驳回'],
    columns: ['账号', '邮箱', '企业名称', '附件', '提交时间', '审核状态', '操作'],
  },
  'members.supplierAudit': {
    key: 'members.supplierAudit',
    title: '供应商入驻审核',
    subtitle: '审核供应商资质，支持通过/驳回。',
    filters: [
      { label: '邮箱', key: 'email', type: 'input' },
      { label: '手机', key: 'phone', type: 'input' },
      { label: '企业名称', key: 'company', type: 'input' },
    ],
    actions: ['批量通过', '批量驳回'],
    columns: ['账号', '邮箱', '企业名称', '附件', '提交时间', '审核状态', '操作'],
  },
  'permissions.roles': {
    key: 'permissions.roles',
    title: '角色列表',
    subtitle: '角色新增、查询与分配权限。',
    filters: [
      { label: '角色名称', key: 'name', type: 'input' },
      { label: '描述', key: 'desc', type: 'input' },
    ],
    actions: ['添加角色'],
    columns: ['角色名称', '描述', '创建时间', '分配权限', '操作'],
  },
  'permissions.tree': {
    key: 'permissions.tree',
    title: '控制权限',
    subtitle: '按菜单树维护权限节点。',
    actions: ['创建子目录'],
    columns: ['名称', '图标', '权限标识', '是否显示', '排序', '操作'],
  },
  'permissions.data': {
    key: 'permissions.data',
    title: '数据权限',
    subtitle: '配置角色的数据访问范围（全部/部门/本人）。',
    columns: ['角色', '权限范围', '生效菜单', '更新时间', '操作'],
  },
  'settings.lang': {
    key: 'settings.lang',
    title: '多语言管理',
    subtitle: '维护语种与默认语言切换。',
    actions: ['新增语种'],
    columns: ['名称', '语言代码', '默认语言', '启用状态', '操作'],
  },
  'settings.translate': {
    key: 'settings.translate',
    title: '翻译存储',
    subtitle: '维护多语言译文（lan_key / lan_code / translate_value）。',
    filters: [
      { label: '翻译 Key', key: 'lanKey', type: 'input', placeholder: '输入 lan_key' },
      { label: '语言代码', key: 'lanCode', type: 'input', placeholder: '如 en-US' },
      { label: '译文', key: 'translateValue', type: 'input', placeholder: '输入译文' },
    ],
    actions: ['新增译文', '导入', '导出'],
    columns: ['ID', '翻译 Key', '语言代码', '译文', '业务编号', '操作'],
  },
  'settings.seo': {
    key: 'settings.seo',
    title: 'SEO设置',
    subtitle: '维护多语言 SEO 标题、关键词、描述与商品/类目友好链接，适配 Google 等搜索引擎。',
    actions: ['保存配置'],
    columns: ['站点名称', '语种', '首页标题', '类目链接', '详情链接', '操作'],
  },
  'settings.payment': {
    key: 'settings.payment',
    title: '支付设置',
    subtitle: '配置支付通道、回调、签名与开关。',
    columns: ['支付渠道', '商户号', '状态', '最后更新', '操作'],
  },
  'settings.currency': {
    key: 'settings.currency',
    title: '币种设置',
    subtitle: '维护系统支持币种与结算精度。',
    columns: ['币种', '符号', '最小单位', '状态', '操作'],
  },
  'settings.fx': {
    key: 'settings.fx',
    title: '当天汇率',
    subtitle: '按天维护汇率并用于多币种结算。',
    columns: ['币种', '汇率(兑 USD)', '更新时间', '操作'],
  },
}
