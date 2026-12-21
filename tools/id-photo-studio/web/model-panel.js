import { variants, engine, validate, readStored, cacheBytes, clearLocal, download } from './modnet.js';

const $ = (id) => document.getElementById(id);

// Bilinear resampling in source coordinates before applying any manual edits.
function resize({ alpha, width, height }, src) {
  const w = src.width,
    h = src.height;
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const v = Math.max(0, ((y + 0.5) * height) / h - 0.5);
    const row = Math.floor(v) * width,
      next = Math.min(row + width, (height - 1) * width),
      fy = v - Math.floor(v);
    for (let x = 0; x < w; x++) {
      const u = Math.max(0, ((x + 0.5) * width) / w - 0.5);
      const a = Math.floor(u),
        b = Math.min(a + 1, width - 1),
        fx = u - a;
      out[y * w + x] =
        (alpha[row + a] * (1 - fx) + alpha[row + b] * fx) * (1 - fy) +
        (alpha[next + a] * (1 - fx) + alpha[next + b] * fx) * fy;
    }
  }
  return out;
}

export function initModels(state, toast, apply) {
  const select = $('modelSelect'),
    address = $('modelAddress'),
    link = $('modelOpen');
  const sources = new Map();
  const mirrors = new Map();
  // Only retain the most recent verified weights while switching to the built-in mask.
  let last = null;
  let active = null,
    selection = null,
    job = null,
    photoBusy = false,
    selectedRow = null;
  const report = (text, error = false) => {
    $('modelReport').hidden = !text;
    $('modelReport').textContent = text;
    $('modelReport').dataset.error = error;
  };
  function update() {
    const busy = !!job || photoBusy;
    select.disabled = busy;
    $('modelActions').hidden = !selection;
    $('currentModel').textContent = active?.variant.title || '内置 · MediaPipe';
    $('modelCancel').hidden = !job || job.sync;
    $('modelClear').hidden = !window.isSecureContext || window.origin === 'null';
    $('modelSync').hidden = !window.BookStark?.files || (selection === active?.variant && active.stored);
    $('modelSync').disabled = busy || !active || selection !== active.variant;
    const canReuse = last && selection === last.variant;
    $('modelLoad').textContent = window.BookStark?.files ? '缓存 / WebDAV' : '读取缓存';
    const inUse = !!active && selection === active.variant;
    $('modelFetch').hidden = inUse;
    $('modelLoad').hidden = inUse;
    $('modelImport').hidden = inUse;
    $('modelFetch').textContent = canReuse
      ? '使用已载入模型'
      : '下载并使用' + (selection ? ' · ' + selection.mb + ' MB' : '');
    for (const id of ['modelLoad', 'modelImport', 'modelClear', 'modelFetch']) $(id).disabled = busy;
    for (const id of ['btnRetouch', 'btnUpload', 'btnCamera']) $(id).disabled = busy;
    for (const b of $('modelLinks').querySelectorAll('button:not(#modelCopy),input')) b.disabled = busy;
  }
  function stop() {
    active?.net.close();
    active = null;
  }
  function choose(v) {
    select.value = v?.id || 'builtin';
    selection = v;
    if (!v) {
      stop();
      apply(state.builtinMask);
      report('');
    } else {
      report(active?.variant === v ? '当前使用中' : '先读取已有模型，或下载、导入对应的 ONNX 文件。');
    }
    update();
  }
  function updateDownload() {
    link.removeAttribute('href');
    try {
      const url = new URL(address.value);
      if (url.protocol === 'https:' && !url.username && !url.password) link.href = url.href;
    } catch {}
    $('modelCopy').disabled = !link.hasAttribute('href');
    address.setAttribute('aria-invalid', String($('modelCopy').disabled));
    $('modelFetch').disabled = selectedRow?.variant === selection && !link.hasAttribute('href');
  }
  function row(container, label, size, url, variant) {
    const button = document.createElement('button');
    button.type = 'button';
    button.innerHTML = '<span></span><span></span>';
    button.firstChild.textContent = label;
    button.lastChild.textContent = size;
    button.variant = variant;
    button.onclick = () => {
      selectedRow?.setAttribute('aria-pressed', 'false');
      selectedRow = button;
      button.setAttribute('aria-pressed', 'true');
      address.value = mirrors.get(button) ?? url;
      if (variant) choose(variant);
      updateDownload();
    };
    $(container).append(button);
    if (variant) sources.set(variant, button);
    return button;
  }
  const google = 'https://storage.googleapis.com/mediapipe-models/';
  const builtin = row(
    'bundledModels',
    'Selfie Segmenter · 分割',
    '250 KB',
    google + 'image_segmenter/selfie_segmenter/float16/1/selfie_segmenter.tflite',
  );
  row(
    'bundledModels',
    'BlazeFace · 人脸',
    '230 KB',
    google + 'face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite',
  );
  for (const v of variants) {
    select.add(new Option(v.title + ' · ' + v.mb + ' MB', v.id));
    row('optionalModels', v.title, v.mb + ' MB', v.url, v);
  }
  variants.forEach((v, i) =>
    row(
      'rmbgModels',
      v.title.replace('MODNet', 'RMBG 1.4'),
      ['44.4', '88.2', '176'][i] + ' MB',
      'https://huggingface.co/briaai/RMBG-1.4/resolve/main/onnx/' + v.id + '.onnx?download=true',
    ),
  );
  builtin.click();
  address.oninput = () => {
    mirrors.set(selectedRow, address.value);
    updateDownload();
  };
  $('modelReset').onclick = () => {
    mirrors.delete(selectedRow);
    selectedRow.click();
  };
  $('modelCopy').onclick = async () => {
    address.select();
    try {
      await navigator.clipboard.writeText(link.href);
      toast('已复制模型下载地址');
    } catch {
      toast('地址已选中，请手动复制');
    }
  };
  select.onchange = () => {
    const v = variants.find((v) => v.id === select.value);
    if (v) {
      sources.get(v).click();
      if (active?.variant !== v) load('auto');
    } else {
      choose(null);
      builtin.click();
    }
  };

  // Keep the previous mask and session until the replacement actually yields
  // a valid matte. Aborting a download or a worker never discards user edits.
  async function load(kind, file) {
    if (job || photoBusy || !selection) return;
    const v = selection;
    const current = (job = { abort: new AbortController() });
    const previous = state.srcCanvas;
    const signal = current.abort.signal;
    update();
    try {
      let bytes, source;
      let stored = false;
      if ((kind === 'auto' || kind === 'download') && last?.variant === v) {
        stored = last.stored;
        bytes = last.bytes;
        source = '本次会话';
      } else if (kind === 'cache' || kind === 'auto') {
        try {
          ({ bytes, source } = await readStored(v, report));
          stored = source !== '本地缓存';
        } catch (error) {
          if (signal.aborted || kind === 'cache' || !navigator.onLine) throw error;
          // Only the model dropdown initiates automatic fallback. Browsing
          // source links and explicitly reading WebDAV never contact a mirror.
          report('本地和 WebDAV 均未命中，正在连接模型源…');
        }
      } else if (kind === 'file') {
        if (file.size !== v.size) throw Error('文件大小不符，请选择对应版本');
        bytes = await validate(v, new Uint8Array(await file.arrayBuffer()));
        source = '导入';
      }
      if (signal.aborted) return;
      if (!bytes) {
        const url = selectedRow.variant === v ? link.getAttribute('href') : v.url;
        if (!url) throw Error('请检查下载地址');
        report('正在连接模型源…');
        bytes = await download(v, url, report, signal);
        source = '下载';
      }
      if (signal.aborted) return;
      report('校验通过，正在本机抠图…');
      const net = (current.net = engine(bytes));
      const mask = resize(await net.predict(state.srcCanvas), state.srcCanvas);
      if (signal.aborted || state.srcCanvas !== previous) return;
      stop();
      active = { variant: v, net, bytes, stored };
      last = { variant: v, bytes, stored };
      current.net = null;
      apply(mask);
      $('modelCancel').hidden = true;
      if (source === '本次会话') {
        report('已切换，无需重新下载');
        return;
      }
      const cached = source === '本地缓存' || (await cacheBytes(v, bytes));
      if (stored || source === '本地缓存') report('已从' + source + '加载');
      else if (cached) report(source + '成功 · 已缓存到本机');
      else
        report(
          window.BookStark?.files ? '本次会话可用，保存到 WebDAV 可供下次读取' : '本次会话可用，本机缓存不可用',
        );
    } catch (e) {
      if (!signal.aborted) {
        if (kind === 'auto' && !active) {
          select.value = 'builtin';
          report('继续使用内置模型 · ' + (e.message || '模型加载失败'), true);
        } else report(e.message || '模型加载失败', true);
      }
    } finally {
      current.net?.close();
      if (job === current) {
        job = null;
        update();
      }
    }
  }
  $('modelCancel').onclick = () => {
    if (!job || job.sync) return;
    job.abort.abort();
    job.net?.close();
    job = null;
    select.value = active?.variant.id || 'builtin';
    report('已取消，当前模型未改变');
    update();
  };
  $('modelLoad').onclick = () => load('cache');
  $('modelFetch').onclick = () => load('download');
  $('modelImport').onclick = () => $('modelFile').click();
  $('modelFile').onchange = (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (file) load('file', file);
  };
  $('modelClear').onclick = async () => {
    const target = selection;
    if (last?.variant === target && target !== active?.variant) last = null;
    update();
    try {
      const cleared = await clearLocal(target);
      if (target === selection) report(cleared ? '已清除本地缓存，当前会话仍可用' : '此版本没有本地缓存');
    } catch {
      report('无法清除本地缓存', true);
    }
  };
  $('modelSync').onclick = async () => {
    if (!active || active.variant !== selection || job || photoBusy) return;
    job = { sync: true };
    update();
    report('仅同步模型文件，照片留在本机…');
    try {
      await window.BookStark.files.write(selection.path, active.bytes);
      report(navigator.onLine ? '已提交 WebDAV 保存 · ' + selection.path : '已加入离线队列，联网后同步');
    } catch {
      report('保存失败，请检查工具文件写入权限和 WebDAV 容量。当前模型仍可使用。', true);
    } finally {
      job = null;
      update();
    }
  };
  update();
  return {
    busy: () => !!job,
    active: () => !!active,
    setPhotoBusy(value) {
      photoBusy = value;
      update();
    },
    async predict(src) {
      const current = active;
      try {
        return resize(await current.net.predict(src), src);
      } catch {
        if (active === current) {
          stop();
          select.value = 'builtin';
          report('推理中断，已回到内置抠图', true);
          update();
        }
        return null;
      }
    },
  };
}
