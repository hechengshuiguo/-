#!/usr/bin/env node
/**
 * 生成专家团占位头像（512×512 PNG，满足开放平台头像规范：PNG、512×512、≤500KB）。
 * 纯几何图形，不含插画；上架前建议替换为统一的插画风格头像。
 * 用法：node scripts/make-avatars.mjs
 */
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'hc-quality-team', 'avatars');
mkdirSync(outDir, { recursive: true });

const SIZE = 512;
const AVATARS = [
  { file: 'team.png', bg: '#0F6E56', accent: '#E1F5EE' },
  { file: 'team-lead.png', bg: '#0B5744', accent: '#E1F5EE' },
  { file: 'design-dor-reviewer.png', bg: '#0C447C', accent: '#E6F1FB' },
  { file: 'ui-walkthrough-expert.png', bg: '#854F0B', accent: '#FAEEDA' },
  { file: 'cloud-function-reviewer.png', bg: '#5B3FA8', accent: '#F0EAFB' },
  { file: 'pitfall-curator.png', bg: '#A32D2D', accent: '#FCEBEB' },
];

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

const crcTable = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function render(bgHex, accentHex) {
  const bg = hex(bgHex);
  const accent = hex(accentHex);
  const white = [255, 255, 255];
  const cx = SIZE / 2;
  const cy = SIZE / 2;
  const raw = Buffer.alloc((SIZE * 4 + 1) * SIZE);
  for (let y = 0; y < SIZE; y += 1) {
    const rowStart = y * (SIZE * 4 + 1);
    raw[rowStart] = 0;
    for (let x = 0; x < SIZE; x += 1) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      const coverRing = Math.max(0, Math.min(1, 152 - d + 0.5));
      const coverInner = Math.max(0, Math.min(1, 112 - d + 0.5));
      let r = bg[0];
      let g = bg[1];
      let b = bg[2];
      r = r + (white[0] - r) * coverRing;
      g = g + (white[1] - g) * coverRing;
      b = b + (white[2] - b) * coverRing;
      r = r + (accent[0] - r) * coverInner;
      g = g + (accent[1] - g) * coverInner;
      b = b + (accent[2] - b) * coverInner;
      const p = rowStart + 1 + x * 4;
      raw[p] = Math.round(r);
      raw[p + 1] = Math.round(g);
      raw[p + 2] = Math.round(b);
      raw[p + 3] = 255;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(SIZE, 0);
  ihdr.writeUInt32BE(SIZE, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

for (const a of AVATARS) {
  const buf = render(a.bg, a.accent);
  writeFileSync(join(outDir, a.file), buf);
  console.log(`${a.file}  ${SIZE}x${SIZE}  ${(buf.length / 1024).toFixed(1)} KB`);
}
