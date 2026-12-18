# Admin Console Blueprint

管理后台前端蓝图，遵循墨刀原型风格并映射需求文档业务模块。  
已通过 `/admin/*` 路由接入主项目（需登录访问）。

## 目录结构

### 配置与数据

- `config/uiTokens.ts`：颜色、间距、圆角、阴影 token
- `config/menu.ts`：侧栏菜单树
- `config/modules.ts`：通用 `ModulePage` 的 schema（用于快速原型或后续新增模块）
- `types/entities.ts`：领域实体类型
- `mocks/`：示例数据
- `api/`：接口占位（如 `finance.ts`）

### 布局组件（推荐专页统一使用）

| 组件 | 用途 |
|------|------|
| `AdminPageShell` | 页面纵向布局容器（16px 间距） |
| `AdminHeaderCard` | 标题 + 副标题 + 可选 `#actions` |
| `AdminFilterCard` | 筛选表单区域 |
| `AdminTableCard` | 表格 + 底部分页（`total`、`currentPage`、`pageSize`，事件 `page-change` / `size-change`） |
| `useAdminPagination` | 本地列表分页 composable |
| `useAdminServerPagination` | 服务端分页 composable（`pageNum` / `pageSize` 请求） |
| `AdminShell` | 后台整体壳（侧栏 + 顶栏） |

### 专页示例

- 面板：`pages/DashboardPage.vue`
- 商品：`pages/products/ProductListPage.vue`、`CategoryTreePage.vue`
- 营销：`pages/marketing/*`（新品/热销/高利润/清仓，共用 `MarketingPoolPage`）
- 订单：`pages/orders/OrderListPage.vue`、`AfterSaleOrdersPage.vue`
- 内容：`pages/content/AgreementsPage.vue`、`ArticlesPage.vue`、`NoticesPage.vue`、`PrivacyPage.vue`
- 财务：`pages/finance/FinanceOverviewPage.vue`、`FinanceTransactionsPage.vue`
- 会员：`pages/members/MemberListPage.vue`、审核页
- 客服：`pages/cs/CustomerSupportPage.vue`（客户支持工单）
- 权限/设置：角色、数据权限、多语言、支付、币种、汇率等

当前后台主菜单模块已全部专页化；`config/modules.ts` 保留用于快速原型与复用。

## 新建专页模板

```vue
<AdminPageShell>
  <AdminHeaderCard title="页面标题" subtitle="说明文案">
    <template #actions>
      <el-button type="primary">主操作</el-button>
    </template>
  </AdminHeaderCard>
  <AdminFilterCard>
    <el-form :inline="true">...</el-form>
  </AdminFilterCard>
  <AdminTableCard
    :total="pager.total.value"
    :current-page="pager.pageNum.value"
    :page-size="pager.pageSize.value"
    @page-change="pager.onPageChange"
    @size-change="pager.onSizeChange"
  >
    <el-table :data="pager.pageRows.value">...</el-table>
  </AdminTableCard>
</AdminPageShell>
```

## 后续

1. 按模块补全 `api/*` + `mocks/*`；
2. 资金概览接入 ECharts 真实图表；
3. 为内容模块补充富文本编辑与版本回滚能力。
