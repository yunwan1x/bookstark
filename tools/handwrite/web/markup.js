// Deterministic PRNG, markup parser, tokenizer, slips generator, and text normalization.
// Ported from yuanshengbo8-sketch/handwrite-app (MIT).

import {
  BAR, CJK_COMMON, CJK_CONFUSE, CJK_PUNCT_CLOSE, CJK_PUNCT_OPEN,
  CONTROL_SET, END, FRAC, GLUE, HAT, INS, MM, MARKS, SEP, SLIP, SUB, SUM, SUP,
} from './constants.js';

export class Rng {
  constructor(seed = 7) {
    this.state = (Number(seed) >>> 0) || 1;
    this._spare = null;
  }

  random() {
    // Mulberry32 deterministic PRNG in [0, 1)
    let t = (this.state += 0x6D2B79F5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  uniform(a, b) {
    return a + (b - a) * this.random();
  }

  randint(a, b) {
    return Math.floor(this.random() * (b - a + 1)) + a;
  }

  choice(arr) {
    return arr[Math.floor(this.random() * arr.length)];
  }

  gauss(mu = 0, sigma = 1) {
    if (this._spare !== null) {
      const z = this._spare;
      this._spare = null;
      return mu + sigma * z;
    }
    let u = 0;
    let v = 0;
    while (u <= 1e-12) u = this.random();
    v = this.random();
    const mag = Math.sqrt(-2.0 * Math.log(u));
    const z0 = mag * Math.cos(2.0 * Math.PI * v);
    const z1 = mag * Math.sin(2.0 * Math.PI * v);
    this._spare = z1;
    return mu + sigma * z0;
  }
}

export function crc32String(str) {
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < str.length; i++) {
    let c = str.charCodeAt(i);
    // Feed UTF-8-like bytes stably
    const bytes = c < 0x80
      ? [c]
      : c < 0x800
        ? [0xC0 | (c >> 6), 0x80 | (c & 0x3F)]
        : [0xE0 | (c >> 12), 0x80 | ((c >> 6) & 0x3F), 0x80 | (c & 0x3F)];
    for (const b of bytes) {
      crc ^= b;
      for (let k = 0; k < 8; k++) {
        crc = (crc >>> 1) ^ (0xEDB88320 & -(crc & 1));
      }
    }
  }
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function newCode() {
  const rand = (n) => {
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      const buf = new Uint32Array(n);
      crypto.getRandomValues(buf);
      return Array.from(buf, (v) => CODE_ALPHABET[v % CODE_ALPHABET.length]).join('');
    }
    let s = '';
    for (let i = 0; i < n; i++) s += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
    return s;
  };
  return `${rand(4)}-${rand(2)}`;
}

export function cleanCode(code) {
  return String(code || '').replace(/\s+/g, '').toUpperCase().slice(0, 16);
}

export function codeToSeed(code) {
  const clean = cleanCode(code) || 'K7F2-9Q';
  let h = 0;
  for (let i = 0; i < clean.length; i++) {
    h = ((h * 256) + clean.charCodeAt(i)) % 2147483647;
  }
  return h || 1337;
}

export function isCjk(ch) {
  if (!ch) return false;
  const o = ch.codePointAt(0);
  return (
    (o >= 0x4E00 && o <= 0x9FFF) ||
    (o >= 0x3400 && o <= 0x4DBF) ||
    (o >= 0xF900 && o <= 0xFAFF) ||
    (o >= 0x3000 && o <= 0x303F) ||
    (o >= 0xFF00 && o <= 0xFFEF) ||
    (o >= 0x2E80 && o <= 0x2FDF) ||
    (o >= 0x20000 && o <= 0x2FFFF) ||
    CJK_PUNCT_CLOSE.has(ch) ||
    CJK_PUNCT_OPEN.has(ch)
  );
}

export function isHanzi(ch) {
  if (!ch) return false;
  const o = ch.codePointAt(0);
  return (
    (o >= 0x4E00 && o <= 0x9FFF) ||
    (o >= 0x3400 && o <= 0x4DBF) ||
    (o >= 0xF900 && o <= 0xFAFF) ||
    (o >= 0x20000 && o <= 0x2FFFF)
  );
}

const ASCII_PUNCT = {
  '\u201c': '"', '\u201d': '"', '\u2018': "'", '\u2019': "'",
  '\u2013': '-', '\u2014': '-', '\u2026': '...', '\u00a0': ' ', '\t': ' ',
};

const SUP_CHARS = '\u2070\u00b9\u00b2\u00b3\u2074\u2075\u2076\u2077\u2078\u2079\u207a\u207b\u207c\u207d\u207e\u207f\u2071';
const SUP_VALS = '0123456789+-=()ni';
const SUB_CHARS = '\u2080\u2081\u2082\u2083\u2084\u2085\u2086\u2087\u2088\u2089\u208a\u208b\u208c\u208d\u208e';
const SUB_VALS = '0123456789+-=()';

const SUP_MAP = {};
for (let i = 0; i < SUP_CHARS.length; i++) SUP_MAP[SUP_CHARS[i]] = SUP_VALS[i];
const SUB_MAP = {};
for (let i = 0; i < SUB_CHARS.length; i++) SUB_MAP[SUB_CHARS[i]] = SUB_VALS[i];

export function mark(text, kind) {
  if (!kind) return text;
  let out = '';
  for (const c of text) {
    out += /\s/.test(c) ? c : kind + c;
  }
  return out;
}

function nearCjk(chars, i) {
  for (const step of [-1, 1]) {
    let j = i + step;
    while (j >= 0 && j < chars.length && (' \t“”‘’…—'.includes(chars[j]))) {
      j += step;
    }
    if (j >= 0 && j < chars.length && isCjk(chars[j])) return true;
  }
  return false;
}

export function normalize(text) {
  const chars = [...String(text || '')];
  let tmp = '';
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    if ('“”‘’…—'.includes(c) && nearCjk(chars, i)) {
      tmp += c;
    } else if (ASCII_PUNCT[c] !== undefined) {
      tmp += ASCII_PUNCT[c];
    } else {
      tmp += c;
    }
  }
  let out = '';
  for (const c of tmp) {
    if (SUP_MAP[c]) out += SUP + SUP_MAP[c];
    else if (SUB_MAP[c]) out += SUB + SUB_MAP[c];
    else out += c;
  }
  return out;
}

const BRACE_ARG = '\\{((?:[^{}]|\\{[^{}]*\\})*)\\}';
const RE_SUM = new RegExp(`\\\\sum_${BRACE_ARG}\\^${BRACE_ARG}`, 'g');
const RE_FRAC = new RegExp(`\\\\frac${BRACE_ARG}${BRACE_ARG}`, 'g');
const RE_ACC = /\\(hat|bar)\{(.)\}/g;
const RE_SUP = /\^(\{[^}]*\}|\d+|\S)/g;
const RE_SUB = /_\{([^}]*)\}/g;
const RE_STACKED = new RegExp(`[${FRAC}${SUM}][^${END}]*${END}`, 'g');

export function parseMarkup(source) {
  const blocks = [];
  const lines = String(source || '').replace(/\r\n?/g, '\n').split('\n');
  for (const rawLine of lines) {
    let text = rawLine;
    text = text.replace(RE_SUM, (_, a, b) => SUM + a + SEP + b + END);
    text = text.replace(RE_FRAC, (_, a, b) => FRAC + a + SEP + b + END);
    text = text.replace(RE_ACC, (_, kind, ch) => (kind === 'hat' ? HAT : BAR) + ch);
    text = text.replace(RE_SUP, (_, body) => mark(body.replace(/^\{|\}$/g, ''), SUP));
    text = text.replace(RE_SUB, (_, body) => mark(body, SUB));
    text = text.replace(RE_STACKED, (m) => m.replace(/ /g, ''));
    text = normalize(text);

    if (!text.trim()) {
      blocks.push(['blank', '', 0, 0]);
    } else if (text.startsWith('# ')) {
      blocks.push(['h', text.slice(2).trim(), 0, 0]);
    } else if (/^#{2,6}\s+/.test(text)) {
      blocks.push(['h', text.replace(/^#{2,6}\s+/, '').trim(), 0, 0]);
    } else {
      const first = (text.startsWith(' ') || text.startsWith('\u3000')) ? 8 * MM : 0;
      blocks.push(['p', text.trim(), 0, first]);
    }
  }
  return blocks;
}

export function blocksToMarkup(blocks) {
  function unmark(text) {
    let out = '';
    let i = 0;
    while (i < text.length) {
      const c = text[i];
      if ((c === FRAC || c === SUM) && text.indexOf(END, i) !== -1) {
        const end = text.indexOf(END, i);
        const inner = text.slice(i + 1, end);
        const sepIdx = inner.indexOf(SEP);
        const a = sepIdx >= 0 ? inner.slice(0, sepIdx) : inner;
        const b = sepIdx >= 0 ? inner.slice(sepIdx + 1) : '';
        out += c === FRAC
          ? `\\frac{${unmark(a)}}{${unmark(b)}}`
          : `\\sum_{${unmark(a)}}^{${unmark(b)}}`;
        i = end + 1;
      } else if (c === SUP || c === SUB) {
        let j = i;
        let run = '';
        while (j < text.length && text[j] === c && j + 1 < text.length) {
          run += text[j + 1];
          j += 2;
        }
        out += (c === SUP ? '^{' : '_{') + run + '}';
        i = j;
      } else if ((c === HAT || c === BAR) && i + 1 < text.length) {
        out += (c === HAT ? '\\hat{' : '\\bar{') + text[i + 1] + '}';
        i += 2;
      } else {
        out += c;
        i += 1;
      }
    }
    return out;
  }

  return blocks.map(([kind, text, , first]) => {
    if (kind === 'blank') return '';
    if (kind === 'h') return '# ' + unmark(text);
    return (first ? '  ' : '') + unmark(text);
  }).join('\n');
}

export function tokenize(text) {
  const out = [];
  const rawWords = String(text || '').trim().split(/\s+/).filter(Boolean);
  for (const word of rawWords) {
    const chars = [...word];
    if (!chars.some((c) => isCjk(c))) {
      out.push(word);
      continue;
    }
    const units = []; // [kind, seg]: h hanzi, c closing, o opening, l latin/other
    let i = 0;
    while (i < chars.length) {
      const c = chars[i];
      let seg = '';
      let kind = 'l';
      if ((c === FRAC || c === SUM)) {
        const endIdx = chars.indexOf(END, i);
        if (endIdx !== -1) {
          seg = chars.slice(i, endIdx + 1).join('');
          kind = 'l';
          i = endIdx + 1;
        } else {
          seg = c;
          i += 1;
        }
      } else if (MARKS.includes(c) && i + 1 < chars.length) {
        seg = c + chars[i + 1];
        kind = isHanzi(chars[i + 1]) ? 'h' : 'l';
        i += 2;
      } else {
        seg = c;
        kind = isHanzi(c)
          ? 'h'
          : CJK_PUNCT_CLOSE.has(c)
            ? 'c'
            : CJK_PUNCT_OPEN.has(c)
              ? 'o'
              : 'l';
        i += 1;
      }
      if (kind === 'l' && units.length && units[units.length - 1][0] === 'l') {
        units[units.length - 1][1] += seg;
      } else {
        units.push([kind, seg]);
      }
    }
    const pieces = [];
    let opening = '';
    for (const [kind, seg] of units) {
      if (kind === 'o') {
        opening += seg;
      } else if (
        (kind === 'c' || (kind === 'l' && [...seg].every((ch) => ',.;:!?)]'.includes(ch)))) &&
        pieces.length && !opening
      ) {
        pieces[pieces.length - 1] += seg;
      } else {
        pieces.push(opening + seg);
        opening = '';
      }
    }
    if (opening) pieces.push(opening);
    for (let k = 0; k < pieces.length - 1; k++) out.push(pieces[k] + GLUE);
    if (pieces.length) out.push(pieces[pieces.length - 1]);
  }
  return out;
}

function misspell(word, rng) {
  const i = rng.randint(1, word.length - 2);
  const roll = rng.random();
  if (roll < 0.4) return word.slice(0, i) + word[i + 1] + word[i] + word.slice(i + 2);
  if (roll < 0.7) return word.slice(0, i) + word.slice(i + 1);
  return word.slice(0, i) + word[i] + word.slice(i);
}

const CJK_COMMON_ARR = [...CJK_COMMON];

export function addSlips(words, rng, rate, mess = 1.0) {
  const out = [];
  const caret = mess < 3.2 ? 0.0 : rate * 0.25 * Math.min(2.0, (mess - 2.8) / 1.5);
  for (let n = 0; n < words.length; n++) {
    const word = words[n];
    const hasGlue = word.endsWith(GLUE);
    const bare = hasGlue ? word.slice(0, -1) : word;
    const plain = bare.replaceAll(SUP, '').replaceAll(SUB, '');
    const plainChars = [...plain];
    if (plainChars.length === 1 && isHanzi(plainChars[0])) {
      if (rng.random() < rate / 2) {
        const ch = plainChars[0];
        const group = CJK_CONFUSE.find((g) => g.includes(ch)) || '';
        const roll = rng.random();
        let wrong = ch;
        if (group && roll < 0.5) {
          const alts = [...group].filter((c) => c !== ch);
          wrong = alts.length ? rng.choice(alts) : ch;
        } else if (roll < 0.75) {
          wrong = ch;
        } else {
          wrong = rng.choice(CJK_COMMON_ARR);
        }
        out.push(SLIP + wrong + GLUE);
      } else if (n > 0 && rng.random() < caret / 3) {
        out.push(INS + word);
        continue;
      }
    } else if (plain.length >= 5 && /^[A-Za-z]+$/.test(plain) && rng.random() < rate) {
      if (mess >= 2.8 && rng.random() < 0.35) {
        out.push(SLIP + misspell(plain, rng));
      } else {
        const k = rng.randint(2, Math.min(4, plain.length - 2));
        let slip = plain.slice(0, k);
        if (rng.random() < 0.5) slip += rng.choice([...'aeirstnlo']);
        out.push(SLIP + slip);
      }
    } else if (n > 0 && plain.length >= 3 && /^[A-Za-z]+$/.test(plain) && rng.random() < caret) {
      out.push(INS + word);
      continue;
    }
    out.push(word);
  }
  return out;
}

const LIST_START_RE = /^([•·▪◦●○\-–*]\s|\(?\d{1,3}[.)、](?!\d)|\(?[a-zA-Z][.)]\s|\([ivxIVX]{1,4}\)|Q\d+\b|第.{1,4}[题问章节])/;
const CJK_RE = /[\u2e80-\u9fff\uac00-\ud7af\uff00-\uffef]/;

export function joinPdfLines(lines) {
  const paras = [];
  let cur = '';
  for (const raw of lines) {
    const line = String(raw || '').trim();
    if (!line) {
      if (cur) paras.push(cur);
      cur = '';
      continue;
    }
    if (!cur) {
      cur = line;
    } else if (LIST_START_RE.test(line)) {
      paras.push(cur);
      cur = line;
    } else if (cur.endsWith('-') && cur.length > 1 && /[A-Za-z]/.test(cur[cur.length - 2]) && /^[a-z]/.test(line)) {
      cur = cur.slice(0, -1) + line;
    } else if (CJK_RE.test(cur[cur.length - 1]) || CJK_RE.test(line[0])) {
      cur += line;
    } else {
      cur += ' ' + line;
    }
  }
  if (cur) paras.push(cur);
  return paras;
}

export function joinCjkLines(text) {
  const out = [];
  for (const line of String(text || '').split('\n')) {
    const s = line.trim();
    if (out.length && s && isCjk([...s][0])) {
      const prev = out[out.length - 1].trimEnd();
      const prevChars = [...prev];
      const last = prevChars[prevChars.length - 1];
      const cjkCount = prevChars.filter((c) => isCjk(c)).length;
      if (
        prevChars.length >= 15 && last &&
        (isHanzi(last) || '，、；：“‘（《「'.includes(last)) &&
        cjkCount > prevChars.length / 2
      ) {
        out[out.length - 1] = prev + s;
        continue;
      }
    }
    out.push(line);
  }
  return out.join('\n');
}

export function collectVisibleChars(blocks) {
  const chars = new Set();
  for (const [, text] of blocks) {
    for (const c of text) {
      if (!CONTROL_SET.has(c) && !/\s/.test(c)) chars.add(c);
    }
  }
  return [...chars];
}
