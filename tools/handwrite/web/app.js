// BookStark Handwrite Studio v2.0 — Main UI controller, My Font Studio linkage & Worker orchestrator.

import {
  DEFAULT_OPTIONS, INKS, INK_MAP, LATIN_FONTS, LEVEL_LABELS,
  PAPERS, PAPER_MAP, PRIMARY_INKS, PRIMARY_PAPERS, SAMPLE_TEXT_EN, SAMPLE_TEXT_ZH,
  STYLE_PRESETS, TEXTURES, TEXTURE_MAP, ZH_FONTS,
} from './constants.js';
import { parseDocumentFile } from './doc-parser.js';
import { computeDocCoverage } from './font-packs.js';
import { MyFontStore } from './font-store.js';
import { FontStudioController } from './font-studio.js';
import { detectLang, t } from './i18n.js';
import { cleanCode, codeToSeed, newCode } from './markup.js';
import { buildPdfFromJpegs } from './pdf-export.js';
import { buildZip } from './zip-io.js';

const STORAGE_KEY = 'bookstark.handwrite.state.v1';

const STEP_SPECS = {
  size: { values: [0.85, 0.9, 0.95, 1.0, 1.05, 1.1, 1.15, 1.2], fmt: (v) => `${Math.round(v * 100)}%` },
  slant: { values: [-0.14, -0.09, -0.05, 0.0, 0.05, 0.1, 0.16, 0.22], fmt: (v) => `${v > 0 ? '+' : ''}${Math.round(v * 40)}°` },
  letterGap: { values: [0.85, 0.9, 0.95, 1.0, 1.08, 1.16, 1.25], fmt: (v) => `${v.toFixed(2).replace(/0$/, '')}x` },
  wordGap: { values: [0.8, 0.9, 1.0, 1.12, 1.25, 1.4], fmt: (v) => `${v.toFixed(2).replace(/0$/, '')}x` },
  pressure: { values: [-1, 0, 1] },
  slips: { values: [0, 1.5, 3.5] },
};

const $ = (id) => document.getElementById(id);

const state = {
  lang: detectLang(),
  view: 'preview', // 'preview' | 'editor' | 'studio'
  zoom: 'fit',
  fileName: '',
  text: '',
  options: { ...DEFAULT_OPTIONS },
  code: '',
  seed: 4201,
  pages: [],
  pageIndex: 0,
  missing: [],
  elapsedMs: 0,
  rendering: false,
  previewDirty: false,
  jobId: 0,
  sheetTab: 'common',
  showAllPapers: false,
  showAllInks: false,
};

const fontStore = new MyFontStore();
let fontStudio = null;

let worker = null;
let workerReady = false;
let pendingRenderMsg = null;
let syncedFontVersion = -1;
let renderTimer = null;
let toastTimer = null;
let documentRevision = 0;

function createWorker() {
  workerReady = false;
  syncedFontVersion = -1;
  const active = new Worker(new URL('./render-worker.js', import.meta.url), { type: 'module' });
  worker = active;
  active.addEventListener('message', event => {
    if (worker === active) onWorkerMessage(event);
  });
  active.addEventListener('error', err => {
    if (worker !== active) return;
    active.terminate();
    worker = null;
    workerReady = false;
    renderFailed(err.message || 'Worker error');
  });
}

function pushCustomFontToWorker() {
  if (!worker || !workerReady) return;
  if (!fontStore.hasAnyGlyphs()) {
    if (syncedFontVersion !== 0) {
      worker.postMessage({ type: 'setCustomFont', id: 'none', name: '', buffer: null });
      syncedFontVersion = 0;
    }
    return;
  }
  const buf = fontStore.compileActiveTtf();
  if (!buf) return;
  if (syncedFontVersion === fontStore.compiledVersion) return;
  const copy = buf.slice(0);
  worker.postMessage(
    { type: 'setCustomFont', id: String(fontStore.compiledVersion), name: fontStore.profileName, buffer: copy },
    [copy]
  );
  syncedFontVersion = fontStore.compiledVersion;
}

function loadSavedState() {
  let hasDraft = false;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const saved = JSON.parse(raw);
      if (saved && typeof saved === 'object') {
        if (saved.options) state.options = { ...DEFAULT_OPTIONS, ...saved.options };
        if (saved.code) state.code = cleanCode(saved.code);
        if (typeof saved.seed === 'number' && saved.seed > 0) state.seed = saved.seed;
        if (typeof saved.text === 'string') {
          hasDraft = true;
          state.text = saved.text;
        }
        if (typeof saved.fileName === 'string') state.fileName = saved.fileName;
      }
    }
  } catch { /* ignore storage errors */ }

  if (!state.code) state.code = newCode();
  if (!hasDraft) {
    state.text = state.lang === 'en' ? SAMPLE_TEXT_EN : SAMPLE_TEXT_ZH;
    state.fileName = state.lang === 'en' ? 'Problem_Set_3' : '第三单元概率论作业';
  }
  fontStore.loadLocal();
}

function persistState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      options: state.options,
      code: state.code,
      seed: state.seed,
      text: state.text,
      fileName: state.fileName,
    }));
    $('draftWarning').classList.add('hidden');
  } catch {
    $('draftWarning').classList.remove('hidden');
  }
  try { localStorage.setItem('handwrite.lang', state.lang); } catch { /* optional preference */ }
}

function showToast(msg, ms = 3000) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), ms);
}

function setSpinner(visible, text = '') {
  const sp = $('spinner');
  const img = $('pageImg');
  if (visible) {
    $('spinnerText').textContent = text || t(state.lang, 'writingInit');
    sp.classList.remove('hidden');
    img.classList.add('is-dim');
  } else {
    sp.classList.add('hidden');
    img.classList.remove('is-dim');
  }
}

function clearPages() {
  for (const p of state.pages) {
    if (p.previewUrl) URL.revokeObjectURL(p.previewUrl);
  }
  state.pages = [];
}

function setExportEnabled(enabled) {
  $('btnExportMain').disabled = !enabled;
  $('btnExportMenu').disabled = !enabled;
  if (!enabled && !$('exportMenu').classList.contains('hidden')) closeMenus();
}

function showPage(index) {
  if (!state.pages.length) return;
  state.pageIndex = Math.max(0, Math.min(state.pages.length - 1, index));
  const p = state.pages[state.pageIndex];
  $('pageImg').src = p.previewUrl;
  updatePager();
}

function updatePager() {
  const total = state.pages.length;
  const cur = total ? state.pageIndex + 1 : 0;
  const isMobile = window.matchMedia('(max-width: 768px)').matches;
  $('pageLabel').textContent = isMobile
    ? t(state.lang, 'pageMobileLabel', { cur, total })
    : `${cur} / ${total}`;
  $('btnPrev').disabled = state.pageIndex <= 0;
  $('btnNext').disabled = state.pageIndex >= total - 1;
}

function updateDocStats() {
  const visible = state.text
    .replace(/\\(frac|sum|hat|bar)\b/g, '')
    .replace(/[{}_^#\s]/g, '');
  const chars = visible.length;
  const estPages = state.pages.length || Math.max(1, Math.ceil(chars / 420));
  const pages = state.pages.length || estPages;
  $('docNameLabel').textContent = state.fileName || t(state.lang, 'defaultFileName');
  $('docStatsLabel').textContent = t(state.lang, 'wordCountPages', { chars, pages });
  $('editorStats').textContent = t(state.lang, 'wordCountEst', { chars, pages: estPages });
  updateMyHandCard();
}

function updateMyHandCard() {
  const hasAny = fontStore.hasAnyGlyphs();
  const isZh = state.lang === 'zh';
  const curZh = ZH_FONTS.find((x) => x.file === state.options.zhFont) || ZH_FONTS[0];
  const fallbackName = isZh ? curZh.nameZh : curZh.nameEn;

  $('myHandActive')?.classList.toggle('hidden', !hasAny);

  const cov = computeDocCoverage(state.text, fontStore.getCollectedSet());
  const rem = Math.max(0, cov.totalUnique - cov.coveredUnique);

  if (hasAny) {
    $('mhProfileTitle').textContent = fontStore.profileName;
    const toggleBtn = $('btnToggleMyHand');
    toggleBtn.classList.toggle('is-on', fontStore.enabled);
    toggleBtn.textContent = fontStore.enabled ? t(state.lang, 'myHandActive') : t(state.lang, 'myHandPaused');

    $('mhCovRowText').textContent = t(state.lang, 'myHandCovRow', {
      done: cov.coveredUnique,
      total: cov.totalUnique,
    });
    $('mhCovPct').textContent = `${cov.pctUnique}%`;
    $('mhCovBar').style.width = `${cov.pctUnique}%`;

    $('btnFillMissing').textContent = rem > 0
      ? t(state.lang, 'myHandFillBtn', { n: rem })
      : t(state.lang, 'myHandFullBtn');
  }

  // Stage top active pill & stage toolbar shortcuts
  const pill = $('activeMyFontPill');
  const compareBtn = $('btnCompareBuiltIn');
  if (hasAny && fontStore.enabled) {
    pill.textContent = t(state.lang, 'myHandPillActive', {
      name: fontStore.profileName,
      pct: cov.pctUnique,
      fallback: fallbackName,
    });
    pill.classList.remove('hidden');
    compareBtn.classList.remove('hidden');
    compareBtn.textContent = t(state.lang, 'myHandCompareOn');
  } else if (hasAny && !fontStore.enabled) {
    pill.classList.add('hidden');
    compareBtn.classList.remove('hidden');
    compareBtn.textContent = t(state.lang, 'myHandCompareOff');
  } else {
    pill.classList.add('hidden');
    compareBtn.classList.add('hidden');
  }

  // Update fallback pair readout in Studio panel
  const curLatin = LATIN_FONTS.find((x) => x.file === state.options.font) || LATIN_FONTS[0];
  if ($('studioFallbackPair')) {
    $('studioFallbackPair').textContent = `${fallbackName} + ${curLatin.name.split(' ')[0]}`;
  }
}

function updateMissingBanners() {
  const has = state.missing.length > 0;
  const chars = state.missing.slice(0, 12).join('、') + (state.missing.length > 12 ? '…' : '');
  const html = `<strong>${t(state.lang, 'missingPrefix')}</strong>${t(state.lang, 'missingBody', { chars })}`;
  $('missingPreviewText').innerHTML = html;
  $('missingEditorText').innerHTML = html;
  $('missingPreviewBanner').classList.toggle('hidden', !has);
  $('missingEditorBanner').classList.toggle('hidden', !has);
}

// A queued worker response can arrive before the next debounced render, or after a clear.
function invalidatePreview() {
  clearTimeout(renderTimer);
  $('renderError').classList.add('hidden');
  state.jobId++;
  pendingRenderMsg = null;
  if (state.rendering && workerReady) worker.postMessage({ type: 'cancel' });
  state.rendering = false;
  setSpinner(false);
  setExportEnabled(false);
  clearPages();
  state.pageIndex = 0;
  updatePager();
  state.missing = [];
  updateMissingBanners();
  const hasContent = state.text.trim().length > 0;
  $('emptyState').classList.toggle('hidden', hasContent);
  $('viewer').classList.toggle('hidden', !hasContent);
  if (!hasContent) $('pageImg').removeAttribute('src');
  updateDocStats();
  return hasContent;
}

function renderFailed(err) {
  state.previewDirty = invalidatePreview();
  $('pageImg').removeAttribute('src');
  const message = t(state.lang, 'toastRenderError', { err });
  $('renderStatusPill').textContent = message;
  $('renderErrorText').textContent = message;
  $('renderError').classList.remove('hidden');
}

function scheduleRender(delayMs = 260) {
  state.previewDirty = false;
  if (invalidatePreview()) renderTimer = setTimeout(startRender, delayMs);
}

function startRender() {
  try {
    if (!worker) createWorker();
  } catch (err) {
    renderFailed(err.message);
    return;
  }
  state.rendering = true;
  setSpinner(true, workerReady ? t(state.lang, 'writingProgress', { n: 1 }) : t(state.lang, 'writingInit'));
  $('renderStatusPill').textContent = workerReady ? t(state.lang, 'writingProgress', { n: 1 }) : t(state.lang, 'writingInit');

  const msg = {
    type: 'render',
    jobId: state.jobId,
    text: state.text,
    options: state.options,
    seed: state.seed,
    habitSeed: codeToSeed(state.code),
    useCustomFont: fontStore.enabled && fontStore.hasAnyGlyphs(),
  };
  if (workerReady) {
    if (msg.useCustomFont) pushCustomFontToWorker();
    worker.postMessage(msg);
  } else {
    pendingRenderMsg = msg;
  }
}

function onWorkerMessage(e) {
  const msg = e.data || {};
  if (msg.type === 'ready') {
    workerReady = true;
    if (fontStore.hasAnyGlyphs()) pushCustomFontToWorker();
    if (pendingRenderMsg) {
      const next = pendingRenderMsg;
      pendingRenderMsg = null;
      worker.postMessage(next);
    }
    return;
  }
  if (msg.type === 'customFontReady') return;
  if (msg.jobId !== state.jobId) return;

  if (msg.type === 'status' && msg.phase === 'fonts') {
    setSpinner(true, t(state.lang, 'writingInit'));
    $('renderStatusPill').textContent = t(state.lang, 'writingInit');
  } else if (msg.type === 'page') {
    const previewBlob = new Blob([msg.previewBuf], { type: 'image/jpeg' });
    const previewUrl = URL.createObjectURL(previewBlob);
    const jpegBytes = new Uint8Array(msg.jpegBuf);
    state.pages.push({ previewUrl, jpegBytes, width: msg.width, height: msg.height });
    if (state.pages.length === 1) {
      showPage(0);
    } else {
      updatePager();
    }
    setSpinner(true, t(state.lang, 'writingProgress', { n: state.pages.length + 1 }));
    updateDocStats();
  } else if (msg.type === 'done') {
    state.rendering = false;
    state.missing = msg.missing || [];
    state.elapsedMs = msg.elapsedMs || 0;
    setSpinner(false);
    setExportEnabled(state.pages.length > 0);
    if (state.pages.length) showPage(Math.min(state.pageIndex, state.pages.length - 1));
    const sec = (state.elapsedMs / 1000).toFixed(2);
    $('renderStatusPill').textContent = t(state.lang, 'renderedTime', { sec });
    updateDocStats();
    updateMissingBanners();
  } else if (msg.type === 'error') {
    renderFailed(msg.message);
  }
}

function buildStaticControls() {
  const presetGroup = $('presetGroup');
  if (presetGroup) {
    presetGroup.innerHTML = '';
    for (const preset of STYLE_PRESETS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'seg-btn preset-btn';
      btn.dataset.preset = preset.id;
      btn.innerHTML = '<span class="pr-name"></span><small class="pr-sub"></small>';
      btn.addEventListener('click', () => {
        state.options = { ...state.options, ...preset.options };
        syncControls();
        persistState();
        scheduleRender(80);
      });
      presetGroup.appendChild(btn);
    }
  }

  const paperGrid = $('paperGrid');
  paperGrid.innerHTML = '';
  const orderedPapers = [
    ...PAPERS.filter((p) => PRIMARY_PAPERS.has(p.id)),
    ...PAPERS.filter((p) => !PRIMARY_PAPERS.has(p.id)),
  ];
  for (const p of orderedPapers) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'paper-opt' + (PRIMARY_PAPERS.has(p.id) ? '' : ' is-extra-paper');
    btn.dataset.paper = p.id;
    btn.setAttribute('role', 'radio');
    btn.innerHTML = `<span class="paper-thumb pt-${p.id}" aria-hidden="true"></span><span class="paper-label"></span>`;
    btn.addEventListener('click', () => {
      state.options.paper = p.id;
      syncControls();
      persistState();
      scheduleRender(120);
    });
    paperGrid.appendChild(btn);
  }

  const zhGroup = $('zhFontGroup');
  zhGroup.innerHTML = '';
  for (const zf of ZH_FONTS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'seg-btn';
    btn.dataset.zhFont = zf.file;
    btn.setAttribute('role', 'radio');
    btn.innerHTML = '<span class="zf-name"></span><small class="zf-note"></small>';
    btn.addEventListener('click', () => {
      state.options.zhFont = zf.file;
      syncControls();
      persistState();
      scheduleRender(120);
    });
    zhGroup.appendChild(btn);
  }

  const swWrap = $('inkSwatches');
  swWrap.innerHTML = '';
  const orderedInks = [
    ...INKS.filter((i) => PRIMARY_INKS.has(i.id)),
    ...INKS.filter((i) => !PRIMARY_INKS.has(i.id)),
  ];
  for (const ink of orderedInks) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'sw' + (PRIMARY_INKS.has(ink.id) ? '' : ' is-extra-ink');
    btn.dataset.ink = ink.id;
    btn.style.backgroundColor = ink.hex;
    btn.setAttribute('role', 'radio');
    btn.addEventListener('click', () => {
      state.options.ink = ink.id;
      syncControls();
      persistState();
      scheduleRender(120);
    });
    swWrap.appendChild(btn);
  }
  const customLabel = document.createElement('label');
  customLabel.className = 'sw-custom';
  customLabel.title = 'Custom color';
  const colorInput = document.createElement('input');
  colorInput.type = 'color';
  colorInput.id = 'customInkPicker';
  colorInput.value = '#1e3487';
  colorInput.setAttribute('aria-label', '自定义笔色 / Custom ink color');
  colorInput.addEventListener('input', () => {
    state.options.ink = colorInput.value;
    syncControls();
    persistState();
    scheduleRender(260);
  });
  customLabel.appendChild(colorInput);
  swWrap.appendChild(customLabel);

  const moreInksBtn = document.createElement('button');
  moreInksBtn.type = 'button';
  moreInksBtn.className = 'sw-more-btn';
  moreInksBtn.id = 'btnMoreInks';
  moreInksBtn.setAttribute('aria-expanded', 'false');
  moreInksBtn.textContent = '+4';
  moreInksBtn.addEventListener('click', () => {
    state.showAllInks = !state.showAllInks;
    syncControls();
  });
  swWrap.appendChild(moreInksBtn);
}

function pressureLabel(val) {
  if (val < 0) return t(state.lang, 'pressureLight');
  if (val > 0) return t(state.lang, 'pressureHeavy');
  return t(state.lang, 'pressureNormal');
}

function slipsLabel(val) {
  if (val <= 0) return t(state.lang, 'slipsNone');
  if (val >= 3) return t(state.lang, 'slipsMore');
  return t(state.lang, 'slipsFew');
}

function applyTranslations() {
  document.documentElement.lang = state.lang === 'zh' ? 'zh-CN' : 'en';
  document.title = `${t(state.lang, 'appTitle')} · Handwrite`;
  $('btnLang').textContent = state.lang === 'zh' ? 'EN' : '中';
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    el.textContent = t(state.lang, key);
  });
  $('textInput').placeholder = t(state.lang, 'editorPlaceholder');
  syncControls();
  updateDocStats();
  updatePager();
  updateMissingBanners();
  if (fontStudio) fontStudio.refresh();
}

function syncControls() {
  const o = state.options;
  const isZh = state.lang === 'zh';

  document.querySelectorAll('#presetGroup .preset-btn').forEach((btn) => {
    const pr = STYLE_PRESETS.find((x) => x.id === btn.dataset.preset);
    if (!pr) return;
    const match = pr.options.paper === o.paper
      && pr.options.zhFont === o.zhFont
      && pr.options.ink === o.ink
      && Number(pr.options.level) === Number(o.level)
      && Number(pr.options.scan) === Number(o.scan);
    btn.classList.toggle('is-active', match);
    btn.setAttribute('aria-pressed', String(match));
    btn.querySelector('.pr-name').textContent = isZh ? pr.zh : pr.en;
    btn.querySelector('.pr-sub').textContent = isZh ? pr.subZh : pr.subEn;
  });

  const expandPapers = state.showAllPapers || !PRIMARY_PAPERS.has(o.paper);
  $('paperGrid').classList.toggle('is-expanded', expandPapers);
  if ($('btnMorePapers')) {
    $('btnMorePapers').textContent = expandPapers ? t(state.lang, 'btnLessPapers') : t(state.lang, 'btnMorePapers');
    $('btnMorePapers').setAttribute('aria-expanded', String(expandPapers));
  }

  document.querySelectorAll('#paperGrid .paper-opt').forEach((btn) => {
    const p = PAPER_MAP[btn.dataset.paper];
    const active = p.id === o.paper;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-checked', String(active));
    btn.querySelector('.paper-label').textContent = isZh ? p.zh : p.en;
  });

  const curPaper = PAPER_MAP[o.paper] || PAPERS[0];
  const texIdx = Math.max(0, TEXTURES.findIndex((x) => x.id === o.texture));
  const curTex = TEXTURES[texIdx];
  $('textureVal').innerHTML = `${isZh ? curTex.zh : curTex.en}<small>${texIdx + 1} / ${TEXTURES.length} · ${isZh ? curTex.noteZh : curTex.noteEn}</small>`;

  document.querySelectorAll('#zhFontGroup .seg-btn').forEach((btn) => {
    const zf = ZH_FONTS.find((x) => x.file === btn.dataset.zhFont);
    const active = zf.file === o.zhFont;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-checked', String(active));
    btn.querySelector('.zf-name').textContent = isZh ? zf.nameZh : zf.nameEn;
    btn.querySelector('.zf-note').textContent = isZh ? zf.noteZh : zf.noteEn;
  });

  const fIdx = Math.max(0, LATIN_FONTS.findIndex((x) => x.file === o.font));
  const curFont = LATIN_FONTS[fIdx];
  $('latinFontVal').innerHTML = `${curFont.name}<small>${fIdx + 1} / ${LATIN_FONTS.length} · ${isZh ? curFont.noteZh : curFont.noteEn}</small>`;

  const expandInks = state.showAllInks || (INK_MAP[o.ink] && !PRIMARY_INKS.has(o.ink));
  $('inkSwatches').classList.toggle('is-expanded', expandInks);
  if ($('btnMoreInks')) {
    $('btnMoreInks').textContent = expandInks ? t(state.lang, 'btnLessInks') : t(state.lang, 'btnMoreInks');
    $('btnMoreInks').setAttribute('aria-expanded', String(expandInks));
  }

  document.querySelectorAll('#inkSwatches .sw').forEach((btn) => {
    const ink = INK_MAP[btn.dataset.ink];
    const active = ink.id === o.ink;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-checked', String(active));
    btn.title = isZh ? ink.zh : ink.en;
    btn.setAttribute('aria-label', isZh ? ink.zh : ink.en);
  });

  $('levelRange').value = String(o.level);
  const lvlShort = ((LEVEL_LABELS[state.lang] || LEVEL_LABELS.zh)[o.level] || '').split('·')[0].trim();
  $('levelDesc').textContent = isZh ? `${o.level} 档 · ${lvlShort}` : `Lv.${o.level} · ${lvlShort}`;

  $('valSize').textContent = STEP_SPECS.size.fmt(o.size);
  $('valSlant').textContent = STEP_SPECS.slant.fmt(o.slant);
  $('valLetterGap').textContent = STEP_SPECS.letterGap.fmt(o.letterGap);
  $('valWordGap').textContent = STEP_SPECS.wordGap.fmt(o.wordGap);
  $('valPressure').textContent = pressureLabel(o.pressure);
  $('valSlips').textContent = slipsLabel(o.slips);

  document.querySelectorAll('#scanGroup .seg-btn').forEach((btn) => {
    const active = Number(btn.dataset.scan) === Number(o.scan);
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-checked', String(active));
  });

  $('codeInput').value = state.code;

  const curZh = ZH_FONTS.find((x) => x.file === o.zhFont) || ZH_FONTS[0];
  const curInk = INK_MAP[o.ink];
  const inkName = curInk ? (isZh ? curInk.zh : curInk.en) : o.ink;
  const handTag = (fontStore.enabled && fontStore.hasAnyGlyphs()) ? `★${fontStore.profileName.slice(0, 6)}` : (isZh ? curZh.nameZh : curZh.nameEn);
  $('mobileSummary').textContent = isZh
    ? `${curPaper.zh} · ${handTag} · ${inkName} · ${o.level}档`
    : `${curPaper.en} · ${handTag} · ${inkName} · Lv.${o.level}`;
  updateMyHandCard();
}

function editDocument() {
  documentRevision++;
  state.text = $('textInput').value;
  persistState();
  // Wait until the user requests a preview before typesetting the new text.
  if (state.previewDirty && state.text.trim()) updateDocStats();
  else {
    state.previewDirty = invalidatePreview();
    $('pageImg').removeAttribute('src');
  }
}

function setView(view) {
  if (state.view === 'editor' && state.text !== $('textInput').value) editDocument();
  state.view = view;

  const isStudio = view === 'studio';
  const isPreview = view === 'preview';
  $('stage').classList.toggle('hidden', isStudio);
  $('controlPanel').classList.toggle('hidden', !isPreview);
  $('mobileBottomBar').classList.toggle('hidden', !isPreview);
  $('viewStudio').classList.toggle('hidden', !isStudio);

  if (!isStudio) {
    $('viewPreview').classList.toggle('hidden', !isPreview);
    $('viewEditor').classList.toggle('hidden', view !== 'editor');
    if (!isPreview) openMobileSheet(false);
  } else {
    openMobileSheet(false);
    if (fontStudio) fontStudio.refresh();
  }

  document.querySelectorAll('[data-view]').forEach((btn) => {
    const active = btn.dataset.view === view;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', String(active));
  });

  if (isPreview && state.previewDirty) scheduleRender(60);
}

function setZoom(mode) {
  state.zoom = mode;
  $('paperFrame').classList.toggle('is-actual', mode === 'actual');
  $('btnZoomFit').classList.toggle('is-active', mode === 'fit');
  $('btnZoom100').classList.toggle('is-active', mode === 'actual');
}

function openMobileSheet(open) {
  const panel = $('controlPanel');
  const backdrop = $('panelBackdrop');
  panel.classList.toggle('is-sheet-open', open);
  backdrop.classList.toggle('hidden', !open);
  if (open) {
    panel.dataset.sheetTab = state.sheetTab;
    if (state.sheetTab === 'advanced' && $('advancedDetails')) $('advancedDetails').open = true;
  }
}

function setSheetTab(tab) {
  state.sheetTab = tab;
  $('controlPanel').dataset.sheetTab = tab;
  if (tab === 'advanced' && $('advancedDetails')) $('advancedDetails').open = true;
  document.querySelectorAll('.sheet-tab').forEach((btn) => {
    const active = btn.dataset.stab === tab;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', String(active));
  });
}

function insertFormulaSnippet(kind) {
  const ta = $('textInput');
  const start = ta.selectionStart ?? ta.value.length;
  const end = ta.selectionEnd ?? ta.value.length;
  const sel = ta.value.slice(start, end);
  let insert = '';

  switch (kind) {
    case 'heading': insert = `# ${sel || (state.lang === 'zh' ? '标题' : 'Heading')}`; break;
    case 'indent': insert = `  ${sel}`; break;
    case 'sup': insert = sel ? `${sel}^2` : 'x^2'; break;
    case 'sub': insert = sel ? `${sel}_{1}` : 'H_{2}O'; break;
    case 'frac': insert = `\\frac{${sel || 'a'}}{b}`; break;
    case 'sum': insert = `\\sum_{i=1}^{n} ${sel || 'x_{i}'}`; break;
    case 'hat': insert = `\\hat{${sel || 'x'}}`; break;
    case 'bar': insert = `\\bar{${sel || 'x'}}`; break;
    default: return;
  }
  ta.setRangeText(insert, start, end, 'end');
  ta.focus();
  editDocument();
}

function locateMissingChar() {
  if (!state.missing.length) return;
  setView('editor');
  const ta = $('textInput');
  const ch = state.missing[0];
  const idx = ta.value.indexOf(ch);
  ta.focus();
  if (idx >= 0) ta.setSelectionRange(idx, idx + ch.length);
}

async function importFile(file) {
  if (!file) return;
  const lower = (file.name || '').toLowerCase();
  if (lower.endsWith('.ttf') || lower.endsWith('.otf')) {
    await importExternalTtfFile(file);
    return;
  }
  const revision = ++documentRevision;
  try {
    showToast(t(state.lang, 'writingInit'), 2000);
    const { text, empty } = await parseDocumentFile(file);
    if (revision !== documentRevision) return;
    if (empty) {
      showToast(t(state.lang, 'toastEmptyDoc'), 3800);
      return;
    }
    state.fileName = file.name.replace(/\.[^.]+$/, '') || t(state.lang, 'defaultFileName');
    state.text = text;
    $('textInput').value = text;
    state.pageIndex = 0;
    persistState();
    scheduleRender(40);
    setView('preview');
    showToast(t(state.lang, 'toastImported', { name: file.name }));
  } catch (err) {
    if (revision !== documentRevision) return;
    showToast(t(state.lang, 'toastParseError', { err: err?.message || String(err) }), 4200);
  }
}

async function importExternalTtfFile(file) {
  try {
    const buf = await file.arrayBuffer();
    const count = fontStore.importExternalTtf(file.name, buf);
    await fontStore.registerDocumentPreviewFont();
    pushCustomFontToWorker();
    syncControls();
    if (fontStudio) fontStudio.refresh();
    scheduleRender(40);
    showToast(t(state.lang, 'toastImportedTtf', { name: file.name.replace(/\.(ttf|otf)$/i, ''), n: count }), 3200);
  } catch (err) {
    showToast(t(state.lang, 'toastParseError', { err: err?.message || String(err) }), 3800);
  }
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

async function jpegToPngBlob(jpegBytes, width, height) {
  const blob = new Blob([jpegBytes], { type: 'image/jpeg' });
  const bmp = await createImageBitmap(blob);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  try {
    ctx.drawImage(bmp, 0, 0);
  } finally {
    bmp.close();
  }
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}

async function handleExport(kind) {
  if (!state.pages.length || $('btnExportMain').disabled) {
    showToast(t(state.lang, 'toastNoPages'));
    return;
  }
  const baseName = state.fileName || t(state.lang, 'defaultFileName');

  if (kind === 'pdf') {
    const pdfBytes = buildPdfFromJpegs(
      state.pages.map((p) => ({ jpeg: p.jpegBytes, width: p.width, height: p.height }))
    );
    triggerDownload(new Blob([pdfBytes], { type: 'application/pdf' }), baseName + t(state.lang, 'pdfSuffix'));
    showToast(t(state.lang, 'toastExportedPdf', { pages: state.pages.length }));
  } else if (kind === 'png') {
    // The user can turn the page while the selected image is being encoded.
    const page = state.pageIndex + 1;
    const cur = state.pages[state.pageIndex];
    const filename = baseName + t(state.lang, 'pngSuffix', { page });
    try {
      const pngBlob = await jpegToPngBlob(cur.jpegBytes, cur.width, cur.height);
      if (!pngBlob?.size) throw new Error('Empty PNG');
      triggerDownload(pngBlob, filename);
      showToast(t(state.lang, 'toastExportedPng', { page }));
    } catch {
      showToast(t(state.lang, 'toastPngFailed'));
    }
  } else if (kind === 'zip') {
    const entries = state.pages.map((p, i) => ({
      name: `${baseName}_page_${String(i + 1).padStart(2, '0')}.jpg`,
      data: p.jpegBytes,
    }));
    const zipBytes = buildZip(entries);
    triggerDownload(new Blob([zipBytes], { type: 'application/zip' }), baseName + t(state.lang, 'zipSuffix'));
    showToast(t(state.lang, 'toastExportedZip', { pages: state.pages.length }));
  } else if (kind === 'bookstark') {
    if (!window.BookStark?.files?.write) {
      showToast(t(state.lang, 'toastNoBookStark'), 3600);
      return;
    }
    try {
      const pdfBytes = buildPdfFromJpegs(
        state.pages.map((p) => ({ jpeg: p.jpegBytes, width: p.width, height: p.height }))
      );
      const safeName = baseName.replace(/[\\/:*?"<>|]/g, '_');
      const path = `handwrite/${safeName}${t(state.lang, 'pdfSuffix')}`;
      await window.BookStark.files.write(path, pdfBytes);
      showToast(t(state.lang, 'toastSavedBookStark', { path }), 3800);
    } catch (err) {
      showToast(t(state.lang, 'toastRenderError', { err: err?.message || String(err) }), 4000);
    }
  }
}

function stepOption(key, dir) {
  const spec = STEP_SPECS[key];
  if (!spec) return;
  const cur = state.options[key];
  let idx = spec.values.findIndex((v) => Math.abs(v - cur) < 1e-6);
  if (idx < 0) idx = Math.floor(spec.values.length / 2);
  idx = Math.max(0, Math.min(spec.values.length - 1, idx + dir));
  state.options[key] = spec.values[idx];
  syncControls();
  persistState();
  scheduleRender(160);
}

const menus = [
  ['btnExportMenu', 'exportMenu'],
  ['btnFormulaMenu', 'formulaMenu'],
  ['btnStudioMoreMenu', 'studioMoreMenu'],
];

function closeMenus(restoreFocus = false) {
  for (const [button, menu] of menus) {
    if ($(menu).classList.contains('hidden')) continue;
    $(menu).classList.add('hidden');
    $(button).setAttribute('aria-expanded', 'false');
    if (restoreFocus) $(button).focus();
  }
}

function bindEvents() {
  $('btnLang').addEventListener('click', () => {
    state.lang = state.lang === 'zh' ? 'en' : 'zh';
    applyTranslations();
    persistState();
  });

  document.querySelectorAll('[data-view]').forEach((btn) => {
    btn.addEventListener('click', () => setView(btn.dataset.view));
  });

  const triggerFilePick = () => $('fileInput').click();
  $('btnOpen').addEventListener('click', triggerFilePick);
  $('btnEmptyChoose').addEventListener('click', triggerFilePick);
  $('btnOpenStrip').addEventListener('click', triggerFilePick);
  $('fileInput').addEventListener('change', (e) => {
    if (e.target.files?.[0]) importFile(e.target.files[0]);
    e.target.value = '';
  });

  const triggerTtfPick = () => $('ttfFileInput').click();
  $('btnImportTtfPanel')?.addEventListener('click', triggerTtfPick);
  $('btnStudioImportTtf')?.addEventListener('click', triggerTtfPick);
  $('ttfFileInput').addEventListener('change', (e) => {
    if (e.target.files?.[0]) importExternalTtfFile(e.target.files[0]);
    e.target.value = '';
  });

  // My Hand linkage buttons in Preview panel & toolbar
  const openStudioMissing = () => {
    setView('studio');
    if (fontStudio) fontStudio.openForMissingChars();
  };
  $('btnStartMyHand')?.addEventListener('click', openStudioMissing);
  $('btnFillMissing')?.addEventListener('click', openStudioMissing);
  $('btnQuickExportTtf')?.addEventListener('click', () => fontStudio && fontStudio.exportTtf());

  $('btnMorePapers')?.addEventListener('click', () => {
    state.showAllPapers = !state.showAllPapers;
    syncControls();
  });

  $('btnMobileEdit')?.addEventListener('click', () => setView('editor'));

  const toggleMyHand = () => {
    if (!fontStore.hasAnyGlyphs()) return;
    fontStore.enabled = !fontStore.enabled;
    fontStore.saveLocal();
    syncControls();
    scheduleRender(60);
  };
  $('btnToggleMyHand').addEventListener('click', toggleMyHand);
  $('btnCompareBuiltIn').addEventListener('click', toggleMyHand);

  // Drag & drop
  let dragDepth = 0;
  window.addEventListener('dragenter', (e) => {
    e.preventDefault();
    dragDepth++;
    $('dropOverlay').classList.remove('hidden');
  });
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('dragleave', () => {
    if (--dragDepth <= 0) {
      dragDepth = 0;
      $('dropOverlay').classList.add('hidden');
    }
  });
  window.addEventListener('drop', (e) => {
    e.preventDefault();
    dragDepth = 0;
    $('dropOverlay').classList.add('hidden');
    const f = e.dataTransfer?.files?.[0];
    if (f) importFile(f);
  });

  // Sample & clear
  const loadSample = () => {
    documentRevision++;
    state.text = state.lang === 'en' ? SAMPLE_TEXT_EN : SAMPLE_TEXT_ZH;
    state.fileName = state.lang === 'en' ? 'Problem_Set_3' : '第三单元概率论作业';
    $('textInput').value = state.text;
    persistState();
    scheduleRender(40);
    setView('preview');
  };
  $('btnEmptySample').addEventListener('click', loadSample);
  $('btnLoadSampleEditor').addEventListener('click', loadSample);
  $('btnClearEditor').addEventListener('click', () => {
    $('textInput').value = '';
    editDocument();
  });

  $('textInput').addEventListener('input', editDocument);
  const renderNow = () => {
    scheduleRender(20);
    setView('preview');
  };
  $('textInput').addEventListener('keydown', (e) => {
    if (!e.isComposing && (e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      renderNow();
    }
  });
  $('btnRenderNow').addEventListener('click', renderNow);
  $('btnRetryRender').addEventListener('click', renderNow);
  $('btnRetrySave').addEventListener('click', persistState);

  for (const [button, menu] of menus) {
    $(button).addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = $(menu).classList.contains('hidden');
      closeMenus();
      if (willOpen) {
        $(menu).classList.remove('hidden');
        $(button).setAttribute('aria-expanded', 'true');
      }
    });
  }
  document.addEventListener('click', () => closeMenus());

  $('fmtGroup').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-ins]');
    if (btn) insertFormulaSnippet(btn.dataset.ins);
  });

  $('btnLocateMissingPreview').addEventListener('click', locateMissingChar);
  $('btnLocateMissingEditor').addEventListener('click', locateMissingChar);

  $('btnPrev').addEventListener('click', () => showPage(state.pageIndex - 1));
  $('btnNext').addEventListener('click', () => showPage(state.pageIndex + 1));
  $('btnZoomFit').addEventListener('click', () => setZoom('fit'));
  $('btnZoom100').addEventListener('click', () => setZoom('actual'));

  const stepList = (list, key, dir) => {
    const idx = Math.max(0, list.findIndex((x) => (x.id || x.file) === state.options[key]));
    const next = list[(idx + dir + list.length) % list.length];
    state.options[key] = next.id || next.file;
    syncControls();
    persistState();
    scheduleRender(160);
  };
  $('btnTexturePrev').addEventListener('click', () => stepList(TEXTURES, 'texture', -1));
  $('btnTextureNext').addEventListener('click', () => stepList(TEXTURES, 'texture', 1));
  $('btnFontPrev').addEventListener('click', () => stepList(LATIN_FONTS, 'font', -1));
  $('btnFontNext').addEventListener('click', () => stepList(LATIN_FONTS, 'font', 1));

  $('levelRange').addEventListener('input', (e) => {
    state.options.level = Number(e.target.value);
    syncControls();
    persistState();
    scheduleRender(220);
  });

  document.querySelectorAll('[data-step]').forEach((btn) => {
    btn.addEventListener('click', () => stepOption(btn.dataset.step, Number(btn.dataset.dir)));
  });

  document.querySelectorAll('#scanGroup [data-scan]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.options.scan = Number(btn.dataset.scan);
      syncControls();
      persistState();
      scheduleRender(120);
    });
  });

  const rollNewCode = () => {
    state.code = newCode();
    syncControls();
    persistState();
    scheduleRender(60);
    showToast(t(state.lang, 'toastNewCode', { code: state.code }));
  };
  const shuffleLayout = () => {
    state.seed = Math.floor(Math.random() * 900000) + 1000;
    persistState();
    scheduleRender(40);
  };
  $('btnNewCode')?.addEventListener('click', rollNewCode);
  $('btnShufflePanel')?.addEventListener('click', shuffleLayout);
  $('btnShuffleStage')?.addEventListener('click', shuffleLayout);
  $('btnShuffleMobile')?.addEventListener('click', shuffleLayout);

  const applyCodeInput = () => {
    const cleaned = cleanCode($('codeInput').value);
    if (!cleaned) {
      $('codeInput').value = state.code;
      return;
    }
    if (cleaned === state.code) return;
    state.code = cleaned;
    syncControls();
    persistState();
    scheduleRender(80);
  };
  $('codeInput').addEventListener('change', applyCodeInput);
  $('codeInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') e.target.blur();
  });

  $('btnExportMain').addEventListener('click', () => handleExport('pdf'));
  $('exportMenu').addEventListener('click', (e) => {
    const item = e.target.closest('[data-export]');
    if (item) handleExport(item.dataset.export);
  });

  $('btnOpenSheet').addEventListener('click', () => openMobileSheet(true));
  $('btnCloseSheet').addEventListener('click', () => openMobileSheet(false));
  $('panelBackdrop').addEventListener('click', () => openMobileSheet(false));
  $('btnApplySheet').addEventListener('click', () => {
    openMobileSheet(false);
    scheduleRender(20);
  });
  document.querySelectorAll('.sheet-tab').forEach((btn) => {
    btn.addEventListener('click', () => setSheetTab(btn.dataset.stab));
  });

  window.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.isComposing) return;
    if (e.key === 'Escape') {
      closeMenus(true);
      openMobileSheet(false);
    } else if (state.view === 'preview' && document.activeElement?.tagName !== 'INPUT') {
      if (e.key === 'ArrowLeft' && state.pageIndex > 0) showPage(state.pageIndex - 1);
      if (e.key === 'ArrowRight' && state.pageIndex < state.pages.length - 1) showPage(state.pageIndex + 1);
    } else if (state.view === 'studio' && fontStudio?.channel === 'pad' && document.activeElement?.tagName !== 'INPUT') {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        $('btnPadUndo').click();
      } else if (e.key === 'Enter' && !document.activeElement?.closest('button, a, textarea, select, [contenteditable]')) {
        e.preventDefault();
        fontStudio.saveCurrentPadGlyph(true);
      }
    }
  });
  window.addEventListener('resize', updatePager);
}

// ---- Boot ----
loadSavedState();
buildStaticControls();
fontStudio = new FontStudioController({
  store: fontStore,
  getDocText: () => state.text,
  getLang: () => state.lang,
  showToast,
  triggerDownload,
  onFontApplied: (shouldRender) => {
    pushCustomFontToWorker();
    syncControls();
    if (shouldRender) scheduleRender(40);
  },
  onSwitchToPreview: () => setView('preview'),
});
bindEvents();
$('textInput').value = state.text;
applyTranslations();
setSheetTab('common');
scheduleRender(40);

// Optional background sync from BookStark WebDAV if user already saved a font previously
fontStore.tryLoadFromBookStark().then((loaded) => {
  if (loaded) {
    fontStore.registerDocumentPreviewFont();
    pushCustomFontToWorker();
    syncControls();
    if (fontStudio) fontStudio.refresh();
  }
});
