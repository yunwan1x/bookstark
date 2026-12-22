// Dedicated Web Worker: 1:1 port of the Handwrite pixel-level handwriting renderer.
// Renders A4 pages at 200 DPI (1654x2339) with 3x supersampled glyphs, mesh warping,
// pen pressure dilation/erosion, collision avoidance, paper stocks, ballpoint ink texture,
// and optional phone-scan lighting/tilt — completely offline in the browser.

import {
  BAR, CJK_COMMON_SET, CJK_CURSIVE_MAP, CJK_HEIGHT, CJK_PUNCT_CLOSE, CJK_PUNCT_OPEN,
  CJK_SKIP_MAP, CONTROL_SET, DEFAULT_OPTIONS, END, FALLBACK_LATIN_FONTS, FRAC, GLUE, HAT,
  INS, JOIN_FROM, LEVEL_MESS, MARGIN_RED, MARKS, MM, PAGE_H, PAGE_W, PAPER_MAP, RULE_COLOR,
  SEP, SLIP, SS, SUB, SUB_SCALE, SUM, SUP, TEXTURE_MAP, ZH_FONTS, inkColorRgb,
} from './constants.js';
import {
  Rng, addSlips, collectVisibleChars, crc32String, isCjk, isHanzi, parseMarkup, tokenize,
} from './markup.js';
import { parseTtfCmap } from './ttf-cmap.js';

const FONT_CACHE = new Map(); // filename -> { family, cmap, ready }
let fontIdSeq = 0;
let customFontEntry = null; // { id, name, family, cmap }

async function setCustomFont(id, name, buffer) {
  if (!buffer || buffer.byteLength < 64) {
    customFontEntry = null;
    return;
  }
  const cmap = parseTtfCmap(buffer);
  const family = `HWCustom_${++fontIdSeq}`;
  const face = new FontFace(family, buffer);
  await face.load();
  self.fonts.add(face);
  customFontEntry = { id, name: name || 'Custom', family, cmap, isCustom: true };
}

async function ensureFontLoaded(filename) {
  if (FONT_CACHE.has(filename)) return FONT_CACHE.get(filename);
  const url = new URL(`./fonts/${filename}`, import.meta.url).href;
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`Failed to load font ${filename}: ${resp.status}`);
  const buf = await resp.arrayBuffer();
  const cmap = parseTtfCmap(buf);
  const skip = CJK_SKIP_MAP[filename];
  if (skip) {
    for (const ch of skip) cmap.delete(ch.codePointAt(0));
  }
  const family = `HWFont_${++fontIdSeq}_${filename.replace(/[^A-Za-z0-9]/g, '')}`;
  const face = new FontFace(family, buf);
  await face.load();
  self.fonts.add(face);
  const entry = { filename, family, cmap };
  FONT_CACHE.set(filename, entry);
  return entry;
}

// Reusable scratch canvas for glyph rasterization
const GLYPH_CANVAS = new OffscreenCanvas(640, 640);
const GLYPH_CTX = GLYPH_CANVAS.getContext('2d', { willReadFrequently: true });

function renderGlyphMask(family, fontSizePx, ch) {
  const pad = Math.ceil(fontSizePx * 0.55) + 16;
  const cw = Math.min(640, Math.max(128, Math.ceil(fontSizePx * 2.2) + pad * 2));
  const chH = Math.min(640, Math.max(128, Math.ceil(fontSizePx * 2.2) + pad * 2));
  if (GLYPH_CANVAS.width < cw) GLYPH_CANVAS.width = cw;
  if (GLYPH_CANVAS.height < chH) GLYPH_CANVAS.height = chH;

  GLYPH_CTX.clearRect(0, 0, cw, chH);
  GLYPH_CTX.font = `${fontSizePx}px "${family}", "KaiTi", "STKaiti", "AR PL UKai CN", "Noto Sans CJK SC", sans-serif`;
  GLYPH_CTX.textBaseline = 'alphabetic';
  GLYPH_CTX.textAlign = 'left';
  GLYPH_CTX.fillStyle = '#000000';

  const metrics = GLYPH_CTX.measureText(ch);
  const advPx = metrics.width || fontSizePx * 0.5;
  const bx = Math.round(cw * 0.25);
  const by = Math.round(chH * 0.68);
  GLYPH_CTX.fillText(ch, bx, by);

  const imgData = GLYPH_CTX.getImageData(0, 0, cw, chH).data;
  let minX = cw;
  let minY = chH;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < chH; y++) {
    const rowOff = y * cw * 4;
    for (let x = 0; x < cw; x++) {
      if (imgData[rowOff + x * 4 + 3] > 2) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return { mask: null, w: 0, h: 0, ox: 0, oy: 0, advPx, l: 0, t: 0, r: 0, b: 0 };
  }

  const w = (maxX - minX + 1) + 4;
  const h = (maxY - minY + 1) + 4;
  const mask = new Uint8Array(w * h);
  for (let y = minY; y <= maxY; y++) {
    const srcRow = y * cw * 4;
    const dstRow = (y - minY + 2) * w;
    for (let x = minX; x <= maxX; x++) {
      mask[dstRow + (x - minX + 2)] = imgData[srcRow + x * 4 + 3];
    }
  }

  // Coordinates relative to origin (bx, by)
  const l = minX - bx;
  const t = minY - by;
  const r = maxX + 1 - bx;
  const b = maxY + 1 - by;
  return { mask, w, h, ox: 2 - l, oy: 2 - t, advPx, l, t, r, b };
}

class Face {
  constructor(fontEntry, xheight, cjk = false, isSystemFallback = false) {
    this.filename = fontEntry.filename || fontEntry.name || 'custom';
    this.family = fontEntry.family;
    this.cmap = fontEntry.cmap;
    this.cjk = cjk;
    this.isSystemFallback = isSystemFallback;
    this.isCustom = Boolean(fontEntry.isCustom);
    this.xh = xheight;
    this.shift = 0.0;
    this.cache = new Map();

    // Probe at 160px to calibrate em size accurately from actual ink pixels
    const probeSize = 160;
    if (cjk) {
      let ref = [...'国田口回圆图数概样'].find((c) => isSystemFallback || this.cmap.has(c.codePointAt(0)));
      if (this.isCustom && !ref) {
        // Sample up to 12 Hanzi from cmap and pick the tallest ink height so flat chars like '一' never blow up em!
        const samples = [];
        for (const cp of this.cmap) {
          const ch = String.fromCodePoint(cp);
          if (isHanzi(ch)) {
            const g = renderGlyphMask(this.family, probeSize, ch);
            if (g.mask && g.b > g.t) samples.push(g);
            if (samples.length >= 12) break;
          }
        }
        if (samples.length) {
          samples.sort((a, b) => (b.b - b.t) - (a.b - a.t));
          const best = samples[Math.min(1, samples.length - 1)]; // 2nd tallest (robust against outliers)
          const rawEm = (CJK_HEIGHT * xheight / Math.max(24, best.b - best.t)) * probeSize;
          this.em = Math.max(CJK_HEIGHT * xheight * 0.85, Math.min(CJK_HEIGHT * xheight * 1.9, rawEm));
          this.shift = -(best.b / probeSize * this.em) - 0.04 * xheight;
        } else {
          this.em = CJK_HEIGHT * xheight / 0.78;
          this.shift = -0.04 * xheight;
        }
      } else {
        const g = ref ? renderGlyphMask(this.family, probeSize, ref) : { mask: null, b: 0, t: 0 };
        if (g.mask && g.b > g.t) {
          const rawEm = (CJK_HEIGHT * xheight / Math.max(24, g.b - g.t)) * probeSize;
          this.em = this.isCustom
            ? Math.max(CJK_HEIGHT * xheight * 0.85, Math.min(CJK_HEIGHT * xheight * 1.9, rawEm))
            : rawEm;
          this.shift = -(g.b / probeSize * this.em) - 0.04 * xheight;
        } else {
          this.em = CJK_HEIGHT * xheight / 0.78;
          this.shift = -0.04 * xheight;
        }
      }
    } else {
      let ref = this.cmap.has('x'.codePointAt(0)) ? 'x' : null;
      let targetFactor = 1.0;
      if (!ref && this.isCustom) {
        const shortRef = [...'acemnorsuvwz'].find((c) => this.cmap.has(c.codePointAt(0)));
        if (shortRef) {
          ref = shortRef;
        } else {
          const tallRef = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'].find((c) => this.cmap.has(c.codePointAt(0)));
          if (tallRef) { ref = tallRef; targetFactor = 1.48; }
        }
      }
      const g = ref ? renderGlyphMask(this.family, probeSize, ref) : { mask: null, t: 0 };
      if (g.mask && -g.t > 12) {
        const rawEm = ((xheight * targetFactor) / -g.t) * probeSize;
        this.em = this.isCustom
          ? Math.max(xheight * 1.4, Math.min(xheight * 2.8, rawEm))
          : rawEm;
      } else {
        this.em = xheight * 2.05;
      }
    }
  }

  glyph(ch, scale = 1.0) {
    const key = `${ch}|${scale.toFixed(3)}`;
    let cached = this.cache.get(key);
    if (cached) return cached;

    const px = Math.max(8, Math.round(this.em * scale * SS));
    const g = renderGlyphMask(this.family, px, ch);
    let { mask, w, h, ox, oy, advPx, l, t, r, b } = g;
    let adv = advPx / SS;

    if (this.cjk && isHanzi(ch) && mask) {
      const inkW = (r - l) / SS;
      const bearing = 0.07 * this.xh * scale;
      const box = Math.max(inkW, 0.62 * CJK_HEIGHT * this.xh * scale);
      const shift = l / SS - (box - inkW) / 2 - bearing;
      l -= shift * SS;
      r -= shift * SS;
      ox = 2 - l;
      adv = box + 2 * bearing;
    } else if (this.cjk && (CJK_PUNCT_CLOSE.has(ch) || CJK_PUNCT_OPEN.has(ch)) && mask) {
      const inkW = (r - l) / SS;
      adv = Math.min(adv, inkW + 0.45 * this.em * scale);
      if (CJK_PUNCT_OPEN.has(ch)) {
        const shift = l / SS - 0.1 * this.em * scale;
        l -= shift * SS;
        r -= shift * SS;
        ox = 2 - l;
      }
    }

    cached = {
      mask, w, h, ox, oy, adv,
      inkBox: [l / SS, t / SS, r / SS, b / SS],
    };
    this.cache.set(key, cached);
    return cached;
  }

  advance(ch, scale = 1.0) {
    return this.glyph(ch, scale).adv;
  }
}

class Ink {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.mask = new Uint8Array(w * h);
    this._strokeCanvas = new OffscreenCanvas(256, 256);
    this._strokeCtx = this._strokeCanvas.getContext('2d', { willReadFrequently: true });
  }

  add(alpha, aw, ah, x0, y0, scalePressure = 1.0) {
    const startX = Math.max(0, -x0);
    const startY = Math.max(0, -y0);
    const endX = Math.min(aw, this.w - x0);
    const endY = Math.min(ah, this.h - y0);
    if (startX >= endX || startY >= endY) return;

    const dst = this.mask;
    const dw = this.w;
    for (let y = startY; y < endY; y++) {
      const sRow = y * aw;
      const dRow = (y0 + y) * dw + x0;
      for (let x = startX; x < endX; x++) {
        let v = alpha[sRow + x];
        if (!v) continue;
        if (scalePressure !== 1.0) v = Math.min(255, Math.round(v * scalePressure));
        if (v > dst[dRow + x]) dst[dRow + x] = v;
      }
    }
  }

  stroke(points, width, value) {
    if (!points || points.length < 2) return;
    const pad = Math.ceil(width + 3);
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const [px, py] of points) {
      if (px < minX) minX = px;
      if (py < minY) minY = py;
      if (px > maxX) maxX = px;
      if (py > maxY) maxY = py;
    }
    const x0 = Math.floor(minX - pad);
    const y0 = Math.floor(minY - pad);
    const x1 = Math.ceil(maxX + pad);
    const y1 = Math.ceil(maxY + pad);
    const rw = x1 - x0;
    const rh = y1 - y0;
    if (rw <= 0 || rh <= 0) return;

    const sw = rw * SS;
    const sh = rh * SS;
    if (this._strokeCanvas.width < sw) this._strokeCanvas.width = sw;
    if (this._strokeCanvas.height < sh) this._strokeCanvas.height = sh;
    const ctx = this._strokeCtx;
    ctx.clearRect(0, 0, sw, sh);
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = Math.max(1, width * SS);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo((points[0][0] - x0) * SS, (points[0][1] - y0) * SS);
    for (let i = 1; i < points.length; i++) {
      ctx.lineTo((points[i][0] - x0) * SS, (points[i][1] - y0) * SS);
    }
    ctx.stroke();

    const data = ctx.getImageData(0, 0, sw, sh).data;
    const out = new Uint8Array(rw * rh);
    const factor = (value / 255) / (SS * SS);
    for (let y = 0; y < rh; y++) {
      const outRow = y * rw;
      for (let x = 0; x < rw; x++) {
        let sum = 0;
        const baseY = y * SS;
        const baseX = x * SS;
        for (let dy = 0; dy < SS; dy++) {
          const rowOff = (baseY + dy) * sw * 4;
          for (let dx = 0; dx < SS; dx++) {
            sum += data[rowOff + (baseX + dx) * 4 + 3];
          }
        }
        out[outRow + x] = Math.min(255, Math.round(sum * factor));
      }
    }
    this.add(out, rw, rh, x0, y0, 1.0);
  }
}

function dilate3x3(src, w, h) {
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - 1);
    const y1 = Math.min(h - 1, y + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - 1);
      const x1 = Math.min(w - 1, x + 1);
      let m = 0;
      for (let yy = y0; yy <= y1; yy++) {
        const ro = yy * w;
        for (let xx = x0; xx <= x1; xx++) {
          const v = src[ro + xx];
          if (v > m) m = v;
        }
      }
      out[y * w + x] = m;
    }
  }
  return out;
}

function erode3x3(src, w, h) {
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - 1);
    const y1 = Math.min(h - 1, y + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - 1);
      const x1 = Math.min(w - 1, x + 1);
      let m = 255;
      for (let yy = y0; yy <= y1; yy++) {
        const ro = yy * w;
        for (let xx = x0; xx <= x1; xx++) {
          const v = src[ro + xx];
          if (v < m) m = v;
        }
      }
      out[y * w + x] = m;
    }
  }
  return out;
}

function overlapAmount(a, aw, ah, ax, ay, b, bw, bh, bx, by) {
  const x0 = Math.max(ax, bx);
  const y0 = Math.max(ay, by);
  const x1 = Math.min(ax + aw, bx + bw);
  const y1 = Math.min(ay + ah, by + bh);
  if (x1 <= x0 || y1 <= y0) return 0;

  let sum = 0;
  for (let y = y0; y < y1; y++) {
    const aRow = (y - ay) * aw;
    const bRow = (y - by) * bw;
    for (let x = x0; x < x1; x++) {
      const av = a[aRow + (x - ax)];
      if (!av) continue;
      const bv = b[bRow + (x - bx)];
      if (!bv) continue;
      sum += av < bv ? av : bv;
    }
  }
  return sum;
}

function downsampleBox(src, sw, sh, dw, dh) {
  const out = new Uint8Array(dw * dh);
  const inv = 1 / (SS * SS);
  for (let y = 0; y < dh; y++) {
    const sy0 = y * SS;
    const oRow = y * dw;
    for (let x = 0; x < dw; x++) {
      const sx0 = x * SS;
      let s = 0;
      for (let dy = 0; dy < SS; dy++) {
        const r = (sy0 + dy) * sw + sx0;
        for (let dx = 0; dx < SS; dx++) s += src[r + dx];
      }
      out[oRow + x] = Math.round(s * inv);
    }
  }
  return out;
}

function meshWarpMask(mask, mw, mh, tw, th, n, xs, ys, srcGrid) {
  const out = new Uint8Array(tw * th);
  const mw1 = mw - 1;
  const mh1 = mh - 1;

  for (let gx = 0; gx < n; gx++) {
    const xStart = xs[gx];
    const xEnd = xs[gx + 1];
    const dxCell = Math.max(1, xEnd - xStart);
    for (let gy = 0; gy < n; gy++) {
      const yStart = ys[gy];
      const yEnd = ys[gy + 1];
      const dyCell = Math.max(1, yEnd - yStart);

      const p00 = srcGrid[gx * (n + 1) + gy];
      const p01 = srcGrid[gx * (n + 1) + (gy + 1)];
      const p10 = srcGrid[(gx + 1) * (n + 1) + gy];
      const p11 = srcGrid[(gx + 1) * (n + 1) + (gy + 1)];

      for (let ty = yStart; ty < yEnd; ty++) {
        const v = (ty - yStart) / dyCell;
        const lv = 1 - v;
        const lx = p00[0] * lv + p01[0] * v;
        const ly = p00[1] * lv + p01[1] * v;
        const rx = p10[0] * lv + p11[0] * v;
        const ry = p10[1] * lv + p11[1] * v;
        const outRow = ty * tw;

        for (let tx = xStart; tx < xEnd; tx++) {
          const u = (tx - xStart) / dxCell;
          const sx = lx + (rx - lx) * u;
          const sy = ly + (ry - ly) * u;
          if (sx < 0 || sy < 0 || sx >= mw1 || sy >= mh1) continue;
          const ix = sx | 0;
          const iy = sy | 0;
          const fx = sx - ix;
          const fy = sy - iy;
          const r0 = iy * mw + ix;
          const r1 = r0 + mw;
          const top = mask[r0] + (mask[r0 + 1] - mask[r0]) * fx;
          const bot = mask[r1] + (mask[r1 + 1] - mask[r1]) * fx;
          out[outRow + tx] = Math.round(top + (bot - top) * fy);
        }
      }
    }
  }
  return out;
}

class Writer {
  constructor(latinFaces, cjkFaces, cursiveFace, fallbackCjkFace, xheight, rng, opts) {
    this.faces = latinFaces;
    this.cjkFaces = cjkFaces;
    this.cursive = cursiveFace;
    this.fallbackCjk = fallbackCjkFace;
    this.xh = xheight;
    this.rng = rng;
    this.slant = 0.0;
    this.slantBias = opts.slant || 0.0;
    this.pressure = opts.pressure || 0;
    this.letterGap = opts.letterGap || 1.0;
    this.wordGap = opts.wordGap || 1.0;
    this._habitKey = opts.habitSeed != null ? (opts.habitSeed >>> 0) % 2147483647 : 0;
    this._habitRng = new Rng(opts.habitSeed != null ? opts.habitSeed : Math.floor(rng.random() * 1e9));
    this.habits = new Map();
    this._faceOf = new Map();
    this._designedCache = new Map();
    this.space = this.faces[0].advance(' ');
    this.setMess(opts.mess || 1.0);
  }

  setMess(mess) {
    this.mess = mess;
    this.wobble = mess <= 2 ? mess : 2 * Math.pow(mess / 2, 0.7);
    this.extra = Math.max(0.0, mess - 2);
  }

  habit(ch) {
    let h = this.habits.get(ch);
    if (!h) {
      const r = this._habitRng;
      h = [r.gauss(0, 0.045), r.gauss(0, 0.03), r.gauss(0, 0.04), r.gauss(0, 1.3)];
      this.habits.set(ch, h);
    }
    return h;
  }

  faceFor(ch) {
    let face = this._faceOf.get(ch);
    if (!face) {
      const cp = ch.codePointAt(0);
      const order = isCjk(ch) ? [...this.cjkFaces, ...this.faces] : [...this.faces, ...this.cjkFaces];
      face = order.find((f) => f.cmap.has(cp)) || (isCjk(ch) ? this.fallbackCjk : this.faces[0]);
      this._faceOf.set(ch, face);
    }
    if (this.cursive && face.cjk && !face.isSystemFallback && !face.isCustom && this.extra > 1.0 && isHanzi(ch)) {
      const share = Math.min(0.75, 0.13 * (this.mess - 3.0)) * (CJK_COMMON_SET.has(ch) ? 1.5 : 0.8);
      const pick = ((crc32String(ch) * 2654435761 + this._habitKey * 40503) >>> 0) % 1000 / 1000;
      if (pick < share && this.cursive.cmap.has(ch.codePointAt(0))) {
        return this.cursive;
      }
    }
    return face;
  }

  cjkWidth() {
    const f = this.faceFor('国');
    return f.cjk ? f.advance('国') : 1.8 * this.xh;
  }

  glyphs(word) {
    const clean = word.replace(new RegExp(`^[${SLIP}${INS}]+`), '').replace(new RegExp(`${GLUE}+$`), '');
    const chars = [...clean];
    const items = [];
    let i = 0;
    let prevShift = 0;
    while (i < chars.length) {
      const c = chars[i];
      if (c === FRAC || c === SUM) {
        const end = chars.indexOf(END, i);
        if (end !== -1) {
          const inner = chars.slice(i + 1, end).join('');
          const sep = inner.indexOf(SEP);
          const a = sep >= 0 ? inner.slice(0, sep) : inner;
          const b = sep >= 0 ? inner.slice(sep + 1) : '';
          items.push([c === FRAC ? 'frac' : 'sum', a, b]);
          i = end + 1;
          prevShift = 0;
          continue;
        }
      }
      let shift = 0;
      let accent = null;
      while (i < chars.length - 1 && MARKS.includes(chars[i])) {
        if (chars[i] === SUP || chars[i] === SUB) shift = chars[i] === SUP ? 1 : -1;
        else accent = chars[i];
        i++;
      }
      const ch = chars[i++];
      if (CONTROL_SET.has(ch)) continue;
      const gap = (shift && prevShift === 0) ? 0.12 * this.xh : 0;
      items.push(['g', ch, this.faceFor(ch), shift, accent, gap]);
      prevShift = shift;
    }
    return items;
  }

  itemWidth(it) {
    if (it[0] === 'g') {
      return it[5] + it[2].advance(it[1], it[3] ? SUB_SCALE : 1.0);
    }
    if (it[0] === 'frac') {
      return Math.max(0.75 * this.width(it[1]), 0.75 * this.width(it[2])) + 0.5 * this.xh;
    }
    const ws = this.faceFor('Σ').advance('Σ', 1.3);
    return Math.max(ws, 0.6 * this.width(it[1]), 0.6 * this.width(it[2])) + 0.3 * this.xh;
  }

  width(word) {
    if (!word || word.startsWith(INS)) return 0;
    let sum = 0;
    for (const it of this.glyphs(word)) sum += this.itemWidth(it);
    return sum;
  }

  gap(word, nxt = null) {
    if (!word.endsWith(GLUE)) return this.space * 1.1;
    const bare = word.replace(new RegExp(`${GLUE}+$`), '');
    const bareChars = [...bare];
    const last = bareChars[bareChars.length - 1] || '';
    const nxtClean = nxt ? nxt.replace(new RegExp(`^[${SLIP}${INS}]+`), '') : '';
    const first = nxtClean ? [...nxtClean][0] : '';
    if ((last && !isCjk(last)) || (first && !isCjk(first))) return 0.35 * this.space;
    return 0.06 * this.xh;
  }

  _limit(width) {
    const e = this.extra;
    return width + this.rng.uniform(-0.8 - 0.15 * e, Math.min(4.0, 2.5 + 0.3 * e)) * this.xh;
  }

  wrap(words, firstWidth, width) {
    const lines = [];
    let cur = [];
    let used = 0;
    let prev = null;
    let limit = this._limit(firstWidth);
    for (const word of words) {
      if (word.startsWith(INS)) {
        cur.push(word);
        continue;
      }
      const w = this.width(word);
      const grown = prev === null ? w : used + this.gap(prev, word) + w;
      if (prev !== null && grown > limit) {
        lines.push(cur);
        cur = [word];
        used = w;
        limit = this._limit(width);
      } else {
        cur.push(word);
        used = grown;
      }
      prev = word;
    }
    if (cur.length) lines.push(cur);
    return lines;
  }

  _designedOverlap(fa, ca, sa, fb, cb, sb, gap) {
    const key = `${fa.family}|${ca}|${sa}|${fb.family}|${cb}|${sb}|${Math.round(gap)}`;
    if (this._designedCache.has(key)) return this._designedCache.get(key);
    const ga = fa.glyph(ca, sa);
    const gb = fb.glyph(cb, sb);
    let val = 0;
    if (ga.mask && gb.mask) {
      const a1 = downsampleBox(ga.mask, ga.w, ga.h, Math.max(1, Math.round(ga.w / SS)), Math.max(1, Math.round(ga.h / SS)));
      const b1 = downsampleBox(gb.mask, gb.w, gb.h, Math.max(1, Math.round(gb.w / SS)), Math.max(1, Math.round(gb.h / SS)));
      val = overlapAmount(
        a1, Math.max(1, Math.round(ga.w / SS)), Math.max(1, Math.round(ga.h / SS)),
        Math.round(-ga.ox / SS), Math.round(-ga.oy / SS),
        b1, Math.max(1, Math.round(gb.w / SS)), Math.max(1, Math.round(gb.h / SS)),
        Math.round(ga.adv + gap - gb.ox / SS), Math.round(-gb.oy / SS)
      );
    }
    this._designedCache.set(key, val);
    return val;
  }

  _stamp(ink, face, ch, scale, x, baseline, shear, pressure, guard, squeeze = 1.0, weight = 0, lazy = 0.0, grow = 1.0) {
    const g = face.glyph(ch, scale);
    if (!g.mask) return [g.adv, baseline, null, 0];

    const { mask, w: mw, h: mh, ox, oy, adv, inkBox } = g;
    const [l, t, r, b] = inkBox;
    const rng = this.rng;
    const m = this.wobble;
    baseline += face.shift * scale;
    const em = face.em * scale;
    const [hShear, hSize, , hRot] = this.habit(ch);
    shear += hShear + lazy * 0.5;
    const bend = face.cjk ? (0.55 + 0.05 * Math.min(this.extra, 5)) : 1.0;

    let ms = Math.min(m, 3.0);
    if (!face.cjk && this.extra > 0) {
      const e = Math.min(this.extra, 5);
      ms += 0.35 * e;
      baseline += rng.gauss(0, 0.025 * e) * this.xh * scale;
    }
    let size = grow * (1 + hSize) * (1 - lazy) * (1 + rng.gauss(0, 0.015) * ms);
    if (/[A-Z]/.test(ch)) size *= 1.03;
    else if (/[0-9]/.test(ch)) size *= 0.95;

    const sx = size * squeeze * (1 + rng.gauss(0, 0.03) * ms) * (1 - 0.012 * Math.min(this.extra, 5));
    const sy = size * (1 + rng.gauss(0, 0.02) * ms);
    const rotM = Math.min(m, 3.0) + 0.3 * Math.max(0.0, m - 3.0);
    let rotDeg = hRot + rng.gauss(0, 1.0) * (1 + 2 * lazy) * rotM * (face.cjk ? 0.8 : (1.0 + 0.12 * Math.min(this.extra, 5)));
    if (face.cjk) rotDeg -= 0.45 * Math.min(this.extra, 5) * (1 + rng.gauss(0, 0.3));
    const rot = (rotDeg * Math.PI) / 180;
    const cosR = Math.cos(rot);
    const sinR = Math.sin(rot);

    const waves = [];
    const cap = (0.1 + 0.025 * this.extra) * bend;
    for (let wi = 0; wi < 4; wi++) {
      const cycles = rng.uniform(0.5, 1.2);
      const angle = rng.uniform(0, 2 * Math.PI);
      const k = (2 * Math.PI * cycles) / Math.max(10, em);
      const strain = Math.max(-cap, Math.min(cap, rng.gauss(0, 0.04) * (1 + 2 * lazy) * m * bend));
      waves.push([strain / k, k * Math.cos(angle), k * Math.sin(angle), rng.uniform(0, 2 * Math.PI)]);
    }

    const cxMid = (l + r) / 2;
    const cyMid = (t + b) / 2;
    const atMid = waves.map(([a, kx, ky, ph]) => a * Math.sin(kx * cxMid + ky * cyMid + ph));

    const forward = (gx, gy) => {
      const dx = (gx - cxMid) * sx;
      const dy = (gy - cyMid) * sy;
      const shx = dx - shear * dy;
      return [
        cxMid + shx * cosR - dy * sinR,
        cyMid + shx * sinR + dy * cosR,
      ];
    };

    const inverse = (px, py) => {
      const dx = px - cxMid;
      const dy = py - cyMid;
      const rx = dx * cosR + dy * sinR;
      const ry = -dx * sinR + dy * cosR;
      const gx = cxMid + (rx + shear * ry) / sx;
      const gy = cyMid + ry / sy;
      const d0 = waves[0][0] * Math.sin(waves[0][1] * gx + waves[0][2] * gy + waves[0][3]) - atMid[0];
      const d1 = waves[1][0] * Math.sin(waves[1][1] * gx + waves[1][2] * gy + waves[1][3]) - atMid[1];
      const d2 = waves[2][0] * Math.sin(waves[2][1] * gx + waves[2][2] * gy + waves[2][3]) - atMid[2];
      const d3 = waves[3][0] * Math.sin(waves[3][1] * gx + waves[3][2] * gy + waves[3][3]) - atMid[3];
      return [gx - d0 - d1, gy - d2 - d3];
    };

    const corners = [
      forward(-ox / SS, -oy / SS),
      forward((mw - ox) / SS, -oy / SS),
      forward(-ox / SS, (mh - oy) / SS),
      forward((mw - ox) / SS, (mh - oy) / SS),
    ];
    const pad = 2 * waves.reduce((s, wv) => s + Math.abs(wv[0]), 0) + 2;
    const x0 = Math.floor(x + Math.min(...corners.map((c) => c[0])) - pad);
    const x1 = Math.ceil(x + Math.max(...corners.map((c) => c[0])) + pad);
    const y0 = Math.floor(baseline + Math.min(...corners.map((c) => c[1])) - pad);
    const y1 = Math.ceil(baseline + Math.max(...corners.map((c) => c[1])) + pad);
    const dw = x1 - x0;
    const dh = y1 - y0;
    if (dw <= 0 || dh <= 0 || dw > 600 || dh > 600) return [adv * sx, baseline, null, 0];

    const tw = dw * SS;
    const th = dh * SS;
    const n = 6;
    const xs = Array.from({ length: n + 1 }, (_, i) => Math.round((tw * i) / n));
    const ys = Array.from({ length: n + 1 }, (_, j) => Math.round((th * j) / n));
    const srcGrid = new Array((n + 1) * (n + 1));
    for (let i = 0; i <= n; i++) {
      for (let j = 0; j <= n; j++) {
        const [gx, gy] = inverse(x0 + xs[i] / SS - x, y0 + ys[j] / SS - baseline);
        srcGrid[i * (n + 1) + j] = [ox + gx * SS, oy + gy * SS];
      }
    }

    let warped = meshWarpMask(mask, mw, mh, tw, th, n, xs, ys, srcGrid);
    if (weight > 0) {
      const dil = dilate3x3(warped, tw, th);
      for (let i = 0; i < warped.length; i++) warped[i] = (warped[i] + dil[i]) >> 1;
    } else if (weight < 0) {
      const ero = erode3x3(warped, tw, th);
      for (let i = 0; i < warped.length; i++) warped[i] = (warped[i] + ero[i]) >> 1;
    }

    const alpha = downsampleBox(warped, tw, th, dw, dh);
    let moved = 0;
    if (guard) {
      const [pm, pw, ph, px, py, allowed] = guard;
      const maxMove = 0.4 * this.xh;
      while (moved < maxMove && overlapAmount(pm, pw, ph, px, py, alpha, dw, dh, x0 + moved, y0) > allowed) {
        moved += 1;
      }
    }
    ink.add(alpha, dw, dh, x0 + moved, y0, pressure);
    const topY = baseline + Math.min(forward(l, t)[1], forward(r, t)[1]);
    return [adv * sx, topY, [alpha, dw, dh, x0 + moved, y0], moved];
  }

  _run(ink, text, x, baseline, scale) {
    let pos = x;
    const rng = this.rng;
    for (const it of this.glyphs(text)) {
      if (it[0] !== 'g') continue;
      const [, ch, face, shift, accent, gap] = it;
      pos += gap;
      const s = scale * (shift ? SUB_SCALE : 1.0);
      const raise = shift === 1 ? 0.5 * this.xh * scale : shift === -1 ? -0.28 * this.xh * scale : 0;
      const [adv, top, , moved] = this._stamp(
        ink, face, ch, s, pos, baseline - raise,
        this.slantBias + this.slant + rng.gauss(0, 0.02),
        rng.uniform(0.88, 1.0), null, 1.0, this.pressure, 0.0, 1.0
      );
      if (accent) this._accent(ink, accent, pos + moved, pos + moved + adv, top);
      pos += moved + adv * this.letterGap * rng.uniform(0.95, 1.05);
    }
    return pos - x;
  }

  _object(ink, item, x, baseline) {
    const rng = this.rng;
    const xh = this.xh;
    if (item[0] === 'frac') {
      const [, num, den] = item;
      const wn = 0.75 * this.width(num);
      const wd = 0.75 * this.width(den);
      const w = Math.max(wn, wd) + 0.5 * xh;
      this._run(ink, num, x + (w - wn) / 2, baseline - 0.9 * xh, 0.75);
      this._run(ink, den, x + (w - wd) / 2, baseline + 0.8 * xh, 0.75);
      const y = baseline - 0.4 * xh;
      ink.stroke([
        [x + rng.gauss(0, 0.1 * xh), y + rng.gauss(0, 0.06 * xh)],
        [x + w + rng.gauss(0, 0.1 * xh), y + rng.gauss(0, 0.06 * xh)],
      ], 2.5, Math.round(255 * rng.uniform(0.85, 1.0)));
      return w;
    }
    const [, lower, upper] = item;
    const ws = this.faceFor('Σ').advance('Σ', 1.3);
    const wl = 0.6 * this.width(lower);
    const wu = 0.6 * this.width(upper);
    const w = Math.max(ws, wl, wu) + 0.3 * xh;
    const cx = x + w / 2;
    this._run(ink, 'Σ', cx - ws / 2, baseline + 0.3 * xh, 1.3);
    this._run(ink, upper, cx - wu / 2, baseline - 1.7 * xh, 0.6);
    this._run(ink, lower, cx - wl / 2, baseline + 1.15 * xh, 0.6);
    return w;
  }

  _insert(ink, word, x, baseline) {
    const rng = this.rng;
    const xh = this.xh;
    const text = word.replace(new RegExp(`^${INS}+`), '').replace(new RegExp(`${GLUE}+$`), '');
    const cjk = [...text].some((c) => isHanzi(c));
    const scale = cjk ? 0.55 : 0.7;
    const y = baseline + (cjk ? 0.05 : 0.2) * xh;
    ink.stroke([
      [x - 0.28 * xh + rng.gauss(0, 0.04 * xh), y + rng.gauss(0, 0.05 * xh)],
      [x + rng.gauss(0, 0.04 * xh), y - 0.55 * xh],
      [x + 0.28 * xh + rng.gauss(0, 0.04 * xh), y + rng.gauss(0, 0.05 * xh)],
    ], 2.2, Math.round(255 * rng.uniform(0.85, 1.0)));
    const w = scale * this.width(text);
    this._run(ink, text, x - w / 2, baseline - (cjk ? 1.15 : 1.05) * xh, scale);
  }

  _scribble(ink, x0, x1, baseline, word = '') {
    const rng = this.rng;
    const xh = this.xh;
    const cjk = [...word].some((c) => isHanzi(c));
    const top = cjk ? baseline - CJK_HEIGHT * xh : baseline - 0.95 * xh;
    const bottom = cjk ? baseline : baseline - 0.05 * xh;
    const roll = rng.random();
    let style;
    if (cjk) {
      style = roll < 0.45 ? 'blot' : roll < 0.85 ? 'lines' : 'single';
    } else {
      const blot = 0.12 + 0.04 * this.extra;
      style = roll < blot ? 'blot' : roll < blot + 0.5 ? 'double' : 'single';
    }
    const val = () => Math.round(255 * rng.uniform(0.85, 1.0));
    if (style === 'blot') {
      const pts = [];
      let x = x0 - 0.1 * xh;
      let up = true;
      const step = 0.13 * xh;
      for (let sweep = 0; sweep < 2; sweep++) {
        while (sweep === 0 ? (x < x1 + 0.1 * xh) : (x > x0 - 0.1 * xh)) {
          const y = up ? top + 0.1 * (bottom - top) : bottom - 0.1 * (bottom - top);
          pts.push([x + rng.gauss(0, 0.05 * xh), y + rng.gauss(0, 0.08 * xh)]);
          x += step * rng.uniform(0.7, 1.3) * (sweep === 0 ? 1 : -1);
          up = !up;
        }
      }
      ink.stroke(pts, 2.4, val());
      return;
    }
    if (style === 'lines') {
      const n = rng.choice([2, 2, 3]);
      for (let k = 0; k < n; k++) {
        const y = top + ((bottom - top) * (k + 1)) / (n + 1) + rng.gauss(0, 0.06 * xh);
        const tilt = rng.gauss(0, 0.05 * xh);
        ink.stroke([
          [x0 - 0.15 * xh, y - tilt],
          [(x0 + x1) / 2, y + rng.gauss(0, 0.04 * xh)],
          [x1 + 0.15 * xh, y + tilt],
        ], 2.5, val());
      }
      return;
    }
    if (style === 'single') {
      const y = (top + bottom) / 2 + rng.gauss(0, 0.08 * xh);
      const tilt = rng.gauss(0, 0.12 * xh);
      ink.stroke([
        [x0 - 0.25 * xh, y + tilt],
        [(x0 + x1) / 2, y + rng.gauss(0, 0.05 * xh)],
        [x1 + 0.2 * xh, y - tilt],
      ], 2.5, val());
      return;
    }
    for (let k = 0; k < 2; k++) {
      const y = baseline - xh * (0.55 + 0.25 * k) + rng.gauss(0, 0.08 * xh);
      const pts = [[x0 - 0.2 * xh, y]];
      for (let i = 1; i <= 4; i++) {
        pts.push([
          x0 + ((x1 - x0) * i) / 4 + rng.gauss(0, 0.1 * xh),
          y + rng.gauss(0, 0.12 * xh),
        ]);
      }
      ink.stroke(pts, 2.5, val());
    }
  }

  _accent(ink, accent, x0, x1, glyphTop) {
    const rng = this.rng;
    const xh = this.xh;
    const y = glyphTop - 0.25 * xh + rng.gauss(0, 0.03 * xh);
    const a = x0 + 0.15 * (x1 - x0);
    const b = x1 - 0.1 * (x1 - x0);
    const pts = accent === HAT
      ? [[a, y + 0.3 * xh], [(a + b) / 2, y - 0.05 * xh], [b, y + 0.3 * xh]]
      : [[a, y + rng.gauss(0, 0.03 * xh)], [b, y + rng.gauss(0, 0.03 * xh)]];
    ink.stroke(pts, 2.5, Math.round(255 * rng.uniform(0.85, 1.0)));
  }

  underline(ink, x0, x1, y) {
    const pts = [];
    let x = x0;
    let dy = 0.0;
    while (x < x1) {
      pts.push([x, y + dy]);
      x += 30;
      dy = Math.max(-0.12 * this.xh, Math.min(0.12 * this.xh, dy + this.rng.gauss(0, 0.04 * this.xh)));
    }
    pts.push([x1, y + dy]);
    ink.stroke(pts, 2.5, Math.round(255 * this.rng.uniform(0.85, 1.0)));
  }

  writeLine(ink, words, startX, baseline, right = null) {
    const rng = this.rng;
    const m = this.mess;
    const w = this.wobble;
    const e = this.extra;
    const xh = this.xh;
    const lm = Math.min(m, 3.0) + 0.15 * Math.max(0.0, m - 3.0);

    let x = startX;
    const slope = rng.gauss(0, 0.0018) * lm;
    let drift = 0.0;
    const waveK = (rng.uniform(0.3, 0.8) * 2 * Math.PI) / (40 * xh);
    const wavePh = rng.uniform(0, 2 * Math.PI);
    const waveAmp = 0.06 * xh * lm;
    const driftCap = 0.15 * xh * Math.max(1.0, Math.min(1.8, Math.pow(m / 2, 0.7)));
    const slantCap = 0.12 * Math.max(1.0, Math.min(1.6, Math.pow(m / 2, 0.5)));
    const sizeM = Math.max(0.0, Math.min(m, 5.0) - 1);
    const lineSize = 1 + Math.max(-0.06, Math.min(0.06, rng.gauss(0, 0.01) * sizeM));

    const real = words.filter((wd) => !wd.startsWith(INS));
    let natural = 0;
    for (let i = 0; i < real.length; i++) {
      natural += this.width(real[i]);
      if (i + 1 < real.length) natural += this.gap(real[i], real[i + 1]);
    }
    const room = right !== null ? (right - x + 0.6 * xh) : natural;
    const squeeze = natural > room ? Math.max(0.84, Math.min(1.0, room / natural)) : 1.0;

    const weightChoices = {
      [-1]: [0, 0, -1, -1, -1],
      0: [0, 0, 0, 0, 1, -1],
      1: [0, 0, 1, 1, 1],
    }[this.pressure] || [0];

    let prevWord = null;
    for (let nWord = 0; nWord < words.length; nWord++) {
      const word = words[nWord];
      if (word.startsWith(INS)) {
        if (prevWord !== null) {
          this._insert(ink, word, x - 0.5 * this.gap(prevWord), baseline + drift + slope * (x - startX));
        }
        continue;
      }
      const stripped = word.replace(new RegExp(`^${SLIP}+`), '');
      const cjkWord = isCjk(stripped ? [...stripped][0] : 'a');
      drift = Math.max(-driftCap, Math.min(driftCap, drift + rng.gauss(0, 0.04 * xh) * lm * (cjkWord ? 0.5 : 1)));
      this.slant = Math.max(-slantCap, Math.min(slantCap, this.slant * 0.9 + rng.gauss(0, 0.02) * w));
      const wordPressure = rng.uniform(0.9 - 0.02 * e, 1.0) * (this.pressure < 0 ? 0.86 : 1.0);
      const grow = lineSize * Math.max(0.88, Math.min(1.14, 1 + rng.gauss(0, cjkWord ? 0.012 : 0.016) * sizeM));
      const weight = rng.choice(weightChoices);
      const here = (x - startX) / Math.max(1, room);
      const wordSqueeze = here < 0.45 ? 1.0 : 1 - (1 - squeeze) * Math.min(1, (here - 0.45) / 0.3);

      const items = this.glyphs(word);
      const letters = items.filter((it) => it[0] === 'g' && /[A-Za-z]/.test(it[1])).length;
      const fade = Math.min(0.2, 0.04 * Math.max(0.0, m - 1.5));
      const joinP = Math.min(0.85, 0.55 + 0.05 * e);
      const spread = 0.07 * Math.max(1.0, w / 2);

      let pos = x;
      let prev = null;
      let bob = 0.0;
      let joined = false;

      for (let k = 0; k < items.length; k++) {
        const item = items[k];
        if (item[0] !== 'g') {
          pos += this._object(ink, item, pos, baseline + drift + slope * (pos - startX));
          pos += 0.3 * xh;
          prev = null;
          continue;
        }
        const [, ch, face, shift, accent, gap] = item;
        const scale = shift ? SUB_SCALE : 1.0;
        pos += gap;
        const raiseBy = shift === 1 ? 0.7 * xh : shift === -1 ? -0.35 * xh : 0;
        const lazy = (letters >= 6 && k >= 4) ? Math.min(0.25, Math.min(0.18, 0.03 * (k - 3)) * m) : 0.0;
        bob = 0.6 * bob + rng.gauss(0, 0.025 * xh) * w;
        const cx = pos + rng.gauss(0, 0.02 * xh) * w;
        const cy =
          baseline + drift + slope * (cx - startX) - raiseBy + bob +
          this.habit(ch)[2] * xh * scale +
          waveAmp * Math.sin(waveK * (cx - startX) + wavePh);

        let guard = null;
        if (prev) {
          let allowed = 1.1 * this._designedOverlap(prev.face, prev.ch, prev.scale, face, ch, scale, gap) + 100;
          if (joined) allowed += 14 * 255;
          allowed *= 1 + 0.25 * e;
          guard = [...prev.drawn, allowed];
        }
        const pVal = wordPressure * rng.uniform(0.93, 1.0) * (1 - (fade * k) / Math.max(1, items.length - 1));
        const lean = this.slantBias + 0.015 * Math.min(e, 5) + this.slant;
        const [advance, top, drawn, moved] = this._stamp(
          ink, face, ch, scale, cx, cy,
          lean + rng.gauss(0, 0.02) * Math.min(w, 2.0),
          pVal, guard, wordSqueeze, weight, lazy, grow
        );
        if (accent) this._accent(ink, accent, cx + moved, cx + moved + advance, top);
        prev = drawn ? { ch, face, scale, drawn } : null;

        const nxt = k + 1 < items.length ? items[k + 1] : null;
        joined = Boolean(
          nxt && nxt[0] === 'g' && !shift && !nxt[3] &&
          JOIN_FROM.has(ch) && /[a-z]/.test(nxt[1]) &&
          rng.random() < joinP
        );
        pos += moved + advance * this.letterGap * (
          joined ? rng.uniform(0.8 - 0.02 * e, 0.9) : rng.uniform(1.01 - spread, 1.01 + spread)
        );
      }

      if (word.startsWith(SLIP)) {
        this._scribble(ink, x, pos, baseline + drift, word);
      }

      let nxtWord = null;
      for (let j = nWord + 1; j < words.length; j++) {
        if (!words[j].startsWith(INS)) { nxtWord = words[j]; break; }
      }
      if (word.endsWith(GLUE)) {
        const g = this.gap(word, nxtWord);
        x = pos + Math.max(-0.12 * xh * Math.min(e, 4) / 4, g * wordSqueeze + rng.gauss(0, 0.05 * xh) * (1 + 0.35 * e));
      } else {
        const after = ',.;:'.includes(word.slice(-1)) ? 1.35 : 1.0;
        const wg = 0.25 * Math.max(1.0, Math.pow(m / 2, 0.5));
        x = pos + this.space * this.wordGap * wordSqueeze * rng.uniform(1 - wg, 1 + wg) * after;
      }
      prevWord = word;
    }
    return x - (prevWord && !prevWord.endsWith(GLUE) ? this.space : 0);
  }
}

function makePaper(paperId, textureId, rng) {
  const tex = TEXTURE_MAP[textureId] || TEXTURE_MAP.cream;
  const spec = PAPER_MAP[paperId] || PAPER_MAP.lined;
  const canvas = new OffscreenCanvas(PAGE_W, PAGE_H);
  const ctx = canvas.getContext('2d');

  // 1. Paper stock base + subtle mottling + fiber specks
  const [br, bg, bb] = tex.bg;
  ctx.fillStyle = `rgb(${br},${bg},${bb})`;
  ctx.fillRect(0, 0, PAGE_W, PAGE_H);

  if (tex.mottle > 0) {
    const mw = 48;
    const mh = 68;
    const mc = new OffscreenCanvas(mw, mh);
    const mctx = mc.getContext('2d');
    const md = mctx.createImageData(mw, mh);
    for (let i = 0; i < mw * mh; i++) {
      const n = rng.gauss(0, 1) * tex.mottle * 255;
      const v = Math.max(0, Math.min(255, Math.round(128 + n)));
      md.data[i * 4] = v;
      md.data[i * 4 + 1] = v;
      md.data[i * 4 + 2] = v;
      md.data[i * 4 + 3] = 28;
    }
    mctx.putImageData(md, 0, 0);
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(mc, 0, 0, PAGE_W, PAGE_H);
    ctx.restore();
  }

  if (tex.specks > 0) {
    for (let i = 0; i < tex.specks; i++) {
      const sx = rng.uniform(0, PAGE_W);
      const sy = rng.uniform(0, PAGE_H);
      const sz = rng.uniform(1, 2.8);
      const shade = rng.randint(105, 165);
      ctx.fillStyle = `rgba(${shade},${shade - 6},${shade - 14},0.42)`;
      ctx.fillRect(sx, sy, sz, sz * rng.uniform(0.6, 1.8));
    }
  }

  // 2. Paper rules
  const rows = [];
  const rgbStr = ([r, g, b]) => `rgb(${r},${g},${b})`;

  if (paperId === 'grid' || paperId === 'squared' || paperId === 'dotted') {
    const step = (paperId === 'squared' ? 10 : 5) * MM;
    const grey = paperId === 'dotted' ? 'rgb(170,176,186)' : 'rgb(196,204,214)';
    ctx.strokeStyle = grey;
    ctx.fillStyle = grey;
    ctx.lineWidth = 1;
    const xs = [];
    for (let x = 10 * MM; x < PAGE_W - 8 * MM; x += step) {
      const rx = Math.round(x);
      if (paperId !== 'dotted') {
        ctx.beginPath(); ctx.moveTo(rx + 0.5, 0); ctx.lineTo(rx + 0.5, PAGE_H); ctx.stroke();
      }
      xs.push(rx);
    }
    let y = 12 * MM;
    let n = 0;
    const every = paperId === 'squared' ? 1 : 2;
    while (y < PAGE_H - 10 * MM) {
      const ry = Math.round(y);
      if (paperId === 'dotted') {
        for (const gx of xs) {
          ctx.beginPath(); ctx.arc(gx, ry, 1.5, 0, Math.PI * 2); ctx.fill();
        }
      } else {
        ctx.beginPath(); ctx.moveTo(0, ry + 0.5); ctx.lineTo(PAGE_W, ry + 0.5); ctx.stroke();
      }
      if (n >= every && n % every === 0 && y < PAGE_H - 14 * MM) rows.push(y);
      y += step;
      n++;
    }
  } else if (['lined', 'narrow', 'wide', 'looseleaf', 'legal'].includes(paperId)) {
    const pitch = (paperId === 'narrow' ? 6.0 : paperId === 'wide' ? 8.7 : 7.1) * MM;
    ctx.strokeStyle = rgbStr(RULE_COLOR);
    ctx.lineWidth = 2;
    for (let y = 30 * MM; y < PAGE_H - 12 * MM; y += pitch) {
      const ry = Math.round(y);
      ctx.beginPath(); ctx.moveTo(0, ry); ctx.lineTo(PAGE_W, ry); ctx.stroke();
      rows.push(y);
    }
    const mx = Math.round(spec.marginMm * MM);
    ctx.strokeStyle = rgbStr(MARGIN_RED);
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(mx, 0); ctx.lineTo(mx, PAGE_H); ctx.stroke();
    if (paperId === 'legal') {
      const mx2 = Math.round(mx - 3 * MM);
      ctx.beginPath(); ctx.moveTo(mx2, 0); ctx.lineTo(mx2, PAGE_H); ctx.stroke();
    }
    if (paperId === 'looseleaf') {
      const rad = 3 * MM;
      ctx.fillStyle = 'rgb(232,232,230)';
      ctx.strokeStyle = 'rgb(205,205,200)';
      ctx.lineWidth = 2;
      for (const cy of [PAGE_H * 0.18, PAGE_H * 0.5, PAGE_H * 0.82]) {
        ctx.beginPath(); ctx.arc(12 * MM, cy, rad, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
    }
  } else if (paperId === 'fourline') {
    const gap = 2.6 * MM;
    let y = 22 * MM;
    ctx.lineWidth = 2;
    while (y + 3 * gap < PAGE_H - 12 * MM) {
      for (let k = 0; k < 4; k++) {
        ctx.strokeStyle = k === 2 ? rgbStr(MARGIN_RED) : rgbStr(RULE_COLOR);
        const ry = Math.round(y + k * gap);
        ctx.beginPath(); ctx.moveTo(15 * MM, ry); ctx.lineTo(PAGE_W - 10 * MM, ry); ctx.stroke();
      }
      rows.push(y + 2 * gap);
      y += 3 * gap + 5 * MM;
    }
  } else {
    for (let y = 25 * MM; y < PAGE_H - 15 * MM; y += 8 * MM) rows.push(y);
  }

  return { canvas, rows, bg: tex.bg };
}

function finishPage(paperCanvas, ink, inkRgb, scanStrength, bgRgb, scanRng) {
  const ctx = paperCanvas.getContext('2d', { willReadFrequently: true });
  const img = ctx.getImageData(0, 0, PAGE_W, PAGE_H);
  const data = img.data;
  const mask = ink.mask;
  const [ir, ig, ib] = inkRgb;

  // Low-frequency ballpoint ink pressure patches (bilinearly interpolated from coarse grid)
  const pw = Math.ceil(PAGE_W / 16) + 2;
  const ph = Math.ceil(PAGE_H / 16) + 2;
  const patchRng = new Rng(104729);
  const patches = new Float32Array(pw * ph);
  for (let i = 0; i < patches.length; i++) {
    patches[i] = Math.max(0.72, Math.min(1.06, 0.91 + 0.13 * patchRng.gauss(0, 0.75)));
  }

  // Precompute gamma LUT for ink edge soaking (v/255)^0.62 for crisp ballpoint presence
  const gammaLut = new Float32Array(256);
  for (let v = 0; v < 256; v++) gammaLut[v] = Math.pow(v / 255, 0.62);

  // Fast LCG for grain
  let lcg = 0x12345679;
  const nextRand = () => {
    lcg = (Math.imul(lcg, 1664525) + 1013904223) >>> 0;
    return (lcg >>> 24) / 255;
  };

  for (let y = 0; y < PAGE_H; y++) {
    const py = y / 16;
    const py0 = py | 0;
    const fy = py - py0;
    const pRow0 = py0 * pw;
    const pRow1 = pRow0 + pw;
    const rowOff = y * PAGE_W;

    for (let x = 0; x < PAGE_W; x++) {
      const idx = rowOff + x;
      const mVal = mask[idx];
      const o = idx * 4;

      if (mVal > 0) {
        const px = x / 16;
        const px0 = px | 0;
        const fx = px - px0;
        const pTop = patches[pRow0 + px0] + (patches[pRow0 + px0 + 1] - patches[pRow0 + px0]) * fx;
        const pBot = patches[pRow1 + px0] + (patches[pRow1 + px0 + 1] - patches[pRow1 + px0]) * fx;
        const pMod = pTop + (pBot - pTop) * fy;
        const grain = 0.94 + 0.10 * nextRand();
        const a = Math.min(1.0, gammaLut[mVal] * pMod * grain);
        const inv = 1.0 - a;
        data[o] = Math.round(data[o] * inv + ir * a);
        data[o + 1] = Math.round(data[o + 1] * inv + ig * a);
        data[o + 2] = Math.round(data[o + 2] * inv + ib * a);
      }

      // Faint paper grain across page
      const gn = ((nextRand() - 0.5) * 6) | 0;
      if (gn !== 0) {
        data[o] = Math.max(0, Math.min(255, data[o] + gn));
        data[o + 1] = Math.max(0, Math.min(255, data[o + 1] + gn));
        data[o + 2] = Math.max(0, Math.min(255, data[o + 2] + gn));
      }
    }
  }
  ctx.putImageData(img, 0, 0);

  // Subtle ink softening + optional phone-scan tilt & uneven light
  const out = new OffscreenCanvas(PAGE_W, PAGE_H);
  const octx = out.getContext('2d');
  octx.fillStyle = `rgb(${bgRgb[0]},${bgRgb[1]},${bgRgb[2]})`;
  octx.fillRect(0, 0, PAGE_W, PAGE_H);

  octx.save();
  octx.filter = 'blur(0.35px)';
  if (scanRng && scanStrength > 0) {
    const tiltRad = (scanRng.gauss(0, 0.35 * scanStrength) * Math.PI) / 180;
    octx.translate(PAGE_W / 2, PAGE_H / 2);
    octx.rotate(tiltRad);
    octx.drawImage(paperCanvas, -PAGE_W / 2, -PAGE_H / 2);
  } else {
    octx.drawImage(paperCanvas, 0, 0);
  }
  octx.restore();

  if (scanRng && scanStrength > 0) {
    // Uneven directional light ramp
    const dim = 0.095 * scanStrength;
    const lc = new OffscreenCanvas(3, 3);
    const lctx = lc.getContext('2d');
    const ld = lctx.createImageData(3, 3);
    for (let i = 0; i < 9; i++) {
      const v = Math.round(255 * scanRng.uniform(1 - dim, 1.0));
      ld.data[i * 4] = v;
      ld.data[i * 4 + 1] = v;
      ld.data[i * 4 + 2] = v;
      ld.data[i * 4 + 3] = 255;
    }
    lctx.putImageData(ld, 0, 0);

    octx.save();
    octx.globalCompositeOperation = 'multiply';
    octx.imageSmoothingEnabled = true;
    octx.imageSmoothingQuality = 'high';
    octx.drawImage(lc, 0, 0, PAGE_W, PAGE_H);

    // Subtle corner vignette
    const grad = octx.createRadialGradient(
      PAGE_W / 2, PAGE_H / 2, PAGE_W * 0.28,
      PAGE_W / 2, PAGE_H / 2, Math.hypot(PAGE_W, PAGE_H) * 0.56
    );
    const cornerDark = Math.round(255 * (1 - 0.075 * scanStrength));
    grad.addColorStop(0, 'rgb(255,255,255)');
    grad.addColorStop(1, `rgb(${cornerDark},${cornerDark},${cornerDark})`);
    octx.fillStyle = grad;
    octx.fillRect(0, 0, PAGE_W, PAGE_H);
    octx.restore();
  }

  return out;
}

let activeJobId = 0;

async function handleRender(jobId, payload) {
  const t0 = performance.now();
  const { text, options, seed, habitSeed, useCustomFont } = payload;
  const o = { ...DEFAULT_OPTIONS, ...options };
  const activeCustom = (useCustomFont && customFontEntry && customFontEntry.cmap.size > 0) ? customFontEntry : null;

  const blocks = parseMarkup(text || '');
  if (!blocks.some(([k]) => k !== 'blank')) {
    self.postMessage({ type: 'done', jobId, pages: [], missing: [], elapsedMs: 0 });
    return;
  }

  const level = Math.max(1, Math.min(10, Math.round(Number(o.level || 2))));
  const baseMess = LEVEL_MESS[level] || 2.0;
  const slipRate = ((Number(o.slips) || 0) * (0.5 + 0.25 * level)) / 100;

  // Lazy-load only required fonts in parallel: active Latin + active Chinese first.
  // Fallback and cursive companion fonts are fetched only when actually needed.
  const mainLatin = o.font;
  const mainZh = o.zhFont;
  const loaded = new Map();

  self.postMessage({ type: 'status', jobId, phase: 'fonts' });
  const initialFiles = [...new Set([mainLatin, mainZh])];
  const initialEntries = await Promise.all(initialFiles.map((fn) => ensureFontLoaded(fn)));
  if (jobId !== activeJobId) return;
  initialEntries.forEach((entry) => loaded.set(entry.filename, entry));

  // Check if any visible character requires fallback fonts, or if high messiness needs cursive companion
  const visibleChars = collectVisibleChars(blocks);
  const initialCovered = new Set();
  for (const entry of loaded.values()) {
    for (const cp of entry.cmap) initialCovered.add(cp);
  }
  const hasUncoveredLatin = visibleChars.some((c) => !isCjk(c) && !initialCovered.has(c.codePointAt(0)));
  const hasUncoveredCjk = visibleChars.some((c) => isCjk(c) && !initialCovered.has(c.codePointAt(0)));
  const needCursive = baseMess > 3.0 && Boolean(CJK_CURSIVE_MAP[mainZh]);

  const extraFiles = new Set();
  if (hasUncoveredLatin) {
    for (const fn of FALLBACK_LATIN_FONTS) if (!loaded.has(fn)) extraFiles.add(fn);
  }
  if (hasUncoveredCjk) {
    for (const z of ZH_FONTS) if (!loaded.has(z.file)) extraFiles.add(z.file);
  }
  if (needCursive && !loaded.has(CJK_CURSIVE_MAP[mainZh])) {
    extraFiles.add(CJK_CURSIVE_MAP[mainZh]);
  }
  if (extraFiles.size > 0) {
    const extraEntries = await Promise.all([...extraFiles].map((fn) => ensureFontLoaded(fn)));
    if (jobId !== activeJobId) return;
    extraEntries.forEach((entry) => loaded.set(entry.filename, entry));
  }

  const latinFiles = [mainLatin, ...FALLBACK_LATIN_FONTS.filter((f) => f !== mainLatin && loaded.has(f))];
  const zhFiles = [mainZh, ...ZH_FONTS.map((z) => z.file).filter((f) => f !== mainZh && loaded.has(f))];
  const cursiveFile = (needCursive && loaded.has(CJK_CURSIVE_MAP[mainZh])) ? CJK_CURSIVE_MAP[mainZh] : null;

  // Detect characters missing from loaded bundled fonts (will use browser system fallback)
  const covered = new Set();
  if (activeCustom) {
    for (const cp of activeCustom.cmap) covered.add(cp);
  }
  for (const entry of loaded.values()) {
    for (const cp of entry.cmap) covered.add(cp);
  }
  const missing = visibleChars.filter((c) => !covered.has(c.codePointAt(0))).sort();

  const spec = PAPER_MAP[o.paper] || PAPER_MAP.lined;
  const xh = spec.xhMm * MM;
  const left = spec.marginMm * MM + 3 * MM;
  const right = PAGE_W - 12 * MM;
  const lift = o.paper === 'fourline' ? 0.02 * xh : 0.06 * xh;

  const rng = new Rng(seed || 7);
  const scanRng = o.scan > 0 ? new Rng((seed || 7) + 1) : null;
  const inkRgb = inkColorRgb(o.ink);

  const latinFaces = latinFiles.map((fn) => new Face(loaded.get(fn), xh * o.size, false));
  const cjkFaces = zhFiles.map((fn) => new Face(loaded.get(fn), xh * o.size, true));
  if (activeCustom) {
    latinFaces.unshift(new Face(activeCustom, xh * o.size, false));
    cjkFaces.unshift(new Face(activeCustom, xh * o.size, true));
  }
  const cursiveFace = cursiveFile ? new Face(loaded.get(cursiveFile), xh * o.size, true) : null;
  const fallbackCjk = new Face(
    { filename: '__system__', family: 'KaiTi', cmap: new Set() },
    xh * o.size, true, true
  );

  const writer = new Writer(latinFaces, cjkFaces, cursiveFace, fallbackCjk, xh * o.size, rng, {
    mess: baseMess,
    habitSeed,
    slant: o.slant,
    pressure: o.pressure,
    letterGap: o.letterGap,
    wordGap: o.wordGap,
  });

  // Flow blocks into wrapped ruled lines
  const flowedLines = [];
  for (const [kind, bText, indent, firstRaw] of blocks) {
    if (kind === 'blank') {
      flowedLines.push(['blank', [], 0]);
      continue;
    }
    const width = right - left - indent;
    let words = tokenize(bText);
    let first = firstRaw;
    if (first && words.length) {
      const firstClean = words[0].replace(new RegExp(`^[${SLIP}${INS}]+`), '');
      if (firstClean && isCjk([...firstClean][0])) {
        first = 2 * writer.cjkWidth();
      }
    }
    if (kind === 'p' && slipRate > 0) {
      words = addSlips(words, writer.rng, slipRate, writer.mess);
    }
    const wrapped = writer.wrap(words, width - first, width);
    wrapped.forEach((lineWords, idx) => {
      flowedLines.push([kind, lineWords, indent + (idx === 0 ? first : 0)]);
    });
  }

  const pagesOut = [];
  let paper = null;
  let ink = null;
  let rowIdx = 0;

  const previewCanvas = new OffscreenCanvas(960, Math.round((960 * PAGE_H) / PAGE_W));
  const previewCtx = previewCanvas.getContext('2d');

  async function flushPage() {
    const finished = finishPage(paper.canvas, ink, inkRgb, o.scan, paper.bg, scanRng);
    const fullJpegBlob = await finished.convertToBlob({ type: 'image/jpeg', quality: 0.92 });
    previewCtx.drawImage(finished, 0, 0, previewCanvas.width, previewCanvas.height);
    const previewBlob = await previewCanvas.convertToBlob({ type: 'image/jpeg', quality: 0.86 });

    const jpegBuf = await fullJpegBlob.arrayBuffer();
    const previewBuf = await previewBlob.arrayBuffer();

    const pageIndex = pagesOut.length;
    pagesOut.push({ jpegBuf, previewBuf, width: PAGE_W, height: PAGE_H });
    self.postMessage({
      type: 'page',
      jobId,
      pageIndex,
      width: PAGE_W,
      height: PAGE_H,
      previewBuf,
      jpegBuf,
    }, [previewBuf, jpegBuf]);
  }

  for (let i = 0; i < flowedLines.length; i++) {
    if (jobId !== activeJobId) return;
    const [kind, words, offset] = flowedLines[i];
    if (!paper || rowIdx >= paper.rows.length) {
      if (paper) await flushPage();
      if (jobId !== activeJobId) return;
      paper = makePaper(o.paper, o.texture, rng);
      ink = new Ink(PAGE_W, PAGE_H);
      rowIdx = 0;
      if (kind === 'blank') continue;
    }
    if (words.length) {
      writer.setMess(baseMess * (1 + (0.3 * i) / Math.max(1, flowedLines.length)));
      const x = left + offset + rng.gauss(0, 0.12 * xh) * Math.min(writer.mess, 5.0);
      const base = paper.rows[rowIdx] - (lift + rng.gauss(0, 0.03 * xh) * Math.min(writer.mess, 4.0));
      const endX = writer.writeLine(ink, words, x, base, right);
      if (kind === 'h') writer.underline(ink, x, endX, base + 0.5 * writer.xh);
    }
    rowIdx++;
  }

  if (paper && jobId === activeJobId) {
    await flushPage();
  }

  if (jobId === activeJobId) {
    self.postMessage({
      type: 'done',
      jobId,
      pageCount: pagesOut.length,
      missing,
      elapsedMs: Math.round(performance.now() - t0),
    });
  }
}

self.addEventListener('message', (e) => {
  const msg = e.data || {};
  if (msg.type === 'setCustomFont') {
    setCustomFont(msg.id, msg.name, msg.buffer)
      .then(() => {
        self.postMessage({
          type: 'customFontReady',
          id: msg.id,
          glyphCount: customFontEntry ? customFontEntry.cmap.size : 0,
        });
      })
      .catch((err) => {
        self.postMessage({ type: 'error', jobId: activeJobId, message: err?.message || String(err) });
      });
  } else if (msg.type === 'render') {
    activeJobId = msg.jobId;
    handleRender(msg.jobId, msg).catch((err) => {
      if (msg.jobId === activeJobId) {
        self.postMessage({ type: 'error', jobId: msg.jobId, message: err?.message || String(err) });
      }
    });
  } else if (msg.type === 'cancel') {
    activeJobId = -1;
  }
});

// Signal readiness after module imports complete (essential inside opaque-origin blob Worker shims)
self.postMessage({ type: 'ready' });
