# 项目事实卡：禾诚水果配送小程序（2.41.0）

> 只读提取自 `C:\Users\a5734\WorkBuddy AI\2026-11-16-21-03-59`，未改动原项目任何文件。
> 这份文件是专家团的「项目记忆」：只写现有代码里**已经成立**的事实，不写愿望。代码改了约定就同 PR 更新本页。

## 1. 基本盘

| 项 | 事实 | 来源 |
|---|---|---|
| 小程序名 | 水果配送（禾诚水果配送） | `hc-miniprogram/app.json` |
| 前端 / 云端版本 | `CLIENT_CLOUD_VER = CLOUD_VER = 2.41.0`，不一致时店铺页挂红条 | `utils/cloud.js:188`、`cloudfunctions/hc/index.js:59` |
| 注册页面 | 11 个：`entry / pick / settle / ledger / customers / shop / order / onsite / onsite/receipt / audit / find` | `app.json` |
| tabBar 页（5 个） | `entry / pick / settle / ledger / customers`；跨 tab 跳转**一律 `switchTab` + 缓存传参**，用 `navigateTo` 会静默失败（P-024） | `app.json`、`DEVELOPMENT.md` 第 149 行 |
| 语音插件 | `WechatSI` 0.3.5（`wx069ba97219f66d99`） | `app.json` |
| 配色 | 品牌 `#0F6E56`、按下 `#0B5744`、页面底 `#F7F6F2`、正文 `#2C2C2A`；已同步到本仓库 `design/tokens.json` | `app.wxss` |
| 热敏打印口径 | 表格横竖线 `#444444` + `1.6px`，分隔线 `#888888` + `1.4px`；商品名不加粗；备注列 `13px` 黑字；受保护表头 `['序列号','商品名','实际斤','单价','小计','备注']` | `DEVELOPMENT.md` 第 42/35 条（P-042/P-035） |

## 2. 云函数（单入口 `cloudfunctions/hc/index.js`）

- 单云函数 `hc`，33 个 action，统一入口按 `event.action` 路由；写操作大量使用 `db.runTransaction`。
- 权限分组：`ping / whoami / claimAdmin / setAdmins / setStaffName / savePrintTpl`；全量读写：`pull / init / restore`；单据与账目：`findOrder / commit / markSent / voidOrder / savePick / deleteLedgerRow / setRcvKey / delRcvKey / recordOnsitePay / deleteHist / addAudit`；基础资料：`seq / saveCustomers / patchCustomer / renameCust / saveProducts / patchProductWeights / saveLedger / saveShop / saveRcv / lock / unlock / heartbeat`。
- 身份分级：`acl.owner` 唯一老板，`acl.admins` 白名单（读业务数据），`acl.names[openid]` 员工称呼；`setAdmins`、`setStaffName`、`savePrintTpl` 仅 `requireOwner`；权限拒绝用独立字段 `authDenied`，不得当成功清队列（P-016/P-020/P-040）。
- 取整口径：云函数 `round1/round2` 与 `utils/format.js roundTo` 必须完全一致，改一处必改两处（P-007）。
- 部署强绑定：`CLOUD_VER` 与 `CLIENT_CLOUD_VER` 必须同步升级并重新部署云函数。

## 3. 本地离线队列（outbox）

- 文件：`utils/store.js`。
- 关键常量：`OUTBOX_MAX_TRY = 10`、`OUTBOX_RETRY_GAP = 8000`（失败后 8 秒内新操作只入队不重试）。
- 关键机制：`_flushing` 时只并入不重复触发；死信区 `reviveDead()` 每次同步放回队首；`hasUnsynced()` 为真时绝不拉云端覆盖；`authDenied` 时只入队不撞云（P-001/P-002/P-003/P-016）。
- 行级/指纹幂等：拣货走 `savePickQueued`；`savePick(remove)` 带 `rowKey + expectLen`；`deleteLedgerRow` 按 `orderNo+date+cust+pid+amount` 定位；`voidOrder` 核对 `cust`（P-004/P-005/P-006）。
- 改单原子替换：`commitOrder(replace:true)` 与云端 `applyCommit` 同一事务替换，禁止「先撤后记」（P-032）。

## 4. 单位、金额与统计口径

- 25 个量词编码（旧 1~11 绝不变号，追加 `12=盒 … 25=片`）；唯一上限 `fmt.MAX_UNIT / fmt.isValidUnit`，替换本机与云端 7 处写死 `<=11`；「盒」独立编码 12，不再等于「件」（P-044）。
- 报单单位 `unit` 与计价单位 `priceUnit` 分开；全端唯一口径函数：`fmt.billUnitOf / ledgerUnitQty / unitWeight / toWeight / lineAmount / priceUnitLabel / priceSuffix`（P-031/P-033/P-037/P-041）。
- 折斤按「商品 + 单位」配置于 `product.unitWeights[单位编码]`，未配置折 0 斤，**绝不影响按所选单位算钱**；默认不编重量（P-036）。
- 金额：`实际该单位数量 × 单价`；折算斤只作统计参考；换单位清旧价；只有「元/斤」带商品库价与按斤协议价（P-031）。
- 统计统一 `productStat()`，排除 `src==='hist'`，保留每品类 `srcs[]` 明细与排除天数说明（P-030/P-034）。
- 历史账 8139 条覆盖 `2026-01-01~12-16`，只有日金额无品类明细；补录同日同客户真账必须写 `histDel` / `histDelKeys` 核销，否则金额双算（P-028）。

## 5. 状态事实与取证

- 客户身上的 `sentAt / orderNo / oStatus` 是**当前状态**，不能当历史记录或单据事实；送达写台账行 `sentAt`，「今天是否出过单」查 `store.orderNoOfDay`，单据日期优先 `store.orderDateFromNo(no)` 单号 MMDD（P-015/P-021/P-022）。
- 免收额度存独立字段 `waivedAmt`，`custOwe = max(0, due - got - waivedAmt)`；原因字段只解释当时（P-017）。
- 照片 OCR 只按商品库词表认货（`parseOcrLines / ocrFindAt`），拍照留底与识别同入口，OCR 失败照片仍在（P-023）。
- 找不到单子时 `findOrder` 给 6 种结论；单号 MMDD 与 `hc_seq` 发号号段是「曾开过单」的证据；打印前两道闸门 `pick.js doFinish` 与 `order.js makeImage` 核实台账行（P-024/P-025）。

## 6. 现成的四道自动闸门（`tools/`）

| 脚本 | 作用 | 对应坑 |
|---|---|---|
| `node tools/check-secrets.js` | 拦云函数目录、密钥文件、明文 AKID/SecretKey 进小程序包 | P-027 |
| `node tools/check-feature.js` | 查页面注册、四件套、事件绑定、tabBar 跳转与 `navigateTo` 规则 | P-025 |
| `node tools/check-impact.js` | 黑名单拦截已修旧写法、白名单 `approved-text.json` 保护已确认文案、打印 14 个关键口径函数引用点 | P-035/P-038/P-044 |
| `node tools/regression.js` | 19 段真实场景回归（夹具 `tools/fixtures/cases.js`），含 1000 组取整对照 | P-038 及后续全部 |

`tools/upload.js` 串联四道闸门，不过即拒传；上传后打印老板 8 步自测清单与 2 分钟回切提示。**实际项目已有这四道闸门，专家团应直接复用，不要另造一套。**

## 7. 已知遗留风险（如实记录）

- `cloudfunctions/hc/ocr-key.js` 仍存明文腾讯云密钥；当前靠 `check-secrets.js` 与 `packOptions.ignore` 阻止打包，按 P-027 应迁移到云开发环境变量并轮换旧密钥。
- `color.text.tertiary-large = #888780`（原 `.muted`）对白底 3.61:1、页面底 3.33:1，**未达 WCAG AA 4.5:1**，仅允许大字号与非关键图标；小字辅助信息用 `#6E6D67`（4.80:1 以上）。本仓库 `design/tokens.json` 已将这条约束写成自动校验。
