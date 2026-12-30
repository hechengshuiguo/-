#!/usr/bin/env node
/**
 * 从 design/tokens.json 生成：
 *   1. miniprogram/styles/tokens.wxss  —— 挂在 page 上的 CSS 变量
 *   2. miniprogram/styles/tokens.js    —— 供 JS 侧读取的只读副本
 * 同时做两件校验：
 *   - 色值格式（#RRGGBB 或 rgba()/rgb()）
 *   - contrastPairs 的 WCAG 对比度（不达标直接退出码 1，阻断提交）
 *
 * 用法：node scripts/build-tokens.mjs [--out <dir>]
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const tokensPath = join(root, 'design', 'tokens.json');
const tokens = JSON.parse(readFileSync(tokensPath, 'utf8'));

const outArgIndex = process.argv.indexOf('--out');
const outDir = outArgIndex > -1
  ? resolve(process.argv[outArgIndex + 1])
  : join(root, 'miniprogram', 'styles');

const kebab = (s) => s.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase());

function flatten(node, prefix = [], out = []) {
  for (const [key, value] of Object.entries(node)) {
    if (key === '$meta' || key === 'contrastPairs') continue;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      flatten(value, [...prefix, key], out);
    } else {
      out.push({ path: [...prefix, key], value });
    }
  }
  return out;
}

const entries = flatten(tokens);
const varName = (path) => '--' + path.map(kebab).join('-');
const get = (path) => path.split('.').reduce((node, key) => (node == null ? node : node[key]), tokens);

/* ---------- 1. 色值格式校验 ---------- */
const HEX_RE = /^#[0-9a-fA-F]{6}$/;
const RGB_RE = /^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(,\s*(0|1|0?\.\d+)\s*)?\)$/;
const errors = [];
for (const { path, value } of entries) {
  if (path[0] !== 'color') continue;
  if (typeof value !== 'string' || !(HEX_RE.test(value) || RGB_RE.test(value))) {
    errors.push(`色值格式不合法：${path.join('.')} = ${JSON.stringify(value)}（要求 #RRGGBB 或 rgba(...)）`);
  }
}

/* ---------- 2. 对比度校验 ---------- */
const toRgb = (hex) => {
  const h = hex.slice(1);
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
};
const luminance = ([r, g, b]) => {
  const f = (c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const contrast = (fg, bg) => {
  const a = luminance(toRgb(fg));
  const b = luminance(toRgb(bg));
  const [hi, lo] = a > b ? [a, b] : [b, a];
  return (hi + 0.05) / (lo + 0.05);
};

const contrastRows = [];
for (const pair of tokens.contrastPairs || []) {
  const fg = get(pair.fg);
  const bg = get(pair.bg);
  if (typeof fg !== 'string' || typeof bg !== 'string' || !HEX_RE.test(fg) || !HEX_RE.test(bg)) {
    errors.push(`对比度条目引用了非 HEX 色值或路径不存在：${pair.fg} on ${pair.bg}`);
    continue;
  }
  const ratio = contrast(fg, bg);
  const pass = ratio >= pair.min;
  contrastRows.push({ note: pair.note, fg, bg, ratio, min: pair.min, pass });
  if (!pass) {
    errors.push(`对比度不足：${pair.note} ${fg} on ${bg} = ${ratio.toFixed(2)}:1，要求 ≥ ${pair.min}:1`);
  }
}

/* ---------- 3. 生成 WXSS ---------- */
const header = `/* 自动生成，请勿手改。来源：design/tokens.json；重新生成：npm run tokens */\n`;
const wxssBody = entries.map(({ path, value }) => `  ${varName(path)}: ${value};`).join('\n');
const wxss = `${header}page {\n${wxssBody}\n}\n`;

/* ---------- 4. 生成 JS ---------- */
const jsTree = {};
for (const { path, value } of entries) {
  let node = jsTree;
  for (let i = 0; i < path.length - 1; i += 1) {
    node[path[i]] = node[path[i]] || {};
    node = node[path[i]];
  }
  node[path[path.length - 1]] = value;
}
const js = `/* 自动生成，请勿手改。来源：design/tokens.json；重新生成：npm run tokens */\nmodule.exports = ${JSON.stringify(jsTree, null, 2)};\n`;

/* ---------- 5. 输出报告 ---------- */
console.log(`token 条目：${entries.length} 个；对比度校验：${contrastRows.length} 组`);
const pad = (s, n) => String(s).padEnd(n, ' ');
for (const row of contrastRows) {
  console.log(`  ${row.pass ? 'PASS' : 'FAIL'}  ${row.ratio.toFixed(2).padStart(5)}:1  (≥${row.min})  ${pad(row.note, 12)} ${row.fg} on ${row.bg}`);
}

if (errors.length) {
  console.error(`\n校验未通过，共 ${errors.length} 项：`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'tokens.wxss'), wxss, 'utf8');
writeFileSync(join(outDir, 'tokens.js'), js, 'utf8');
console.log(`\n已写入：\n  ${join(outDir, 'tokens.wxss')}\n  ${join(outDir, 'tokens.js')}`);
