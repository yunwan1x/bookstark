// AI 超分实验室 · 100% 本地离线 WebGPU / ONNX Runtime Web 分块超分辨率引擎
import * as ort from './ort/ort.webgpu.min.mjs';

ort.env.wasm.wasmPaths = new URL('./ort/', import.meta.url).href;
ort.env.wasm.numThreads = 1;

const BUILTIN_MODELS = [
  {
    id: 'general-x4',
    name: '通用照片增强 · Real-ESRGAN x4v3',
    shortName: 'Real-ESRGAN x4v3',
    tag: '4.7 MB · 4×',
    desc: 'SRVGGNetCompact 通用写实照片、人像、风景 4× 超分重建',
    url: './models/realesr-general-x4v3.onnx',
    nativeScale: 4,
    fixedTile: 0,
    padMultiple: 1,
    sizeLabel: '4.7 MB',
    arch: 'SRVGGNetCompact (FP32)',
    builtin: true,
  },
  {
    id: 'anime-x4',
    name: '截图 / 文字 / 二次元 · Compact',
    shortName: 'AnimeVideo v3',
    tag: '2.4 MB · 4× 极速',
    desc: '锐利边缘与线条重建，极速适合截图、UI 文字与插画动漫',
    url: './models/realesr-animevideov3.onnx',
    nativeScale: 4,
    fixedTile: 256,
    padMultiple: 1,
    sizeLabel: '2.4 MB',
    arch: 'SRVGGNetCompact 256 (FP32)',
    builtin: true,
  },
  {
    id: 'swin2sr-x2',
    name: '极速 2× 照片超分 · Swin2SR x2',
    shortName: 'Swin2SR Lite x2',
    tag: '7.8 MB · 2×',
    desc: 'Transformer 轻量 2× 无损超分，保留自然胶片纹理',
    url: './models/swin2sr-lightweight-x2.onnx',
    nativeScale: 2,
    fixedTile: 0,
    padMultiple: 8,
    sizeLabel: '7.8 MB',
    arch: 'Swin2SR Lightweight (FP32)',
    builtin: true,
  },
];

const state = {
  mode: 'single',
  viewMode: 'curtain', // curtain | side | loupe
  zoomMode: 'fit',     // fit | 100 | 200
  curtainRatio: 0.5,
  targetScale: 4,      // 2 | 4 | 'custom'
  customTargetW: 2048,
  models: BUILTIN_MODELS.map((m) => ({ ...m, loaded: false })),
  activeModelId: 'general-x4',
  sharpen: 25,
  denoise: 15,
  blend: 0,
  tileSize: 256,
  hasWebGPU: false,
  activeProvider: 'wasm',
  srcCanvas: null,       // original low-res image
  rawUpscaled: null,     // raw neural output canvas (before sharpen/blend)
  finalUpscaled: null,   // post-processed display/export canvas
  isRunning: false,
  singleResultKey: '',
  singleHasAlpha: false,
  batchItems: [],
  batchFormat: 'png',
  keepSuffix: true,
  batchRunning: false,
};

const sessionCache = new Map(); // modelId -> { session, provider, inputName, outputName, scale }
let toastTimer = null;
let imageRequest = 0;
const pendingBatchImages = new Map(); // Image -> temporary thumbnail URL

const $ = (id) => document.getElementById(id);

function showToast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 2800);
}

function getActiveModel() {
  return state.models.find((m) => m.id === state.activeModelId) || state.models[0];
}

function upscalePlan() {
  const model = getActiveModel();
  const { targetScale, customTargetW, tileSize, batchFormat } = state;
  const key = JSON.stringify([model.id, targetScale, customTargetW, tileSize]);
  return { model, targetScale, customTargetW, tileSize, batchFormat, key, batchKey: key + ':' + batchFormat };
}

function escapeText(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);
}

// ---------- Hardware Detection ----------
async function detectHardware() {
  let gpuOk = false;
  if (typeof navigator !== 'undefined' && navigator.gpu) {
    try {
      const adapter = await navigator.gpu.requestAdapter();
      gpuOk = !!adapter;
    } catch (_) {}
  }
  state.hasWebGPU = gpuOk;
  state.activeProvider = gpuOk ? 'webgpu' : 'wasm';
  const label = gpuOk
    ? 'WebGPU 本地显卡加速 · 100% 离线不传图'
    : 'WASM SIMD 本地引擎 · 100% 离线不传图';
  $('engineBadgeText').textContent = label;
  $('batchEngineLabel').textContent = gpuOk ? 'WebGPU 显卡加速已启用' : 'WASM SIMD CPU 引擎就绪';
}

// ---------- ONNX Session Loader ----------
async function loadModelSession(model) {
  if (sessionCache.has(model.id)) return sessionCache.get(model.id);

  let modelBytes;
  if (model.customBuffer) {
    modelBytes = model.customBuffer;
  } else {
    const resp = await fetch(new URL(model.url, import.meta.url).href);
    if (!resp.ok) throw new Error(`模型文件加载失败 (HTTP ${resp.status})`);
    modelBytes = new Uint8Array(await resp.arrayBuffer());
  }

  let session = null;
  let usedProvider = 'wasm';
  const tryProviders = state.hasWebGPU ? [['webgpu', 'wasm'], ['wasm']] : [['wasm']];

  let lastErr = null;
  for (const eps of tryProviders) {
    try {
      session = await ort.InferenceSession.create(modelBytes, {
        executionProviders: eps,
        graphOptimizationLevel: 'all',
      });
      usedProvider = eps[0];
      break;
    } catch (e) {
      lastErr = e;
    }
  }
  if (!session) throw lastErr || new Error('ONNX 会话初始化失败');

  const inputName = session.inputNames[0];
  const outputName = session.outputNames[0];
  const entry = {
    session,
    provider: usedProvider,
    inputName,
    outputName,
    scale: model.nativeScale || 4,
  };
  sessionCache.set(model.id, entry);
  model.loaded = true;
  renderModelLists();
  return entry;
}

// ---------- Tiled Neural Super-Resolution Engine ----------
async function runTiledSuperResolution(srcCanvas, plan, onProgress) {
  const { model, tileSize } = plan;
  const t0 = performance.now();
  if (onProgress) onProgress(2, `正在加载模型 ${model.shortName}...`);
  const entry = await loadModelSession(model);
  const { session, inputName, outputName, provider } = entry;

  const srcW = srcCanvas.width;
  const srcH = srcCanvas.height;
  const srcCtx = srcCanvas.getContext('2d');
  const srcImg = srcCtx.getImageData(0, 0, srcW, srcH).data;

  const tileBase = model.fixedTile > 0 ? model.fixedTile : tileSize;
  const overlap = tileBase >= 256 ? 16 : 12;
  const step = Math.max(32, tileBase - overlap * 2);

  const cols = Math.max(1, Math.ceil(srcW / step));
  const rows = Math.max(1, Math.ceil(srcH / step));
  const totalTiles = cols * rows;

  let outScale = model.nativeScale || 4;
  let accumR = null, accumG = null, accumB = null, accumW = null;
  let outW = srcW * outScale;
  let outH = srcH * outScale;

  let tileIdx = 0;

  for (let ty = 0; ty < rows; ty++) {
    for (let tx = 0; tx < cols; tx++) {
      tileIdx++;
      if (onProgress) {
        onProgress(
          Math.round(5 + ((tileIdx - 1) / totalTiles) * 90),
          `正在推理分块 ${tileIdx}/${totalTiles} (${provider.toUpperCase()})...`
        );
      }
      await new Promise((r) => setTimeout(r, 0));

      const x0 = Math.max(0, tx * step - overlap);
      const y0 = Math.max(0, ty * step - overlap);
      const x1 = Math.min(srcW, (tx + 1) * step + overlap);
      const y1 = Math.min(srcH, (ty + 1) * step + overlap);
      const validW = x1 - x0;
      const validH = y1 - y0;

      // Determine padded tile dimensions
      let inW = validW;
      let inH = validH;
      if (model.fixedTile > 0) {
        inW = model.fixedTile;
        inH = model.fixedTile;
      } else if (model.padMultiple > 1) {
        inW = Math.ceil(validW / model.padMultiple) * model.padMultiple;
        inH = Math.ceil(validH / model.padMultiple) * model.padMultiple;
      }

      // Build NCHW Float32 tensor [1, 3, inH, inW] in range [0..1] with edge clamping
      const planeSize = inW * inH;
      const inputData = new Float32Array(3 * planeSize);
      for (let py = 0; py < inH; py++) {
        const sy = y0 + Math.min(validH - 1, py);
        for (let px = 0; px < inW; px++) {
          const sx = x0 + Math.min(validW - 1, px);
          const si = (sy * srcW + sx) * 4;
          const di = py * inW + px;
          inputData[di] = srcImg[si] / 255;
          inputData[planeSize + di] = srcImg[si + 1] / 255;
          inputData[2 * planeSize + di] = srcImg[si + 2] / 255;
        }
      }

      const tensor = new ort.Tensor('float32', inputData, [1, 3, inH, inW]);
      const feeds = { [inputName]: tensor };
      const results = await session.run(feeds);
      const outTensor = results[outputName];
      const outDims = outTensor.dims; // [1, 3, oH, oW]
      const oH = outDims[2];
      const oW = outDims[3];
      const detectedScale = Math.max(1, Math.round(oW / inW));

      if (!accumR) {
        outScale = detectedScale;
        outW = srcW * outScale;
        outH = srcH * outScale;
        accumR = new Float32Array(outW * outH);
        accumG = new Float32Array(outW * outH);
        accumB = new Float32Array(outW * outH);
        accumW = new Float32Array(outW * outH);
      }

      const outData = outTensor.data;
      const outPlane = oW * oH;
      const validOutW = validW * outScale;
      const validOutH = validH * outScale;
      const featherOut = overlap * outScale;

      for (let py = 0; py < validOutH; py++) {
        const gy = y0 * outScale + py;
        if (gy >= outH) continue;
        // Linear feather weight along overlapped edges
        let wy = 1;
        if (ty > 0 && py < featherOut) wy = Math.min(wy, (py + 1) / (featherOut + 1));
        if (ty < rows - 1 && py >= validOutH - featherOut) wy = Math.min(wy, (validOutH - py) / (featherOut + 1));

        for (let px = 0; px < validOutW; px++) {
          const gx = x0 * outScale + px;
          if (gx >= outW) continue;
          let wx = 1;
          if (tx > 0 && px < featherOut) wx = Math.min(wx, (px + 1) / (featherOut + 1));
          if (tx < cols - 1 && px >= validOutW - featherOut) wx = Math.min(wx, (validOutW - px) / (featherOut + 1));

          const w = wx * wy;
          const oi = py * oW + px;
          const gi = gy * outW + gx;
          accumR[gi] += outData[oi] * w;
          accumG[gi] += outData[outPlane + oi] * w;
          accumB[gi] += outData[2 * outPlane + oi] * w;
          accumW[gi] += w;
        }
      }
      if (typeof outTensor.dispose === 'function') outTensor.dispose();
    }
  }

  // Reconstruct final RGBA canvas
  const rawCanvas = document.createElement('canvas');
  rawCanvas.width = outW;
  rawCanvas.height = outH;
  const rctx = rawCanvas.getContext('2d');
  const outImg = rctx.createImageData(outW, outH);
  const od = outImg.data;
  for (let i = 0; i < outW * outH; i++) {
    const invW = accumW[i] > 0 ? 1 / accumW[i] : 1;
    const p = i * 4;
    od[p] = Math.max(0, Math.min(255, Math.round(accumR[i] * invW * 255)));
    od[p + 1] = Math.max(0, Math.min(255, Math.round(accumG[i] * invW * 255)));
    od[p + 2] = Math.max(0, Math.min(255, Math.round(accumB[i] * invW * 255)));
    od[p + 3] = 255;
  }
  rctx.putImageData(outImg, 0, 0);

  // Resize if user explicitly chose a target output size different from native model scale
  const desired = computeTargetDims(srcW, srcH, plan, outScale);
  let finalCanvas = rawCanvas;
  if (desired.w !== outW || desired.h !== outH) {
    finalCanvas = document.createElement('canvas');
    finalCanvas.width = desired.w;
    finalCanvas.height = desired.h;
    const fctx = finalCanvas.getContext('2d');
    fctx.imageSmoothingEnabled = true;
    fctx.imageSmoothingQuality = 'high';
    fctx.drawImage(rawCanvas, 0, 0, desired.w, desired.h);
  }

  const hasAlpha = srcImg.some((value, index) => index % 4 === 3 && value !== 255);
  if (hasAlpha) {
    const ctx = finalCanvas.getContext('2d');
    ctx.save();
    ctx.globalCompositeOperation = 'destination-in';
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(srcCanvas, 0, 0, finalCanvas.width, finalCanvas.height);
    ctx.restore();
  }

  const elapsedSec = ((performance.now() - t0) / 1000).toFixed(2);
  if (onProgress) onProgress(100, `完成 · ${elapsedSec}s`);
  return { canvas: finalCanvas, elapsedSec, totalTiles, provider, hasAlpha };
}

function computeTargetDims(srcW, srcH, plan = upscalePlan(), nativeScale = null) {
  const ns = nativeScale || plan.model.nativeScale || 4;
  if (plan.targetScale === 'custom') {
    const w = Math.max(128, Math.min(8192, Math.round(Number(plan.customTargetW) || srcW * ns)));
    return { w, h: Math.max(1, Math.round((w / srcW) * srcH)) };
  }
  const scale = Number(plan.targetScale) || ns;
  return { w: Math.round(srcW * scale), h: Math.round(srcH * scale) };
}

// ---------- Post-Processing (Instant Refine: Sharpen / Denoise / Original Blend) ----------
function applyPostRefine() {
  if (!state.rawUpscaled || !state.srcCanvas) return;
  const w = state.rawUpscaled.width;
  const h = state.rawUpscaled.height;

  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d');
  ctx.drawImage(state.rawUpscaled, 0, 0);

  // 1. Gentle denoise pass
  if (state.denoise > 0) {
    ctx.save();
    ctx.globalAlpha = (state.denoise / 100) * 0.35;
    ctx.filter = `blur(${(state.denoise / 100) * 1.4}px)`;
    ctx.drawImage(state.rawUpscaled, 0, 0);
    ctx.restore();
  }

  // 2. Unsharp mask sharpening
  if (state.sharpen > 0) {
    const amount = (state.sharpen / 100) * 0.75;
    const imgData = ctx.getImageData(0, 0, w, h);
    const src = new Uint8ClampedArray(imgData.data);
    const dst = imgData.data;
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = (y * w + x) * 4;
        for (let c = 0; c < 3; c++) {
          const center = src[i + c];
          const avg = (
            src[i - 4 + c] + src[i + 4 + c] +
            src[i - w * 4 + c] + src[i + w * 4 + c]
          ) * 0.25;
          dst[i + c] = Math.max(0, Math.min(255, center + (center - avg) * amount));
        }
      }
    }
    ctx.putImageData(imgData, 0, 0);
  }

  // 3. Original texture blend
  if (state.blend > 0) {
    ctx.save();
    ctx.globalAlpha = state.blend / 100;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(state.srcCanvas, 0, 0, w, h);
    ctx.restore();
  }

  if (state.singleHasAlpha) {
    const input = state.rawUpscaled.getContext('2d').getImageData(0, 0, w, h).data;
    const output = ctx.getImageData(0, 0, w, h);
    for (let i = 3; i < input.length; i += 4) output.data[i] = input[i];
    ctx.putImageData(output, 0, 0);
  }
  state.finalUpscaled = out;
  renderComparisonCanvases();
}

// ---------- Built-in High-Detail Sample Scene (for instant Before/After demo) ----------
function buildDemoScene() {
  const hiW = 960, hiH = 640;
  const hi = document.createElement('canvas');
  hi.width = hiW; hi.height = hiH;
  const ctx = hi.getContext('2d');

  // Twilight sky gradient
  const sky = ctx.createLinearGradient(0, 0, 0, hiH * 0.65);
  sky.addColorStop(0, '#0f172a');
  sky.addColorStop(0.5, '#1e3a5f');
  sky.addColorStop(1, '#c26d48');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, hiW, hiH);

  // Crisp stars & moon glow
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (let i = 0; i < 45; i++) {
    const sx = (i * 197 + 43) % hiW;
    const sy = (i * 89 + 17) % Math.floor(hiH * 0.36);
    ctx.fillRect(sx, sy, (i % 3 === 0) ? 2 : 1, (i % 3 === 0) ? 2 : 1);
  }

  // Distant mountain silhouette
  ctx.fillStyle = '#162133';
  ctx.beginPath();
  ctx.moveTo(0, 410);
  ctx.lineTo(180, 290); ctx.lineTo(350, 360); ctx.lineTo(540, 250);
  ctx.lineTo(740, 330); ctx.lineTo(960, 270); ctx.lineTo(960, 640); ctx.lineTo(0, 640);
  ctx.closePath();
  ctx.fill();

  // Detailed historic stone clocktower & brick facades
  ctx.fillStyle = '#242c3b';
  ctx.fillRect(110, 230, 190, 410);
  ctx.fillRect(360, 150, 210, 490);
  ctx.fillRect(630, 260, 220, 380);

  // Fine brick texture lines
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1;
  for (let y = 160; y < 640; y += 12) {
    ctx.beginPath();
    ctx.moveTo(360, y); ctx.lineTo(570, y);
    ctx.stroke();
  }

  // Glowing golden arched windows with mullions
  const drawWindow = (x, y, w, h) => {
    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, '#fde68a');
    g.addColorStop(1, '#f59e0b');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, [w / 2, w / 2, 2, 2]);
    ctx.fill();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + w / 2, y); ctx.lineTo(x + w / 2, y + h);
    ctx.moveTo(x, y + h * 0.55); ctx.lineTo(x + w, y + h * 0.55);
    ctx.stroke();
  };
  for (let row = 0; row < 3; row++) {
    drawWindow(140, 270 + row * 105, 42, 64);
    drawWindow(220, 270 + row * 105, 42, 64);
    drawWindow(665, 300 + row * 100, 46, 62);
    drawWindow(760, 300 + row * 100, 46, 62);
  }

  // Clock dial on center tower (great detail benchmark for super-res!)
  ctx.fillStyle = '#fef3c7';
  ctx.beginPath();
  ctx.arc(465, 248, 52, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 4;
  ctx.stroke();
  for (let h = 0; h < 12; h++) {
    const ang = (h / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(465 + Math.cos(ang) * 38, 248 + Math.sin(ang) * 38);
    ctx.lineTo(465 + Math.cos(ang) * 47, 248 + Math.sin(ang) * 47);
    ctx.stroke();
  }
  ctx.lineWidth = 4.5;
  ctx.beginPath(); ctx.moveTo(465, 248); ctx.lineTo(465, 214); ctx.stroke();
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(465, 248); ctx.lineTo(494, 256); ctx.stroke();

  // Sharp neon street sign text (benchmark for text super-res!)
  ctx.fillStyle = '#0c1322';
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(384, 342, 162, 46, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 20px -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('BOOKSTARK 4X', 465, 372);

  // Foreground cobblestone reflections
  ctx.fillStyle = '#111827';
  ctx.fillRect(0, 560, hiW, 80);
  for (let i = 0; i < 60; i++) {
    ctx.fillStyle = i % 3 === 0 ? 'rgba(251, 191, 36, 0.25)' : 'rgba(56, 189, 248, 0.16)';
    ctx.fillRect((i * 73) % hiW, 568 + (i % 6) * 11, 24, 4);
  }

  // Create genuinely low-res 240x160 source image (4x downsampled)
  const lo = document.createElement('canvas');
  lo.width = 240; lo.height = 160;
  const lctx = lo.getContext('2d');
  lctx.imageSmoothingEnabled = true;
  lctx.drawImage(hi, 0, 0, 240, 160);

  state.srcCanvas = lo;
  state.rawUpscaled = hi;
  state.finalUpscaled = hi;
  renderComparisonCanvases();
  updateResolutionLabels();
}

// ---------- Render Comparison Stage ----------
function renderComparisonCanvases() {
  if (!state.srcCanvas || !state.finalUpscaled) return;
  const outW = state.finalUpscaled.width;
  const outH = state.finalUpscaled.height;

  const afterC = $('afterCanvas');
  const beforeC = $('beforeCanvas');
  afterC.width = outW; afterC.height = outH;
  beforeC.width = outW; beforeC.height = outH;

  afterC.getContext('2d').drawImage(state.finalUpscaled, 0, 0);

  // Draw pixelated/low-res original stretched to same frame for honest comparison
  const bctx = beforeC.getContext('2d');
  bctx.imageSmoothingEnabled = true;
  bctx.imageSmoothingQuality = 'low';
  bctx.drawImage(state.srcCanvas, 0, 0, outW, outH);

  // Side-by-side canvases
  const sbsB = $('sbsBeforeCanvas');
  const sbsA = $('sbsAfterCanvas');
  sbsB.width = outW; sbsB.height = outH;
  sbsA.width = outW; sbsA.height = outH;
  sbsB.getContext('2d').drawImage(beforeC, 0, 0);
  sbsA.getContext('2d').drawImage(afterC, 0, 0);

  updateZoom();
  updateCurtainPosition();
}

function updateZoom() {
  const viewport = $('compareViewport');
  const zoomed = state.zoomMode !== 'fit';
  viewport.classList.toggle('is-zoomed', zoomed);
  if (zoomed) {
    const width = $('afterCanvas').width * Number(state.zoomMode) / 100;
    viewport.style.setProperty('--zoom-width', `${width}px`);
  }
}

function updateCurtainPosition() {
  const pct = `${(state.curtainRatio * 100).toFixed(2)}%`;
  $('beforeClip').style.width = state.viewMode === 'curtain' ? pct : '0%';
  $('curtainDivider').style.left = pct;
}

function updateResolutionLabels() {
  if (!state.srcCanvas) return;
  const sw = state.srcCanvas.width, sh = state.srcCanvas.height;
  const target = computeTargetDims(sw, sh);
  const ready = state.singleResultKey === upscalePlan().key;
  const actualW = ready ? state.finalUpscaled.width : target.w;
  const actualH = ready ? state.finalUpscaled.height : target.h;
  const scaleTag = state.targetScale === 'custom' ? '自定义' : `${state.targetScale}×`;

  $('tagBefore').textContent = `原图 1× · ${sw}×${sh}`;
  $('tagAfter').textContent = `${ready ? 'AI ' + scaleTag + ' 超分' : '目标 ' + scaleTag + ' · 待处理'} · ${actualW}×${actualH}`;
  $('resSummary').textContent = `${sw}×${sh} → ${target.w}×${target.h} px`;
  $('scaleBadge').textContent = `${scaleTag} 输出`;
  $('suffixLabel').textContent = outputSuffix(state.targetScale);
  $('btnExportPng').disabled = !ready;
  $('btnExportWebp').disabled = !ready;
  updateTopExport();
  renderBatchList();
}

// ---------- Single Image Upscale Trigger ----------
async function executeSingleUpscale() {
  if (!state.srcCanvas || state.isRunning) return;
  const source = state.srcCanvas;
  const request = imageRequest;
  const plan = upscalePlan();
  let completed = false;
  state.isRunning = true;
  $('btnRunUpscale').disabled = true;
  $('inferOverlay').hidden = false;

  try {
    const res = await runTiledSuperResolution(source, plan, (pct, msg) => {
      $('inferProgressFill').style.width = `${pct}%`;
      $('inferSub').textContent = msg;
      $('inferTitle').textContent = `本地 AI 超分中 (${pct}%)`;
    });
    if (request !== imageRequest || source !== state.srcCanvas || plan.key !== upscalePlan().key) return;
    state.rawUpscaled = res.canvas;
    state.singleHasAlpha = res.hasAlpha;
    state.singleResultKey = plan.key;
    applyPostRefine();
    updateResolutionLabels();
    completed = true;
    $('telemetryText').textContent = `✓ ${res.provider.toUpperCase()} · ${res.elapsedSec}s · 分块 ${res.totalTiles}/${res.totalTiles}`;
    showToast(`超分完成：${res.canvas.width}×${res.canvas.height} (${res.elapsedSec}s)`);
  } catch (err) {
    console.error(err);
    if (request === imageRequest) showToast(`超分失败：${err.message || err}`);
  } finally {
    state.isRunning = false;
    $('btnRunUpscale').disabled = false;
    $('inferOverlay').hidden = true;
    if (source !== state.srcCanvas) executeSingleUpscale();
    else if (!completed && plan.key !== upscalePlan().key) $('telemetryText').textContent = '设置已变更 · 请重新超分';
  }
}

// ---------- Batch Queue ----------
function addBatchFiles(fileList) {
  for (const file of fileList) {
    if (file.type && !file.type.startsWith('image/')) {
      showToast('请选择有效的图片文件');
      continue;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    const finish = () => {
      if (!pendingBatchImages.delete(img)) return false;
      img.onload = img.onerror = null;
      return true;
    };
    const discard = () => {
      URL.revokeObjectURL(url);
      renderBatchList();
      showToast(`无法读取图片：${file.name}`);
    };
    pendingBatchImages.set(img, url);
    $('btnStartBatch').disabled = true;
    img.onload = () => {
      if (!finish()) return;
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      try {
        c.getContext('2d').drawImage(img, 0, 0);
      } catch {
        discard();
        return;
      }
      state.batchItems.push({
        id: Math.random().toString(36).slice(2, 9),
        name: file.name,
        thumbUrl: url,
        srcCanvas: c,
        output: null,
        status: 'wait', // wait | run | done | err
        pct: 0,
        msg: '排队中',
      });
      renderBatchList();
    };
    img.onerror = () => {
      if (finish()) discard();
    };
    img.src = url;
  }
}

function clearBatchQueue() {
  if (state.batchRunning) return;
  const pending = [...pendingBatchImages];
  pendingBatchImages.clear();
  for (const [img, url] of pending) {
    img.onload = img.onerror = null;
    img.removeAttribute('src');
    URL.revokeObjectURL(url);
  }
  state.batchItems.forEach(item => URL.revokeObjectURL(item.thumbUrl));
  state.batchItems = [];
  renderBatchList();
}

function renderBatchList() {
  const list = $('batchList');
  const count = state.batchItems.length;
  $('batchTotalNum').textContent = String(count);
  $('batchCountBadge').textContent = String(count);
  $('batchCountBadge').hidden = count === 0;

  const plan = upscalePlan();
  const doneCount = state.batchItems.filter(item => item.output?.key === plan.batchKey).length;
  $('btnStartBatch').disabled = state.batchRunning || pendingBatchImages.size > 0 || doneCount === count;
  $('btnDownloadBatchZip').disabled = doneCount === 0;
  updateTopExport();
  const overallPct = count ? Math.round((doneCount / count) * 100) : 0;
  $('batchProgressFill').style.width = `${overallPct}%`;
  $('batchProgressLabel').textContent = `${overallPct}%`;

  if (count === 0) {
    list.innerHTML = `<div class="empty-queue" id="emptyQueueBox">
      <i class="fa-solid fa-images"></i>
      <p>拖拽多张图片到此处，或点击「添加多张图片」开始本地批量超分</p>
      <span>支持 PNG / JPG / WebP · 100% 本地分块处理，不上传任何图片</span>
    </div>`;
    return;
  }

  list.innerHTML = '';
  for (const item of state.batchItems) {
    const target = computeTargetDims(item.srcCanvas.width, item.srcCanvas.height, plan);
    const current = item.output?.key === plan.batchKey ? item.output : null;
    const row = document.createElement('div');
    row.className = 'batch-row' + (item.status === 'run' ? ' is-running' : '');
    let statusHtml = `<span class="pill-wait">排队中</span>`;
    if (item.status === 'run') {
      statusHtml = `<span class="pill-run">${item.pct}% · ${escapeText(item.msg)}</span>
        <div class="progress-track"><div class="progress-fill" style="width:${item.pct}%"></div></div>`;
    } else if (current) {
      statusHtml = `<span class="pill-done">✓ ${escapeText(item.msg)}</span>`;
    } else if (item.status === 'done') {
      statusHtml = '<span class="pill-wait">设置已变更，待重新处理</span>';
    } else if (item.status === 'err') {
      statusHtml = `<span style="color:#f87171">失败：${escapeText(item.msg)}</span>`;
    }

    row.innerHTML = `
      <img class="batch-thumb" src="${item.thumbUrl}" alt="">
      <div>
        <div class="batch-info-name">${escapeText(item.name)}</div>
        <div class="batch-info-dim">${item.srcCanvas.width}×${item.srcCanvas.height} → ${current?.w ?? target.w}×${current?.h ?? target.h}</div>
      </div>
      <div class="batch-status-pill">${statusHtml}</div>
      <div>
        ${current ? `<button class="btn btn-secondary" data-dl="${item.id}"><i class="fa-solid fa-download"></i></button>` : ''}
      </div>
    `;
    const dlBtn = row.querySelector('[data-dl]');
    if (dlBtn) {
      dlBtn.addEventListener('click', () => downloadBlob(current.blob, makeOutputName(item.name, current)));
    }
    list.appendChild(row);
  }
}

function outputSuffix(targetScale) {
  return targetScale === 'custom' ? '_hd' : `_${targetScale}x`;
}

function makeOutputName(origName, output, keepSuffix = state.keepSuffix) {
  const base = origName.replace(/\.[^.]+$/, '') || 'image';
  const suffix = keepSuffix ? outputSuffix(output.targetScale) : '';
  return `${base}${suffix}.${output.ext}`;
}

function updateTopExport() {
  $('btnTopExport').disabled = state.mode === 'batch' ? $('btnDownloadBatchZip').disabled :
    state.singleResultKey !== upscalePlan().key;
}

async function runBatchQueue() {
  if (state.batchRunning || pendingBatchImages.size || !state.batchItems.length) return;
  state.batchRunning = true;
  $('btnStartBatch').disabled = true;
  $('btnClearBatch').disabled = true;
  const plan = upscalePlan();
  const mime = plan.batchFormat === 'jpeg' ? 'image/jpeg' : 'image/' + plan.batchFormat;
  let succeeded = 0, failed = 0;

  for (const item of [...state.batchItems]) {
    if (item.output?.key === plan.batchKey) continue;
    item.output = null;
    item.status = 'run';
    item.pct = 5;
    item.msg = '准备中';
    renderBatchList();
    try {
      const res = await runTiledSuperResolution(item.srcCanvas, plan, (pct, msg) => {
        item.pct = pct;
        item.msg = msg;
        renderBatchList();
      });
      const blob = await new Promise(resolve => res.canvas.toBlob(resolve, mime, 0.94));
      const extensions = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };
      if (!blob || !extensions[blob.type]) throw new Error('浏览器无法编码这张图片');
      if (blob.type !== mime) throw new Error('当前浏览器不支持所选导出格式');
      item.output = { blob, w: res.canvas.width, h: res.canvas.height, ext: extensions[blob.type],
        targetScale: plan.targetScale, key: plan.batchKey };
      item.status = 'done';
      item.msg = `已完成 · ${res.elapsedSec}s`;
      succeeded++;
    } catch (e) {
      failed++;
      item.status = 'err';
      item.msg = e.message || String(e);
    }
    renderBatchList();
  }

  state.batchRunning = false;
  $('btnClearBatch').disabled = false;
  renderBatchList();
  showToast(`本次超分成功 ${succeeded} 张` + (failed ? `，失败 ${failed} 张，可重新开始重试` : ''));
}

// ---------- Pure-JS ZIP Builder ----------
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
  const localParts = [], centralParts = [];
  let offset = 0;
  for (const entry of entries) {
    const nameBytes = enc.encode(entry.name);
    const data = entry.data;
    const crc = crc32(data);
    const lh = new ArrayBuffer(30);
    const lv = new DataView(lh);
    lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true); lv.setUint16(6, 0x800, true);
    lv.setUint32(14, crc, true); lv.setUint32(18, data.length, true); lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    localParts.push(new Uint8Array(lh), nameBytes, data);

    const ch = new ArrayBuffer(46);
    const cv = new DataView(ch);
    cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true); cv.setUint16(8, 0x800, true);
    cv.setUint32(16, crc, true); cv.setUint32(20, data.length, true); cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true); cv.setUint32(42, offset, true);
    centralParts.push(new Uint8Array(ch), nameBytes);
    offset += 30 + nameBytes.length + data.length;
  }
  let cdSize = 0;
  for (const p of centralParts) cdSize += p.length;
  const eocd = new ArrayBuffer(22);
  const ev = new DataView(eocd);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true); ev.setUint16(10, entries.length, true);
  ev.setUint32(12, cdSize, true); ev.setUint32(16, offset, true);
  return new Blob([...localParts, ...centralParts, new Uint8Array(eocd)], { type: 'application/zip' });
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---------- Model List Rendering ----------
function activateModel(model) {
  state.activeModelId = model.id;
  if (state.targetScale !== 'custom') {
    state.targetScale = model.nativeScale;
    $('scaleGroup').querySelectorAll('.seg-btn').forEach((button) => {
      button.classList.toggle('is-active', button.dataset.scale === String(state.targetScale));
    });
  }
  renderModelLists();
  updateResolutionLabels();
}

function renderModelLists() {
  const list = $('singleModelList');
  list.innerHTML = '';
  for (const m of state.models) {
    const card = document.createElement('button');
    card.className = 'model-card' + (m.id === state.activeModelId ? ' is-active' : '');
    card.innerHTML = `
      <div class="model-card-top">
        <span class="model-name">${escapeText(m.name)}</span>
        <span class="model-tag">${m.tag}</span>
      </div>
      <div class="model-desc">${m.desc}</div>
    `;
    card.addEventListener('click', () => activateModel(m));
    list.appendChild(card);
  }

  const active = getActiveModel();
  $('batchActiveModelBox').innerHTML = `
    <div style="font-weight:600;color:#fff">${escapeText(active.name)}</div>
    <div class="engine-meta">${active.arch} · ${active.sizeLabel}</div>
  `;

  const grid = $('modelsManagerGrid');
  grid.innerHTML = '';
  for (const m of state.models) {
    const el = document.createElement('div');
    el.className = 'mgr-card' + (m.id === state.activeModelId ? ' is-active' : '');
    el.innerHTML = `
      <div class="mgr-card-head">
        <div class="mgr-title">${escapeText(m.name)}</div>
        <span class="model-tag">${m.loaded ? '已加载内存' : (m.builtin ? '已内置离线' : '已导入')}</span>
      </div>
      <div class="model-desc">${m.desc}</div>
      <div class="mgr-specs">
        <span>体积: ${m.sizeLabel}</span>
        <span>原生倍率: ${m.nativeScale}×</span>
        <span>架构: ${m.arch}</span>
      </div>
      <div class="mgr-actions">
        <button class="btn ${m.id === state.activeModelId ? 'btn-primary' : 'btn-secondary'}" data-use="${m.id}">
          ${m.id === state.activeModelId ? '当前使用中' : '切换使用'}
        </button>
        <button class="btn btn-ghost" data-warm="${m.id}">预热加载</button>
      </div>
    `;
    el.querySelector('[data-use]').addEventListener('click', () => {
      activateModel(m);
      showToast(`已切换至 ${m.shortName}`);
    });
    el.querySelector('[data-warm]').addEventListener('click', async () => {
      showToast(`正在预热 ${m.shortName}...`);
      try {
        await loadModelSession(m);
        showToast(`${m.shortName} 预热完成`);
      } catch (e) {
        showToast(`加载失败：${e.message}`);
      }
    });
    grid.appendChild(el);
  }
}

// ---------- UI Events ----------
function switchMode(mode) {
  state.mode = mode;
  updateTopExport();
  document.querySelectorAll('.mode-tab').forEach((t) => {
    const active = t.dataset.mode === mode;
    t.classList.toggle('is-active', active);
    t.setAttribute('aria-selected', String(active));
  });
  document.querySelectorAll('.mode-view').forEach((v) => {
    v.classList.toggle('is-active', v.id === `view-${mode}`);
  });
}

function bindEvents() {
  document.querySelectorAll('.mode-tab').forEach((btn) => {
    btn.addEventListener('click', () => switchMode(btn.dataset.mode));
  });

  // View mode pills
  $('viewModeGroup').addEventListener('click', (e) => {
    const btn = e.target.closest('.pill-btn[data-view]');
    if (!btn) return;
    $('viewModeGroup').querySelectorAll('.pill-btn').forEach((b) => b.classList.remove('is-active'));
    btn.classList.add('is-active');
    state.viewMode = btn.dataset.view;
    $('compareFrame').hidden = state.viewMode === 'side';
    $('sideBySideFrame').hidden = state.viewMode !== 'side';
    $('loupeLens').hidden = true;
    $('curtainDivider').style.display = state.viewMode === 'curtain' ? '' : 'none';
    updateCurtainPosition();
  });

  // Zoom pills
  $('zoomGroup').addEventListener('click', (e) => {
    const btn = e.target.closest('.pill-btn[data-zoom]');
    if (!btn) return;
    $('zoomGroup').querySelectorAll('.pill-btn').forEach((b) => b.classList.remove('is-active'));
    btn.classList.add('is-active');
    state.zoomMode = btn.dataset.zoom;
    updateZoom();
  });

  // Curtain drag + Loupe hover
  let dragging = false;
  const updateFromPointer = (clientX, clientY) => {
    const rect = $('compareFrame').getBoundingClientRect();
    const rx = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const ry = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));

    if (state.viewMode === 'curtain') {
      state.curtainRatio = rx;
      updateCurtainPosition();
    } else if (state.viewMode === 'loupe' && state.finalUpscaled) {
      const lens = $('loupeLens');
      lens.hidden = false;
      lens.style.left = `${Math.max(0, Math.min(rect.width - 180, clientX - rect.left - 90))}px`;
      lens.style.top = `${Math.max(0, Math.min(rect.height - 180, clientY - rect.top - 90))}px`;

      const lc = $('loupeCanvas');
      const lctx = lc.getContext('2d');
      lctx.clearRect(0, 0, 180, 180);
      const afterC = $('afterCanvas');
      const beforeC = $('beforeCanvas');
      const cx = rx * afterC.width;
      const cy = ry * afterC.height;
      const sampleR = 24; // ~3.75x magnification
      lctx.drawImage(beforeC, cx - sampleR, cy - sampleR, sampleR, sampleR * 2, 0, 0, 90, 180);
      lctx.drawImage(afterC, cx, cy - sampleR, sampleR, sampleR * 2, 90, 0, 90, 180);
    }
  };

  $('compareFrame').addEventListener('pointerdown', (e) => {
    if (state.viewMode === 'curtain') { dragging = true; updateFromPointer(e.clientX, e.clientY); }
  });
  $('compareFrame').addEventListener('pointermove', (e) => {
    if (dragging || state.viewMode === 'loupe') updateFromPointer(e.clientX, e.clientY);
  });
  $('compareFrame').addEventListener('pointerleave', () => {
    if (state.viewMode === 'loupe') $('loupeLens').hidden = true;
  });
  window.addEventListener('pointerup', () => { dragging = false; });

  // Scale group
  $('scaleGroup').addEventListener('click', (e) => {
    const btn = e.target.closest('.seg-btn[data-scale]');
    if (!btn) return;
    $('scaleGroup').querySelectorAll('.seg-btn').forEach((b) => b.classList.remove('is-active'));
    btn.classList.add('is-active');
    const sc = btn.dataset.scale;
    state.targetScale = sc === 'custom' ? 'custom' : Number(sc);
    $('customScaleBox').hidden = sc !== 'custom';
    if (sc === '2' && state.activeModelId !== 'swin2sr-x2') {
      state.activeModelId = 'swin2sr-x2';
      renderModelLists();
    } else if (sc === '4' && state.activeModelId === 'swin2sr-x2') {
      state.activeModelId = 'general-x4';
      renderModelLists();
    }
    updateResolutionLabels();
  });
  $('customTargetW').addEventListener('input', (e) => {
    state.customTargetW = Number(e.target.value) || 2048;
    updateResolutionLabels();
  });

  // Refine sliders
  const bindRange = (id, key, valId) => {
    $(id).addEventListener('input', (e) => {
      state[key] = Number(e.target.value);
      $(valId).textContent = `${state[key]}%`;
      applyPostRefine();
    });
  };
  bindRange('rangeSharpen', 'sharpen', 'valSharpen');
  bindRange('rangeDenoise', 'denoise', 'valDenoise');
  bindRange('rangeBlend', 'blend', 'valBlend');

  $('btnResetRefine').addEventListener('click', () => {
    state.sharpen = 25; state.denoise = 15; state.blend = 0;
    $('rangeSharpen').value = 25; $('valSharpen').textContent = '25%';
    $('rangeDenoise').value = 15; $('valDenoise').textContent = '15%';
    $('rangeBlend').value = 0; $('valBlend').textContent = '0%';
    applyPostRefine();
  });

  $('selectTileSize').addEventListener('change', (e) => {
    state.tileSize = Number(e.target.value) || 256;
    updateResolutionLabels();
  });

  // Single file load
  const loadSingleFile = (file) => {
    if (!file || (file.type && !file.type.startsWith('image/'))) {
      showToast('请选择有效的图片文件');
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    const request = ++imageRequest;
    img.onload = () => {
      URL.revokeObjectURL(url);
      if (request !== imageRequest) return;
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      c.getContext('2d').drawImage(img, 0, 0);
      state.srcCanvas = c;
      state.rawUpscaled = null;
      state.finalUpscaled = c;
      state.singleHasAlpha = false;
      state.singleResultKey = '';
      renderComparisonCanvases();
      updateResolutionLabels();
      executeSingleUpscale();
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      if (request === imageRequest) showToast('无法读取图片，请选择有效的 PNG、JPG 或 WebP。');
    };
    img.src = url;
  };

  const loadImages = (files) => {
    if (!files?.length) return;
    if (state.mode === 'batch' || files.length > 1) {
      switchMode('batch');
      addBatchFiles(files);
    } else {
      switchMode('single');
      loadSingleFile(files[0]);
    }
  };
  $('btnUploadSingle').addEventListener('click', () => {
    $(state.mode === 'batch' ? 'batchFileInput' : 'singleFileInput').click();
  });
  $('singleFileInput').addEventListener('change', (e) => {
    loadImages(e.target.files);
    e.target.value = '';
  });

  $('btnRunUpscale').addEventListener('click', executeSingleUpscale);

  // Single exports
  const exportSingle = async (fmt) => {
    if (!state.finalUpscaled || state.singleResultKey !== upscalePlan().key) return;
    const mime = fmt === 'webp' ? 'image/webp' : 'image/png';
    const result = state.finalUpscaled;
    const blob = await new Promise((r) => result.toBlob(r, mime, 0.95));
    if (!blob || blob.type !== mime) return showToast('浏览器无法导出所选格式');
    downloadBlob(blob, `ai-upscaled-${result.width}x${result.height}.${fmt}`);
    showToast(`已导出超清 ${fmt.toUpperCase()} 成片`);
  };
  $('btnExportPng').addEventListener('click', () => exportSingle('png'));
  $('btnExportWebp').addEventListener('click', () => exportSingle('webp'));
  $('btnTopExport').addEventListener('click', () => {
    if (state.mode === 'batch') $('btnDownloadBatchZip').click();
    else exportSingle('png');
  });

  // Batch events
  $('btnAddBatch').addEventListener('click', () => $('batchFileInput').click());
  $('batchFileInput').addEventListener('change', (e) => {
    if (e.target.files?.length) addBatchFiles(e.target.files);
    e.target.value = '';
  });
  $('btnClearBatch').addEventListener('click', clearBatchQueue);
  $('btnStartBatch').addEventListener('click', runBatchQueue);
  $('btnDownloadBatchZip').addEventListener('click', async () => {
    const key = upscalePlan().batchKey;
    const done = state.batchItems.filter(item => item.output?.key === key)
      .map(({ name, output }) => ({ name, output }));
    const { keepSuffix } = state;
    if (!done.length) return;
    const entries = [];
    const used = new Set();
    for (const { name: originalName, output } of done) {
      const requested = makeOutputName(originalName, output, keepSuffix);
      const dot = requested.lastIndexOf('.');
      let name = requested;
      for (let n = 2; used.has(name.toLowerCase()); n++) name = requested.slice(0, dot) + '_' + n + requested.slice(dot);
      used.add(name.toLowerCase());
      entries.push({name, data: new Uint8Array(await output.blob.arrayBuffer())});
    }
    downloadBlob(buildZip(entries), `ai-upscaled-batch-${done.length}imgs.zip`);
    showToast(`已打包下载 ${done.length} 张超清成片 (ZIP)`);
  });

  $('batchFormatGroup').addEventListener('click', (e) => {
    const btn = e.target.closest('.seg-btn[data-fmt]');
    if (!btn) return;
    $('batchFormatGroup').querySelectorAll('.seg-btn').forEach((b) => b.classList.remove('is-active'));
    btn.classList.add('is-active');
    state.batchFormat = btn.dataset.fmt;
    renderBatchList();
  });
  $('chkKeepSuffix').addEventListener('change', (e) => { state.keepSuffix = e.target.checked; });

  // Custom .onnx model import
  const triggerModelImport = () => $('customModelInput').click();
  $('btnImportModelSide').addEventListener('click', triggerModelImport);
  $('btnImportModelMain').addEventListener('click', triggerModelImport);
  $('customModelInput').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const buf = new Uint8Array(await file.arrayBuffer());
    const id = 'custom-' + Date.now();
    const mb = (buf.length / 1048576).toFixed(1) + ' MB';
    const customModel = {
      id,
      name: `自定义模型 · ${file.name}`,
      shortName: file.name,
      tag: `${mb} · 自定义`,
      desc: '用户导入的本地 ONNX 超分辨率模型（自动识别输入输出张量与倍率）',
      customBuffer: buf,
      nativeScale: 4,
      fixedTile: 0,
      padMultiple: 1,
      sizeLabel: mb,
      arch: 'Custom ONNX',
      builtin: false,
      loaded: false,
    };
    state.models.push(customModel);
    activateModel(customModel);
    showToast(`已导入本地模型 ${file.name} (${mb})`);
    e.target.value = '';
  });

  // Global drag/drop & paste
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('drop', (e) => {
    e.preventDefault();
    const files = e.dataTransfer?.files;
    if (!files || !files.length) return;
    if (files[0].name.toLowerCase().endsWith('.onnx')) {
      const dt = new DataTransfer();
      dt.items.add(files[0]);
      $('customModelInput').files = dt.files;
      $('customModelInput').dispatchEvent(new Event('change'));
      return;
    }
    loadImages(files);
  });
  window.addEventListener('paste', (e) => {
    const images = Array.from(e.clipboardData?.files || []).filter(file => file.type.startsWith('image/'));
    if (images.length) {
      e.preventDefault();
      loadImages(images);
    }
  });
}

// ---------- Boot ----------
detectHardware();
renderModelLists();
bindEvents();
buildDemoScene();
$('btnUploadSingle').disabled = false;
$('btnRunUpscale').disabled = false;
$('btnAddBatch').disabled = false;
