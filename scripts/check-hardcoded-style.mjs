#!/usr/bin/env node
/**
 * 硬编码样式扫描：把「页面自己写死颜色和间距」挡在提测之前。
 *
 * 扫描范围：miniprogram/ 下所有 .wxss 与 .wxml（跳过 tokens.wxss）
 * 规则：
 *   R1 硬编码色值   —— 出现 #RGB/#RRGGBB、rgb()/rgba()/hsl()/hsla() 字面量
 *   R2 硬编码间距   —— margin/padding/gap/border-radius/font-size/line-height
 *                      使用了 px/rpx 字面量（含 0 以外的任何数值）
 * 不检查 width/height/top/left 等布局属性：它们天然因页面而异，误报会让人关掉检查。
 *
 * 豁免：在对应行写 `style-ignore`（wxss 用注释，wxml 用注释或属性旁）即跳过该行。
 * 用法：node scripts/check-hardcoded-style.mjs [--root <dir>]
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, relative, resolve, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const rootArgIndex = process.argv.indexOf('--root');
const scanRoot = rootArgIndex > -1 ? resolve(process.argv[rootArgIndex + 1]) : join(root, 'miniprogram');

const SKIP_FILES = new Set(['tokens.wxss']);
const SKIP_DIRS = new Set(['node_modules', 'miniprogram_npm', '.git']);

const SPACING_PROPS = [
  'margin', 'margin-top', 'margin-right', 'margin-bottom', 'margin-left',
  'padding', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left',
  'gap', 'row-gap', 'column-gap', 'border-radius', 'font-size', 'line-height',
];
const DECL_RE = new RegExp(`(?:^|[;{\\s])(${SPACING_PROPS.join('|')})\\s*:\\s*([^;{}"']+)`, 'g');
const COLOR_RE = /#[0-9a-fA-F]{3,8}\b|(?:rgba?|hsla?)\s*\(/;
const LENGTH_RE = /\d*\.?\d+(?:rpx|px)\b/;

function walk(dir, acc = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      if (SKIP_DIRS.has(name)) continue;
      walk(full, acc);
    } else if (['.wxss', '.wxml'].includes(extname(full))) {
      if (!SKIP_FILES.has(basename(full))) acc.push(full);
    }
  }
  return acc;
}

const violations = [];
const add = (file, line, rule, snippet) => {
  violations.push({ file: relative(root, file).replace(/\\/g, '/'), line, rule, snippet: snippet.trim().slice(0, 80) });
};

function checkDeclarations(file, lineNo, source, lineText) {
  let match;
  DECL_RE.lastIndex = 0;
  while ((match = DECL_RE.exec(source)) !== null) {
    const prop = match[1];
    const value = match[2].trim();
    if (value.includes('var(') || value.includes('calc(') || value.includes('env(')) continue;
    if (!LENGTH_RE.test(value)) continue;
    add(file, lineNo, '硬编码间距', `${prop}: ${value}`);
  }
}

function scanWxss(file) {
  const lines = readFileSync(file, 'utf8').split(/\r?\n/);
  lines.forEach((raw, index) => {
    const lineNo = index + 1;
    const code = raw.replace(/\/\*[\s\S]*?\*\//g, '');
    if (raw.includes('style-ignore')) return;
    if (COLOR_RE.test(code)) add(file, lineNo, '硬编码色值', raw);
    checkDeclarations(file, lineNo, code, raw);
  });
}

function scanWxml(file) {
  const lines = readFileSync(file, 'utf8').split(/\r?\n/);
  lines.forEach((raw, index) => {
    const lineNo = index + 1;
    if (raw.includes('style-ignore')) return;
    const styleAttrs = [...raw.matchAll(/style\s*=\s*"([^"]*)"|style\s*=\s*'([^']*)'/g)];
    for (const attr of styleAttrs) {
      const value = attr[1] ?? attr[2] ?? '';
      if (COLOR_RE.test(value)) add(file, lineNo, '硬编码色值（内联 style）', raw);
      checkDeclarations(file, lineNo, value, raw);
    }
  });
}

const files = walk(scanRoot);
for (const file of files) {
  if (extname(file) === '.wxss') scanWxss(file);
  else scanWxml(file);
}

console.log(`扫描目录：${relative(root, scanRoot) || '.'}`);
console.log(`扫描文件：${files.length} 个（.wxss / .wxml，已跳过 tokens.wxss）`);

if (!violations.length) {
  console.log('通过：未发现硬编码色值与间距。');
  process.exit(0);
}

const byFile = new Map();
for (const v of violations) {
  if (!byFile.has(v.file)) byFile.set(v.file, []);
  byFile.get(v.file).push(v);
}
console.error('');
for (const [file, list] of byFile) {
  console.error(file);
  for (const v of list) {
    console.error(`  ${String(v.line).padStart(4)} 行  [${v.rule}]  ${v.snippet}`);
  }
}
console.error(`\n未通过：${violations.length} 处硬编码，分布在 ${byFile.size} 个文件。`);
console.error('改法：颜色/间距换成 var(--color-xxx) / var(--space-md) 等 token；确需例外时在该行加 style-ignore 并说明原因。');
process.exit(1);
