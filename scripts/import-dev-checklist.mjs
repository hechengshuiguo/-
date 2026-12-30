#!/usr/bin/env node
/**
 * 把真实项目的开发检查清单（DEVELOPMENT.md）导入为坑卡与坑库索引。
 *
 * 用法：
 *   node scripts/import-dev-checklist.mjs --source "<path>/hc-miniprogram/DEVELOPMENT.md"
 *
 * 只读源文件，不改动原项目；生成：
 *   docs/knowledge/cards/P-001.md ... P-044.md
 *   docs/knowledge/pitfalls.md
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const sourceArg = args.indexOf('--source');
if (sourceArg === -1 || !args[sourceArg + 1]) {
  console.error('需要 --source <DEVELOPMENT.md 路径>');
  process.exit(1);
}
const sourcePath = resolve(args[sourceArg + 1]);
const sourceText = readFileSync(sourcePath, 'utf8');
const lines = sourceText.split(/\r?\n/);

const SECTION_CATEGORY = {
  '一': '云函数与数据', '二': '云函数与数据',
  '三': '金额与口径', '四': '识别与解析', '五': '数据迁移',
  '六': '页面时序', '六B': '页面时序',
  '六C': '状态事实', '六D': '权限与身份', '六E': '金额与口径',
  '六F': '权限与身份', '六G': '状态事实', '六H': '状态事实',
  '六I': '识别与解析', '六J': '取证与入口', '六K': '取证与入口',
  '六L': '单号与编码', '六M': '发布与密钥',
};

const RULE_RE = /^(\d+)\.\s+\*\*(.*?)\*\*(.*)$/;
const SECTION_RE = /^##\s*([一二三四五六七八九十]+[A-Z]?)、\s*(.+)$/;

const rules = [];
let sectionKey = '';
let sectionTitle = '';
let current = null;
let expectedNo = 1;

lines.forEach((raw, idx) => {
  const lineNo = idx + 1;
  const sec = raw.match(SECTION_RE);
  if (sec) {
    if (current) rules.push(current);
    sectionKey = sec[1];
    sectionTitle = sec[2];
    current = null;
    return;
  }
  const m = raw.match(RULE_RE);
  if (m && Number(m[1]) === expectedNo) {
    if (current) rules.push(current);
    current = {
      no: Number(m[1]),
      title: m[2].trim(),
      tail: (m[3] || '').trim(),
      sectionKey,
      sectionTitle,
      lineStart: lineNo,
      bullets: [],
    };
    expectedNo += 1;
    return;
  }
  if (current) {
    // 遇到下一个 ## 大节或空行后的非缩进行（非项目正文）时仍收集，直到下一条规则
    const trimmed = raw.trim();
    if (!trimmed) return;
    if (/^[-*]\s+/.test(trimmed)) {
      current.bullets.push({ label: '', text: trimmed.replace(/^[-*]\s+/, ''), line: lineNo });
    } else if (/^\s{2,}/.test(raw) && current.bullets.length) {
      current.bullets[current.bullets.length - 1].text += ' ' + trimmed;
    } else if (current.bullets.length && !/^#/.test(trimmed)) {
      current.bullets[current.bullets.length - 1].text += ' ' + trimmed;
    }
  }
});
if (current) rules.push(current);

function field(rule, prefix) {
  return rule.bullets.filter((b) => b.text.startsWith(prefix)).map((b) => b.text.replace(prefix, '').trim());
}
function joinField(rule, prefixes) {
  for (const p of prefixes) {
    const hit = field(rule, p);
    if (hit.length) return hit.join('\n\n');
  }
  return '';
}
function classify(rule) {
  const all = rule.bullets.map((b) => b.text).join(' ');
  const type = /错在[：:]/.test(all) ? '踩坑复盘'
    : /需求[：:]/.test(all) ? '需求变更'
      : '审计加固 / 规范';
  const level = /(权限|密钥|双算|误删|夺走|覆盖云端|丢账|死信|重复记账|静默失败|ReferenceError)/.test(all)
    ? 'P0（数据与权限高危）'
    : type === '需求变更' ? 'P2（体验与需求）' : 'P1（功能与口径）';
  const versionMatch = (rule.title + ' ' + all + ' ' + rule.sectionTitle).match(/(\d+\.\d+\.\d+)/);
  const version = versionMatch ? versionMatch[1] : '未标注';
  const repeatMatch = all.match(/已犯三次|已犯多次|连犯两次|同类第二次|多次出现|多次犯|连续三次|第三个?次/);
  const gates = [];
  if (/check-impact\.js|check-secrets\.js|check-feature\.js|upload\.js/.test(all)) gates.push('脚本门禁（四道闸门）');
  if (/regression\.js|夹具|回归/.test(all)) gates.push('真实回归夹具');
  if (/判断标准[：:]/.test(all)) gates.push('清单条目 + 专家规则');
  if (!gates.length) gates.push('清单条目 + 专家规则');
  return {
    category: SECTION_CATEGORY[rule.sectionKey] || '其他',
    type, level, version,
    repeat: repeatMatch ? repeatMatch[0] : '',
    gates,
  };
}

const cardsDir = join(repoRoot, 'docs', 'knowledge', 'cards');
mkdirSync(cardsDir, { recursive: true });

const relSource = relative(repoRoot, sourcePath).replace(/\\/g, '/');
const portableSource = `${dirname(sourcePath).split(/[\\/]/).pop()}/${sourcePath.split(/[\\/]/).pop()}`;
const stats = {};
const rows = [];

for (const rule of rules) {
  const info = classify(rule);
  stats[info.category] = (stats[info.category] || 0) + 1;
  const id = 'P-' + String(rule.no).padStart(3, '0');
  const wrong = joinField(rule, ['错在：', '需求：']);
  const now = joinField(rule, ['现在：']);
  const standard = joinField(rule, ['判断标准：']);
  const regression = joinField(rule, ['回归测试：', '回归：']);
  const extra = rule.bullets.filter((b) => !/^(错在|需求|现在|判断标准|回归测试|回归)[：:]/.test(b.text))
    .map((b) => '- ' + b.text).join('\n');

  const card = `# ${id} ${rule.title}

> 由 \`scripts/import-dev-checklist.mjs\` 从真实开发检查清单导入，保留原文证据链；补充信息请追加，不改写结构。

- 来源：${portableSource} 第 ${rule.lineStart} 行（规则 ${rule.no}，${rule.sectionKey}、${rule.sectionTitle}）
- 原始绝对路径：${relSource}
- 分类：${info.category} ｜ 类型：${info.type} ｜ 严重级别：${info.level}
- 版本：${info.version}${info.repeat ? ` ｜ 重复标记：${info.repeat}（同错再犯后升级入清单）` : ''}

## 现象 / 错在哪
${wrong || '（原文为规范条目，无独立事故描述）'}

## 当前实现（怎么防）
${now || extra || '（见来源原文）'}

## 判断标准
${standard || '（原文未单列判断标准，按「当前实现」核对）'}

## 回归验证
${regression || '（见来源「七、测试方法」对应条目）'}

## 预防升级
${info.gates.map((g) => `- [x] ${g}`).join('\n')}
- [x] 清单条目：${portableSource} 第 ${rule.no} 条（已入清单）

## 证据
- 原始记录：${portableSource}#L${rule.lineStart}

## 命中次数
0
`;
  writeFileSync(join(cardsDir, `${id}.md`), card, 'utf8');
  rows.push(`| ${id} | ${info.category} | ${rule.title.replace(/\|/g, '／')} | ${info.type} | ${info.gates.join(' + ')} | 0 | [卡片](cards/${id}.md) |`);
}

const index = `# 坑库索引（禾诚水果配送小程序 · 真实经验导入）

> 共 **${rules.length}** 条，全部来自 \`${portableSource}\` 的开发检查清单，每条含「错在哪 / 怎么防 / 判断标准 / 回归验证」与原文行号。严重级别为脚本自动初判，需人工复核。
> 专家团每次任务开始时按「分类 / 页面模块」检索本表，输出中必须引用坑编号，禁止泛泛地「建议检查」。
> 重新生成：\`node scripts/import-dev-checklist.mjs --source "<项目路径>/hc-miniprogram/DEVELOPMENT.md"\`

## 分类分布

| 分类 | 条数 |
|---|---|
${Object.entries(stats).sort((a, b) => b[1] - a[1]).map(([k, v]) => `| ${k} | ${v} |`).join('\n')}

## 索引

| 编号 | 分类 | 一句话现象 | 类型 | 预防升级 | 命中次数 | 卡片 |
|---|---|---|---|---|---|---|
${rows.join('\n')}

## 更新规则

- **新坑**：按 \`pitfall-card-template.md\` 填卡，并在此表追加一行；能静态检测的同时升级进 \`scripts/\`。
- **命中 +1**：专家审查拦下或线上复发一次即 +1；连续 3 版命中 0 且模块已下线的卡移入 \`archive/\`。
- **回归夹具只增不删**：项目现有 \`tools/fixtures/cases.js\` + \`tools/regression.js\` 已固化真实故障，新坑必须补进夹具，让同一坑只踩一次。
`;
writeFileSync(join(repoRoot, 'docs', 'knowledge', 'pitfalls.md'), index, 'utf8');

console.log(`导入完成：${rules.length} 张坑卡 → docs/knowledge/cards/`);
for (const [k, v] of Object.entries(stats).sort((a, b) => b[1] - a[1])) console.log(`  ${k}: ${v}`);
