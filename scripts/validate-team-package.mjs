#!/usr/bin/env node
/**
 * 校验专家团包是否符合开放平台规范（本地门禁，上传前先跑）。
 * 用法：node scripts/validate-team-package.mjs [--dir hc-quality-team]
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dirArg = process.argv.indexOf('--dir');
const pkgDir = dirArg > -1 ? resolve(process.argv[dirArg + 1]) : join(root, 'hc-quality-team');

const errors = [];
const warns = [];
const ok = [];
const fail = (msg) => errors.push(msg);
const check = (cond, msg) => { if (cond) ok.push(msg); else fail(msg); };

const pluginPath = join(pkgDir, '.codebuddy-plugin', 'plugin.json');
if (!existsSync(pluginPath)) {
  console.error(`缺少 ${pluginPath}`);
  process.exit(1);
}
const p = JSON.parse(readFileSync(pluginPath, 'utf8'));
const zhLen = (s) => [...String(s || '')].length;

check(p.name && /^[a-z0-9-]+$/.test(p.name), 'name 为小写字母/连字符');
check(p.version && /^\d+\.\d+\.\d+$/.test(p.version), 'version 为语义化版本');
check(typeof p.description === 'string' && p.description.length > 0, 'description 非空');
check(p.author && p.author.name && p.author.email, 'author 含 name 与 email');
check(p.expertType === 'team', 'expertType = team');
check(p.plugin === p.name, 'plugin 与 name 一致');
check(p.categoryId === '00-ExpertTeam', 'categoryId = 00-ExpertTeam');

// agents
const agentPaths = p.agents || [];
const agentNames = [];
for (const rel of agentPaths) {
  const file = join(pkgDir, rel);
  if (!existsSync(file)) { fail(`agents 文件不存在：${rel}`); continue; }
  const text = readFileSync(file, 'utf8');
  const fm = text.match(/^---\n([\s\S]*?)\n---\n/);
  if (!fm) { fail(`${rel} 缺少 YAML frontmatter`); continue; }
  const body = fm[1];
  const nameMatch = body.match(/^name:\s*(.+)$/m);
  const name = nameMatch ? nameMatch[1].trim() : '';
  agentNames.push(name);
  if (!name) fail(`${rel} frontmatter 缺 name`);
  for (const key of ['description', 'displayName', 'profession']) {
    if (!new RegExp(`^${key}:`, 'm').test(body)) fail(`${rel} frontmatter 缺 ${key}`);
  }
  const base = rel.split('/').pop().replace(/\.md$/, '');
  if (name !== base) fail(`${rel} 的 name（${name}）与文件名（${base}）不一致`);
  if (/^team-lead$/.test(name)) fail('主理人不可使用通用名称 team-lead');
}
check(agentNames.length === agentPaths.length && agentNames.length > 0, `agents 数量与定义一致（${agentNames.length} 个）`);

// teamInfo
check(p.agentName === p.teamInfo?.leadAgent, 'agentName 与 teamInfo.leadAgent 一致');
check(agentNames.includes(p.teamInfo?.leadAgent), 'leadAgent 在 agents 列表中');
for (const m of p.teamInfo?.memberAgents || []) {
  check(agentNames.includes(m), `memberAgents 中的 ${m} 在 agents 列表中`);
}
check((p.teamInfo?.memberAgents || []).length === agentNames.length - 1, 'memberAgents 数量 = agents 数量 - 1');

// members
const members = p.members || [];
const memberIds = members.map((m) => m.id);
check(members.length === agentNames.length, `members 数量与 agents 一致（${members.length}）`);
check(members.filter((m) => m.role === 'lead').length === 1, 'members 中恰好 1 个 lead');
check(JSON.stringify([...memberIds].sort()) === JSON.stringify([...agentNames].sort()), 'members 的 id 集合与 agents 名称集合一致');
for (const m of members) {
  if (!m.name?.zh || !m.name?.en) fail(`member ${m.id} 缺双语 name`);
  if (!m.profession?.zh || !m.profession?.en) fail(`member ${m.id} 缺双语 profession`);
  if (!m.avatar) fail(`member ${m.id} 缺 avatar`);
  else if (!existsSync(join(pkgDir, m.avatar))) fail(`member ${m.id} 头像不存在：${m.avatar}`);
}

// display fields
check(p.displayName?.zh && p.displayName?.en, 'displayName 双语齐全');
check(JSON.stringify(p.profession) === JSON.stringify(p.displayName), 'profession 与 displayName 一致（专家团规范要求）');
const descLen = zhLen(p.displayDescription?.zh);
check(descLen >= 40 && descLen <= 50, `displayDescription.zh 字数在 40–50（当前 ${descLen}）`);
check(p.displayDescription?.en, 'displayDescription.en 非空');
check(Array.isArray(p.tags) && p.tags.length === 3, 'tags 固定 3 个');
check(Array.isArray(p.quickPrompts) && p.quickPrompts.length === 3, 'quickPrompts 固定 3 个');
check(JSON.stringify(p.defaultInitPrompt) === JSON.stringify(p.quickPrompts?.[0]), 'defaultInitPrompt 与 quickPrompts[0] 一致');

// avatars
const avatarsDir = join(pkgDir, 'avatars');
if (!existsSync(avatarsDir)) fail('缺少 avatars/ 目录');
else {
  const files = readdirSync(avatarsDir);
  for (const f of files) {
    const buf = readFileSync(join(avatarsDir, f));
    const isPng = buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    if (!isPng) { fail(`${f} 不是 PNG`); continue; }
    const w = buf.readUInt32BE(16);
    const h = buf.readUInt32BE(20);
    if (w !== 512 || h !== 512) fail(`${f} 尺寸 ${w}x${h}，要求 512x512`);
    if (buf.length > 500 * 1024) fail(`${f} 超过 500KB`);
  }
  ok.push(`头像 ${files.length} 张，均为 512×512 PNG 且 ≤500KB`);
  if (p.avatar && !existsSync(join(pkgDir, p.avatar))) fail(`团队头像不存在：${p.avatar}`);
}

// settings
for (const name of ['setting.json', 'settings.json']) {
  const file = join(pkgDir, name);
  if (!existsSync(file)) { warns.push(`未找到 ${name}`); continue; }
  const s = JSON.parse(readFileSync(file, 'utf8'));
  check(s.agent === p.teamInfo?.leadAgent, `${name} 的 agent 指向主理人`);
}

// skills
for (const rel of p.skills || []) {
  const file = join(pkgDir, rel, 'SKILL.md');
  if (!existsSync(file)) { fail(`skills 目录缺少 SKILL.md：${rel}`); continue; }
  const text = readFileSync(file, 'utf8');
  if (!/^---\n[\s\S]*?name:\s*\S+[\s\S]*?description:\s*[\s\S]*?---/.test(text)) fail(`${rel}/SKILL.md frontmatter 缺 name/description`);
  else ok.push(`skill ${rel} 结构完整`);
}

console.log(`校验目录：${pkgDir}`);
for (const m of ok) console.log(`  PASS  ${m}`);
for (const m of warns) console.log(`  WARN  ${m}`);
for (const m of errors) console.log(`  FAIL  ${m}`);
if (errors.length) {
  console.log(`\n未通过：${errors.length} 项`);
  process.exit(1);
}
console.log(`\n通过：${ok.length} 项检查，0 项失败。`);
