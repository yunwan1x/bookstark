// These digests are the Git LFS object IDs, not checksums supplied by a mirror.
export const variants = [
  ['model_quantized', '量化', '6.63', 6632188, '92e49898c3e05a6d7a944fc67a8cb87c4aad754ffb6ebd949528c7d1105fee3a'],
  ['model_fp16', 'FP16', '13', 12984781, '25f165da9bfd30830a575f1f0490f1acd995975cb349bc02f3d79332e1fe5cf6'],
  ['model', '完整', '25.9', 25888640, '07c308cf0fc7e6e8b2065a12ed7fc07e1de8febb7dc7839d7b7f15dd66584df9'],
].map(([id, title, mb, size, sha]) => ({
  id,
  title: 'MODNet · ' + title,
  mb,
  size,
  sha,
  path: 'models/modnet-' + sha.slice(0, 12) + '.onnx',
  url: 'https://huggingface.co/Xenova/modnet/resolve/main/onnx/' + id + '.onnx?download=true',
}));

export async function validate(variant, data) {
  if (data.byteLength !== variant.size) throw Error('模型大小不符，请选择对应版本的 ONNX 文件');
  if (!crypto.subtle) throw Error('请通过 HTTPS 打开工坊以校验模型');
  const bytes = await crypto.subtle.digest('SHA-256', data);
  const digest = Array.from(new Uint8Array(bytes), (v) => v.toString(16).padStart(2, '0')).join('');
  if (digest !== variant.sha) throw Error('模型校验失败，请从原址重新下载');
  return data;
}

export async function download(variant, url, report, signal) {
  const target = new URL(url);
  if (target.protocol !== 'https:' || target.username || target.password)
    throw Error('请输入不含账号密码的 HTTPS 地址');
  let response;
  try {
    response = await fetch(target, { credentials: 'omit', referrerPolicy: 'no-referrer', signal });
  } catch (err) {
    if (signal.aborted) throw err;
    throw Error('下载失败，请检查网络、跨域配置或导入本地文件');
  }
  if (!response.ok || !response.body) throw Error('模型下载失败 (HTTP ' + response.status + ')');
  const reader = response.body.getReader();
  const bytes = new Uint8Array(variant.size);
  let offset = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (offset + value.length > bytes.length) {
      await reader.cancel();
      throw Error('文件大小超出所选模型');
    }
    bytes.set(value, offset);
    offset += value.length;
    report('下载中 ' + Math.floor((100 * offset) / bytes.length) + '%');
  }
  return validate(variant, bytes.subarray(0, offset));
}

// Sandboxed tools have an opaque origin. In that case BookStark.files provides
// the offline IndexedDB copy of each successfully synced WebDAV resource.
const cacheKey = (v) => new URL('./' + v.path, import.meta.url).href;
async function localCache() {
  try {
    return await caches.open('id-photo-modnet-v1');
  } catch {
    return null;
  }
}
export async function readStored(v, report) {
  const cache = await localCache();
  const hit = await cache?.match(cacheKey(v)).catch(() => null);
  if (hit) {
    try {
      return { bytes: await validate(v, new Uint8Array(await hit.arrayBuffer())), source: '本地缓存' };
    } catch {
      await cache.delete(cacheKey(v)).catch(() => {});
    }
  }
  if (window.BookStark?.files) {
    report('正在读取 WebDAV 或离线副本…');
    let data;
    try {
      data = await window.BookStark.files.read(v.path);
    } catch (e) {
      if (e.message === 'permission_denied') throw Error('请开启工具文件读取权限，或直接下载模型');
      throw Error('未能读取 WebDAV 模型，请下载或导入');
    }
    return { bytes: await validate(v, data), source: navigator.onLine ? 'WebDAV / 缓存' : '离线副本' };
  }
  throw Error('没有可用缓存，请下载或导入');
}
export async function cacheBytes(v, bytes) {
  try {
    const cache = await localCache();
    if (!cache) return false;
    await cache.put(cacheKey(v), new Response(bytes));
    return true;
  } catch {
    return false;
  }
}
export async function clearLocal(v) {
  const cache = await localCache();
  return cache?.delete(cacheKey(v));
}

// Transfer only a bounded RGB working image. Keep aspect ratio and strides of 32.
export function engine(bytes) {
  const worker = new Worker(new URL('./modnet-worker.js', import.meta.url), { type: 'module' });
  let pending = null,
    closed = false,
    ready = false;
  function send() {
    if (!ready || !pending) return;
    const { rgba, width, height } = pending;
    worker.postMessage({ weights: bytes, rgba, width, height }, [rgba.buffer]);
    bytes = null;
  }
  function close() {
    closed = true;
    worker.terminate();
    clearTimeout(pending?.timer);
    pending?.reject(Error('已停止推理'));
    pending = null;
  }
  function fail(message) {
    clearTimeout(pending?.timer);
    pending?.reject(Error(message));
    pending = null;
    close();
  }
  worker.onerror = (e) => {
    e.preventDefault();
    fail('无法加载推理组件，请检查工具资源');
  };
  worker.onmessage = ({ data }) => {
    if (data.ready) {
      ready = true;
      send();
      return;
    }
    clearTimeout(pending?.timer);
    if (data.error) {
      console.warn('MODNet', data.error);
      fail('模型推理失败，请尝试其他版本');
      return;
    }
    pending?.resolve(data.alpha);
    pending = null;
  };
  let queue = Promise.resolve();
  function run(src) {
    if (closed) throw Error('模型会话已关闭，请重新加载');
    const scale = Math.min(512 / Math.min(src.width, src.height), 1024 / Math.max(src.width, src.height));
    const dim = (x) => Math.max(64, 32 * Math.round((x * scale) / 32));
    const canvas = document.createElement('canvas');
    const width = (canvas.width = dim(src.width)),
      height = (canvas.height = dim(src.height));
    const ctx = canvas.getContext('2d');
    ctx.drawImage(src, 0, 0, width, height);
    const rgba = ctx.getImageData(0, 0, width, height).data;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => fail('模型启动或推理超时，请重新加载'), 60000);
      pending = { resolve, reject, rgba, width, height, timer };
      send();
    }).then((alpha) => ({ alpha, width, height }));
  }
  return { close, predict: (src) => (queue = queue.catch(() => {}).then(() => run(src))) };
}
