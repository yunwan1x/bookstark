import { zipSync, unzipSync } from '../../vendor/fflate.js';
import { imageID } from '../notes/images.js';

const limit = 256 * 1024 * 1024;
const name = 'workspace.json';
const encoder = new TextEncoder();
function keys(text) {
  return new Set(Array.from(text.matchAll(/attachment:\/\/([a-f0-9]{64})/g), (m) => m[1]));
}
const path = (id) => 'images/' + id;
function checkSize(n) {
  if (n > limit) throw Error('ZIP 备份不能超过 256 MiB');
}
export async function pack(data) {
  const text = JSON.stringify(data);
  const bytes = encoder.encode(text);
  const entries = { [name]: bytes, 'workspace.sha256': encoder.encode(await imageID(bytes)) };
  let size = bytes.length;
  checkSize(size);
  const ids = keys(text);
  if (ids.size && !window.BookStark?.images) throw Error('未连接工作区，无法导出图片');
  for (const id of ids) {
    const original = new Uint8Array(await window.BookStark.images.read(id));
    size += original.length + 170;
    checkSize(size);
    if ((await imageID(original)) !== id) throw Error('图片不完整');
    entries[path(id)] = original;
  }
  const zip = zipSync(entries, { level: 0 });
  checkSize(zip.length);
  return new Blob([zip], { type: 'application/zip' });
}

export async function unpack(file) {
  checkSize(file.size);
  const seen = new Set();
  let total = 0;
  // Only accept our uncompressed archives, with a bounded sum even for overlapping entries.
  const entries = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter({ name, compression, originalSize, size }) {
      total += size;
      if (
        compression !== 0 ||
        size !== originalSize ||
        total > file.size ||
        seen.has(name) ||
        !/^(workspace\.json|workspace\.sha256|images\/[a-f0-9]{64})$/.test(name)
      )
        throw Error('无效 ZIP');
      seen.add(name);
      return true;
    },
  });
  const decoder = new TextDecoder('utf-8', { fatal: true });
  if (!entries[name] || (await imageID(entries[name])) !== decoder.decode(entries['workspace.sha256']))
    throw Error('数据损坏');
  const text = decoder.decode(entries[name]);
  const images = new Map();
  for (const id of keys(text)) {
    const bytes = entries[path(id)];
    if (!bytes || !bytes.length || bytes.length > 16 * 1024 * 1024 || (await imageID(bytes)) !== id)
      throw Error('图片缺失或损坏');
    images.set(id, bytes);
  }
  if (images.size + 2 !== seen.size) throw Error('附件数量不符');
  return { data: JSON.parse(text), images };
}
