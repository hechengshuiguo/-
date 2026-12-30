# 禾诚水果配送小程序 · 质量专家团包（hc-quality-team 1.0.0）

按 WorkBuddy 开放平台专家团规范（`expertType: team`）打包的可导入版本，5 个 Agent：1 位主理人 + 4 位成员，内置 1 个门禁技能。知识库（44 张坑卡、项目事实卡、清单、token）不在包内，放在仓库 `docs/` 与 `design/`，任务时把仓库目录选为工作空间即可被读取。

## 内容

```
hc-quality-team/
├── .codebuddy-plugin/plugin.json     运行配置与市场展示信息（expertType=team）
├── setting.json / settings.json      设置主理人（两份都放，兼容文档与官方模板差异）
├── agents/
│   ├── hc-quality-lead.md            主理人：质量统筹官（名称带团队前缀，非通用 team-lead）
│   ├── design-dor-reviewer.md        设计准入审查官
│   ├── ui-walkthrough-expert.md      UI 走查官
│   ├── cloud-function-reviewer.md    云函数与数据审查官
│   └── pitfall-curator.md            踩坑复盘官
├── avatars/                          6 张 512×512 PNG（团队 + 主理人 + 4 成员）
├── skills/ui-quality-gate/SKILL.md   门禁技能：跑 npm run check 与四道闸门并解读
└── README.md
```

## 导入

1. **上传开放平台**：把本目录压缩为 zip（见下）后在开放平台专家团入口提交，按提示填写/确认展示信息。
2. **本地使用**：也可用「创建专家团」的对话方式，把 `plugin.json` 的元信息与 `agents/*.md` 正文分别粘贴。
3. 召唤时把本仓库根目录选为任务工作空间，主理人会先读 `docs/knowledge/project-facts.md`、`docs/knowledge/pitfalls.md`、`docs/quality/` 与 `design/tokens.json`。

## 打包与校验

```bash
node scripts/make-avatars.mjs           # 重新生成占位头像
node scripts/validate-team-package.mjs  # 29 项规范校验
python - <<'PY'                          # 生成 dist/hc-quality-team-1.0.0.zip
import zipfile, os
src = 'hc-quality-team'
with zipfile.ZipFile('dist/hc-quality-team-1.0.0.zip', 'w', zipfile.ZIP_DEFLATED) as z:
    for base, _, files in os.walk(src):
        for f in files:
            p = os.path.join(base, f)
            z.write(p, p)
PY
```

## 上架前需要替换的三处

1. **头像**：当前是几何占位图（纯色 + 圆环），规范建议统一的插画风格；替换 `avatars/*.png`（512×512、≤500KB）后重跑校验。
2. **author.email**：`plugin.json` 里是 `hechengshuiguo@users.noreply.github.com` 占位，改成真实联系邮箱。
3. **知识库同步**：专家团假设工作空间里有本仓库的 `docs/` 与 `design/`；若单独分发专家包，需把 `docs/knowledge/`、`docs/quality/`、`design/tokens.json` 一并提供，否则主理人会在输出中声明「未找到项目经验文件」。

## 规范对照（易错点）

- `expertType: "team"`、`agentName` 与 `teamInfo.leadAgent` 必须等于主理人文件名（`hc-quality-lead`），且主理人名称不可用通用 `team-lead`。
- `members` 列出含主理人在内的全部成员，`role` 为 `lead` / `member`，`id` 与 `agents/*.md` 文件名一致。
- `displayName` 与 `profession` 必须一致；`displayDescription.zh` 40–50 字（当前 44 字）；`tags` 与 `quickPrompts` 各 3 条；`defaultInitPrompt` 必须等于 `quickPrompts[0]`。
- 文档目录写 `settings.json`，官方模板实际用 `setting.json`（内容均为 `{ "agent": "<主理人>" }`），因此两份都放。
- `categoryId` 取官方模板的 `00-ExpertTeam`。
