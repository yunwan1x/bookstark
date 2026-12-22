import { WidgetType } from '../../vendor/codemirror.js';
import { sheet, button } from '../../ui/sheet.js';
import { showToast, esc } from '../../ui/dom.js';

export const picture = /^!\[([^\]\n]*)\]\(attachment:\/\/([a-f0-9]{64})\)$/;
export const attachmentPath = (id) => 'attachments/' + id.slice(0, 2) + '/' + id;
const imageType = (bytes) => {
  const header = String.fromCharCode(...bytes.slice(0, 12));
  return header.startsWith('\x89PNG')
    ? 'image/png'
    : header.startsWith('\xff\xd8')
      ? 'image/jpeg'
      : header.startsWith('GIF8')
        ? 'image/gif'
        : header.startsWith('RIFF') && header.endsWith('WEBP')
          ? 'image/webp'
          : '';
};
export async function imageID(bytes) {
  if (!crypto.subtle) throw Error('请通过 HTTPS 或本机地址插图');
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
}
async function saveImage(file) {
  if (file.size > 16 * 1024 * 1024) throw Error('图片超过 16 MiB');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = imageType(bytes);
  if (!type) throw Error('支持 PNG、JPEG、GIF 和 WebP');
  const id = await imageID(bytes),
    files = window.BookStark?.files;
  if (!files) throw Error('请在 BookStark 工作区内插图');
  if (!(await files.exists(attachmentPath(id)).catch(() => false)))
    await files.write(attachmentPath(id), bytes);
  return id;
}
async function load(img, id, thumb = false) {
  try {
    const bytes = await window.BookStark.files.read(attachmentPath(id));
    const type = imageType(bytes);
    if (!type) throw Error();
    let blob = new Blob([bytes], { type });
    if (thumb && bytes.length > 160000 && window.createImageBitmap) {
      try {
        const bitmap = await createImageBitmap(blob);
        const canvas = document.createElement('canvas');
        canvas.width = Math.min(960, bitmap.width);
        canvas.height = Math.round((canvas.width * bitmap.height) / bitmap.width);
        canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        bitmap.close();
        blob = (await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.84))) || blob;
      } catch {}
    }
    const url = URL.createObjectURL(blob);
    img.onload = img.onerror = () => {
      URL.revokeObjectURL(url);
      img.dispatchEvent(new Event('picture-ready'));
    };
    img.src = url;
  } catch {
    img.alt = '图片暂不可用，点击重试';
  }
}
function viewer(list, index) {
  const dlg = sheet(
    'pictureView',
    '查看图片',
    '<img class="picture-full">',
    button('prevPic', '上一张') + button('nextPic', '下一张'),
  );
  function draw() {
    const img = new Image();
    img.className = 'picture-full';
    dlg.querySelector('img').replaceWith(img);
    dlg.querySelector('h2').textContent = index + 1 + ' / ' + list.length + '　' + list[index].alt;
    load(img, list[index].dataset.picture);
  }
  for (const [key, delta] of [
    ['prevPic', -1],
    ['nextPic', 1],
  ]) {
    const b = dlg.querySelector('#' + key);
    b.hidden = list.length < 2;
    b.onclick = () => {
      index = (index + delta + list.length) % list.length;
      draw();
    };
  }
  draw();
}
export function renderImage(match) {
  return (
    '<figure class="memo-image"><img data-picture="' +
    match[2] +
    '" alt="' +
    esc(match[1]) +
    '"><figcaption>' +
    esc(match[1]) +
    '</figcaption></figure>'
  );
}
let observer;
export function hydrateImages(host) {
  observer?.disconnect();
  observer = new IntersectionObserver(
    (entries) => {
      for (const e of entries)
        if (e.isIntersecting) {
          observer.unobserve(e.target);
          load(e.target, e.target.dataset.picture, true);
        }
    },
    { rootMargin: '200px' },
  );
  for (const img of host.querySelectorAll('img[data-picture]')) {
    observer.observe(img);
    img.onclick = (e) => {
      e.stopPropagation();
      const list = [...img.closest('article').querySelectorAll('[data-picture]')];
      viewer(list, list.indexOf(img));
    };
  }
}
function markdown(id, caption = '') {
  return '![' + caption.replace(/[\]\r\n]/g, ' ') + '](attachment://' + id + ')';
}
export class Picture extends WidgetType {
  constructor(match) {
    super();
    this.match = match;
  }
  eq(other) {
    return this.match[0] === other.match[0];
  }
  toDOM(view) {
    const wrap = document.createElement('span');
    wrap.className = 'editor-picture';
    wrap.innerHTML =
      '<img><span class="picture-actions"><button type="button">替换</button><button type="button">图注</button><button type="button" aria-label="移除图片">×</button></span><small></small>';
    const [, caption, id] = this.match,
      img = wrap.querySelector('img');
    img.dataset.picture = id;
    img.alt = caption;
    img.onclick = () => viewer([img], 0);
    img.addEventListener('picture-ready', () => view.requestMeasure());
    load(img, id, true);
    wrap.querySelector('small').textContent = caption;
    const [replace, edit, remove] = wrap.querySelectorAll('button');
    const change = (insert) => {
      if (!wrap.isConnected) return;
      const from = view.posAtDOM(wrap),
        to = from + this.match[0].length;
      if (view.state.sliceDoc(from, to) !== this.match[0]) return;
      view.dispatch({ changes: { from, to, insert }, userEvent: 'input.image' });
      view.focus();
    };
    remove.onclick = () => change('');
    edit.onclick = () => {
      const dlg = sheet(
        'pictureCaption',
        '图片说明',
        '<input type="text" maxlength="200">',
        button('applyCaption', '确定', 'btn-primary'),
      );
      const input = dlg.querySelector('input');
      input.value = caption;
      input.focus();
      dlg.querySelector('#applyCaption').onclick = () => {
        dlg.close();
        change(markdown(id, input.value));
      };
    };
    replace.onclick = () =>
      pick(async (files) => {
        try {
          change(markdown(await saveImage(files[0]), caption));
        } catch (e) {
          showToast(e.message);
        }
      }, false);
    return wrap;
  }
}
function pick(callback, multiple = true) {
  const dlg = sheet(
    'insertPicture',
    multiple ? '插入图片' : '替换图片',
    '<div class="picture-options">' +
      button('choosePics', '从相册或文件选择') +
      button('takePic', '拍照') +
      '</div>',
  );
  for (const name of ['choosePics', 'takePic'])
    dlg.querySelector('#' + name).onclick = () => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      if (name === 'takePic') input.capture = 'environment';
      else input.multiple = multiple;
      input.onchange = () => {
        if (input.files.length) {
          dlg.close();
          callback([...input.files]);
        }
      };
      input.click();
    };
}
export function bindPictures(view, form) {
  let busy = false;
  async function insert(files) {
    if (busy) return;
    busy = true;
    const state = view.state,
      range = state.selection.main;
    try {
      const lines = [];
      for (const file of files) lines.push(markdown(await saveImage(file)));
      if (view.state.doc !== state.doc || !view.dom.isConnected) throw Error('正文已变动，请重新插入');
      const value = (state.doc.lineAt(range.from).from === range.from ? '' : '\n') + lines.join('\n') + '\n';
      view.dispatch({
        changes: { from: range.from, to: range.to, insert: value },
        selection: { anchor: range.from + value.length },
        scrollIntoView: true,
        userEvent: 'input.image',
      });
      view.focus();
    } catch (err) {
      showToast(err.message);
    } finally {
      busy = false;
    }
  }
  form.addEventListener(
    'submit',
    (event) => {
      if (busy) {
        event.preventDefault();
        event.stopImmediatePropagation();
        showToast('图片保存中');
      }
    },
    true,
  );
  form.addEventListener('pick-image', () => pick(insert));
  for (const type of ['paste', 'drop', 'dragover'])
    form.addEventListener(
      type,
      (e) => {
        const transfer = e.clipboardData || e.dataTransfer;
        if (!transfer?.types.includes('Files')) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        if (type !== 'dragover') insert([...transfer.files]);
      },
      true,
    );
}
