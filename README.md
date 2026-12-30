# 小程序 UI 质量门禁

原生微信小程序（WXML / WXSS / JS）＋ 云开发（单云函数 + 云数据库事务）＋ 本地缓存离线队列 ＋ WechatSI 语音插件 ＋ 腾讯云 OCR（云函数侧直连）。

这个仓库把「设计稿 → 代码 → 真机」里靠人盯的部分，换成 **4 道关卡 + 3 个可运行脚本 + 4 个单专家 + 1 个专家团**，并已导入「禾诚水果配送小程序」的 **44 张真实坑卡**。目标不是让流程变重，而是让同类缺陷在成本最低的环节被拦住：改稿成本 1，开发后改成本 10，上线后改成本 100。

## 目录

```
design/tokens.json                 唯一事实源：颜色、字号、间距、圆角、层级、动效、对比度约束
scripts/build-tokens.mjs           生成 tokens.wxss / tokens.js，并校验色值格式与 WCAG 对比度
scripts/check-hardcoded-style.mjs  扫描 .wxss / .wxml 里的硬编码色值与间距
scripts/import-dev-checklist.mjs   从真实 DEVELOPMENT.md 批量导入坑卡与索引
scripts/validate-team-package.mjs  校验专家团包是否符合开放平台规范（29 项）
scripts/make-avatars.mjs           生成专家团占位头像（512×512 PNG）
hc-quality-team/                   按 expertType=team 打包的专家团（可直接 zip 上传）
miniprogram/styles/                生成产物（已提交，勿手改）
docs/quality/README.md             角色分工、每周节奏、三条硬规则、本技术栈高风险点
docs/quality/design-ready-checklist.md  设计准入清单（DoR）
docs/quality/release-checklist.md       提测与发版清单（DoD）＋ 缺陷模板
docs/experts/                      四个单专家设定 + 专家团整体设定
docs/knowledge/                    44 张真实坑卡、坑库索引、项目事实卡、模板
```

## 快速开始

无第三方依赖，Node ≥ 18：

```bash
npm run tokens      # 生成样式变量 + 对比度校验（不达标退出码 1）
npm run lint:style  # 扫描硬编码色值 / 间距
npm run check       # 两步连跑，作为提交前与 CI 的门禁
```

## 接入现有小程序

1. 把 `design/`、`scripts/`、`miniprogram/styles/` 复制到项目根，`package.json` 的 `scripts` 合并进去。
2. `app.wxss` 顶部加一行：`@import "./styles/tokens.wxss";`
3. 页面样式只写变量：`color: var(--color-text-primary)`、`padding: var(--space-lg)`、`border-radius: var(--radius-md)`；阴影用 `box-shadow: var(--shadow-card)`。
4. JS 侧需要数值时（canvas、动态内联样式、图表）用 `require('../../styles/tokens.js')`，不要另写一份常量。
5. 提交前或 CI 跑 `npm run check`；有例外就在该行加 `style-ignore` 并写明原因，评审时能看到。

## 两道自动门禁各自拦什么

| 门禁 | 拦得住 | 明确不拦（避免误报导致被关掉） |
|---|---|---|
| `build-tokens` | 色值格式错误、文字对比度低于 4.5:1、token 与产物不同步 | 不判断设计好不好看；不检查非文字元素对比度 |
| `check-hardcoded-style` | `#hex`、`rgb()/rgba()`、间距/字号/行高/圆角的 px·rpx 字面量（含 WXML 内联 style） | 不查 `width/height/top/left` 等布局属性；不查 JS 里的数值 |

当前 token 集：93 个变量、20 组对比度校验全部通过，已对齐现有小程序 `app.wxss` 实际配色（主色 `#0F6E56`、页面底 `#F7F6F2`）。校验同时发现原 `.muted` 色 `#888780` 仅 3.61:1 / 3.33:1，已在 token 中单列为 `--color-text-tertiary-large`，限定只用于大字号与非关键图标；小字辅助信息用 `#6E6D67`。改主题只改 `design/tokens.json` 再跑 `npm run tokens`。

## 经验迁移（已完成首轮）

```bash
node scripts/import-dev-checklist.mjs --source "<项目路径>/hc-miniprogram/DEVELOPMENT.md"
```

只读原项目，生成 `docs/knowledge/cards/P-001.md` ~ `P-044.md` 与 `docs/knowledge/pitfalls.md`。随后新增的坑按 `pitfall-card-template.md` 手工填卡并追加索引；能静态检测的同时升级进脚本。

## 设计变更流程

改 `tokens.json` → `npm run tokens` → PR 里贴对比度报告 → 设计稿同步改同名变量 → 合并。
**禁止只在设计工具里改、也禁止只在代码里改**；两边不一致就是「设计稿是对的、页面是旧的」这类 bug 的源头。

## 团队协作与经验移植

见 [docs/quality/README.md](docs/quality/README.md)；单专家与专家团设定见 [docs/experts/README.md](docs/experts/README.md)；把现有项目的历史踩坑迁移进专家团的方法见 [docs/experts/expert-team.md](docs/experts/expert-team.md)。
