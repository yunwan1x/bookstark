import { WidgetType } from '../../vendor/codemirror.js';
import { sheet, button } from '../../ui/sheet.js';
import { showToast, esc } from '../../ui/dom.js';

export const picture = /^!\[([^\]\n]*)\]\(attachment:\/\/([a-f0-9]{64})\)$/;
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
  const id = await imageID(bytes);
  if (!window.BookStark?.images) throw Error('请先升级 BookStark 宿主');
  await window.BookStark.images.write(id, bytes);
  return id;
}
async function load(img, id, thumb = false) {
  try {
    const bytes = await window.BookStark.images.read(id, thumb);
    const type = imageType(bytes);
    if (!type) throw Error();
    const blob = new Blob([bytes], {type});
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
function clipboardParts(transfer, count) {
  // Capture the trusted event data synchronously. Never insert clipboard HTML.
  const plain = transfer.getData('text/plain').replace(/\r\n?/g, '\n');
  const html = transfer.getData('text/html');
  const hasPlain = !!plain.trim();
  const segments = [''];
  if (html && (!hasPlain || (html.length < 2 * 1024 * 1024 && /<img(?:\s|\/?>)/i.test(html)))) {
    // A detached template is inert. Even external image URLs are never loaded.
    const template = document.createElement('template');
    template.innerHTML = html;
    const append = (text) => { segments[segments.length - 1] += text; };
    const newline = () => {
      const last = segments.at(-1);
      if (last && !last.endsWith('\n')) append('\n');
    };
    const walk = (node) => {
      if (node.nodeType === 3) return append(node.nodeValue);
      if (node.nodeType !== 1 || /^(SCRIPT|STYLE|TEMPLATE|NOSCRIPT|HEAD|OBJECT|IFRAME|LINK|META)$/.test(node.tagName)) return;
      if (node.tagName === 'IMG') return segments.push('');
      if (node.tagName === 'BR') return append('\n');
      const block = /^(P|DIV|LI|TR|SECTION|FIGURE|FIGCAPTION|BLOCKQUOTE|PRE|H[1-6])$/.test(node.tagName);
      if (block) newline();
      for (const child of node.childNodes) walk(child);
      if (block) newline();
    };
    for (const node of template.content.childNodes) walk(node);
  }
  const defaultText = hasPlain ? plain : segments.join('\n').trim();
  if (segments.length !== count + 1) return [defaultText, ...Array.from({length: count}, (_, i) => i)];
  let texts = segments;
  if (hasPlain) {
    // Keep *exactly* the plain text; consult HTML only for matching image slots.
    const compact = (s) => s.replace(/\s/g, '');
    if (compact(plain) !== compact(segments.join(''))) {
      return [plain, ...Array.from({length: count}, (_, i) => i)];
    }
    const positions = Array.from(plain.matchAll(/\S/g), (m) => m.index);
    let chars = 0, from = 0;
    texts = segments.map((s, i) => {
      chars += compact(s).length;
      const to = i === count || chars === positions.length ? plain.length :
        chars === 0 ? 0 : positions[chars];
      const part = plain.slice(from, to);
      from = to;
      return part;
    });
  } else {
    texts[0] = texts[0].trimStart();
    texts[count] = texts[count].trimEnd();
  }
  return texts.flatMap((part, at) => at < count ? [part, at] : [part]);
}

function picturePaste(parts, lines, atLineStart) {
  let value = '', afterImage = false;
  for (const part of parts) {
    if (typeof part === 'string') {
      if (!part) continue;
      if (afterImage && !part.startsWith('\n')) value += '\n';
      value += part;
      afterImage = false;
    } else if (lines[part]) {
      if (value ? !value.endsWith('\n') : !atLineStart) value += '\n';
      value += lines[part];
      afterImage = true;
    }
  }
  return value + (afterImage ? '\n' : '');
}

export function bindPictures(view, form) {
  let active, revision = 0, focusRevision = 0;
  const current = (batch) => view.dom.isConnected && batch.revision === revision &&
    view.state.doc === batch.state.doc && (!(batch.paste || batch.drop) || (
      batch.focusRevision === focusRevision && view.hasFocus &&
      view.state.selection.eq(batch.state.selection)
    ));
  form.addEventListener('editor-reset', () => { revision++; });
  view.dom.addEventListener('focusout', (event) => {
    if (!view.dom.contains(event.relatedTarget)) focusRevision++;
  });

  async function run(batch) {
    try {
      while (batch.jobs.length) {
        const { files, parts, at } = batch.jobs.shift();
        if (!current(batch)) throw Error('编辑位置已变化，请重新粘贴或插入图片');
        const lines = [];
        const hasText = parts.some((part) => typeof part === 'string' && part.trim());
        let failure;
        for (const file of files) {
          try { lines.push(markdown(await saveImage(file))); }
          catch (error) {
            if (!batch.paste || !hasText) throw error;
            failure ||= error;
            lines.push('');
          }
          if (!current(batch)) throw Error('编辑位置已变化，请重新粘贴或插入图片');
        }
        // File drops insert at the pointer, even if the keyboard selection
        // spans that position. Paste and the file picker still replace a selection.
        const from = at ?? batch.state.selection.main.from;
        const to = at ?? batch.state.selection.main.to;
        const value = picturePaste(parts, lines, batch.state.doc.lineAt(from).from === from);
        if (value) {
          const changes = { from, to, insert: value };
          if (batch.drop && batch.jobs.length) {
            // Later drops were measured against the same pre-insertion document.
            const mapping = batch.state.changes(changes);
            for (const job of batch.jobs) job.at = mapping.mapPos(job.at, 1);
          }
          view.dispatch({
            changes,
            selection: { anchor: from + value.length },
            scrollIntoView: true,
            userEvent: batch.paste ? 'input.paste' : batch.drop ? 'input.drop' : 'input.image',
          });
          batch.state = view.state;
          if (!batch.paste) view.focus();
        }
        if (failure) showToast(value ? '部分图片未保存，已保留可粘贴内容：' + failure.message : failure.message);
      }
    } catch (error) {
      showToast(error.message);
    } finally {
      active = null;
    }
  }

  function insert(files, parts = files.map((_, i) => i), paste = false, at = null) {
    const job = { files, parts, at };
    const drop = at != null;
    if (active) {
      if (((paste && active.paste) || (drop && active.drop)) && active.jobs.length < 4 && current(active)) {
        active.jobs.push(job);
      } else showToast('图片保存中，请稍后重试');
      return;
    }
    if (drop) view.focus();
    active = { paste, drop, revision, focusRevision, state: view.state, jobs: [job] };
    void run(active);
  }

  form.addEventListener(
    'submit',
    (event) => {
      if (active) {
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
        if (!transfer?.types.includes('Files') || (type === 'paste' && !view.contentDOM.contains(e.target))) return;
        const files = type === 'dragover' ? [] : Array.from(transfer.files);
        if (type !== 'dragover' && !files.length) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        if (type === 'paste') return insert(files, clipboardParts(transfer, files.length), true);
        const inside = view.contentDOM.contains(e.target);
        if (type === 'dragover') {
          transfer.dropEffect = inside ? 'copy' : 'none';
          return;
        }
        const at = inside && Number.isFinite(e.clientX) && Number.isFinite(e.clientY)
          ? view.posAtCoords({ x: e.clientX, y: e.clientY }) : null;
        if (!Number.isInteger(at) || at < 0 || at > view.state.doc.length) {
          showToast('请将图片拖到速记正文内');
          return;
        }
        insert(files, undefined, false, at);
      },
      true,
    );
}
