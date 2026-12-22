// Tab 3 "My Font Studio" controller:
// - Channel A: Pressure-sensitive screen handwriting collector with Tianzige grid & live sentence check
// - Channel B: Printable A4 template PDF export + photo auto-perspective dewarp & cell slicer

import { computeDocCoverage, getPackChars } from './font-packs.js';
import { t } from './i18n.js';
import { buildPdfFromJpegs } from './pdf-export.js';
import {
  CELLS_PER_PAGE, SHEET_H, SHEET_W, TEMPLATE_COLS, TEMPLATE_ROWS,
  GRID_LEFT, GRID_TOP, GRID_RIGHT, GRID_BOTTOM,
  detectCornerMarkers, drawTemplatePage, sliceTemplateCells, warpTemplateSheet,
} from './template-scan.js';
import { vectorizeGlyphMask } from './vectorize.js';

const $ = (id) => document.getElementById(id);

const PEN_WIDTHS = { thin: 8.5, medium: 12.5, thick: 17.5 };

function contoursToMiniSvg(contours, advanceWidth) {
  if (!contours || !contours.length) return '';
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const ring of contours) {
    for (const [x, y] of ring) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  if (!Number.isFinite(minX)) return '';
  const pad = 60;
  const vbW = Math.max(200, (maxX - minX) + pad * 2);
  const vbH = Math.max(200, (maxY - minY) + pad * 2);
  const size = Math.max(vbW, vbH, 680);
  const ox = (minX + maxX) / 2 - size / 2;
  const oy = (minY + maxY) / 2 - size / 2;

  const dParts = [];
  for (const ring of contours) {
    if (ring.length < 3) continue;
    // Flip Y back for SVG (Y down)
    const pts = ring.map(([x, y]) => [x - ox, size - (y - oy)]);
    const n = pts.length;
    const mx0 = ((pts[n - 1][0] + pts[0][0]) / 2).toFixed(1);
    const my0 = ((pts[n - 1][1] + pts[0][1]) / 2).toFixed(1);
    let d = `M${mx0} ${my0}`;
    for (let i = 0; i < n; i++) {
      const c = pts[i];
      const nxt = pts[(i + 1) % n];
      const mx = ((c[0] + nxt[0]) / 2).toFixed(1);
      const my = ((c[1] + nxt[1]) / 2).toFixed(1);
      d += `Q${c[0].toFixed(1)} ${c[1].toFixed(1)} ${mx} ${my}`;
    }
    d += 'Z';
    dParts.push(d);
  }
  return `<svg viewBox="0 0 ${size.toFixed(0)} ${size.toFixed(0)}" aria-hidden="true"><path d="${dParts.join(' ')}" fill="currentColor" fill-rule="nonzero"/></svg>`;
}

export class FontStudioController {
  constructor({ store, getDocText, getLang, showToast, onFontApplied, onSwitchToPreview, triggerDownload }) {
    this.store = store;
    this.getDocText = getDocText;
    this.getLang = getLang;
    this.showToast = showToast;
    this.onFontApplied = onFontApplied;
    this.onSwitchToPreview = onSwitchToPreview;
    this.triggerDownload = triggerDownload;

    this.channel = 'pad'; // 'pad' | 'scan'
    this.packId = 'doc'; // 'doc' | 'latin' | 'zh100' | 'signature'
    this.onlyMissing = false;
    this.currentChar = '';
    this.ghostVisible = true;
    this.penSizeKey = 'medium';

    // Drawing state on pad canvas (internal 348x348 CSS, 2x backing = 696x696)
    this.strokes = []; // Array<Array<{ x, y, w }>>
    this.activeStroke = null;
    this.isDrawing = false;

    // Scan channel state (isolated per pack + page + character signature)
    this.scanPageIndex = 0;
    this.scanThreshold = 62;
    this.scanPageCache = new Map(); // pageKey -> { sourceImg, corners, detectedCount }
    this.scanRequests = new Map();  // pageKey -> newest pending request
    this.scanActiveKey = '';
    this.scanSourceImg = null; // { rgba, width, height, canvas }
    this.scanCorners = null;   // [[x,y], [x,y], [x,y], [x,y]] in source image coords
    this.scanDetectedCount = 0;
    this.scanExtracted = [];   // sliceTemplateCells output
    this.draggingCorner = -1;

    this._bindDom();
    this._initPadCanvas();
  }

  _bindDom() {
    // Channel switcher
    document.querySelectorAll('[data-studio-channel]').forEach((btn) => {
      btn.addEventListener('click', () => this.setChannel(btn.dataset.studioChannel));
    });

    // Pack tabs
    document.querySelectorAll('[data-pack]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.packId = btn.dataset.pack;
        this.scanPageIndex = 0;
        this.onlyMissing = false;
        this._pickFirstChar();
        this._syncScanPageState();
        this.refresh();
      });
    });

    // Filter only missing toggle
    $('btnToggleOnlyMissing').addEventListener('click', () => {
      this.onlyMissing = !this.onlyMissing;
      this.refresh();
    });

    // Add custom chars inline
    $('btnToggleCustomAdd').addEventListener('click', () => {
      const box = $('customAddBox');
      box.classList.toggle('hidden');
      if (!box.classList.contains('hidden')) $('customCharInput').focus();
    });
    $('btnConfirmCustomChars').addEventListener('click', () => {
      const raw = $('customCharInput').value.trim();
      if (!raw) return;
      const added = this.store.addCustomChars(raw);
      $('customCharInput').value = '';
      $('customAddBox').classList.add('hidden');
      this.packId = 'signature';
      this.currentChar = [...raw.replace(/\s+/g, '')][0] || this.currentChar;
      this.refresh();
      this.showToast(t(this.getLang(), 'toastAddedChars', { n: added }));
    });

    // Pad controls
    $('btnPadGhost').addEventListener('click', () => {
      this.ghostVisible = !this.ghostVisible;
      $('padGhostChar').classList.toggle('hidden', !this.ghostVisible);
      this._updatePadControlLabels();
    });
    $('btnPadUndo').addEventListener('click', () => {
      if (this.strokes.length) {
        this.strokes.pop();
        this._redrawPad();
      }
    });
    $('btnPadClear').addEventListener('click', () => {
      this.strokes = [];
      this._redrawPad();
    });
    $('btnPadPenSize').addEventListener('click', () => {
      const order = ['thin', 'medium', 'thick'];
      this.penSizeKey = order[(order.indexOf(this.penSizeKey) + 1) % order.length];
      this._updatePadControlLabels();
    });
    $('btnPadSkip').addEventListener('click', () => this._advanceChar(1));
    $('btnPadSaveNext').addEventListener('click', () => this.saveCurrentPadGlyph(true));

    // Profile name & toggles
    $('profileNameInput').addEventListener('change', (e) => {
      const v = e.target.value.trim().slice(0, 32);
      if (v) {
        this.store.profileName = v;
        this.store.saveLocal();
        this.onFontApplied(false);
      } else {
        e.target.value = this.store.profileName;
      }
    });
    $('chkNormalizeSize').addEventListener('change', (e) => {
      this.store.normalizeSize = e.target.checked;
      this.store.saveLocal();
    });

    // Compile / Export / Sync / Import TTF actions
    $('btnStudioCompileApply').addEventListener('click', () => this.applyToPreview(true));
    $('btnStudioExportTtf').addEventListener('click', () => this.exportTtf());
    $('btnStudioSyncBookStark').addEventListener('click', () => this.syncBookStark());

    // Scan channel controls
    $('btnDownloadTemplatePdf').addEventListener('click', () => this.downloadTemplatePdf());
    $('btnUploadScanPhoto').addEventListener('click', () => $('scanFileInput').click());
    $('scanFileInput').addEventListener('change', (e) => {
      if (e.target.files?.[0]) this.loadScanImageFile(e.target.files[0]);
      e.target.value = '';
    });
    $('btnLoadDemoScan').addEventListener('click', () => this.loadSimulatedDemoPhoto());
    $('scanThresholdRange').addEventListener('input', (e) => {
      this.scanThreshold = Number(e.target.value);
      $('scanThresholdVal').textContent = `${this.scanThreshold}%`;
      if (this.scanSourceImg) this._runScanSlice();
    });
    $('btnScanPrevPage').addEventListener('click', () => {
      if (this.scanPageIndex > 0) {
        this.scanPageIndex--;
        this._refreshScanPageHeader();
        this._syncScanPageState();
      }
    });
    $('btnScanNextPage').addEventListener('click', () => {
      const total = this._getScanTotalPages();
      if (this.scanPageIndex < total - 1) {
        this.scanPageIndex++;
        this._refreshScanPageHeader();
        this._syncScanPageState();
      }
    });
    $('btnScanResetCorners').addEventListener('click', () => {
      if (!this.scanSourceImg) return;
      const { corners, detectedCount } = detectCornerMarkers(
        this.scanSourceImg.rgba, this.scanSourceImg.width, this.scanSourceImg.height
      );
      this.scanCorners = corners;
      this.scanDetectedCount = detectedCount;
      this._saveScanPageCache();
      this._runScanSlice();
    });
    $('btnScanCommitAll').addEventListener('click', () => this.commitScannedGlyphs(true));
    $('btnScanExportPageTtf').addEventListener('click', () => this.exportScannedPageTtf());
    $('btnScanFixWarn').addEventListener('click', () => {
      const bad = this.scanExtracted.find((x) => x.status === 'warn' || x.status === 'empty');
      if (bad) {
        this.currentChar = bad.ch;
        this.setChannel('pad');
        this.refresh();
      }
    });

    // Interactive corner dragging on scan overlay canvas
    this._bindScanCornerDrag();
  }

  _initPadCanvas() {
    const canvas = $('padCanvas');
    const getPos = (e) => {
      const rect = canvas.getBoundingClientRect();
      const scaleX = canvas.width / rect.width;
      const scaleY = canvas.height / rect.height;
      return {
        x: (e.clientX - rect.left) * scaleX,
        y: (e.clientY - rect.top) * scaleY,
        p: e.pressure && e.pressure > 0 ? e.pressure : 0.5,
        t: performance.now(),
      };
    };

    canvas.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      canvas.setPointerCapture(e.pointerId);
      const pt = getPos(e);
      const baseW = PEN_WIDTHS[this.penSizeKey] * 2; // 2x backing canvas
      const w = baseW * (0.72 + pt.p * 0.55);
      this.activeStroke = [{ x: pt.x, y: pt.y, w, t: pt.t }];
      this.strokes.push(this.activeStroke);
      this.isDrawing = true;
      this._redrawPad();
    });

    canvas.addEventListener('pointermove', (e) => {
      if (!this.isDrawing || !this.activeStroke) return;
      e.preventDefault();
      const pt = getPos(e);
      const prev = this.activeStroke[this.activeStroke.length - 1];
      const dist = Math.hypot(pt.x - prev.x, pt.y - prev.y);
      if (dist < 2.2) return;
      const dt = Math.max(4, pt.t - prev.t);
      const speed = dist / dt; // px/ms
      const baseW = PEN_WIDTHS[this.penSizeKey] * 2;
      // Fast strokes thin out slightly like a real ballpoint/fountain pen
      const speedMod = Math.max(0.62, Math.min(1.15, 1.08 - speed * 0.14));
      const pMod = e.pointerType === 'pen' ? (0.55 + pt.p * 0.85) : 1.0;
      const w = prev.w * 0.45 + (baseW * speedMod * pMod) * 0.55;
      this.activeStroke.push({ x: pt.x, y: pt.y, w, t: pt.t });
      this._redrawPad();
    });

    const endStroke = () => {
      this.isDrawing = false;
      this.activeStroke = null;
      this._updateStrokeMeta();
    };
    canvas.addEventListener('pointerup', endStroke);
    canvas.addEventListener('pointercancel', endStroke);
  }

  _redrawPad() {
    const canvas = $('padCanvas');
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#1c3d8f';
    ctx.strokeStyle = '#1c3d8f';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (const stroke of this.strokes) {
      if (stroke.length === 1) {
        const pt = stroke[0];
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.w / 2, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }
      for (let i = 1; i < stroke.length; i++) {
        const a = stroke[i - 1];
        const b = stroke[i];
        ctx.lineWidth = (a.w + b.w) / 2;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }
    this._updateStrokeMeta();
  }

  _updateStrokeMeta() {
    const lang = this.getLang();
    $('padPenPill').textContent = t(lang, 'padPenPill', { n: this.strokes.length });
  }

  _updatePadControlLabels() {
    const lang = this.getLang();
    $('btnPadGhost').textContent = this.ghostVisible ? t(lang, 'padGhostOn') : t(lang, 'padGhostOff');
    const sizeLabel = t(lang, `penSize_${this.penSizeKey}`);
    $('btnPadPenSize').textContent = `${t(lang, 'padPenLabel')}：${sizeLabel}`;
  }

  setChannel(ch) {
    this.channel = ch === 'scan' ? 'scan' : 'pad';
    document.querySelectorAll('[data-studio-channel]').forEach((btn) => {
      const active = btn.dataset.studioChannel === this.channel;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    $('studioPadMode').classList.toggle('hidden', this.channel !== 'pad');
    $('studioScanMode').classList.toggle('hidden', this.channel !== 'scan');
    if (this.channel === 'scan') {
      this._refreshScanPageHeader();
      this._syncScanPageState();
    }
  }

  openForMissingChars() {
    this.packId = 'doc';
    this.onlyMissing = true;
    this.setChannel('pad');
    this._pickFirstChar();
    this.refresh();
  }

  _getPackList() {
    return getPackChars(this.packId, this.getDocText(), this.store.customChars);
  }

  _pickFirstChar() {
    const list = this._getPackList();
    const collected = this.store.getCollectedSet();
    const firstMissing = list.find((it) => !collected.has(it.ch));
    this.currentChar = (firstMissing || list[0])?.ch || '概';
    this.strokes = [];
    this._redrawPad();
  }

  _advanceChar(delta = 1) {
    const list = this._getFilteredList();
    if (!list.length) return;
    const idx = list.findIndex((it) => it.ch === this.currentChar);
    const nextIdx = idx < 0 ? 0 : (idx + delta + list.length) % list.length;
    this.currentChar = list[nextIdx].ch;
    this.strokes = [];
    this._redrawPad();
    this.refresh();
  }

  _getFilteredList() {
    const list = this._getPackList();
    if (!this.onlyMissing) return list;
    const collected = this.store.getCollectedSet();
    const missing = list.filter((it) => !collected.has(it.ch));
    return missing.length ? missing : list;
  }

  async saveCurrentPadGlyph(advance = true) {
    if (!this.currentChar) return;
    if (!this.strokes.length) {
      this.showToast(t(this.getLang(), 'toastPadEmpty'));
      return;
    }

    // Downsample 696x696 pad canvas to 128x128 binary mask for crisp contour vectorization
    const padCanvas = $('padCanvas');
    const tmp = document.createElement('canvas');
    tmp.width = 128;
    tmp.height = 128;
    const tctx = tmp.getContext('2d', { willReadFrequently: true });
    tctx.drawImage(padCanvas, 0, 0, 128, 128);
    const data = tctx.getImageData(0, 0, 128, 128).data;
    const binary = new Uint8Array(128 * 128);
    for (let i = 0; i < 128 * 128; i++) {
      if (data[i * 4 + 3] > 55) binary[i] = 255;
    }

    const vectorized = vectorizeGlyphMask(binary, 128, 128, this.currentChar, this.store.normalizeSize);
    if (!vectorized.contours.length) {
      this.showToast(t(this.getLang(), 'toastPadEmpty'));
      return;
    }

    this.store.setGlyph(this.currentChar, { ...vectorized, source: 'pad' });
    this.store.enabled = true;
    this.store.saveLocal();

    // Update document preview font & notify main app
    await this.store.registerDocumentPreviewFont();
    this.onFontApplied(false);

    const savedChar = this.currentChar;
    if (advance) {
      const list = this._getFilteredList();
      const collected = this.store.getCollectedSet();
      const idx = list.findIndex((it) => it.ch === savedChar);
      const nextMissing = list.slice(idx + 1).find((it) => !collected.has(it.ch))
        || list.find((it) => !collected.has(it.ch));
      if (nextMissing) {
        this.currentChar = nextMissing.ch;
      } else if (list.length > 1) {
        this.currentChar = list[(idx + 1) % list.length].ch;
      }
      this.strokes = [];
      this._redrawPad();
    }
    this.refresh();
    this.showToast(t(this.getLang(), 'toastGlyphSaved', { ch: savedChar }), 1600);
  }

  async applyToPreview(switchView = true) {
    if (!this.store.hasAnyGlyphs()) {
      this.showToast(t(this.getLang(), 'toastNoCustomGlyphs'));
      return;
    }
    this.store.enabled = true;
    this.store.saveLocal();
    await this.store.registerDocumentPreviewFont();
    this.onFontApplied(true);
    if (switchView) this.onSwitchToPreview();
  }

  exportTtf() {
    const buf = this.store.compileActiveTtf();
    if (!buf) {
      this.showToast(t(this.getLang(), 'toastNoCustomGlyphs'));
      return;
    }
    const safeName = (this.store.profileName || 'my-handwriting').replace(/[\\/:*?"<>|\s]+/g, '_');
    this.triggerDownload(new Blob([buf], { type: 'font/ttf' }), `${safeName}.ttf`);
    this.showToast(t(this.getLang(), 'toastExportedTtf', { name: `${safeName}.ttf` }));
  }

  async syncBookStark() {
    if (!this.store.hasAnyGlyphs()) {
      this.showToast(t(this.getLang(), 'toastNoCustomGlyphs'));
      return;
    }
    try {
      const res = await this.store.syncToBookStark();
      this.refresh();
      this.showToast(t(this.getLang(), 'toastSyncedFont', { path: res.ttfPath }), 3400);
    } catch (err) {
      if (err.message === 'NO_BOOKSTARK_BRIDGE') {
        this.showToast(t(this.getLang(), 'toastNoBookStark'), 3400);
      } else {
        this.showToast(t(this.getLang(), 'toastRenderError', { err: err.message }), 3400);
      }
    }
  }

  // ---- Channel B: Template PDF & Photo Slicing ----

  _getScanTotalPages() {
    const list = this._getPackList();
    return Math.max(1, Math.ceil(list.length / CELLS_PER_PAGE));
  }

  _getScanPageChars() {
    const list = this._getPackList();
    const start = this.scanPageIndex * CELLS_PER_PAGE;
    return list.slice(start, start + CELLS_PER_PAGE).map((x) => x.ch);
  }

  _getScanPageKey(chars = this._getScanPageChars()) {
    return `${this.packId}:${this.scanPageIndex}:${chars.join('')}`;
  }

  _saveScanPageCache() {
    if (!this.scanSourceImg || !this.scanCorners) return;
    const key = this.scanActiveKey;
    if (key !== this._getScanPageKey()) return;
    this.scanPageCache.set(key, {
      sourceImg: this.scanSourceImg,
      corners: this.scanCorners.map((pt) => [...pt]),
      detectedCount: this.scanDetectedCount,
    });
  }

  _clearScanView() {
    this.scanSourceImg = null;
    this.scanCorners = null;
    this.scanDetectedCount = 0;
    this.scanExtracted = [];
    this.draggingCorner = -1;
    $('scanOverlayCanvas').classList.add('hidden');
    $('scanDetectBadge').classList.add('hidden');
    $('scanEmptyHint').classList.remove('hidden');
    $('scanStatusMeta').textContent = '';
    $('scanStatOk').textContent = '0 / 0';
    $('scanStatWarn').textContent = '0';
    $('scanStatSize').textContent = '0 KB';
    $('scanSuccessRate').textContent = '—';
    $('scanExtractGrid').innerHTML = '';
    $('btnScanCommitAll').disabled = true;
    $('btnScanExportPageTtf').disabled = true;
    $('btnScanFixWarn').disabled = true;
  }

  _syncScanPageState() {
    const key = this._getScanPageKey();
    const cached = this.scanPageCache.get(key);
    if (cached) {
      if (key !== this.scanActiveKey || this.scanSourceImg !== cached.sourceImg) {
        this._showScanPage(key, cached, this._extractScanCells(cached.sourceImg, cached.corners));
      } else {
        this._updateScanOutputButtons();
      }
    } else {
      this.scanActiveKey = key;
      this._clearScanView();
    }
  }

  _showScanPage(key, page, extracted) {
    this.scanActiveKey = key;
    this.scanSourceImg = page.sourceImg;
    this.scanCorners = page.corners.map((pt) => [...pt]);
    this.scanDetectedCount = page.detectedCount;
    this.scanExtracted = extracted;
    this.draggingCorner = -1;
    this._drawScanOverlay();
    this._renderScanReview();
  }

  _updateScanOutputButtons(hasOk = this.scanExtracted.some((item) => item.status === 'ok')) {
    const key = this._getScanPageKey();
    const disabled = !hasOk || this.scanActiveKey !== key || this.scanRequests.has(key);
    $('btnScanCommitAll').disabled = disabled;
    $('btnScanExportPageTtf').disabled = disabled;
  }

  _refreshScanPageHeader() {
    const total = this._getScanTotalPages();
    this.scanPageIndex = Math.max(0, Math.min(total - 1, this.scanPageIndex));
    const chars = this._getScanPageChars();
    $('scanPageLabel').textContent = `${this.scanPageIndex + 1} / ${total} (${chars.length} 字)`;
    $('btnScanPrevPage').disabled = this.scanPageIndex <= 0;
    $('btnScanNextPage').disabled = this.scanPageIndex >= total - 1;
  }

  async downloadTemplatePdf() {
    const list = this._getPackList();
    if (!list.length) return;
    const totalPages = Math.max(1, Math.ceil(list.length / CELLS_PER_PAGE));
    const canvas = document.createElement('canvas');
    const pages = [];

    for (let p = 0; p < totalPages; p++) {
      const slice = list.slice(p * CELLS_PER_PAGE, (p + 1) * CELLS_PER_PAGE).map((x) => x.ch);
      drawTemplatePage(canvas, slice, {
        pageNum: p + 1,
        totalPages,
        title: `BookStark 手写采字模板 · ${this.packId === 'latin' ? '英文数字' : '本文专属'}`,
      });
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
      const jpeg = new Uint8Array(await blob.arrayBuffer());
      pages.push({ jpeg, width: SHEET_W, height: SHEET_H });
    }

    const pdfBytes = buildPdfFromJpegs(pages);
    this.triggerDownload(new Blob([pdfBytes], { type: 'application/pdf' }), `handwrite-template-${this.packId}.pdf`);
    this.showToast(t(this.getLang(), 'toastTemplatePdfReady', { pages: totalPages }));
  }

  async _loadScanForPage(readImage, chars = this._getScanPageChars()) {
    // Uploads and demos can both finish after the user changes page or template.
    // Write only to the original page, and let its newest selection win.
    const key = this._getScanPageKey(chars);
    const request = {};
    this.scanRequests.set(key, request);
    const isLatest = () => this.scanRequests.get(key) === request;
    const isViewing = () => this.channel === 'scan' && this._getScanPageKey() === key;
    if (isViewing()) this._updateScanOutputButtons();
    try {
      const sourceImg = await readImage(isLatest);
      if (!sourceImg || !isLatest()) return;
      const { rgba, width, height } = sourceImg;
      const { corners, detectedCount } = detectCornerMarkers(rgba, width, height);
      const page = { sourceImg, corners, detectedCount };
      const show = isViewing();
      // Prepare before replacing the last good photo. Inactive pages only cache the image.
      const extracted = show ? this._extractScanCells(sourceImg, corners, chars) : null;
      this.scanPageCache.set(key, page);
      if (show) {
        this._showScanPage(key, page, extracted);
        this.showToast(t(this.getLang(), 'toastScanDetected', { n: detectedCount }));
      }
    } catch (err) {
      if (isLatest() && isViewing()) {
        this.showToast(t(this.getLang(), 'toastParseError', { err: err?.message || String(err) }));
      }
    } finally {
      if (isLatest()) {
        this.scanRequests.delete(key);
        if (isViewing()) this._updateScanOutputButtons();
      }
    }
  }

  loadScanImageFile(file) {
    return this._loadScanForPage(async (isLatest) => {
      const bmp = await createImageBitmap(file);
      try {
        if (!isLatest()) return null;
        const maxDim = 1400;
        const scale = Math.min(1, maxDim / Math.max(bmp.width, bmp.height));
        const w = Math.max(320, Math.round(bmp.width * scale));
        const h = Math.max(320, Math.round(bmp.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(bmp, 0, 0, w, h);
        return { rgba: ctx.getImageData(0, 0, w, h).data, width: w, height: h, canvas };
      } finally {
        bmp.close();
      }
    });
  }

  /**
   * Generate a realistic slightly-tilted photographed A4 template filled with handwritten glyphs
   * so users can test the full perspective dewarp & auto-slicing flow in one click!
   */
  loadSimulatedDemoPhoto() {
    const chars = this._getScanPageChars();
    const pageNum = this.scanPageIndex + 1;
    const totalPages = this._getScanTotalPages();
    return this._loadScanForPage((isLatest) => this._makeDemoScan(chars, pageNum, totalPages, isLatest), chars);
  }

  async _makeDemoScan(chars, pageNum, totalPages, isLatest) {
    const sheet = document.createElement('canvas');
    drawTemplatePage(sheet, chars, {
      pageNum,
      totalPages,
      title: 'BookStark 手写采字模板（演示样张）',
    });

    // Draw simulated dark pen strokes into each cell on the template
    const sctx = sheet.getContext('2d');
    const cellW = (GRID_RIGHT - GRID_LEFT) / TEMPLATE_COLS;
    const cellH = (GRID_BOTTOM - GRID_TOP) / TEMPLATE_ROWS;
    const gap = 14;
    sctx.fillStyle = '#182b5c';
    sctx.textAlign = 'center';
    sctx.textBaseline = 'middle';

    // Ensure at least one built-in handwriting font is loaded for realistic demo strokes
    try {
      const f = new FontFace('HWDemoLongCang', `url(${new URL('./fonts/LongCang.ttf', import.meta.url).href})`);
      await f.load();
      document.fonts.add(f);
    } catch { /* fallback to system font */ }
    if (!isLatest()) return null;

    for (let idx = 0; idx < chars.length; idx++) {
      const r = Math.floor(idx / TEMPLATE_COLS);
      const c = idx % TEMPLATE_COLS;
      const cx = GRID_LEFT + c * cellW + cellW / 2 + ((idx % 3) - 1) * 4;
      const cy = GRID_TOP + r * cellH + cellH * 0.56 + ((idx % 2) * 3);
      const isZh = chars[idx].codePointAt(0) > 127;
      sctx.save();
      sctx.translate(cx, cy);
      sctx.rotate(((idx % 5) - 2) * 0.03);
      sctx.font = isZh
        ? '116px "HWDemoLongCang", "KaiTi", serif'
        : '112px "HWDemoLongCang", "Georgia", cursive';
      sctx.fillText(chars[idx], 0, 0);
      sctx.restore();
    }

    // Create a simulated tilted phone photo on dark desk background with gentle uneven light
    const pw = 1040;
    const ph = 1400;
    const photo = document.createElement('canvas');
    photo.width = pw;
    photo.height = ph;
    const pctx = photo.getContext('2d', { willReadFrequently: true });
    pctx.fillStyle = '#1e293b';
    pctx.fillRect(0, 0, pw, ph);

    pctx.save();
    pctx.translate(pw / 2, ph / 2);
    pctx.rotate(-0.022); // ~ -1.26 degrees tilt
    pctx.drawImage(sheet, -455, -644, 910, 1288);
    pctx.restore();

    // Soft uneven desk lamp gradient
    const grad = pctx.createLinearGradient(0, 0, pw, ph);
    grad.addColorStop(0, 'rgba(255,255,255,0.03)');
    grad.addColorStop(1, 'rgba(15,23,42,0.12)');
    pctx.fillStyle = grad;
    pctx.fillRect(0, 0, pw, ph);

    return { rgba: pctx.getImageData(0, 0, pw, ph).data, width: pw, height: ph, canvas: photo };
  }

  _extractScanCells(source, corners, chars = this._getScanPageChars()) {
    const warped = warpTemplateSheet(source.rgba, source.width, source.height, corners);
    return sliceTemplateCells(warped, chars, this.scanThreshold);
  }

  _runScanSlice() {
    if (!this.scanSourceImg || !this.scanCorners || this.scanActiveKey !== this._getScanPageKey()) return;
    this.scanExtracted = this._extractScanCells(this.scanSourceImg, this.scanCorners);
    this._drawScanOverlay();
    this._renderScanReview();
  }

  _drawScanOverlay() {
    const canvas = $('scanOverlayCanvas');
    const src = this.scanSourceImg;
    if (!src) return;
    $('scanEmptyHint').classList.add('hidden');
    canvas.classList.remove('hidden');

    canvas.width = src.width;
    canvas.height = src.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(src.canvas, 0, 0);

    // Draw perspective quad & corner handles
    const c = this.scanCorners;
    ctx.save();
    ctx.strokeStyle = '#2563eb';
    ctx.lineWidth = Math.max(3, src.width * 0.004);
    ctx.beginPath();
    ctx.moveTo(c[0][0], c[0][1]);
    ctx.lineTo(c[1][0], c[1][1]);
    ctx.lineTo(c[2][0], c[2][1]);
    ctx.lineTo(c[3][0], c[3][1]);
    ctx.closePath();
    ctx.stroke();

    // Corner handles
    const r = Math.max(10, src.width * 0.014);
    c.forEach(([x, y], idx) => {
      ctx.fillStyle = '#2563eb';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold ${Math.round(r * 1.1)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(idx + 1), x, y);
    });
    ctx.restore();

    const lang = this.getLang();
    $('scanDetectBadge').classList.remove('hidden');
    $('scanDetectBadge').textContent = t(lang, 'scanDetectBadge', {
      markers: this.scanDetectedCount,
      cells: this.scanExtracted.length,
    });
    $('scanStatusMeta').textContent = t(lang, 'scanMarkersInfo', { n: this.scanDetectedCount });
  }

  _renderScanReview() {
    const lang = this.getLang();
    const okCount = this.scanExtracted.filter((x) => x.status === 'ok').length;
    const warnCount = this.scanExtracted.filter((x) => x.status !== 'ok').length;
    const total = this.scanExtracted.length;
    const rate = total ? Math.round((okCount / total) * 100) : 0;

    $('scanStatOk').textContent = `${okCount} / ${total}`;
    $('scanStatWarn').textContent = `${warnCount}`;
    $('scanStatSize').textContent = `~${Math.max(4, Math.round(okCount * 0.9))} KB`;
    $('scanSuccessRate').textContent = t(lang, 'scanRateLabel', { pct: rate });
    this._updateScanOutputButtons(okCount > 0);
    $('btnScanFixWarn').disabled = warnCount === 0;

    const grid = $('scanExtractGrid');
    grid.innerHTML = '';
    for (const item of this.scanExtracted.slice(0, 24)) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `ext-card ${item.status !== 'ok' ? 'is-warn' : ''}`;
      card.title = `${item.ch} (${item.status})`;

      const preview = document.createElement('canvas');
      preview.width = 48;
      preview.height = 48;
      const pctx = preview.getContext('2d');
      const idata = pctx.createImageData(48, 48);
      for (let y = 0; y < 48; y++) {
        const sy = Math.floor((y / 48) * item.height);
        for (let x = 0; x < 48; x++) {
          const sx = Math.floor((x / 48) * item.width);
          const v = item.mask[sy * item.width + sx] > 0;
          const o = (y * 48 + x) * 4;
          idata.data[o] = 15;
          idata.data[o + 1] = 23;
          idata.data[o + 2] = 42;
          idata.data[o + 3] = v ? 255 : 0;
        }
      }
      pctx.putImageData(idata, 0, 0);

      card.innerHTML = `<span class="ext-k">${item.ch}</span><span class="ext-s">${item.status === 'ok' ? '✓' : '!'}</span>`;
      card.insertBefore(preview, card.lastElementChild);
      card.addEventListener('click', () => {
        this.currentChar = item.ch;
        this.setChannel('pad');
        this.refresh();
      });
      grid.appendChild(card);
    }
  }

  _bindScanCornerDrag() {
    const canvas = $('scanOverlayCanvas');
    const toImgCoord = (e) => {
      const rect = canvas.getBoundingClientRect();
      return [
        ((e.clientX - rect.left) / rect.width) * canvas.width,
        ((e.clientY - rect.top) / rect.height) * canvas.height,
      ];
    };
    canvas.addEventListener('pointerdown', (e) => {
      if (!this.scanCorners) return;
      const [x, y] = toImgCoord(e);
      const hitR = Math.max(24, canvas.width * 0.04);
      let idx = -1;
      for (let i = 0; i < 4; i++) {
        if (Math.hypot(this.scanCorners[i][0] - x, this.scanCorners[i][1] - y) <= hitR) {
          idx = i; break;
        }
      }
      if (idx >= 0) {
        this.draggingCorner = idx;
        canvas.setPointerCapture(e.pointerId);
      }
    });
    canvas.addEventListener('pointermove', (e) => {
      if (this.draggingCorner < 0 || !this.scanCorners) return;
      const [x, y] = toImgCoord(e);
      this.scanCorners[this.draggingCorner] = [
        Math.max(0, Math.min(canvas.width, x)),
        Math.max(0, Math.min(canvas.height, y)),
      ];
      this._drawScanOverlay();
    });
    const endDrag = () => {
      if (this.draggingCorner >= 0) {
        this.draggingCorner = -1;
        this._saveScanPageCache();
        this._runScanSlice();
      }
    };
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);
  }

  /**
   * Export only the current scanned page's extracted glyphs as a standalone .ttf
   * without writing to or overwriting the user's local font store.
   */
  exportScannedPageTtf() {
    if (!this.scanSourceImg || this._getScanPageKey() !== this.scanActiveKey || this.scanRequests.has(this.scanActiveKey)) return;
    const valid = this.scanExtracted.filter((x) => x.status === 'ok' || x.status === 'warn');
    if (!valid.length) {
      this.showToast(t(this.getLang(), 'toastNoCustomGlyphs'));
      return;
    }
    const pageGlyphs = new Map();
    for (const item of valid) {
      const vec = vectorizeGlyphMask(item.mask, item.width, item.height, item.ch, this.store.normalizeSize);
      if (vec.contours.length) pageGlyphs.set(item.ch, vec);
    }
    const buf = this.store.compileEphemeralTtf(pageGlyphs, `BookStarkPage${this.scanPageIndex + 1}`);
    if (!buf) {
      this.showToast(t(this.getLang(), 'toastNoCustomGlyphs'));
      return;
    }
    const filename = `handwrite-${this.packId}-page${this.scanPageIndex + 1}.ttf`;
    this.triggerDownload(new Blob([buf], { type: 'font/ttf' }), filename);
    this.showToast(t(this.getLang(), 'toastExportedTtf', { name: filename }));
  }

  async commitScannedGlyphs(goPreview = true) {
    if (!this.scanSourceImg || this._getScanPageKey() !== this.scanActiveKey || this.scanRequests.has(this.scanActiveKey)) return;
    const valid = this.scanExtracted.filter((x) => x.status === 'ok' || x.status === 'warn');
    if (!valid.length) return;
    let added = 0;
    for (const item of valid) {
      const vec = vectorizeGlyphMask(item.mask, item.width, item.height, item.ch, this.store.normalizeSize);
      if (vec.contours.length) {
        this.store.setGlyph(item.ch, { ...vec, source: 'scan' });
        added++;
      }
    }
    this.store.enabled = true;
    this.store.saveLocal();
    await this.store.registerDocumentPreviewFont();
    this.onFontApplied(goPreview);
    this.refresh();

    this.showToast(t(this.getLang(), 'toastScanMerged', { n: added }), 3000);
    if (goPreview) this.onSwitchToPreview();
  }

  // ---- Main UI Refresh ----

  refresh() {
    const lang = this.getLang();
    const docText = this.getDocText();
    const collected = this.store.getCollectedSet();
    const cov = computeDocCoverage(docText, collected);
    const list = this._getFilteredList();

    if (!this.currentChar || !list.some((x) => x.ch === this.currentChar)) {
      this.currentChar = list[0]?.ch || '概';
    }

    // Update pack tabs active state & counts
    document.querySelectorAll('[data-pack]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.pack === this.packId);
    });
    const docPackMeta = $('packDocMeta');
    if (docPackMeta) {
      docPackMeta.textContent = t(lang, 'packDocSub', { n: cov.totalUnique });
    }

    // Coverage card
    $('studioCovPct').textContent = `${cov.pctUnique}% (${cov.coveredUnique} / ${cov.totalUnique})`;
    $('studioCovBar').style.width = `${cov.pctUnique}%`;
    $('studioCovSub').textContent = t(lang, 'studioCovDetail', {
      done: cov.coveredUnique,
      rem: Math.max(0, cov.totalUnique - cov.coveredUnique),
    });
    $('btnToggleOnlyMissing').classList.toggle('is-active', this.onlyMissing);

    // Glyph grid
    const grid = $('studioGlyphGrid');
    grid.innerHTML = '';
    for (const item of list.slice(0, 96)) {
      const btn = document.createElement('button');
      btn.type = 'button';
      const isCur = item.ch === this.currentChar;
      const glyphData = this.store.glyphs.get(item.ch);
      const isDone = Boolean(glyphData) || collected.has(item.ch);
      btn.className = `glyph-cell ${isCur ? 'is-cur' : isDone ? 'is-done' : 'is-todo'}`;
      btn.title = `${item.ch} (${item.count})`;

      if (glyphData) {
        btn.innerHTML = `<span class="glyph-svg">${contoursToMiniSvg(glyphData.contours, glyphData.advanceWidth)}</span><span class="glyph-dot"></span>`;
      } else {
        btn.innerHTML = `<span class="glyph-char">${item.ch}</span><span class="glyph-dot"></span>`;
      }
      btn.addEventListener('click', () => {
        this.currentChar = item.ch;
        this.strokes = [];
        this._redrawPad();
        this.refresh();
      });
      grid.appendChild(btn);
    }

    // Pad header & target char
    const curIndex = Math.max(0, list.findIndex((x) => x.ch === this.currentChar));
    const curItem = list[curIndex] || { ch: this.currentChar, count: 1 };
    const nextItem = list[(curIndex + 1) % Math.max(1, list.length)];
    $('padTargetBadge').textContent = this.currentChar;
    $('padGhostChar').textContent = this.currentChar;
    $('padTargetTitle').textContent = t(lang, 'padTargetTitle', {
      ch: this.currentChar,
      cur: curIndex + 1,
      total: list.length,
    });
    $('padTargetMeta').textContent = t(lang, 'padTargetMeta', { count: curItem.count });
    $('btnPadSaveNext').textContent = nextItem && nextItem.ch !== this.currentChar
      ? t(lang, 'padSaveNextChar', { next: nextItem.ch })
      : t(lang, 'padSaveDone');

    this._updatePadControlLabels();
    this._updateStrokeMeta();

    // Live in-sentence check strip
    this._updateSentencePreview();

    // Right profile summary
    const stats = this.store.getStats();
    $('profileNameInput').value = this.store.profileName;
    $('profileStatsLine').textContent = t(lang, 'profileStatsLine', {
      total: stats.total,
      zh: stats.zh,
      latin: stats.latin,
    });
    $('profileSyncLine').textContent = this.store.webdavSyncedAt
      ? t(lang, 'profileSyncedOk')
      : stats.externalName
        ? t(lang, 'profileExternalLoaded', { name: stats.externalName })
        : t(lang, 'profileLocalOnly');
    $('chkNormalizeSize').checked = this.store.normalizeSize;

    const hasAny = this.store.hasAnyGlyphs();
    $('btnStudioCompileApply').disabled = !hasAny;
    $('btnStudioExportTtf').disabled = !hasAny;
    $('btnStudioSyncBookStark').disabled = !hasAny;

    this._refreshScanPageHeader();
    if (this.channel === 'scan') this._syncScanPageState();
  }

  _updateSentencePreview() {
    const doc = this.getDocText().replace(/\\(frac|sum|hat|bar)\b/g, '').replace(/^#+\s*/gm, '');
    const ch = this.currentChar;
    let snippet = '';
    const idx = doc.indexOf(ch);
    if (idx >= 0) {
      const start = Math.max(0, idx - 6);
      const end = Math.min(doc.length, idx + 12);
      snippet = doc.slice(start, end).replace(/\s+/g, ' ');
    } else {
      snippet = `第三单元 ${ch} 样例 · P(A) = 0.4`;
    }
    const line = $('sentencePreviewLine');
    if (this.store._previewFaceName) {
      line.style.fontFamily = `"${this.store._previewFaceName}", "KaiTi", "STKaiti", serif`;
    }
    const escaped = snippet
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const escCh = ch.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    line.innerHTML = escaped.replace(escCh, `<span class="sent-hl">${escCh}</span>`);
  }
}
