# 两个走查专家

配合 `docs/quality/` 的两份清单使用，把「靠人盯」的两次评审交给专家做第一遍，人只做复核与决策。

## 怎么创建（客户端，无需写代码）

1. 左侧 **专家·技能·连接器 → 专家 → 右上角「我的专家」→「创建专家」**。
2. 系统会进入创建对话，由内置的专家管理工具引导配置；把下面任一文件的内容**整段粘贴**进去，按提示确认即可。
3. 名称创建后不可修改，建议就用文件里的名称：`设计准入审查官`、`UI 走查官`。
4. 创建完成后在「我的专家」里召唤；建议先把 `docs/quality/design-ready-checklist.md` 所在目录选为任务工作空间，专家会直接读取清单原文作为唯一标准。

## 两个文件

| 文件 | 角色 | 用在什么时候 | 输入 | 输出 |
|---|---|---|---|---|
| `design-dor-reviewer.md` | 设计准入审查官 | 周一设计评审前 | 页面设计稿（图或链接）+ 页面路由 | 通过/打回结论 + 缺项表 + 补齐优先级 |
| `ui-walkthrough-expert.md` | UI 走查官 | 周三真机走查、周五回归 | 设计稿 + 真机截图（标注机型） | 按 P0–P3 排序的差异清单，只提问题不改代码 |

## 使用要点

- **先给结论，再给明细**：两个专家都被要求第一行就给「通过/打回」或「阻断/不阻断」，避免读完一屏才发现结论。
- **差异必须有证据**：没有截图、没有设计稿帧名的条目会被专家自己标成「待确认」，不允许凭印象报缺陷。
- **它们不改代码、不改稿**：这是硬规则 1、2 的延伸——审查者只出问题单，改动由对应角色在自己那一侧完成。
- 若要把专家上架到专家市场（而不是本地使用），按开放平台规范打包提交：<https://open.workbuddy.cn/docs/expert>。本目录的文本对应 `agents/*.md` 的正文，`plugin.json` 的展示字段（`displayName`、`profession`、`displayDescription` 40–50 字、`tags` 3 个、`quickPrompts` 3 个）可照文件里的「元信息」一节填写。

## 专家团：把现有项目的经验与踩坑一起移植进来

[expert-team.md](expert-team.md) 是专家团的整体设定，包含四层经验分流（脚本门禁 / 清单 / 坑卡 / 项目事实）、主理人与四位成员的分工、强制加载历史坑的 SOP，以及复盘入库闭环。配套的坑库与项目事实模板在 `docs/knowledge/`：

- [../knowledge/pitfall-card-template.md](../knowledge/pitfall-card-template.md) —— 坑卡模板，一次一条
- [../knowledge/pitfalls.md](../knowledge/pitfalls.md) —— 坑库索引与预防升级去向
- [../knowledge/project-facts-template.md](../knowledge/project-facts-template.md) —— 现有小程序架构与约束事实卡
