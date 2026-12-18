# DistribuHub 分销中心前端

Vue 3 + Element Plus + Vite + Pinia + Vue Router

游客 / 未审核完成用户 / 正式用户的入驻、审核、支付、登录，以及钱包充值、赠券、余额支付和提现，见仓库根目录 [README.md](../README.md)。

## 开发

```bash
npm install
npm run dev
```

默认开发服务器：`http://localhost:5173`

## API

- 基础路径：`/ds`（见 `.env` 中 `VITE_API_BASE_URL`）
- 开发环境通过 Vite 代理转发到 `http://localhost:8181`（`aussie_dropship` 后端，可在 `vite.config.ts` 修改）

示例：

- `GET /ds/auth/me` — 当前用户
- `POST /ds/auth/login` — 登录
- `POST /ds/auth/logout` — 退出
- `GET /ds/categories` — 首页分类
- `GET /ds/products/top-ranking` — 热销榜单
- `POST /ds/support/ticket` — 客服工单
- `POST /ds/subscribe` — 邮件订阅

首页/商品接口未就绪时自动降级为本地 mock（`src/data/mockCatalog.ts`、`src/data/mockProducts.ts`）。

## 开发模式

后端 `/ds` 未联通时，登录/注册在开发环境（`import.meta.env.DEV`）可自动写入 dev token，便于预览登录后页面。

## 页面进度

| 页面 | 状态 |
|------|------|
| 首页（登录前） | ✅ Hero / 分类 / 热销 / 支持 |
| 首页（登录后） | ✅ 轮播 / 用户中心 / 精选商品 |
| 商品列表 | ✅ 分类筛选 / 排序 / 分页 |
| 商品详情 | ✅ 图册 / 价格 / 规格 / 加购 |
| 价格方案 | ✅ |
| 控制台 | ✅ 统计 / 快捷入口 / 订单表 |
| 登录 / 注册 | ✅ 四步注册 + 校验 |
| 购物车清单 | ✅ Pinia + localStorage |
| 我的订单 | ✅ 列表 / 详情 / 状态筛选 |
| 下单流程 | ✅ 清单结算 → 创建订单 |
| 收藏夹 / 选品库 | ✅ 已合并为「我的选品库」（favorites store + Dashboard tab） |
| 账户设置 | ✅ 资料 / 币种 / 密码 |
| 法律页面 | ✅ 隐私 / 服务条款 |
| 店铺同步 | ✅ 对话框（演示） |

## 订单 API（`/ds/orders`）

- `GET /ds/orders` — 订单列表
- `GET /ds/orders/:id` — 订单详情
- `POST /ds/orders` — 创建订单
- `POST /ds/orders/:id/pay` — 支付
- `POST /ds/orders/:id/cancel` — 取消

未对接时自动使用 `src/data/mockOrders.ts`。

## 后端 `/ds` 模块（aussie_dropship）

Java 包 `com.aussie.dropship.ds` 已提供演示 API，与前端字段对齐（`list` 分页、AjaxResult 包装）。

启动后端后前端可关闭纯 mock，直接请求真实接口。登录仍走用户体系 + JWT（`POST /ds/auth/login`）。

## 目录结构

```
src/
  api/           # 接口定义
  components/    # Header、Footer 等
  constants/
  layouts/
  pages/
  router/
  stores/        # user、currency
  styles/
  utils/request.ts
```

---

## Stripe 支付（前后端联调说明）

配套后端仓库：`aussie_dropship`（同级目录）。采用 **Stripe Checkout 托管跳转**：前端不集成 Stripe.js，密钥与 Webhook 仅在后端。

### 项目分工

| 仓库 | 职责 |
|------|------|
| `dropship_web`（本仓库） | 拉支付链接、跳转收银台、回跳后**轮询接口确认**、管理端补单/售后处理 |
| `aussie_dropship` | 创建/作废 Checkout Session、Webhook 落库、退款、补单 |

**支付真相 = Webhook（或管理端补单）落库后的业务状态。** 回跳 URL 只触发前端核对，不代表已付。

`paymentType`（Stripe metadata）：`1` = 入驻费，`2` = 商城订单。

### Stripe 对象 ID 前缀（非业务自定义）

`pi_`、`ch_`、`cs_`、`re_` 等是 **Stripe 官方对象 ID 前缀**，不是本项目自定义单号。
支付成功后 `PayLog.transactionId` 应存 Stripe 返回的 `pi_xxx`；退款接口按 PaymentIntent（`pi_`）发起。

| 前缀 | 含义 | 示例 |
|------|------|------|
| `pi_` | PaymentIntent（支付意图） | `pi_3Abc...` |
| `ch_` | Charge（扣款） | `ch_3Abc...` |
| `cs_` | Checkout Session | `cs_test_...` |
| `re_` | Refund（退款） | `re_3Abc...` |
| `sk_` / `pk_` | 密钥（Secret / Publishable） | 仅后端用 `sk_`，勿把 `pk_` 当 Secret |

### 总览

```mermaid
flowchart LR
  FE[前端 dropship_web] -->|创建订单 / 入驻支付| BE[后端 aussie_dropship]
  BE -->|Checkout Session URL| FE
  FE -->|location.href| ST[Stripe Checkout]
  ST -->|Webhook| BE
  ST -->|success/cancel URL| FE
  FE -->|轮询业务状态| BE
```

### 1. 商城订单支付

**前端**

1. `Cart.vue`：`createOrder` → `payOrder(orderId)` → 有 `payUrl` 则整页跳转
2. `OrderDetail.vue`：待支付可再点支付，同样 `payOrder`
3. 回跳 `/order/{orderId}?pay=success|cancel`：
   - 清掉 `pay` query，避免刷新重复提示
   - `success`：轮询订单详情（约 10×1.5s，见 `PAYMENT_CONFIRM_*`）
   - 仅当 `payStatus === SUCCESS`（或已进入待发货）才提示成功

**后端** `POST /mallapi/order/pay/{orderId}`

1. 校验订单 `PENDING` 且支付状态为 `UNPAID` / `FAILED`
2. 查最新 pending `PayLog` 对应 Session：
   - `open` → **复用** 原 URL
   - 已付 → **本地补单**，返回空 URL（前端进详情再确认）
   - 否则 → Stripe `expire` + 本地标记 `CLOSED`
3. 作废其它未付 Session → 创建新 Session → 写 pending `PayLog` → 返回 URL

Webhook 成功后：`payStatus=SUCCESS`，订单进入待发货。

回跳地址（后端配置 `stripe.frontendBaseUrl`）：

- 成功：`{frontend}/order/{orderId}?pay=success&session_id={CHECKOUT_SESSION_ID}`
- 取消：`{frontend}/order/{orderId}?pay=cancel`

### 2. 分销商入驻费

**前端**

1. 审核通过待付 → `RegisterStatus.vue` 点「支付入驻费」
2. `applyJoinPayment({ email })` → `location.href = payUrl`
3. 成功页 `/register/payment/success`：轮询入驻状态，**仅 `auditStatus === 4 (APPROVED)` 才展示成功**
4. 失败页 `/register/payment/fail`：可重试同一接口

> `EntryFeePaymentDialog` 为本地演示弹窗，主 CTA 走真实跳转链路。

**后端** `POST /adminapi/admin/merchantInfo/applyJoinPayment`

- 金额固定 **19.9 AUD**；业务单号为 `userId`
- Session 复用 / 作废 / 已付补开通，逻辑与订单类似
- Webhook `paymentType=1` → 账号开通为 `APPROVED`

### 3. 售后退款

1. 用户申请售后 → 管理端审批
2. 「处理」→ `POST /adminapi/after-sale/{id}/process`（前端 `processAdminAfterSale`）
3. 类型为仅退款 / 退货退款时：后端按成功支付流水的 PaymentIntent 调 Stripe Refund，回写 `refundStatus`（`PARTIAL` / `FULL`）
4. Webhook 兜底：`charge.refunded`、`refund.updated`、`refund.failed`

### 4. 管理端补单（Webhook 丢失兜底）

- API：`POST /adminapi/order/{orderId}/reconcile-payment`，body 可选 `{ "sessionId": "cs_xxx" }`
- UI：管理端订单列表待支付行「补单」（`reconcileAdminOrderPayment`）
- 逻辑：retrieve Session → 确认已付 → 与支付成功同一套落库

### 前端关键文件

| 能力 | 位置 |
|------|------|
| 下单支付 | `src/pages/Cart.vue`、`OrderDetail.vue`、`src/api/orders.ts#payOrder` |
| 入驻支付 | `RegisterStatus.vue`、`RegisterPaymentSuccess/Fail.vue`、`src/api/auth.ts` |
| 确认轮询 | `src/constants/payment.ts`（`PAYMENT_CONFIRM_*`） |
| 售后处理 | `admin-console/.../AfterSaleOrdersPage.vue`、`src/api/afterSale.ts` |
| 补单 | `admin-console/.../OrderListPage.vue`、`reconcileAdminOrderPayment` |

### 后端关键文件（aussie_dropship）

| 能力 | 位置 |
|------|------|
| Session / 退款 / Webhook 通用 | `common/service/stripe/*`、`common/controller/StripeController` |
| 订单支付 / 补单 / 退款汇总 | `OrderServiceImpl`、`MallOrderController`、`admin/.../OrderController` |
| 入驻费 | `MerchantInfoServiceImpl#applyJoinPayment` |
| 售后 Stripe 退款 | `AfterSaleServiceImpl#process` |
| 事件常量 | `constants/StripeConstants.java` |

Webhook 入口（免登录）：`POST /ds/mallapi/stripe/webhooks`（注意应用有 `context-path: /ds`）

### 状态约定

- 支付：`UNPAID(0)` / `SUCCESS(1)` / `FAILED(2)` / `CLOSED(3)`
- 退款：`NONE` / `PARTIAL` / `FULL`
- 入驻：待付 `APPROVED_UNPAID(3)` → 已开通 `APPROVED(4)`

### 配置与运维（后端）

```yaml
stripe:
  stripeSecret: ${STRIPE_SECRET_KEY}       # 须为 sk_，勿用 pk_
  webhookSecret: ${STRIPE_WEBHOOK_SECRET}
  frontendBaseUrl: ${STRIPE_FRONTEND_BASE_URL:http://localhost:5173}
```

1. Dashboard Webhook 指向：`https://{api}/ds/mallapi/stripe/webhooks`（勿漏 `/ds`）
2. 至少订阅：`checkout.session.completed`、`checkout.session.async_payment_succeeded`、`checkout.session.expired`、`payment_intent.succeeded`、`payment_intent.payment_failed`、`charge.refunded`、`refund.updated`、`refund.failed`
3. 配置 `STRIPE_WEBHOOK_SECRET`（不可为空）；本地开发用：
   `stripe listen --forward-to localhost:8181/ds/mallapi/stripe/webhooks`
4. 业务失败返回 5xx，便于 Stripe 重试；幂等键存 Redis：`stripe:webhook:event:{eventId}`
5. 监控日志关键字：`ALERT stripe_`
6. 丢事件时用管理端「补单」（可粘贴 Dashboard 的 `pi_xxx`）

### 端到端时序（订单）

```mermaid
sequenceDiagram
  participant U as 用户
  participant FE as dropship_web
  participant BE as aussie_dropship
  participant S as Stripe

  U->>FE: 结算 / 去支付
  FE->>BE: POST /mallapi/order/pay/{orderId}
  BE->>BE: 复用或 expire 旧 Session
  BE->>S: Checkout Sessions.create
  BE-->>FE: payUrl
  FE->>S: 跳转收银台
  S-->>BE: Webhook checkout.session.completed
  BE->>BE: PayLog + payStatus=SUCCESS
  S-->>FE: success_url?pay=success
  FE->>BE: 轮询订单详情
  BE-->>FE: payStatus=SUCCESS
  FE-->>U: 展示支付成功
```

更偏后端实现细节见 `aussie_dropship/README.md` 中「Stripe 支付」章节。
