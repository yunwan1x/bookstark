// Personal Handwriting Font Store: manages captured glyph contours, compiles .ttf via opentype.js,
// imports external .ttf fonts, persists locally (localStorage) and syncs with BookStark.files WebDAV.

import * as opentype from './opentype/opentype.module.js';
import { parseTtfCmap } from './ttf-cmap.js';
import { compileTtfBuffer } from './vectorize.js';

const LOCAL_KEY = 'bookstark.handwrite.myfont.v2';
const WEBDAV_META_PATH = 'handwrite/my-fonts/profile.json';
const WEBDAV_TTF_PATH = 'handwrite/my-fonts/my-handwriting.ttf';

export class MyFontStore {
  constructor() {
    this.profileName = '我的日常圆珠笔';
    this.enabled = false;
    this.normalizeSize = true;
    this.customChars = [];
    // Map<ch, { contours, advanceWidth, source: 'pad'|'scan', updatedAt }>
    this.glyphs = new Map();
    // Optional external imported .ttf ArrayBuffer
    this.externalTtf = null; // { name, buffer: Uint8Array, cmap: Set<number> }
    this.compiledTtf = null; // ArrayBuffer
    this.compiledVersion = 0;
    this.webdavSyncedAt = null;
    this._previewFaceName = null;
  }

  loadLocal() {
    try {
      const raw = localStorage.getItem(LOCAL_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (!data || typeof data !== 'object') return;
      if (typeof data.profileName === 'string' && data.profileName.trim()) {
        this.profileName = data.profileName.trim().slice(0, 32);
      }
      this.enabled = Boolean(data.enabled);
      this.normalizeSize = data.normalizeSize !== false;
      if (Array.isArray(data.customChars)) {
        this.customChars = data.customChars.filter((c) => typeof c === 'string' && c.length > 0).slice(0, 200);
      }
      if (data.glyphs && typeof data.glyphs === 'object') {
        this.glyphs.clear();
        for (const [ch, g] of Object.entries(data.glyphs)) {
          if (g && Array.isArray(g.contours) && g.contours.length > 0) {
            this.glyphs.set(ch, g);
          }
        }
      }
    } catch {
      // ignore corrupted local cache
    }
  }

  saveLocal() {
    try {
      const obj = {};
      for (const [ch, g] of this.glyphs.entries()) obj[ch] = g;
      localStorage.setItem(LOCAL_KEY, JSON.stringify({
        profileName: this.profileName,
        enabled: this.enabled,
        normalizeSize: this.normalizeSize,
        customChars: this.customChars,
        glyphs: obj,
      }));
    } catch {
      // ignore quota error
    }
  }

  hasAnyGlyphs() {
    return this.glyphs.size > 0 || (this.externalTtf !== null && this.externalTtf.cmap.size > 0);
  }

  getCollectedSet() {
    const set = new Set();
    if (this.externalTtf) {
      for (const cp of this.externalTtf.cmap) {
        if (cp <= 0xFFFF) set.add(String.fromCodePoint(cp));
      }
    }
    for (const ch of this.glyphs.keys()) set.add(ch);
    return set;
  }

  getStats() {
    const set = this.getCollectedSet();
    let zh = 0;
    let latin = 0;
    for (const ch of set) {
      const cp = ch.codePointAt(0);
      if (cp >= 0x4E00 && cp <= 0x9FFF) zh++;
      else latin++;
    }
    return {
      total: set.size,
      zh,
      latin,
      capturedCount: this.glyphs.size,
      externalName: this.externalTtf?.name || null,
    };
  }

  setGlyph(ch, glyphData) {
    if (!ch || !glyphData?.contours?.length) return;
    this.glyphs.set(ch, {
      contours: glyphData.contours,
      advanceWidth: glyphData.advanceWidth,
      source: glyphData.source || 'pad',
      updatedAt: Date.now(),
    });
    this.compiledTtf = null;
    this.saveLocal();
  }

  removeGlyph(ch) {
    if (this.glyphs.delete(ch)) {
      this.compiledTtf = null;
      this.saveLocal();
    }
  }

  clearCaptured() {
    this.glyphs.clear();
    this.compiledTtf = null;
    if (!this.externalTtf) this.enabled = false;
    this.saveLocal();
  }

  importExternalTtf(name, arrayBuffer) {
    const bytes = new Uint8Array(arrayBuffer);
    const cmap = parseTtfCmap(bytes);
    if (cmap.size === 0) throw new Error('Invalid or empty TTF font file');
    this.externalTtf = { name: name.replace(/\.ttf$/i, ''), buffer: bytes, cmap };
    this.enabled = true;
    this.compiledTtf = null;
    this.saveLocal();
    return cmap.size;
  }

  clearExternalTtf() {
    this.externalTtf = null;
    this.compiledTtf = null;
    if (this.glyphs.size === 0) this.enabled = false;
    this.saveLocal();
  }

  addCustomChars(text) {
    let added = 0;
    for (const ch of String(text || '')) {
      if (!ch || /\s/.test(ch)) continue;
      if (!this.customChars.includes(ch)) {
        this.customChars.push(ch);
        added++;
      }
    }
    if (added > 0) this.saveLocal();
    return added;
  }

  /**
   * Pure read-only TTF compilation for an ephemeral glyph map (e.g. "Export this page .ttf")
   * without mutating store glyphs, enabled state, or localStorage.
   */
  compileEphemeralTtf(glyphMap, familyName = 'BookStarkPageHand') {
    if (!glyphMap || glyphMap.size === 0) return null;
    return compileTtfBuffer(opentype, { familyName, glyphMap });
  }

  /**
   * Returns a standard TrueType (.ttf) ArrayBuffer representing the active custom font.
   * If captured glyphs exist, compiles them via opentype.js; otherwise uses imported external .ttf.
   */
  compileActiveTtf() {
    if (this.compiledTtf) return this.compiledTtf;
    if (this.glyphs.size > 0) {
      this.compiledTtf = compileTtfBuffer(opentype, {
        familyName: 'BookStarkMyHand',
        glyphMap: this.glyphs,
      });
      this.compiledVersion++;
      return this.compiledTtf;
    }
    if (this.externalTtf) {
      this.compiledTtf = this.externalTtf.buffer.slice().buffer;
      this.compiledVersion++;
      return this.compiledTtf;
    }
    return null;
  }

  /**
   * Register the compiled font in document.fonts for live in-sentence preview strip.
   */
  async registerDocumentPreviewFont() {
    const buf = this.compileActiveTtf();
    if (!buf) return null;
    const family = `HWLivePreview_${this.compiledVersion}`;
    try {
      const face = new FontFace(family, buf.slice(0));
      await face.load();
      document.fonts.add(face);
      this._previewFaceName = family;
      return family;
    } catch {
      return null;
    }
  }

  async syncToBookStark() {
    if (!window.BookStark?.files?.write) {
      throw new Error('NO_BOOKSTARK_BRIDGE');
    }
    const ttfBuf = this.compileActiveTtf();
    if (!ttfBuf) throw new Error('NO_GLYPHS');

    const obj = {};
    for (const [ch, g] of this.glyphs.entries()) obj[ch] = g;
    const metaJson = JSON.stringify({
      profileName: this.profileName,
      normalizeSize: this.normalizeSize,
      customChars: this.customChars,
      glyphs: obj,
      updatedAt: Date.now(),
    });
    await window.BookStark.files.write(WEBDAV_META_PATH, new TextEncoder().encode(metaJson));
    await window.BookStark.files.write(WEBDAV_TTF_PATH, new Uint8Array(ttfBuf));
    this.webdavSyncedAt = Date.now();
    return { metaPath: WEBDAV_META_PATH, ttfPath: WEBDAV_TTF_PATH };
  }

  async tryLoadFromBookStark() {
    if (!window.BookStark?.files?.read) return false;
    try {
      const bytes = await window.BookStark.files.read(WEBDAV_META_PATH);
      if (!bytes || !bytes.byteLength) return false;
      const data = JSON.parse(new TextDecoder('utf-8').decode(bytes));
      if (data && data.glyphs && typeof data.glyphs === 'object') {
        for (const [ch, g] of Object.entries(data.glyphs)) {
          if (!this.glyphs.has(ch) && g && Array.isArray(g.contours) && g.contours.length > 0) {
            this.glyphs.set(ch, g);
          }
        }
        if (data.profileName) this.profileName = data.profileName;
        this.compiledTtf = null;
        this.webdavSyncedAt = data.updatedAt || Date.now();
        this.saveLocal();
        return this.glyphs.size > 0;
      }
    } catch {
      // No synced profile yet — silent fallback
    }
    return false;
  }
}
