// Offline document parser for .txt, .md, .docx, and .pdf.
// Runs 100% locally in the browser; no files ever leave the device.

import {
  BAR, END, FRAC, HAT, MM, SEP, SUB, SUM, SUP,
} from './constants.js';
import { blocksToMarkup, joinCjkLines, joinPdfLines, mark, normalize } from './markup.js';
import { readZipEntries } from './zip-io.js';

export function decodeTextBuffer(buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  // Strip UTF-8 BOM if present
  if (bytes.length >= 3 && bytes[0] === 0xEF && bytes[1] === 0xBB && bytes[2] === 0xBF) {
    return new TextDecoder('utf-8').decode(bytes.subarray(3));
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    try {
      return new TextDecoder('gb18030').decode(bytes);
    } catch {
      return new TextDecoder('utf-8').decode(bytes);
    }
  }
}

function toRoman(n) {
  const map = [
    [1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'],
    [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i'],
  ];
  let out = '';
  let rem = n;
  for (const [v, s] of map) {
    while (rem >= v) { out += s; rem -= v; }
  }
  return out;
}

function formatNumber(n, fmt) {
  if (fmt === 'lowerLetter') return String.fromCharCode(97 + ((n - 1) % 26));
  if (fmt === 'upperLetter') return String.fromCharCode(65 + ((n - 1) % 26));
  if (fmt === 'lowerRoman') return toRoman(n);
  if (fmt === 'upperRoman') return toRoman(n).toUpperCase();
  return String(n);
}

function localName(el) {
  return el.localName || (el.nodeName || '').split(':').pop();
}

function directChildren(el, name) {
  const res = [];
  for (let c = el.firstElementChild; c; c = c.nextElementSibling) {
    if (!name || localName(c) === name) res.push(c);
  }
  return res;
}

function findFirst(el, name) {
  if (!el) return null;
  for (let c = el.firstElementChild; c; c = c.nextElementSibling) {
    if (localName(c) === name) return c;
  }
  return null;
}

function getAttr(el, name, fallback = '') {
  if (!el || !el.attributes) return fallback;
  for (const attr of el.attributes) {
    if (attr.localName === name || attr.name === name || attr.name.endsWith(':' + name)) {
      return attr.value;
    }
  }
  return fallback;
}

function parseXml(bytes) {
  const xmlText = new TextDecoder('utf-8').decode(bytes);
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');
  if (doc.querySelector('parsererror')) {
    throw new Error('Failed to parse XML inside .docx');
  }
  return doc;
}

export async function parseDocxBuffer(buffer) {
  const entries = await readZipEntries(buffer);
  const docBytes = entries.get('word/document.xml');
  if (!docBytes) throw new Error('Invalid .docx file (missing word/document.xml)');

  const xmlDoc = parseXml(docBytes);
  const body = xmlDoc.getElementsByTagNameNS('*', 'body')[0] || xmlDoc.documentElement;

  // Parse styles for heading detection & style-level numbering
  const styleMap = new Map(); // styleId -> { name, numId, ilvl }
  const stylesBytes = entries.get('word/styles.xml');
  if (stylesBytes) {
    try {
      const sDoc = parseXml(stylesBytes);
      for (const st of sDoc.getElementsByTagNameNS('*', 'style')) {
        const id = getAttr(st, 'styleId');
        const nameEl = findFirst(st, 'name');
        const pPr = findFirst(st, 'pPr');
        const numPr = findFirst(pPr, 'numPr');
        const numIdEl = findFirst(numPr, 'numId');
        const ilvlEl = findFirst(numPr, 'ilvl');
        if (id) {
          styleMap.set(id, {
            name: getAttr(nameEl, 'val', id),
            numId: getAttr(numIdEl, 'val', ''),
            ilvl: parseInt(getAttr(ilvlEl, 'val', '0'), 10) || 0,
          });
        }
      }
    } catch {
      // ignore malformed optional styles
    }
  }

  // Parse numbering definitions
  const levels = new Map(); // numId -> Map<ilvl, { fmt, text, start }>
  const numBytes = entries.get('word/numbering.xml');
  if (numBytes) {
    try {
      const nDoc = parseXml(numBytes);
      const abstractMap = new Map();
      for (const an of nDoc.getElementsByTagNameNS('*', 'abstractNum')) {
        const aid = getAttr(an, 'abstractNumId');
        const lvMap = new Map();
        for (const lvl of directChildren(an, 'lvl')) {
          const ilvl = parseInt(getAttr(lvl, 'ilvl', '0'), 10) || 0;
          const fmt = getAttr(findFirst(lvl, 'numFmt'), 'val', 'decimal');
          const txt = getAttr(findFirst(lvl, 'lvlText'), 'val', '%1.');
          const start = parseInt(getAttr(findFirst(lvl, 'start'), 'val', '1'), 10) || 1;
          lvMap.set(ilvl, { fmt, text: txt, start });
        }
        abstractMap.set(aid, lvMap);
      }
      for (const num of nDoc.getElementsByTagNameNS('*', 'num')) {
        const nid = getAttr(num, 'numId');
        const aid = getAttr(findFirst(num, 'abstractNumId'), 'val', '');
        if (nid && abstractMap.has(aid)) levels.set(nid, abstractMap.get(aid));
      }
    } catch {
      // ignore optional numbering issues
    }
  }

  const groupExpr = (s) => {
    const plain = s.replaceAll(SUP, '').replaceAll(SUB, '');
    return plain.length <= 1 || /^[A-Za-z0-9]+$/.test(plain) ? s : `(${s})`;
  };

  function textOf(node, kind = '') {
    if (!node || node.nodeType !== 1) return '';
    const ln = localName(node);
    const ns = node.namespaceURI || '';
    if (ln === 'pPr' || ln === 'rPr' || ln === 'Fallback') return '';
    if (ln === 't') return mark(node.textContent || '', kind);
    if (ln === 'tab' || ln === 'br' || ln === 'cr') return ' ';

    let curKind = kind;
    if (ln === 'r' && !ns.includes('math')) {
      const rPr = findFirst(node, 'rPr');
      const va = findFirst(rPr, 'vertAlign');
      const val = getAttr(va, 'val');
      if (val === 'superscript') curKind = SUP;
      else if (val === 'subscript') curKind = SUB;
    }

    const part = (childName, k = curKind) =>
      directChildren(node, childName).map((c) => textOf(c, k)).join('');

    if (ln === 'sSup') return part('e') + part('sup', SUP);
    if (ln === 'sSub') return part('e') + part('sub', SUB);
    if (ln === 'sSubSup') return part('e') + part('sub', SUB) + part('sup', SUP);
    if (ln === 'f') return FRAC + part('num') + SEP + part('den') + END;
    if (ln === 'acc') {
      const accPr = findFirst(node, 'accPr');
      const chr = getAttr(findFirst(accPr, 'chr'), 'val', '\u0302');
      return ('\u0304\u0305\u00af'.includes(chr) ? BAR : HAT) + part('e');
    }
    if (ln === 'bar') return BAR + part('e');
    if (ln === 'rad') return '\u221a' + groupExpr(part('e'));
    if (ln === 'd') {
      const dPr = findFirst(node, 'dPr');
      const beg = getAttr(findFirst(dPr, 'begChr'), 'val', '(');
      const sep = getAttr(findFirst(dPr, 'sepChr'), 'val', ',');
      const end = getAttr(findFirst(dPr, 'endChr'), 'val', ')');
      return beg + directChildren(node, 'e').map((e) => textOf(e, curKind)).join(sep) + end;
    }
    if (ln === 'nary') {
      const nPr = findFirst(node, 'naryPr');
      const sign = getAttr(findFirst(nPr, 'chr'), 'val', '\u222b');
      if (sign === '\u03a3' || sign === '\u2211') {
        return SUM + part('sub') + SEP + part('sup') + END + ' ' + part('e');
      }
      return sign + part('sub', SUB) + part('sup', SUP) + ' ' + part('e');
    }

    let out = '';
    for (let c = node.firstElementChild; c; c = c.nextElementSibling) {
      out += textOf(c, curKind);
    }
    return out;
  }

  const counters = new Map();
  function listMarker(pEl, styleInfo) {
    const pPr = findFirst(pEl, 'pPr');
    const numPr = findFirst(pPr, 'numPr');
    let numId = getAttr(findFirst(numPr, 'numId'), 'val', '');
    let ilvl = parseInt(getAttr(findFirst(numPr, 'ilvl'), 'val', '0'), 10) || 0;
    if (!numId && styleInfo?.numId) {
      numId = styleInfo.numId;
      ilvl = styleInfo.ilvl;
    }
    if (!numId || numId === '0') return [null, 0];
    const lvMap = levels.get(numId);
    const lv = lvMap?.get(ilvl) || { fmt: 'decimal', text: '%1.', start: 1 };
    if (lv.fmt === 'bullet') return ['-', ilvl];
    if (!counters.has(numId)) counters.set(numId, new Map());
    const count = counters.get(numId);
    const prev = count.has(ilvl) ? count.get(ilvl) : (lv.start - 1);
    count.set(ilvl, prev + 1);
    for (const k of [...count.keys()]) {
      if (k > ilvl) count.delete(k);
    }
    const marker = lv.text.replace(/%(\d)/g, (_, d) => {
      const idx = parseInt(d, 10) - 1;
      const val = count.get(idx) || 1;
      const fmt = lvMap?.get(idx)?.fmt || lv.fmt;
      return formatNumber(val, fmt);
    });
    return [marker, ilvl];
  }

  const blocks = [];
  for (let child = body.firstElementChild; child; child = child.nextElementSibling) {
    const ln = localName(child);
    if (ln === 'p') {
      const pPr = findFirst(child, 'pPr');
      const styleId = getAttr(findFirst(pPr, 'pStyle'), 'val', '');
      const styleInfo = styleMap.get(styleId);
      const styleName = styleInfo?.name || styleId || '';
      const raw = normalize(textOf(child)).replace(/\s+/g, ' ').trim();
      if (!raw) {
        blocks.push(['blank', '', 0, 0]);
        continue;
      }
      if (/^(Heading|Title|heading|标题)/i.test(styleName)) {
        blocks.push(['h', raw, 0, 0]);
        continue;
      }
      const [marker, ilvl] = listMarker(child, styleInfo);
      if (marker) {
        blocks.push(['p', `${marker} ${raw}`, ilvl * 6 * MM, 0]);
        continue;
      }
      const ind = findFirst(pPr, 'ind');
      const firstLine = parseInt(getAttr(ind, 'firstLine', '0'), 10) || 0;
      const first = firstLine > 0 ? 8 * MM : 0;
      blocks.push(['p', raw, 0, first]);
    } else if (ln === 'tbl') {
      for (const tr of directChildren(child, 'tr')) {
        const cells = directChildren(tr, 'tc')
          .map((tc) => normalize(textOf(tc)).replace(/\s+/g, ' ').trim())
          .filter(Boolean);
        if (cells.length) blocks.push(['p', cells.join(' | '), 0, 0]);
      }
    }
  }

  return blocksToMarkup(blocks);
}

let pdfjsPromise = null;
async function loadPdfJs() {
  if (!pdfjsPromise) {
    pdfjsPromise = (async () => {
      const pdfjs = await import('./pdfjs/pdf.min.mjs');
      pdfjs.GlobalWorkerOptions.workerSrc = new URL('./pdfjs/pdf.worker.min.mjs', import.meta.url).href;
      return pdfjs;
    })();
  }
  return pdfjsPromise;
}

export async function parsePdfBuffer(buffer) {
  const pdfjs = await loadPdfJs();
  const data = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const loadingTask = pdfjs.getDocument({ data, useSystemFonts: true });
  const pdf = await loadingTask.promise;

  const allParas = [];
  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    // Group text items into visual lines by baseline Y (descending in PDF coords)
    const items = content.items
      .filter((it) => it && typeof it.str === 'string' && it.str.length > 0)
      .map((it) => ({
        str: it.str,
        x: it.transform[4],
        y: it.transform[5],
        h: Math.abs(it.transform[3]) || Math.abs(it.height) || 10,
        hasEOL: !!it.hasEOL,
      }));

    if (!items.length) continue;

    // Sort top-to-bottom then left-to-right within same line tolerance
    const lines = [];
    for (const it of items) {
      let target = lines.find((ln) => Math.abs(ln.y - it.y) <= Math.max(3, ln.h * 0.45));
      if (!target) {
        target = { y: it.y, h: it.h, parts: [] };
        lines.push(target);
      }
      target.parts.push(it);
    }
    lines.sort((a, b) => b.y - a.y);

    const rawLines = [];
    let prevY = null;
    for (const ln of lines) {
      ln.parts.sort((a, b) => a.x - b.x);
      let lineStr = '';
      let prevEnd = null;
      for (const pt of ln.parts) {
        if (prevEnd !== null && pt.x - prevEnd > pt.h * 0.25 && !lineStr.endsWith(' ') && !pt.str.startsWith(' ')) {
          lineStr += ' ';
        }
        lineStr += pt.str;
        prevEnd = pt.x + (pt.str.length * pt.h * 0.45);
      }
      if (prevY !== null && prevY - ln.y > ln.h * 1.9) {
        rawLines.push('');
      }
      rawLines.push(lineStr.trim());
      prevY = ln.y;
    }

    allParas.push(...joinPdfLines(rawLines));
  }

  return joinCjkLines(allParas.join('\n')).trim();
}

export async function parseDocumentFile(file) {
  const name = file.name || 'document.txt';
  const ext = name.includes('.') ? name.slice(name.lastIndexOf('.')).toLowerCase() : '.txt';
  const buffer = await file.arrayBuffer();

  if (ext === '.docx') {
    const text = await parseDocxBuffer(buffer);
    return { text, ext, empty: !text.trim() };
  }
  if (ext === '.pdf') {
    const text = await parsePdfBuffer(buffer);
    return { text, ext, empty: !text.trim() };
  }
  const text = decodeTextBuffer(buffer);
  return { text, ext, empty: !text.trim() };
}
