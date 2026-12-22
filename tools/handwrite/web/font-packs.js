// Character packs, document frequency extraction, and handwriting coverage helpers.

import { CONTROL_SET } from './constants.js';
import { isCjk, isHanzi } from './markup.js';

export const LATIN_PACK = [
  ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  ...'abcdefghijklmnopqrstuvwxyz',
  ...'0123456789',
  ...'.,?!:;-+=/()[]"\'%<>@#&*_',
];

export const ZH_TOP100_PACK = [
  ...'的一是了不在有人这中大为上个国我以要他时来用们生到作地于出就分对成会可主发年动同工也能下过子说产种面而方后多定行学法所民得经十三之进着等部度家电力里如水化高自二理起小物现实加量都两体制机当使点从业本去把性好应开它合还',
];

export const SIGNATURE_PACK = [
  ...'姓名学号日期班级年级第一二三四五六七八九十零题答解证明因为所以结论',
];

export function stripMarkupForChars(source) {
  return String(source || '')
    .replace(/\\(frac|sum|hat|bar)\b/g, '')
    .replace(/^#{1,6}\s+/gm, '');
}

export function extractDocChars(source) {
  const clean = stripMarkupForChars(source);
  const counts = new Map();
  for (const ch of clean) {
    if (!ch || CONTROL_SET.has(ch) || /\s/.test(ch)) continue;
    if (ch === '{' || ch === '}' || ch === '^' || ch === '_') continue;
    counts.set(ch, (counts.get(ch) || 0) + 1);
  }
  const charTier = (ch) => {
    if (isHanzi(ch)) return 0; // Priority 1: Hanzi (highest visual impact)
    if (/[A-Za-z0-9]/.test(ch)) return 1; // Priority 2: Latin letters & digits
    return 2; // Priority 3: Punctuation & operators
  };
  return [...counts.entries()]
    .map(([ch, count]) => ({ ch, count, isCjk: isCjk(ch) }))
    .sort((a, b) => {
      const ta = charTier(a.ch);
      const tb = charTier(b.ch);
      if (ta !== tb) return ta - tb;
      if (b.count !== a.count) return b.count - a.count;
      return a.ch.codePointAt(0) - b.ch.codePointAt(0);
    });
}

export function getPackChars(packId, docText, customChars = []) {
  if (packId === 'doc') {
    const docList = extractDocChars(docText);
    return docList.length ? docList : ZH_TOP100_PACK.slice(0, 42).map((ch) => ({ ch, count: 1, isCjk: true }));
  }
  if (packId === 'latin') {
    return LATIN_PACK.map((ch) => ({ ch, count: 1, isCjk: false }));
  }
  if (packId === 'zh100') {
    return ZH_TOP100_PACK.map((ch) => ({ ch, count: 1, isCjk: true }));
  }
  if (packId === 'signature') {
    const merged = [...new Set([...customChars, ...SIGNATURE_PACK])];
    return merged.map((ch) => ({ ch, count: 1, isCjk: isCjk(ch) }));
  }
  return extractDocChars(docText);
}

export function computeDocCoverage(docText, collectedSet) {
  const unique = extractDocChars(docText);
  if (!unique.length) {
    return { totalUnique: 0, coveredUnique: 0, pctUnique: 0, totalOccurrences: 0, coveredOccurrences: 0, pctOccurrences: 0, missing: [] };
  }
  let coveredUnique = 0;
  let totalOccurrences = 0;
  let coveredOccurrences = 0;
  const missing = [];

  for (const item of unique) {
    totalOccurrences += item.count;
    if (collectedSet.has(item.ch)) {
      coveredUnique++;
      coveredOccurrences += item.count;
    } else {
      missing.push(item);
    }
  }
  return {
    totalUnique: unique.length,
    coveredUnique,
    pctUnique: Math.round((coveredUnique / unique.length) * 100),
    totalOccurrences,
    coveredOccurrences,
    pctOccurrences: Math.round((coveredOccurrences / totalOccurrences) * 100),
    missing,
  };
}
