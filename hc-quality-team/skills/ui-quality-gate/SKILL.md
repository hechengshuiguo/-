---
name: ui-quality-gate
description: 运行并解读禾诚水果配送小程序的质量门禁：token 生成与对比度校验、硬编码样式扫描、以及发版前四道闸门汇总。当用户要求跑门禁、做质量检查、扫描硬编码、校验对比度或发版前检查时使用。触发词：跑门禁、质量检查、npm run check、硬编码扫描、对比度校验、发版前检查、check-secrets、regression。
allowed-tools: Read,Bash,Grep,Glob
---

# UI 质量门禁

把「自动能判定的缺陷」交给脚本，你负责运行、解读、给出修复建议；**不自动改文件，不跳过失败项**。

## 步骤

1. **确认工作目录**：包含 `package.json`、`scripts/build-tokens.mjs`、`scripts/check-hardcoded-style.mjs` 的仓库根目录。若不在，提示用户切换到该目录或提供路径。
2. **运行本仓库门禁**：

   ```bash
   npm run check
   ```

   - `build-tokens` 失败：列出 FAIL 的对比度组（前景/背景/实测比值/要求比值）与格式错误的色值，给「调深/调浅到多少」或「改用哪个语义 token」的建议；提示 `design/tokens.json` 是唯一事实源。
   - `check-hardcoded-style` 失败：按文件汇总处数与行号，给出替换映射：`#hex` → `var(--color-*)`，间距/字号/圆角 → `var(--space-*)` / `var(--font-size-*)` / `var(--radius-*)`；确需例外时提示在该行加 `style-ignore` 并写明原因。
3. **若在真实小程序工程**（存在 `tools/` 四道闸门），依次运行并汇总：

   ```bash
   node tools/check-secrets.js
   node tools/check-feature.js
   node tools/check-impact.js
   node tools/regression.js
   ```

   任一失败即视为阻断；`upload.js` 会串联四道闸门，禁止绕过。
4. **输出结论**（先结论后明细）：

   ```
   结论：通过 / 阻断
   | 门禁 | 结果 | 关键失败项 | 建议动作 |
   ```
   末尾列出「需要人工确认」的事项（如 `style-ignore` 豁免、对比度阈值调整、受保护文案变更）。

## 边界

- 不修改任何文件；只运行只读检查并给建议。
- 不把失败项描述成「警告」；不因为「以前一直这样」而放行。
- 涉及已定版表头/按钮/文案（P-035）时直接标 P0 阻断。
- 详细清单见 `docs/quality/`，坑库见 `docs/knowledge/pitfalls.md`。
