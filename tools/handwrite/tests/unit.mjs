import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  Rng, addSlips, blocksToMarkup, cleanCode, codeToSeed,
  isCjk, isHanzi, joinCjkLines, joinPdfLines, parseMarkup, tokenize,
} from '../web/markup.js';
import { parseTtfCmap } from '../web/ttf-cmap.js';
import { buildZip, readZipEntries } from '../web/zip-io.js';
import { buildPdfFromJpegs } from '../web/pdf-export.js';
import { computeDocCoverage, extractDocChars, getPackChars } from '../web/font-packs.js';
import { compileTtfBuffer, traceBitmapContours, vectorizeGlyphMask } from '../web/vectorize.js';
import { computeHomography, CANONICAL_MARKERS, sliceTemplateCells, SHEET_W, SHEET_H } from '../web/template-scan.js';
import * as opentype from '../vendor/opentype/opentype.module.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TOOL_ROOT = path.resolve(__dirname, '..');

test('parseMarkup and blocksToMarkup round-trip math, headings, and indentation', () => {
  const src = [
    '# 概率论作业',
    '  已知 \\bar{x} = 52.4，\\hat{y} = 3.2 + 0.85x^2，H_{0} 与 \\frac{1}{n} 及 \\sum_{i=1}^{n} x_{i}。',
    '',
    '普通段落。',
  ].join('\n');

  const blocks = parseMarkup(src);
  assert.equal(blocks.length, 4);
  assert.equal(blocks[0][0], 'h');
  assert.equal(blocks[1][0], 'p');
  assert.ok(blocks[1][3] > 0, 'leading spaces should produce first-line indent');
  assert.equal(blocks[2][0], 'blank');
  assert.equal(blocks[3][3], 0);

  const back = blocksToMarkup(blocks);
  assert.match(back, /^# 概率论作业/m);
  assert.match(back, /\\frac\{1\}\{n\}/);
  assert.match(back, /\\sum_\{i=1\}\^\{n\}/);
  assert.match(back, /\\hat\{y\}/);
  assert.match(back, /\\bar\{x\}/);
});

test('tokenize glues CJK characters and keeps punctuation from starting a line', () => {
  const tokens = tokenize('已知（概率），结果是0.58。');
  // Opening paren should stick with next char, closing marks should stick with previous char
  assert.ok(tokens.some((tok) => tok.includes('（概')));
  assert.ok(tokens.some((tok) => tok.includes('率），')));
  assert.ok(!tokens.some((tok) => tok.startsWith('，') || tok.startsWith('。')));
  assert.equal(isCjk('中'), true);
  assert.equal(isHanzi('中'), true);
  assert.equal(isHanzi('，'), false);
});

test('addSlips introduces deterministic slips and carets at high messiness', () => {
  const words = tokenize('今天我们来研究概率论与数理统计中的独立事件和样本均值以及回归分析结论');
  const rng1 = new Rng(12345);
  const rng2 = new Rng(12345);
  const out1 = addSlips(words, rng1, 0.25, 4.5);
  const out2 = addSlips(words, rng2, 0.25, 4.5);
  assert.deepEqual(out1, out2);
  assert.ok(out1.length > words.length, 'should insert crossed-out slips');
});

test('joinPdfLines and joinCjkLines mend wrapped paragraphs without merging list items', () => {
  const paras = joinPdfLines([
    'This is a hyphen-',
    'ated English sentence.',
    '1. First list item',
    '2. Second list item',
  ]);
  assert.equal(paras[0], 'This is a hyphenated English sentence.');
  assert.equal(paras[1], '1. First list item');
  assert.equal(paras[2], '2. Second list item');

  const joined = joinCjkLines('这是一段非常长的中文自然段在PDF导出时被错误地硬换行截断了，\n后面紧接着同一段的剩余内容。');
  assert.ok(!joined.includes('\n'));
});

test('cleanCode and codeToSeed normalize handwriting IDs deterministically', () => {
  assert.equal(cleanCode(' k7f2-9q '), 'K7F2-9Q');
  assert.equal(codeToSeed('k7f2-9q'), codeToSeed('K7F2-9Q'));
  assert.notEqual(codeToSeed('K7F2-9Q'), codeToSeed('ABCD-12'));
});

test('parseTtfCmap parses real bundled OFL TTF fonts accurately', () => {
  const longCang = fs.readFileSync(path.join(TOOL_ROOT, 'vendor/fonts/LongCang.ttf'));
  const zhCmap = parseTtfCmap(longCang);
  assert.ok(zhCmap.size > 3000, `expected >3000 glyphs in LongCang, got ${zhCmap.size}`);
  assert.equal(zhCmap.has('国'.codePointAt(0)), true);
  assert.equal(zhCmap.has('学'.codePointAt(0)), true);
  assert.equal(zhCmap.has('龘'.codePointAt(0)), false);

  const reenie = fs.readFileSync(path.join(TOOL_ROOT, 'vendor/fonts/ReenieBeanie.ttf'));
  const enCmap = parseTtfCmap(reenie);
  assert.equal(enCmap.has('A'.codePointAt(0)), true);
  assert.equal(enCmap.has('x'.codePointAt(0)), true);
});

test('buildZip and readZipEntries round-trip binary entries', async () => {
  const payloadA = new TextEncoder().encode('Hello 手写工坊');
  const payloadB = new Uint8Array([0, 1, 2, 3, 255, 128, 64]);
  const zip = buildZip([
    { name: 'hello.txt', data: payloadA },
    { name: 'sub/bin.dat', data: payloadB },
  ]);
  const entries = await readZipEntries(zip);
  assert.deepEqual(entries.get('hello.txt'), payloadA);
  assert.deepEqual(entries.get('sub/bin.dat'), payloadB);
});

test('buildPdfFromJpegs produces a valid multi-page PDF 1.4 structure', () => {
  const fakeJpeg = new Uint8Array([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46, 0xFF, 0xD9]);
  const pdf = buildPdfFromJpegs([
    { jpeg: fakeJpeg, width: 1654, height: 2339 },
    { jpeg: fakeJpeg, width: 1654, height: 2339 },
  ]);
  const text = new TextDecoder('latin1').decode(pdf);
  assert.ok(text.startsWith('%PDF-1.4\n'));
  assert.ok(text.includes('/Count 2'));
  assert.ok(text.includes('/MediaBox [ 0 0 595.28 841.89 ]'));
  assert.ok(text.includes('xref\n0 9\n'));
  assert.ok(text.trimEnd().endsWith('%%EOF'));
});

test('tool.json satisfies BookStark tool package schema', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(TOOL_ROOT, 'web/tool.json'), 'utf-8'));
  assert.equal(manifest.entry, 'index.html');
  assert.equal(manifest.permissions.schema, 1);
  assert.equal(manifest.permissions.save_files, true);
  assert.equal(manifest.permissions.socket_tcp, false);
  assert.ok(manifest.title && manifest.version && manifest.description);
});

test('extractDocChars & computeDocCoverage rank frequent chars and track missing chars', () => {
  const text = '# 概率作业\n概率论中概率的样本均值 \\frac{1}{n}。';
  const chars = extractDocChars(text);
  assert.equal(chars[0].ch, '概');
  assert.equal(chars[0].count, 3);
  const pack = getPackChars('latin', text);
  assert.ok(pack.length >= 80);

  const cov = computeDocCoverage(text, new Set(['概', '率']));
  assert.equal(cov.coveredUnique, 2);
  assert.ok(cov.pctOccurrences > cov.pctUnique, 'frequent chars cover more occurrences');
  assert.ok(cov.missing.every((m) => m.ch !== '概' && m.ch !== '率'));
});

test('traceBitmapContours preserves outer + inner hole winding and compiles valid TTF readable by parseTtfCmap', () => {
  // Draw a hollow square ('口') on a 64x64 binary mask
  const w = 64, h = 64;
  const mask = new Uint8Array(w * h);
  for (let y = 10; y < 54; y++) {
    for (let x = 10; x < 54; x++) {
      const border = x < 18 || x >= 46 || y < 18 || y >= 46;
      if (border) mask[y * w + x] = 255;
    }
  }
  const loops = traceBitmapContours(mask, w, h);
  assert.equal(loops.length, 2, 'hollow square must trace exactly 2 contours (outer + hole)');

  const gKou = vectorizeGlyphMask(mask, w, h, '口', true);
  const gA = vectorizeGlyphMask(mask, w, h, 'A', true);
  assert.equal(gKou.contours.length, 2);
  assert.ok(gKou.advanceWidth >= 880);

  const ttfBuf = compileTtfBuffer(opentype, {
    familyName: 'TestMyHand',
    glyphMap: new Map([['口', gKou], ['A', gA]]),
  });
  const bytes = new Uint8Array(ttfBuf);
  const tag = String.fromCharCode(...bytes.subarray(0, 4));
  // Valid OpenType/TrueType sfnt header ('OTTO' for CFF outlines or \0\x01\0\0 for glyf)
  assert.ok(tag === 'OTTO' || (bytes[0] === 0 && bytes[1] === 1 && bytes[2] === 0 && bytes[3] === 0), `Unexpected sfnt header: ${tag}`);
  const cmap = parseTtfCmap(bytes);
  assert.equal(cmap.has('口'.codePointAt(0)), true);
  assert.equal(cmap.has('A'.codePointAt(0)), true);
  assert.equal(cmap.has('B'.codePointAt(0)), false);
});

test('computeHomography accurately maps canonical corners and sliceTemplateCells extracts dark glyphs', () => {
  // Shift & slightly rotate canonical corners
  const shifted = CANONICAL_MARKERS.map(([x, y]) => [x * 0.9 + 50, y * 0.9 + 40]);
  const H = computeHomography(CANONICAL_MARKERS, shifted);
  for (let i = 0; i < 4; i++) {
    const [dx, dy] = CANONICAL_MARKERS[i];
    const den = H[6] * dx + H[7] * dy + 1;
    const ux = (H[0] * dx + H[1] * dy + H[2]) / den;
    const uy = (H[3] * dx + H[4] * dy + H[5]) / den;
    assert.ok(Math.abs(ux - shifted[i][0]) < 1e-4);
    assert.ok(Math.abs(uy - shifted[i][1]) < 1e-4);
  }

  // Synthesize white canonical sheet with a dark ink blot centered in cell 0 ('A') and empty cell 1 ('B')
  const rgba = new Uint8ClampedArray(SHEET_W * SHEET_H * 4).fill(255);
  for (let y = 260; y < 380; y++) {
    for (let x = 145; x < 210; x++) {
      const o = (y * SHEET_W + x) * 4;
      rgba[o] = 20; rgba[o + 1] = 30; rgba[o + 2] = 60;
    }
  }
  const sliced = sliceTemplateCells(rgba, ['A', 'B'], 62);
  assert.equal(sliced.length, 2);
  assert.equal(sliced[0].ch, 'A');
  assert.equal(sliced[0].status, 'ok');
  assert.equal(sliced[1].ch, 'B');
  assert.equal(sliced[1].status, 'empty');
});
