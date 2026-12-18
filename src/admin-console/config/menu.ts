export interface AdminMenuItem {
  key: string
  title: string
  icon?: string
  path?: string
  children?: AdminMenuItem[]
}

export const adminMenuTree: AdminMenuItem[] = [
  { key: 'dashboard', title: '面板', icon: 'DataBoard', path: '/admin/dashboard' },
  {
    key: 'products',
    title: '商品',
    icon: 'Goods',
    children: [
      { key: 'product-list', title: '商品列表', path: '/admin/products/list' },
      { key: 'related-products', title: '关联类似商品', path: '/admin/products/related' },
      { key: 'category-list', title: '商品类目列表', path: '/admin/products/categories' },
      { key: 'product-import', title: '批量导入商品', path: '/admin/products/import' },
      { key: 'stock-adjust', title: '库存调整', path: '/admin/products/stock-adjust' },
    ],
  },
  {
    key: 'marketing',
    title: '营销',
    icon: 'Promotion',
    children: [
      { key: 'marketing-new', title: '首页新品上架', path: '/admin/marketing/new' },
      { key: 'marketing-hot', title: '首页热销款', path: '/admin/marketing/hot' },
      { key: 'marketing-profit', title: '首页高利润款', path: '/admin/marketing/profit' },
      { key: 'marketing-clearance', title: '清仓特卖', path: '/admin/marketing/clearance' },
      { key: 'marketing-category', title: '营销分类管理', path: '/admin/marketing/category' },
      { key: 'coupon-activity', title: '赠券活动', path: '/admin/marketing/coupon-activity' },
    ],
  },
  {
    key: 'orders',
    title: '订单管理',
    icon: 'Tickets',
    children: [
      { key: 'order-list', title: '订单列表', path: '/admin/orders/list' },
      { key: 'after-sale', title: '售后订单', path: '/admin/orders/after-sale' },
    ],
  },
  {
    key: 'content',
    title: '内容',
    icon: 'Document',
    children: [
      { key: 'agreement', title: '协议管理', path: '/admin/content/agreements' },
      { key: 'article', title: '文章管理', path: '/admin/content/articles' },
      { key: 'notice', title: '公告管理', path: '/admin/content/notices' },
      { key: 'privacy', title: '隐私政策', path: '/admin/content/privacy' },
    ],
  },
  {
    key: 'finance',
    title: '财务',
    icon: 'Money',
    children: [
      { key: 'finance-overview', title: '资金概览', path: '/admin/finance/overview' },
      { key: 'wallet-overview', title: '余额总览', path: '/admin/finance/wallet-overview' },
      { key: 'transactions', title: '交易流水', path: '/admin/finance/transactions' },
      { key: 'recharge-audit', title: '充值审核', path: '/admin/finance/recharge-audit' },
      { key: 'withdraw-audit', title: '提现审核', path: '/admin/finance/withdraw-audit' },
      { key: 'coupon-grant-audit', title: '发券审核', path: '/admin/finance/coupon-grant-audit' },
    ],
  },
  {
    key: 'members',
    title: '会员',
    icon: 'User',
    children: [
      { key: 'member-list', title: '会员列表', path: '/admin/members/list' },
      { key: 'distributor-audit', title: '分销商入驻审核', path: '/admin/members/distributor-audit' },
      { key: 'supplier-audit', title: '供应商入驻审核', path: '/admin/members/supplier-audit' },
    ],
  },
  {
    key: 'cs',
    title: '客服',
    icon: 'Headset',
    children: [
      { key: 'customer-support', title: '客户支持工单', path: '/admin/cs/customer-support' },
    ],
  },
  {
    key: 'permissions',
    title: '权限',
    icon: 'Lock',
    children: [
      { key: 'role-list', title: '角色列表', path: '/admin/permissions/roles' },
      { key: 'permission-tree', title: '控制权限', path: '/admin/permissions/tree' },
      { key: 'data-permission', title: '数据权限', path: '/admin/permissions/data' },
    ],
  },
  {
    key: 'settings',
    title: '设置',
    icon: 'Setting',
    children: [
      { key: 'lang', title: '多语言管理', path: '/admin/settings/lang' },
      { key: 'mailTmp', title: '邮件模板', path: '/admin/settings/mailTmp' },
      { key: 'translate', title: '多语言翻译', path: '/admin/settings/translate' },
      { key: 'seo', title: 'SEO设置', path: '/admin/settings/seo' },
      { key: 'payment', title: '支付设置', path: '/admin/settings/payment' },
      { key: 'currency', title: '币种设置', path: '/admin/settings/currency' },
      { key: 'fx', title: '当天汇率', path: '/admin/settings/fx' },
    ],
  },
]
