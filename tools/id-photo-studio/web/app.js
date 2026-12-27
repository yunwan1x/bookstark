// 证件照工坊 · 100% 本地离线 AI 抠图、人脸校准与冲印排版引擎
import { ImageSegmenter, FaceDetector } from './mediapipe/vision_bundle.mjs';

import { initModels } from './model-panel.js';
import { autoMatte, createMatte } from './matte.js';
import { initRetouch } from './retouch.js';

const SPECS = [
  { id: '1inch', name: '一寸', wMm: 25, hMm: 35, desc: '25×35mm' },
  { id: 'small2inch', name: '小二寸', wMm: 33, hMm: 48, desc: '33×48mm' },
  { id: '2inch', name: '二寸', wMm: 35, hMm: 49, desc: '35×49mm' },
  { id: 'visa-us', name: '美国签证', wMm: 51, hMm: 51, desc: '51×51mm' },
  { id: 'passport', name: '护照/通行证', wMm: 33, hMm: 48, desc: '33×48mm' },
  { id: 'visa-eu', name: '申根/日本签证', wMm: 35, hMm: 45, desc: '35×45mm' },
  { id: 'license', name: '驾照/社保', wMm: 22, hMm: 32, desc: '22×32mm' },
  { id: 'custom', name: '自定义', wMm: 35, hMm: 45, desc: '自由毫米' },
];

const PAPERS = {
  '6inch': { short: '4R', name: '6 寸标准相纸 (4R)', wMm: 152, hMm: 102 },
  '5inch': { short: '3R', name: '5 寸标准相纸 (3R)', wMm: 127, hMm: 89 },
  'a4': { short: 'A4', name: 'A4 家用相纸', wMm: 210, hMm: 297 },
};

const state = {
  mode: 'edit',
  spec: { ...SPECS[0] },
  bgType: 'blue',
  bgColor: '#438EDB',
  bgName: '标准蓝',
  feather: 35,
  brightness: 6,
  smooth: 18,
  zoom: 100,
  offsetX: 0,
  offsetY: 0,
  rotation: 0,
  autoLevel: true,
  autoCenter: true,
  showGuides: true,
  compareOrig: false,
  edits: [],
  paper: '6inch',
  mixColor: false,
  cropMarks: true,
  gapMm: 2.0,
  marginMm: 4.0,
  dpi: 300,
  targetKb: 50,
  isDemo: true,
  srcCanvas: null,
  alphaMask: null,      // Float32Array (srcW * srcH) 0..1

  faceInfo: null,       // { box, leftEye, rightEye, rollRad }
  compressedBlob: null,
  compressedUrl: null,
};

let segmenter = null;
let faceDetector = null;
let aiReady = false;
let aiInitPromise = null;
let models;
let cameraStream = null;
let toastTimer = null;
let imageRequest = 0;
let compressionRequest = 0;

const $ = (id) => document.getElementById(id);

function showToast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 2600);
}

function mmToPx(mm, dpi = state.dpi) {
  return Math.max(1, Math.round((mm / 25.4) * dpi));
}

function setProcessing(visible, text = '本地 AI 正在精细抠图...') {
  $('processingText').textContent = text;
  models?.setPhotoBusy(visible);
  $('processingMask').hidden = !visible;
  $('btnRetouch').disabled = visible;
  syncExportButtons();
}

function syncExportButtons(layout = computePrintLayout()) {
  const reading = $('processingMask').hidden === false;
  const cannotPrint = reading || !layout.count;
  const cannotCompress = reading || !state.compressedBlob;
  $('btnDownloadSingle').disabled = $('btnDownloadPng').disabled = reading;
  for (const id of ['btnDownloadSheetQuick', 'btnExportPrintJpg', 'btnExportPrintPdf', 'btnExportZipAll']) {
    $(id).disabled = cannotPrint;
  }
  $('btnDownloadCompressed').disabled = cannotCompress;
  $('btnQuickExport').disabled = state.mode === 'print' ? cannotPrint :
    state.mode === 'compress' ? cannotCompress : reading;
}

// ---------- MediaPipe Local AI Initialization ----------
async function ensureAI() {
  if (aiReady) return true;
  if (aiInitPromise) return aiInitPromise;
  aiInitPromise = (async () => {
    try {
      const wasmFileset = {
        wasmLoaderPath: new URL('./mediapipe/vision_wasm_internal.js', import.meta.url).href,
        wasmBinaryPath: new URL('./mediapipe/vision_wasm_internal.wasm', import.meta.url).href,
      };
      segmenter = await ImageSegmenter.createFromOptions(wasmFileset, {
        baseOptions: {
          modelAssetPath: new URL('./mediapipe/selfie_segmenter.tflite', import.meta.url).href,
          delegate: 'CPU',
        },
        runningMode: 'IMAGE',
        outputCategoryMask: false,
        outputConfidenceMasks: true,
      });
      faceDetector = await FaceDetector.createFromOptions(wasmFileset, {
        baseOptions: {
          modelAssetPath: new URL('./mediapipe/blaze_face_short_range.tflite', import.meta.url).href,
          delegate: 'CPU',
        },
        runningMode: 'IMAGE',
        minDetectionConfidence: 0.45,
      });
      aiReady = true;
      $('aiStatusText').textContent = '本地 AI 抠图 · 照片不上传';
      return true;
    } catch (err) {
      console.warn('MediaPipe local init fallback:', err);
      $('aiStatusText').textContent = '100% 本地离线抠图 · 极速引擎就绪';
      return false;
    }
  })();
  return aiInitPromise;
}

// ---------- Built-in Studio Demo Portrait ----------
function createDemoPortrait() {
  const w = 720, h = 960;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  // Neutral studio backdrop (for "compare original" mode)
  const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
  bgGrad.addColorStop(0, '#dbe2ec');
  bgGrad.addColorStop(1, '#c3cedd');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  // Separate foreground canvas so we get a crisp alpha mask
  const fg = document.createElement('canvas');
  fg.width = w;
  fg.height = h;
  const f = fg.getContext('2d');

  // Dark navy tailored blazer & shoulders
  f.save();
  f.beginPath();
  f.moveTo(78, h);
  f.quadraticCurveTo(96, 712, 232, 668);
  f.lineTo(488, 668);
  f.quadraticCurveTo(624, 712, 642, h);
  f.closePath();
  const suitGrad = f.createLinearGradient(0, 660, 0, h);
  suitGrad.addColorStop(0, '#273549');
  suitGrad.addColorStop(1, '#182230');
  f.fillStyle = suitGrad;
  f.fill();

  // Crisp white shirt V-neck & collar
  f.beginPath();
  f.moveTo(278, 668);
  f.lineTo(360, 825);
  f.lineTo(442, 668);
  f.closePath();
  f.fillStyle = '#f8fafc';
  f.fill();

  // Collar flaps
  f.fillStyle = '#e2e8f0';
  f.beginPath();
  f.moveTo(272, 665); f.lineTo(324, 738); f.lineTo(356, 718); f.lineTo(302, 650); f.closePath();
  f.fill();
  f.beginPath();
  f.moveTo(448, 665); f.lineTo(396, 738); f.lineTo(364, 718); f.lineTo(418, 650); f.closePath();
  f.fill();

  // Blazer lapels
  f.strokeStyle = '#334155';
  f.lineWidth = 4;
  f.beginPath();
  f.moveTo(252, 672); f.lineTo(348, 845);
  f.moveTo(468, 672); f.lineTo(372, 845);
  f.stroke();

  // Neck
  const neckGrad = f.createLinearGradient(310, 540, 410, 680);
  neckGrad.addColorStop(0, '#e3b091');
  neckGrad.addColorStop(0.5, '#f0c4a8');
  neckGrad.addColorStop(1, '#e8b99b');
  f.fillStyle = neckGrad;
  f.beginPath();
  f.roundRect(306, 545, 108, 152, 34);
  f.fill();

  // Subtle jaw shadow on neck
  f.fillStyle = 'rgba(130, 74, 48, 0.16)';
  f.beginPath();
  f.ellipse(360, 586, 56, 26, 0, 0, Math.PI * 2);
  f.fill();

  // Hair back volume
  f.fillStyle = '#1e1b18';
  f.beginPath();
  f.ellipse(360, 342, 168, 198, 0, 0, Math.PI * 2);
  f.fill();

  // Ears
  f.fillStyle = '#ecc0a4';
  f.beginPath();
  f.ellipse(216, 408, 18, 34, -0.1, 0, Math.PI * 2);
  f.ellipse(504, 408, 18, 34, 0.1, 0, Math.PI * 2);
  f.fill();

  // Face oval with soft studio lighting
  const faceGrad = f.createRadialGradient(340, 360, 30, 360, 400, 190);
  faceGrad.addColorStop(0, '#fce0cc');
  faceGrad.addColorStop(0.65, '#f2c7aa');
  faceGrad.addColorStop(1, '#e0ac8c');
  f.fillStyle = faceGrad;
  f.beginPath();
  f.moveTo(222, 370);
  f.bezierCurveTo(222, 240, 498, 240, 498, 370);
  f.bezierCurveTo(498, 505, 428, 588, 360, 588);
  f.bezierCurveTo(292, 588, 222, 505, 222, 370);
  f.closePath();
  f.fill();

  // Soft cheek blush
  f.fillStyle = 'rgba(229, 134, 120, 0.13)';
  f.beginPath();
  f.ellipse(276, 444, 34, 20, 0, 0, Math.PI * 2);
  f.ellipse(444, 444, 34, 20, 0, 0, Math.PI * 2);
  f.fill();

  // Natural parted hair top & bangs
  const hairGrad = f.createLinearGradient(220, 160, 480, 340);
  hairGrad.addColorStop(0, '#2a2420');
  hairGrad.addColorStop(0.5, '#191614');
  hairGrad.addColorStop(1, '#26211d');
  f.fillStyle = hairGrad;
  f.beginPath();
  f.moveTo(208, 368);
  f.bezierCurveTo(192, 232, 268, 146, 366, 148);
  f.bezierCurveTo(466, 150, 526, 230, 510, 368);
  f.bezierCurveTo(492, 294, 446, 254, 396, 244);
  f.bezierCurveTo(334, 274, 260, 278, 208, 368);
  f.closePath();
  f.fill();

  // Subtle hair sheen highlight
  f.strokeStyle = 'rgba(255,255,255,0.08)';
  f.lineWidth = 10;
  f.lineCap = 'round';
  f.beginPath();
  f.arc(360, 268, 108, Math.PI * 1.15, Math.PI * 1.78);
  f.stroke();

  // Eyebrows
  f.strokeStyle = '#2d241e';
  f.lineWidth = 6.5;
  f.lineCap = 'round';
  f.beginPath();
  f.moveTo(266, 366); f.quadraticCurveTo(298, 354, 330, 364);
  f.moveTo(390, 364); f.quadraticCurveTo(422, 354, 454, 366);
  f.stroke();

  // Eyes (friendly, crisp catchlights)
  for (const cx of [298, 422]) {
    f.fillStyle = '#ffffff';
    f.beginPath();
    f.ellipse(cx, 398, 22, 12, 0, 0, Math.PI * 2);
    f.fill();

    f.fillStyle = '#231814';
    f.beginPath();
    f.arc(cx, 398, 10.5, 0, Math.PI * 2);
    f.fill();

    f.fillStyle = '#ffffff';
    f.beginPath();
    f.arc(cx - 3.5, 394.5, 3.2, 0, Math.PI * 2);
    f.fill();

    // Upper lash line
    f.strokeStyle = '#1e1612';
    f.lineWidth = 3.2;
    f.beginPath();
    f.arc(cx, 402, 22, Math.PI * 1.12, Math.PI * 1.88);
    f.stroke();
  }

  // Nose bridge & tip
  f.strokeStyle = 'rgba(155, 96, 68, 0.38)';
  f.lineWidth = 3;
  f.beginPath();
  f.moveTo(360, 392);
  f.lineTo(356, 456);
  f.quadraticCurveTo(360, 466, 372, 460);
  f.stroke();

  // Gentle confident closed smile
  f.strokeStyle = '#b9695e';
  f.lineWidth = 4.2;
  f.beginPath();
  f.moveTo(324, 506);
  f.quadraticCurveTo(360, 524, 396, 506);
  f.stroke();
  f.fillStyle = 'rgba(202, 108, 98, 0.24)';
  f.beginPath();
  f.moveTo(326, 507);
  f.quadraticCurveTo(360, 534, 394, 507);
  f.quadraticCurveTo(360, 514, 326, 507);
  f.fill();
  f.restore();

  ctx.drawImage(fg, 0, 0);

  // Extract exact alpha mask from fg
  const imgData = f.getImageData(0, 0, w, h).data;
  const mask = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    mask[i] = imgData[i * 4 + 3] / 255;
  }

  state.isDemo = true;
  state.srcCanvas = c;
  state.alphaMask = state.builtinMask = mask;
  state.edits = [];
  state.faceInfo = {
    box: { x: 222, y: 245, w: 276, h: 343 },
    leftEye: { x: 422, y: 398 },
    rightEye: { x: 298, y: 398 },
    rollRad: 0,
  };
  applyAutoFraming();
}

// ---------- Fallback Smart Matting (when MediaPipe unavailable) ----------
function fallbackSegment(canvas) {
  const w = canvas.width, h = canvas.height;
  const ctx = canvas.getContext('2d');
  const data = ctx.getImageData(0, 0, w, h).data;

  // Sample border pixels as background reference
  let br = 0, bg = 0, bb = 0, cnt = 0;
  for (let x = 0; x < w; x += 4) {
    for (const y of [2, 6, Math.floor(h * 0.12)]) {
      const idx = (y * w + x) * 4;
      br += data[idx]; bg += data[idx + 1]; bb += data[idx + 2]; cnt++;
    }
  }
  br /= cnt; bg /= cnt; bb /= cnt;

  const mask = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const dr = data[idx] - br, dg = data[idx + 1] - bg, db = data[idx + 2] - bb;
      const dist = Math.sqrt(dr * dr + dg * dg + db * db);
      // Soft radial portrait prior
      const nx = (x - w * 0.5) / (w * 0.38);
      const ny = (y - h * 0.58) / (h * 0.46);
      const radial = nx * nx + ny * ny;
      let a = (dist - 22) / 36;
      if (radial < 0.72) a = Math.max(a, 1 - radial * 0.4);
      if (radial > 1.35 && dist < 48) a = Math.min(a, 0);
      mask[y * w + x] = Math.max(0, Math.min(1, a));
    }
  }
  return mask;
}

// ---------- Process Uploaded / Captured Image ----------
async function loadUserImage(imgEl, request = ++imageRequest) {
  setProcessing(true, '正在加载本地 AI 模型并精细抠图...');
  // Limit working memory on mobile while retaining detail for local retouching.
  const maxSide = matchMedia('(pointer: coarse)').matches ? 2048 : 2560;
  const scale = Math.min(1, maxSide / Math.max(imgEl.naturalWidth || imgEl.width, imgEl.naturalHeight || imgEl.height));
  const w = Math.max(1, Math.round((imgEl.naturalWidth || imgEl.width) * scale));
  const h = Math.max(1, Math.round((imgEl.naturalHeight || imgEl.height) * scale));

  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.drawImage(imgEl, 0, 0, w, h);

  let alphaMask;
  let faceInfo = null;
  let usedAI = false;
  const ok = await ensureAI();
  if (request !== imageRequest) return;
  if (ok && segmenter) {
    try {
      setProcessing(true, '本地 AI 正在识别人像发丝与双目位置...');
      await new Promise((r) => requestAnimationFrame(r));
      if (request !== imageRequest) return;
      const segRes = segmenter.segment(c);
      const confMask = segRes.confidenceMasks?.[0];
      if (confMask) {
        const raw = confMask.getAsFloat32Array();
        const mw = confMask.width, mh = confMask.height;
        if (mw === w && mh === h) {
          alphaMask = new Float32Array(raw);
        } else {
          // Bilinear resize mask to source dimensions
          const out = new Float32Array(w * h);
          for (let y = 0; y < h; y++) {
            const sy = (y / h) * (mh - 1);
            const y0 = Math.floor(sy), y1 = Math.min(mh - 1, y0 + 1), fy = sy - y0;
            for (let x = 0; x < w; x++) {
              const sx = (x / w) * (mw - 1);
              const x0 = Math.floor(sx), x1 = Math.min(mw - 1, x0 + 1), fx = sx - x0;
              const v00 = raw[y0 * mw + x0], v10 = raw[y0 * mw + x1];
              const v01 = raw[y1 * mw + x0], v11 = raw[y1 * mw + x1];
              out[y * w + x] = (v00 * (1 - fx) + v10 * fx) * (1 - fy) + (v01 * (1 - fx) + v11 * fx) * fy;
            }
          }
          alphaMask = out;
        }
        confMask.close();
        usedAI = true;
      } else {
        alphaMask = fallbackSegment(c);
      }

      if (faceDetector) {
        const fRes = faceDetector.detect(c);
        const det = fRes.detections?.[0];
        if (det && det.boundingBox) {
          const b = det.boundingBox;
          const kps = det.keypoints || [];
          // MediaPipe BlazeFace keypoints: 0=right eye, 1=left eye (normalized 0..1)
          let rightEye = null, leftEye = null, rollRad = 0;
          if (kps.length >= 2) {
            rightEye = { x: kps[0].x * w, y: kps[0].y * h };
            leftEye = { x: kps[1].x * w, y: kps[1].y * h };
            const dx = leftEye.x - rightEye.x;
            const dy = leftEye.y - rightEye.y;
            if (Math.abs(dx) > 4) {
              rollRad = Math.atan2(dy, dx);
              // Clamp extreme angles
              if (Math.abs(rollRad) > 0.35) rollRad = 0;
            }
          }
          faceInfo = {
            box: { x: b.originX, y: b.originY, w: b.width, h: b.height },
            leftEye,
            rightEye,
            rollRad,
          };
        }
      }
    } catch (err) {
      console.warn('Segment error, using fallback:', err);
      if (!alphaMask) alphaMask = fallbackSegment(c);
    }
  } else {
    alphaMask = fallbackSegment(c);
  }

  state.compareOrig = false;
  $('btnCompare').classList.remove('is-active');
  state.builtinMask = alphaMask;
  if (models.active()) {
    setProcessing(true, 'MODNet 正在本地抠图…');
    const next = await models.predict(c);
    if (request !== imageRequest) return;
    if (next) { alphaMask = next; usedAI = true; }
  }
  state.isDemo = false;
  state.srcCanvas = c;
  state.edits = [];
  state.alphaMask = alphaMask;
  state.softAlpha = alphaMask !== state.builtinMask;
  state.faceInfo = faceInfo;
  applyAutoFraming();
  setProcessing(false);
  renderAll();
  showToast(faceInfo ? '本地 AI 抠图与双目水平校准完成' :
    usedAI ? '本地 AI 抠图完成，可拖动微调构图' : '已用基础模式完成抠图，可手动修补');
}

// ---------- Auto Biometric Framing ----------
function applyAutoFraming() {
  state.offsetX = 0;
  state.offsetY = 0;
  state.rotation = 0;
  state.zoom = 100;

  if (!state.srcCanvas) return;
  const sw = state.srcCanvas.width, sh = state.srcCanvas.height;
  const tw = mmToPx(state.spec.wMm, 300), th = mmToPx(state.spec.hMm, 300);

  if (state.faceInfo && state.autoCenter) {
    const f = state.faceInfo;
    if (state.autoLevel && f.rollRad) {
      state.rotation = -f.rollRad;
    }
    // National ID standard: face box height ~ 44% of photo height; eye line at ~ 42% from top
    const desiredFaceH = th * 0.43;
    const baseCover = Math.max(tw / sw, th / sh);
    const desiredScale = desiredFaceH / Math.max(1, f.box.h);
    const zoomRatio = Math.max(0.65, Math.min(1.75, desiredScale / baseCover));
    state.zoom = Math.round(zoomRatio * 100);

    const faceCenterX = f.box.x + f.box.w * 0.5;
    const eyeY = f.leftEye && f.rightEye ? (f.leftEye.y + f.rightEye.y) * 0.5 : (f.box.y + f.box.h * 0.38);

    const actualScale = baseCover * (state.zoom / 100);
    // Offset in output-space pixels relative to center
    state.offsetX = Math.round((sw * 0.5 - faceCenterX) * actualScale);
    state.offsetY = Math.round((sh * 0.5 - eyeY) * actualScale - th * 0.08);
  }

  $('rangeZoom').value = state.zoom;
  $('valZoom').textContent = `${state.zoom}%`;
}

// ---------- Composite Single ID Photo to Any Canvas ----------
let cached;
function getMatte() {
  const {srcCanvas, alphaMask, feather, edits} = state;
  if (cached?.srcCanvas !== srcCanvas || cached.feather !== feather || cached.alphaMask !== alphaMask) {
    const base = autoMatte(srcCanvas, alphaMask, feather, state.softAlpha);
    cached = {srcCanvas, feather, base, alphaMask};
  }
  if (cached.edits !== edits) {
    if (!edits.length) cached.alpha = cached.base;
    else {
      const layer = createMatte(srcCanvas, cached.base);
      layer.replay(edits);
      cached.alpha = layer.alpha;
    }
    cached.edits = edits;
    cached.foreground = null;
  }
  return cached;
}

function foreground() {
  const cache = getMatte();
  if (cache.foreground && cache.brightness === state.brightness) return cache.foreground;
  const fg = document.createElement('canvas');
  fg.width = state.srcCanvas.width;
  fg.height = state.srcCanvas.height;
  const pixels = state.srcCanvas.getContext('2d').getImageData(0,0,fg.width,fg.height);
  const gain = 1 + state.brightness/100;
  for (let i=0; i<cache.alpha.length; i++) {
    const offset = 4*i;
    for (let j=0; j<3; j++) pixels.data[offset+j] *= gain;
    pixels.data[offset+3] = cache.alpha[i];
  }
  fg.getContext('2d').putImageData(pixels,0,0);
  cache.brightness = state.brightness;
  cache.foreground = fg;
  return cache.foreground;
}

function renderIdPhotoToCanvas(outCanvas, overrideBg = null, transparentBg = false, draft = null) {
  const tw = outCanvas.width, th = outCanvas.height;
  const ctx = outCanvas.getContext('2d');
  ctx.clearRect(0, 0, tw, th);

  if (!transparentBg) {
    const bgVal = overrideBg || state.bgColor;
    if (bgVal === 'gradient-blue') {
      const g = ctx.createLinearGradient(0, 0, 0, th);
      g.addColorStop(0, '#5ba3eb');
      g.addColorStop(1, '#2b6cb0');
      ctx.fillStyle = g;
    } else {
      ctx.fillStyle = bgVal;
    }
    ctx.fillRect(0, 0, tw, th);
  }

  if (!state.srcCanvas) return;

  const sw = state.srcCanvas.width, sh = state.srcCanvas.height;
  const baseScale = Math.max(tw / sw, th / sh);
  const scale = baseScale * (state.zoom / 100);

  // Scale offsets proportionally if rendering at different resolution than 300 DPI reference
  const refTw = mmToPx(state.spec.wMm, 300);
  const resRatio = tw / Math.max(1, refTw);

  if (state.compareOrig && outCanvas === $('previewCanvas') && !draft) {
    ctx.save();
    ctx.translate(tw / 2 + state.offsetX * resRatio, th / 2 + state.offsetY * resRatio);
    ctx.rotate(state.rotation);
    ctx.scale(scale, scale);
    ctx.drawImage(state.srcCanvas, -sw / 2, -sh / 2);
    ctx.restore();
    return;
  }

  const fg = draft || foreground();

  ctx.save();
  ctx.translate(tw / 2 + state.offsetX * resRatio, th / 2 + state.offsetY * resRatio);
  ctx.rotate(state.rotation);
  ctx.scale(scale, scale);
  if (draft) ctx.filter = `brightness(${100 + state.brightness}%)`;
  ctx.drawImage(fg, -sw / 2, -sh / 2);

  // Gentle skin smoothing / soft glow pass
  if (state.smooth > 0) {
    ctx.globalAlpha = (state.smooth / 100) * 0.28;
    ctx.filter = `brightness(${draft ? 100 + state.brightness : 100}%) blur(${Math.max(1, (state.smooth / 100) * 3.5)}px) saturate(1.04)`;
    ctx.drawImage(fg, -sw / 2, -sh / 2);
    ctx.filter = 'none';
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

// ---------- Biometric Guides Overlay ----------
function renderGuides() {
  const gc = $('guideCanvas');
  const pc = $('previewCanvas');
  gc.width = pc.width;
  gc.height = pc.height;
  const ctx = gc.getContext('2d');
  ctx.clearRect(0, 0, gc.width, gc.height);
  if (!state.showGuides || state.compareOrig) return;

  const w = gc.width, h = gc.height;
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.lineWidth = Math.max(1, w / 300);
  ctx.setLineDash([6, 5]);

  // Center vertical axis
  ctx.beginPath();
  ctx.moveTo(w * 0.5, 0);
  ctx.lineTo(w * 0.5, h);
  ctx.stroke();

  // Horizontal lines: crown (~10%), eyes (~42%), chin (~72%)
  const lines = [
    { y: h * 0.10, label: '头顶线' },
    { y: h * 0.42, label: '眼位线' },
    { y: h * 0.72, label: '下巴线' },
  ];
  ctx.font = `${Math.max(10, Math.round(w / 28))}px -apple-system, sans-serif`;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
  for (const ln of lines) {
    ctx.beginPath();
    ctx.moveTo(0, ln.y);
    ctx.lineTo(w, ln.y);
    ctx.stroke();
    ctx.fillText(ln.label, 8, ln.y - 4);
  }
  ctx.restore();
}

// ---------- Print Sheet Layout Calculator & Renderer ----------
function computePrintLayout(paperKey = state.paper) {
  const paper = PAPERS[paperKey] || PAPERS['6inch'];
  const pw = paper.wMm, ph = paper.hMm;
  const iw = state.spec.wMm, ih = state.spec.hMm;
  const gap = state.gapMm, margin = state.marginMm;

  const usableW = Math.max(1, pw - margin * 2);
  const usableH = Math.max(1, ph - margin * 2);

  // Try normal vs rotated photo orientation and pick whichever packs more photos
  const colsA = Math.floor((usableW + gap) / (iw + gap));
  const rowsA = Math.floor((usableH + gap) / (ih + gap));
  const countA = colsA * rowsA;

  const colsB = Math.floor((usableW + gap) / (ih + gap));
  const rowsB = Math.floor((usableH + gap) / (iw + gap));
  const countB = colsB * rowsB;

  const rotated = countB > countA;
  const count = rotated ? countB : countA;
  const cols = count ? (rotated ? colsB : colsA) : 0;
  const rows = count ? (rotated ? rowsB : rowsA) : 0;
  const cellW = rotated ? ih : iw;
  const cellH = rotated ? iw : ih;

  return { paper, pw, ph, cols, rows, count, rotated, cellW, cellH, gap, margin };
}

function printFitMessage(layout) {
  return `${layout.paper.short} 相纸在当前边距内放不下完整照片。请换大一号相纸，或调整照片尺寸、边距。`;
}

function getExportPrintLayout() {
  const layout = computePrintLayout();
  if (layout.count) return layout;
  showToast(printFitMessage(layout));
  return null;
}

function renderPrintSheet(canvas, dpi = 150, layout = computePrintLayout()) {
  const wPx = mmToPx(layout.pw, dpi);
  const hPx = mmToPx(layout.ph, dpi);
  canvas.width = wPx;
  canvas.height = hPx;
  const ctx = canvas.getContext('2d');

  // Crisp photo paper white background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, wPx, hPx);
  if (!layout.count) return layout;

  // Render primary & optional secondary color single photo
  const singleW = mmToPx(state.spec.wMm, dpi);
  const singleH = mmToPx(state.spec.hMm, dpi);

  const primaryTile = document.createElement('canvas');
  primaryTile.width = singleW;
  primaryTile.height = singleH;
  renderIdPhotoToCanvas(primaryTile, state.bgColor);

  const mixed = state.mixColor && layout.count > 1;
  let secondaryTile = primaryTile;
  if (mixed) {
    const altColor = state.bgColor.toUpperCase() === '#FFFFFF' ? '#438EDB' : '#FFFFFF';
    secondaryTile = document.createElement('canvas');
    secondaryTile.width = singleW;
    secondaryTile.height = singleH;
    renderIdPhotoToCanvas(secondaryTile, altColor);
  }

  const cellWPx = mmToPx(layout.cellW, dpi);
  const cellHPx = mmToPx(layout.cellH, dpi);
  const gapPx = mmToPx(layout.gap, dpi);

  const gridW = layout.cols * cellWPx + (layout.cols - 1) * gapPx;
  const gridH = layout.rows * cellHPx + (layout.rows - 1) * gapPx;
  const startX = Math.round((wPx - gridW) / 2);
  const startY = Math.round((hPx - gridH) / 2);

  const splitRow = Math.ceil(layout.rows / 2);
  const splitCol = Math.ceil(layout.cols / 2);

  for (let r = 0; r < layout.rows; r++) {
    for (let c = 0; c < layout.cols; c++) {
      const alt = layout.rows === 1 ? c >= splitCol : r >= splitRow;
      const tile = alt ? secondaryTile : primaryTile;
      const x = startX + c * (cellWPx + gapPx);
      const y = startY + r * (cellHPx + gapPx);

      ctx.save();
      if (layout.rotated) {
        ctx.translate(x + cellWPx / 2, y + cellHPx / 2);
        ctx.rotate(Math.PI / 2);
        ctx.drawImage(tile, -singleW / 2, -singleH / 2, singleW, singleH);
      } else {
        ctx.drawImage(tile, x, y, cellWPx, cellHPx);
      }
      ctx.restore();

      // Subtle hairline border so white-background photos remain visible for cutting
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
      ctx.lineWidth = Math.max(1, dpi / 250);
      ctx.strokeRect(x + 0.5, y + 0.5, cellWPx - 1, cellHPx - 1);

      // Precision corner crop marks
      if (state.cropMarks) {
        const markLen = Math.max(4, Math.round((2.2 / 25.4) * dpi));
        const markOff = Math.max(2, Math.round((0.8 / 25.4) * dpi));
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = Math.max(1, dpi / 220);
        ctx.beginPath();
        // Top-left
        ctx.moveTo(x - markOff, y); ctx.lineTo(x - markOff - markLen, y);
        ctx.moveTo(x, y - markOff); ctx.lineTo(x, y - markOff - markLen);
        // Top-right
        ctx.moveTo(x + cellWPx + markOff, y); ctx.lineTo(x + cellWPx + markOff + markLen, y);
        ctx.moveTo(x + cellWPx, y - markOff); ctx.lineTo(x + cellWPx, y - markOff - markLen);
        // Bottom-left
        ctx.moveTo(x - markOff, y + cellHPx); ctx.lineTo(x - markOff - markLen, y + cellHPx);
        ctx.moveTo(x, y + cellHPx + markOff); ctx.lineTo(x, y + cellHPx + markOff + markLen);
        // Bottom-right
        ctx.moveTo(x + cellWPx + markOff, y + cellHPx); ctx.lineTo(x + cellWPx + markOff + markLen, y + cellHPx);
        ctx.moveTo(x + cellWPx, y + cellHPx + markOff); ctx.lineTo(x + cellWPx, y + cellHPx + markOff + markLen);
        ctx.stroke();
      }
    }
  }

  return layout;
}

function renderRulers(layout) {
  const rt = $('rulerTop');
  const rl = $('rulerLeft');
  const tw = rt.clientWidth || 720;
  const th = rt.clientHeight || 26;
  rt.width = tw; rt.height = th;
  const ctxT = rt.getContext('2d');
  ctxT.clearRect(0, 0, tw, th);
  ctxT.strokeStyle = '#94a3b8';
  ctxT.fillStyle = '#64748b';
  ctxT.font = '10px -apple-system, sans-serif';
  const stepPx = tw / Math.max(10, layout.pw);
  for (let mm = 0; mm <= layout.pw; mm += 5) {
    const x = Math.round(mm * stepPx) + 0.5;
    const major = mm % 10 === 0;
    ctxT.beginPath();
    ctxT.moveTo(x, th);
    ctxT.lineTo(x, major ? th - 11 : th - 6);
    ctxT.stroke();
    if (major && mm > 0 && mm < layout.pw) {
      ctxT.fillText(String(mm), x + 2, 11);
    }
  }

  const lw = rl.clientWidth || 26;
  const lh = rl.clientHeight || 520;
  rl.width = lw; rl.height = lh;
  const ctxL = rl.getContext('2d');
  ctxL.clearRect(0, 0, lw, lh);
  ctxL.strokeStyle = '#94a3b8';
  ctxL.fillStyle = '#64748b';
  ctxL.font = '10px -apple-system, sans-serif';
  const stepPy = lh / Math.max(10, layout.ph);
  for (let mm = 0; mm <= layout.ph; mm += 5) {
    const y = Math.round(mm * stepPy) + 0.5;
    const major = mm % 10 === 0;
    ctxL.beginPath();
    ctxL.moveTo(lw, y);
    ctxL.lineTo(major ? lw - 11 : lw - 6, y);
    ctxL.stroke();
    if (major && mm > 0 && mm < layout.ph) {
      ctxL.fillText(String(mm), 2, y - 2);
    }
  }
}

// ---------- Exact-KB Binary Search Compressor ----------
function boundedInput(id, fallback) {
  const input = $(id);
  const value = Number.isFinite(input.valueAsNumber) ? input.valueAsNumber : fallback;
  input.value = Math.max(Number(input.min), Math.min(Number(input.max), value));
  return input.valueAsNumber;
}

function invalidateCompression(message) {
  ++compressionRequest;
  state.compressedBlob = null;
  if (state.compressedUrl) URL.revokeObjectURL(state.compressedUrl);
  state.compressedUrl = null;
  $('compressPreviewImg').removeAttribute('src');
  $('compOutSize').textContent = '-- KB';
  $('compOutQuality').textContent = '--';
  $('compOutDim').textContent = '--';
  syncExportButtons();
  $('compressStatus').dataset.state = 'pending';
  $('compressStatus').textContent = message;
}

async function runKbCompression() {
  invalidateCompression('正在计算压缩结果…');
  const request = compressionRequest;
  const dpi = state.dpi;
  const targetKb = boundedInput('customKbInput', state.targetKb);
  state.targetKb = targetKb;
  $('kbPresets').querySelectorAll('.kb-chip').forEach(el => {
    el.classList.toggle('is-active', Number(el.dataset.kb) === targetKb);
  });
  const w = mmToPx(state.spec.wMm, dpi);
  const h = mmToPx(state.spec.hMm, dpi);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  renderIdPhotoToCanvas(c);

  const maxBytes = targetKb * 1024;
  const toBlob = quality => encodeJpeg(c, dpi, quality);
  const fail = () => {
    $('compressStatus').dataset.state = 'warning';
    $('compressStatus').textContent = '浏览器无法编码此 JPG，请缩小规格或降低 DPI 后重试。';
  };

  let lo = 0, hi = 0.98, bestBlob = null, bestQ = 0;
  for (let i = 0; i < 9; i++) {
    const mid = (lo + hi) / 2;
    const b = await toBlob(mid);
    if (request !== compressionRequest) return;
    if (!b) return fail();
    if (b.size <= maxBytes) {
      bestBlob = b;
      bestQ = mid;
      lo = mid;
    } else {
      hi = mid;
    }
  }
  if (!bestBlob) {
    bestBlob = await toBlob(0);
  }

  if (request !== compressionRequest) return;
  if (!bestBlob) return fail();
  state.compressedBlob = bestBlob;
  state.compressedUrl = URL.createObjectURL(bestBlob);
  syncExportButtons();

  $('compressPreviewImg').src = state.compressedUrl;
  $('compOutSize').textContent = `${(bestBlob.size / 1024).toFixed(1)} KB`;
  $('compOutQuality').textContent = `${Math.round(bestQ * 100)}%`;
  $('compOutDim').textContent = `${w}×${h}px`;

  const ok = bestBlob.size <= maxBytes;
  $('compressStatus').dataset.state = ok ? 'success' : 'warning';
  $('compressStatus').innerHTML = ok
    ? `<i class="fa-solid fa-circle-check"></i> 已匹配最高画质（${(bestBlob.size / 1024).toFixed(1)} KB ≤ ${targetKb} KB）`
    : `<i class="fa-solid fa-triangle-exclamation"></i> 已压至最低画质（${(bestBlob.size / 1024).toFixed(1)} KB），建议适当调大上限`;
}

function exportCompressedJpg() {
  const blob = state.compressedBlob;
  if (!blob) return showToast('请等压缩计算完成后再导出');
  const meetsLimit = blob.size <= state.targetKb * 1024;
  const suffix = meetsLimit ? `${state.targetKb}kb` : `${blob.size}bytes`;
  downloadBlob(blob, `id-photo-${state.spec.id}-${suffix}.jpg`,
    meetsLimit ? '已下载压缩电子照' : '已下载最低画质版本，文件仍超过目标上限');
}

// ---------- Exact-MM PDF Generator (PDF 1.4, zero dependencies) ----------
function buildPdfFromJpeg(jpegBytes, imgW, imgH, widthMm, heightMm) {
  const wPt = ((widthMm / 25.4) * 72).toFixed(2);
  const hPt = ((heightMm / 25.4) * 72).toFixed(2);
  const enc = new TextEncoder();
  const chunks = [];
  const offsets = [0];
  let byteLen = 0;

  const pushStr = (s) => {
    const b = enc.encode(s);
    chunks.push(b);
    byteLen += b.length;
  };
  const pushBytes = (b) => {
    chunks.push(b);
    byteLen += b.length;
  };

  pushStr('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');

  offsets.push(byteLen);
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  offsets.push(byteLen);
  pushStr('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');

  offsets.push(byteLen);
  pushStr(`3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${wPt} ${hPt}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`);

  offsets.push(byteLen);
  pushStr(`4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${imgW} /Height ${imgH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`);
  pushBytes(jpegBytes);
  pushStr('\nendstream\nendobj\n');

  const contentStream = `q ${wPt} 0 0 ${hPt} 0 0 cm /Im0 Do Q\n`;
  offsets.push(byteLen);
  pushStr(`5 0 obj\n<< /Length ${contentStream.length} >>\nstream\n${contentStream}endstream\nendobj\n`);

  const xrefPos = byteLen;
  pushStr(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  for (let i = 1; i < offsets.length; i++) {
    pushStr(String(offsets[i]).padStart(10, '0') + ' 00000 n \n');
  }
  pushStr(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`);

  return new Blob(chunks, { type: 'application/pdf' });
}

// ---------- Pure-JS ZIP Builder (Store mode) ----------
const crcTable = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = crcTable[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function buildZip(entries) {
  const enc = new TextEncoder();
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = enc.encode(entry.name);
    const data = entry.data;
    const crc = crc32(data);

    const lh = new ArrayBuffer(30);
    const lv = new DataView(lh);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(8, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    localParts.push(new Uint8Array(lh), nameBytes, data);

    const ch = new ArrayBuffer(46);
    const cv = new DataView(ch);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(10, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    centralParts.push(new Uint8Array(ch), nameBytes);

    offset += 30 + nameBytes.length + data.length;
  }

  let cdSize = 0;
  for (const p of centralParts) cdSize += p.length;

  const eocd = new ArrayBuffer(22);
  const ev = new DataView(eocd);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);

  return new Blob([...localParts, ...centralParts, new Uint8Array(eocd)], { type: 'application/zip' });
}

function downloadBlob(blob, filename, success) {
  let url;
  const a = document.createElement('a');
  try {
    url = URL.createObjectURL(blob);
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
  } catch {
    return showToast('下载失败，请检查浏览器下载权限后重试。');
  } finally {
    a.remove();
    if (url) setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  showToast(success);
}

// ---------- Render All Views ----------
function renderAll() {
  const pw = mmToPx(state.spec.wMm, 300);
  const ph = mmToPx(state.spec.hMm, 300);
  const preview = $('previewCanvas');
  preview.width = pw;
  preview.height = ph;
  renderIdPhotoToCanvas(preview);
  renderGuides();

  const exportSize = `${mmToPx(state.spec.wMm)}×${mmToPx(state.spec.hMm)}px`;
  const specStr = `${exportSize} · ${state.dpi} DPI`;
  $('specMetaLabel').textContent = specStr;
  $('stageSpecText').textContent = `${state.dpi} DPI · ${exportSize}`;
  $('bgColorLabel').textContent = state.bgColor === 'gradient-blue' ? '渐变蓝' : `${state.bgName} ${state.bgColor.toUpperCase()}`;

  const layout = renderPrintSheet($('miniPrintCanvas'), 120);
  const fitMessage = layout.count ? '' : printFitMessage(layout);
  const miniMeta = fitMessage || `${layout.paper.short} · ${layout.pw}×${layout.ph}mm · ${layout.count} 张${state.spec.name}照`;
  if ($('miniPrintMeta').textContent !== miniMeta) $('miniPrintMeta').textContent = miniMeta;
  syncExportButtons(layout);

  if (state.mode === 'print') {
    renderPrintSheet($('fullPrintCanvas'), 150, layout);
    const fullW = mmToPx(layout.pw, state.dpi);
    const fullH = mmToPx(layout.ph, state.dpi);
    const mixNote = !state.mixColor ? '' : layout.count > 1 ? '（双底色混排）' : '（仅能排一张，未混排）';
    const caption = fitMessage || `${layout.paper.name} · ${fullW}×${fullH} px · ${state.dpi} DPI · 共 ${layout.count} 张${mixNote}`;
    if ($('fullPrintCaption').textContent !== caption) $('fullPrintCaption').textContent = caption;
    $('printDpiLabel').textContent = `${state.dpi} DPI`;
    $('printCountLabel').textContent = layout.count ? `${layout.count} 张 (${layout.cols}×${layout.rows})` : '0 张';
    renderRulers(layout);
  } else if (state.mode === 'compress') {
    runKbCompression();
  }
}

async function encodedBytes(canvas, type, quality) {
  try {
    const blob = await new Promise(resolve => canvas.toBlob(resolve, type, quality));
    // Unsupported encoders may silently return a PNG. Never patch its bytes as JFIF.
    if (!blob?.size || blob.type !== type) return null;
    return new Uint8Array(await blob.arrayBuffer());
  } catch {
    return null;
  }
}

async function encodeJpeg(canvas, dpi, quality) {
  const bytes = await encodedBytes(canvas, 'image/jpeg', quality);
  if (!bytes || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  const jfif = [0x4a, 0x46, 0x49, 0x46, 0];
  for (let offset = 2; offset + 4 < bytes.length && bytes[offset] === 0xff;) {
    const marker = bytes[offset + 1];
    if (marker === 0xda || marker === 0xd9) break;
    const length = bytes[offset + 2] * 256 + bytes[offset + 3];
    if (length < 2 || offset + 2 + length > bytes.length) break;
    if (marker === 0xe0 && length >= 16 && jfif.every((b, i) => bytes[offset + 4 + i] === b)) {
      bytes[offset + 11] = 1; // Dots per inch
      new DataView(bytes.buffer).setUint16(offset + 12, dpi);
      new DataView(bytes.buffer).setUint16(offset + 14, dpi);
      return new Blob([bytes], {type:'image/jpeg'});
    }
    offset += length + 2;
  }
  const app0 = new Uint8Array([0xff, 0xe0, 0, 16, ...jfif, 1, 1, 1,
    dpi >> 8, dpi & 255, dpi >> 8, dpi & 255, 0, 0]);
  return new Blob([bytes.subarray(0, 2), app0, bytes.subarray(2)], {type:'image/jpeg'});
}

async function encodePng(canvas, dpi) {
  const bytes = await encodedBytes(canvas, 'image/png');
  if (!bytes || bytes.length < 33 || bytes[0] !== 0x89 || bytes[1] !== 0x50) return null;
  const input = new DataView(bytes.buffer);
  const chunk = new Uint8Array(21);
  const view = new DataView(chunk.buffer);
  const density = Math.round(dpi / 0.0254);
  view.setUint32(0, 9);
  chunk.set([0x70, 0x48, 0x59, 0x73], 4); // pHYs
  view.setUint32(8, density);
  view.setUint32(12, density);
  chunk[16] = 1;
  view.setUint32(17, crc32(chunk.subarray(4, 17)));
  for (let offset = 33; offset + 12 <= bytes.length;) {
    const size = input.getUint32(offset) + 12;
    const type = input.getUint32(offset + 4);
    if (type === 0x70485973) return new Blob([bytes.subarray(0, offset), chunk, bytes.subarray(offset + size)], {type:'image/png'});
    if (type === 0x49444154 || offset + size > bytes.length) break;
    offset += size;
  }
  return new Blob([bytes.subarray(0, 33), chunk, bytes.subarray(33)], {type:'image/png'});
}

// ---------- Export Handlers ----------
async function exportSingleJpg() {
  const { dpi, spec } = state;
  const c = document.createElement('canvas');
  c.width = mmToPx(spec.wMm, dpi);
  c.height = mmToPx(spec.hMm, dpi);
  renderIdPhotoToCanvas(c);
  const blob = await encodeJpeg(c, dpi, 0.96);
  if (!blob) return showToast('浏览器无法编码该尺寸的 JPG');
  downloadBlob(blob, `id-photo-${spec.id}-${dpi}dpi.jpg`, '已导出高清电子照 JPG');
}

async function exportSinglePng() {
  const { dpi, spec } = state;
  const c = document.createElement('canvas');
  c.width = mmToPx(spec.wMm, dpi);
  c.height = mmToPx(spec.hMm, dpi);
  renderIdPhotoToCanvas(c, null, true);
  const blob = await encodePng(c, dpi);
  if (!blob) return showToast('浏览器无法编码该尺寸的 PNG');
  downloadBlob(blob, `id-photo-${spec.id}-transparent.png`, '已导出无损透明背景 PNG');
}

async function exportPrintJpg() {
  const layout = getExportPrintLayout();
  if (!layout) return;
  const { dpi, paper, spec } = state;
  const c = document.createElement('canvas');
  renderPrintSheet(c, dpi, layout);
  const blob = await encodeJpeg(c, dpi, 0.96);
  if (!blob) return showToast('浏览器无法编码该尺寸的 JPG');
  downloadBlob(blob, `id-print-${paper}-${spec.id}-${dpi}dpi.jpg`, `已导出 ${dpi} DPI 冲印排版图 JPG`);
}

async function exportPrintPdf() {
  const layout = getExportPrintLayout();
  if (!layout) return;
  const { dpi, paper } = state;
  const c = document.createElement('canvas');
  renderPrintSheet(c, dpi, layout);
  const jpgBlob = await encodeJpeg(c, dpi, 0.95);
  if (!jpgBlob) return showToast('浏览器无法编码该尺寸的冲印图');
  const jpgBytes = new Uint8Array(await jpgBlob.arrayBuffer());
  const pdfBlob = buildPdfFromJpeg(jpgBytes, c.width, c.height, layout.pw, layout.ph);
  downloadBlob(pdfBlob, `id-print-${paper}-${layout.pw}x${layout.ph}mm.pdf`, '已导出精确毫米印刷 PDF');
}

async function exportZipBundle() {
  const layout = getExportPrintLayout();
  if (!layout) return;
  const { dpi, paper, spec } = state;
  const singleC = document.createElement('canvas');
  singleC.width = mmToPx(spec.wMm, dpi);
  singleC.height = mmToPx(spec.hMm, dpi);
  renderIdPhotoToCanvas(singleC);
  const sheetC = document.createElement('canvas');
  renderPrintSheet(sheetC, dpi, layout);
  const [single, sheet] = await Promise.all([
    encodeJpeg(singleC, dpi, 0.96),
    encodeJpeg(sheetC, dpi, 0.95),
  ]);
  if (!single) return showToast('浏览器无法编码该尺寸的电子照');
  const singleJpg = new Uint8Array(await single.arrayBuffer());
  if (!sheet) return showToast('浏览器无法编码该尺寸的冲印图');
  const sheetJpg = new Uint8Array(await sheet.arrayBuffer());
  const sheetPdf = new Uint8Array(await buildPdfFromJpeg(sheetJpg, sheetC.width, sheetC.height, layout.pw, layout.ph).arrayBuffer());

  const zipBlob = buildZip([
    { name: `electronic-${spec.id}-${dpi}dpi.jpg`, data: singleJpg },
    { name: `print-sheet-${paper}-${dpi}dpi.jpg`, data: sheetJpg },
    { name: `print-sheet-${paper}-${layout.pw}x${layout.ph}mm.pdf`, data: sheetPdf },
  ]);
  downloadBlob(zipBlob, `id-photo-pack-${spec.id}.zip`, '已打包下载电子照 + 冲印排版图 + 印刷 PDF (ZIP)');
}

// ---------- UI Binding ----------
function customSpec() {
  const wMm = boundedInput('customW', 35);
  const hMm = boundedInput('customH', 45);
  return { id: 'custom', name: '自定义', wMm, hMm, desc: `${wMm}×${hMm}mm` };
}

function buildSpecGrid() {
  const grid = $('specGrid');
  grid.innerHTML = '';
  for (const sp of SPECS) {
    const btn = document.createElement('button');
    btn.className = 'spec-card' + (sp.id === state.spec.id ? ' is-active' : '');
    btn.dataset.specId = sp.id;
    btn.innerHTML = `<span class="spec-name">${sp.name}</span><span class="spec-dim">${sp.desc}</span>`;
    btn.addEventListener('click', () => {
      grid.querySelectorAll('.spec-card').forEach((el) => el.classList.remove('is-active'));
      btn.classList.add('is-active');
      $('customSpecBox').hidden = sp.id !== 'custom';
      state.spec = sp.id === 'custom' ? customSpec() : { ...sp };
      applyAutoFraming();
      renderAll();
    });
    grid.appendChild(btn);
  }
}

function switchMode(mode) {
  state.mode = mode;
  document.querySelectorAll('.mode-tab').forEach((t) => {
    const active = t.dataset.mode === mode;
    t.classList.toggle('is-active', active);
    t.setAttribute('aria-selected', String(active));
  });
  document.querySelectorAll('.mode-view').forEach((v) => {
    v.classList.toggle('is-active', v.id === `view-${mode}`);
  });
  renderAll();
}

function bindEvents() {
  // Mode tabs
  document.querySelectorAll('.mode-tab').forEach((btn) => {
    btn.addEventListener('click', () => switchMode(btn.dataset.mode));
  });
  $('btnJumpPrint').addEventListener('click', () => switchMode('print'));
  $('miniSheetCard').addEventListener('click', () => switchMode('print'));
  $('btnOpenCompress').addEventListener('click', () => switchMode('compress'));

  // Custom spec
  $('btnApplyCustomSpec').addEventListener('click', () => {
    state.spec = customSpec();
    applyAutoFraming();
    renderAll();
  });

  // Background swatches
  $('bgSwatches').addEventListener('click', (e) => {
    const sw = e.target.closest('.swatch[data-bg]');
    if (!sw) return;
    $('bgSwatches').querySelectorAll('.swatch').forEach((el) => el.classList.remove('is-active'));
    sw.classList.add('is-active');
    state.bgType = sw.dataset.bg;
    state.bgColor = sw.dataset.color;
    state.bgName = sw.dataset.name;
    renderAll();
  });
  $('customBgPicker').addEventListener('input', (e) => {
    $('bgSwatches').querySelectorAll('.swatch').forEach((el) => el.classList.remove('is-active'));
    e.target.closest('.swatch').classList.add('is-active');
    state.bgType = 'custom';
    state.bgColor = e.target.value;
    state.bgName = '自定义';
    renderAll();
  });

  // Sliders
  const bindRange = (id, key, valId, fmt) => {
    $(id).addEventListener('input', (e) => {
      state[key] = Number(e.target.value);
      $(valId).textContent = fmt(state[key]);
      renderAll();
    });
  };
  bindRange('rangeFeather', 'feather', 'valFeather', (v) => `${v}%`);
  bindRange('rangeBright', 'brightness', 'valBright', (v) => `${v > 0 ? '+' : ''}${v}%`);
  bindRange('rangeSmooth', 'smooth', 'valSmooth', (v) => `${v}%`);
  bindRange('rangeZoom', 'zoom', 'valZoom', (v) => `${v}%`);
  bindRange('rangeGap', 'gapMm', 'valGap', (v) => `${v.toFixed(1)} mm`);
  bindRange('rangeMargin', 'marginMm', 'valMargin', (v) => `${v.toFixed(1)} mm`);

  $('btnResetAdjust').addEventListener('click', () => {
    state.feather = 35; state.brightness = 6; state.smooth = 18;
    $('rangeFeather').value = 35; $('valFeather').textContent = '35%';
    $('rangeBright').value = 6; $('valBright').textContent = '+6%';
    $('rangeSmooth').value = 18; $('valSmooth').textContent = '18%';
    applyAutoFraming();
    renderAll();
  });

  // Toggles
  $('chkAutoLevel').addEventListener('change', (e) => { state.autoLevel = e.target.checked; applyAutoFraming(); renderAll(); });
  $('chkAutoCenter').addEventListener('change', (e) => { state.autoCenter = e.target.checked; applyAutoFraming(); renderAll(); });
  $('btnAutoAlign').addEventListener('click', () => { applyAutoFraming(); renderAll(); showToast('已按国标比例自动校准'); });

  $('btnGuides').addEventListener('click', () => {
    state.showGuides = !state.showGuides;
    $('btnGuides').classList.toggle('is-active', state.showGuides);
    renderGuides();
  });

  // Compare original (click toggle + hold)
  $('btnCompare').addEventListener('click', () => {
    state.compareOrig = !state.compareOrig;
    $('btnCompare').classList.toggle('is-active', state.compareOrig);
    renderAll();
  });

  initRetouch(state, () => getMatte().base, renderIdPhotoToCanvas, (edits, alpha) => {
    // Reuse the committed mask instead of replaying every operation on closing.
    const cache = getMatte();
    state.edits = cache.edits = edits;
    cache.alpha = alpha;
    cache.foreground = null;
    state.compareOrig = false;
    $('btnCompare').classList.remove('is-active');
    renderAll();
  });

  let dragPointer = null, lastX = 0, lastY = 0;
  $('portraitFrame').addEventListener('pointerdown', (e) => {
    if (dragPointer !== null || e.button !== 0 || !e.isPrimary) return;
    dragPointer = e.pointerId;
    if (e.isTrusted) e.currentTarget.setPointerCapture(e.pointerId);
    lastX = e.clientX;
    lastY = e.clientY;
  });
  window.addEventListener('pointermove', (e) => {
    if (e.pointerId !== dragPointer) return;

    const preview = $('previewCanvas');
    const box = preview.getBoundingClientRect();
    if (!box.width || !box.height) return;
    state.offsetX += (e.clientX - lastX) * preview.width / box.width;
    state.offsetY += (e.clientY - lastY) * preview.height / box.height;
    lastX = e.clientX;
    lastY = e.clientY;
    renderAll();
  });
  const endDrag = e => {
    if (dragPointer === e.pointerId) dragPointer = null;
  };
  window.addEventListener('pointerup', endDrag);
  window.addEventListener('pointercancel', endDrag);
  $('portraitFrame').addEventListener('lostpointercapture', endDrag);

  $('portraitFrame').addEventListener('wheel', (e) => {
    e.preventDefault();
    state.zoom = Math.max(60, Math.min(180, state.zoom + (e.deltaY < 0 ? 4 : -4)));
    $('rangeZoom').value = state.zoom;
    $('valZoom').textContent = `${state.zoom}%`;
    renderAll();
  }, { passive: false });

  // Print options sync
  const syncCropMarks = (val) => {
    state.cropMarks = val;
    $('chkCropMarks').checked = val;
    $('chkCropMarksFull').checked = val;
    renderAll();
  };
  $('chkCropMarks').addEventListener('change', (e) => syncCropMarks(e.target.checked));
  $('chkCropMarksFull').addEventListener('change', (e) => syncCropMarks(e.target.checked));
  const syncPlan = () => {
    const plan = state.paper + (state.mixColor ? '-mix' : state.paper === 'a4' ? '-full' : '-standard');
    $('layoutPlanList').querySelectorAll('.plan-card').forEach(el => {
      el.classList.toggle('is-active', el.dataset.plan === plan);
    });
  };
  $('chkMixColor').addEventListener('change', (e) => {
    state.mixColor = e.target.checked;
    syncPlan();
    renderAll();
  });

  $('miniPaperChips').addEventListener('click', (e) => {
    const btn = e.target.closest('.chip-btn[data-paper]');
    if (!btn) return;
    $('miniPaperChips').querySelectorAll('.chip-btn').forEach((el) => el.classList.remove('is-active'));
    btn.classList.add('is-active');
    state.paper = btn.dataset.paper;
    syncPlan();
    renderAll();
  });

  $('dpiToggle').addEventListener('click', (e) => {
    const btn = e.target.closest('.seg-btn[data-dpi]');
    if (!btn) return;
    $('dpiToggle').querySelectorAll('.seg-btn').forEach((el) => el.classList.remove('is-active'));
    btn.classList.add('is-active');
    state.dpi = Number(btn.dataset.dpi);
    renderAll();
  });

  // Full print layout plans
  $('layoutPlanList').addEventListener('click', (e) => {
    const card = e.target.closest('.plan-card[data-plan]');
    if (!card) return;
    const [paper, layout] = card.dataset.plan.split('-');
    state.paper = paper;
    state.mixColor = layout === 'mix';
    syncPlan();
    $('chkMixColor').checked = state.mixColor;
    $('miniPaperChips').querySelectorAll('.chip-btn').forEach((el) => el.classList.toggle('is-active', el.dataset.paper === state.paper));
    renderAll();
  });

  // Compressor KB presets
  $('kbPresets').addEventListener('click', (e) => {
    const chip = e.target.closest('.kb-chip[data-kb]');
    if (!chip) return;
    $('customKbInput').value = chip.dataset.kb;
    runKbCompression();
  });
  $('customKbInput').addEventListener('input', () => {
    $('kbPresets').querySelectorAll('.kb-chip').forEach(el => el.classList.remove('is-active'));
    invalidateCompression('体积上限已修改，按回车或点击「重新计算」更新照片。');
  });
  $('customKbInput').addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.isComposing) runKbCompression();
  });
  $('btnRunCompress').addEventListener('click', runKbCompression);

  models = initModels(state, showToast, mask => {
    state.alphaMask = mask;
    state.softAlpha = mask !== state.builtinMask;
    state.compareOrig = false;
    $('btnCompare').classList.remove('is-active');
    renderAll();
  });

  // Upload / Drop / Paste
  const handleFile = (file) => {
    if ($('retouch').open || models.busy()) return;
    if (!file || (file.type && !file.type.startsWith('image/'))) {
      showToast('请选择有效的图片文件');
      return;
    }
    const request = ++imageRequest;
    setProcessing(true, '正在读取照片…');
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      if (request === imageRequest) loadUserImage(img, request);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      if (request !== imageRequest) return;
      setProcessing(false);
      showToast('无法读取图片，请重新选择有效的 JPG、PNG 或 WebP。');
    };
    img.src = url;
  };
  $('btnUpload').addEventListener('click', () => $('fileInput').click());
  for (const input of [$('fileInput'), $('cameraInput')]) input.addEventListener('change', (e) => {
    if (e.target.files?.[0]) handleFile(e.target.files[0]);
    e.target.value = '';
  });

  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('drop', (e) => {
    e.preventDefault();
    if (e.dataTransfer?.files?.[0]) handleFile(e.dataTransfer.files[0]);
  });
  window.addEventListener('paste', (e) => {
    if (e.target === $('modelAddress')) return;
    if ($('retouch').open || models.busy()) return;
    const items = e.clipboardData?.items || [];
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        handleFile(item.getAsFile());
        break;
      }
    }
  });

  // Native capture must be requested from the original tap, before any await.
  const video = $('cameraVideo');
  const snap = $('btnSnapPhoto');
  const cameraInput = $('cameraInput');
  let cameraRequest = 0;
  const stopCamera = () => {
    ++cameraRequest;
    cameraStream?.getTracks().forEach(track => track.stop());
    cameraStream = null;
    video.srcObject = null;
    $('cameraModal').hidden = true;
    snap.disabled = true;
    $('btnCamera').disabled = !$('processingMask').hidden || models.busy();
  };
  const cameraErrors = {
    InsecureContext: '拍照需要 HTTPS 安全连接，也可以直接上传照片',
    NotAllowedError: '未获摄像头授权，请在网站设置中允许相机后重试',
    NotFoundError: '没有检测到摄像头，请连接设备或上传照片',
    NotReadableError: '摄像头不可用，请关闭占用相机的应用后重试',
    NotSupportedError: '当前窗口不支持相机预览，请使用系统相机拍摄后上传',
  };
  $('btnCamera').addEventListener('click', async () => {
    if (matchMedia('(pointer: coarse)').matches && 'capture' in cameraInput) {
      cameraInput.click();
      return;
    }
    const request = ++cameraRequest;
    $('btnCamera').disabled = true;
    try {
      if (window.BookStarkTakePhoto) {
        handleFile(await window.BookStarkTakePhoto());
        return;
      }
      if (!window.isSecureContext) return showToast(cameraErrors.InsecureContext);
      if (window.origin === 'null' || !navigator.mediaDevices?.getUserMedia) {
        return showToast(cameraErrors.NotSupportedError);
      }
      const media = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 960 } } });
      if (request !== cameraRequest || document.hidden) {
        media.getTracks().forEach(track => track.stop());
        return;
      }
      cameraStream = media;
      media.getVideoTracks()[0].onended = () => {
        if (cameraStream === media) stopCamera();
      };
      snap.disabled = true;
      video.srcObject = cameraStream;
      $('cameraModal').hidden = false;
      await video.play();
      if (request === cameraRequest) snap.disabled = false;
    } catch (err) {
      if (request !== cameraRequest) return;
      stopCamera();
      if (err.name !== 'AbortError') showToast(cameraErrors[err.name] || cameraErrors.NotSupportedError);
    } finally {
      if (request === cameraRequest && !cameraStream) $('btnCamera').disabled = false;
    }
  });
  window.addEventListener('pagehide', stopCamera);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopCamera(); });
  $('btnCloseCamera').addEventListener('click', stopCamera);
  snap.addEventListener('click', () => {
    const v = video;
    if (v.readyState < 2 || !v.videoWidth) return showToast('请等待相机画面加载');
    const c = document.createElement('canvas');
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    const ctx = c.getContext('2d');
    ctx.translate(c.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(v, 0, 0, c.width, c.height);
    stopCamera();
    const img = new Image();
    img.onload = () => loadUserImage(img);
    img.src = c.toDataURL('image/png');
  });

  // Exports
  $('btnQuickExport').addEventListener('click', () => {
    if (state.mode === 'print') exportPrintJpg();
    else if (state.mode === 'compress') exportCompressedJpg();
    else exportSingleJpg();
  });
  $('btnDownloadSingle').addEventListener('click', exportSingleJpg);
  $('btnDownloadSheetQuick').addEventListener('click', exportPrintJpg);
  $('btnExportPrintJpg').addEventListener('click', exportPrintJpg);
  $('btnExportPrintPdf').addEventListener('click', exportPrintPdf);
  $('btnExportZipAll').addEventListener('click', exportZipBundle);
  $('btnDownloadCompressed').addEventListener('click', exportCompressedJpg);
  $('btnDownloadPng').addEventListener('click', exportSinglePng);

  window.addEventListener('resize', () => {
    if (state.mode === 'print') renderRulers(computePrintLayout(state.paper));
  });
}

// ---------- Boot ----------
buildSpecGrid();
bindEvents();
createDemoPortrait();
renderAll();
$('btnUpload').disabled = false;
$('btnCamera').disabled = false;
// Pre-warm local MediaPipe AI in background
setTimeout(() => { ensureAI(); }, 600);
