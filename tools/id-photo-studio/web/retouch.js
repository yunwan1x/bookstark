import { clamp, createMatte, curve } from './matte.js';
import { point, handle, distance, tangent, insert } from './path-edit.js';

const $ = (id) => document.getElementById(id);
const backgrounds = ['', '#ffffff', '#438edb', '#dc2626', '#101722'];
const hints = {
  move: '拖动画面，滚轮或双指缩放。按住空格可临时移动。',
  keep: '涂抹恢复原图。按 [ 或 ] 调整笔径。',
  erase: '涂抹移除背景。按 [ 或 ] 调整笔径。',
  edge: '沿发丝或轮廓轻刷，按邻近的人像与背景颜色重新估算透明度。',
  pen: '点击落点，拖出曲线。点线段插入锚点，点起点闭合。',
};
const blank = () => ({ nodes: [], closed: false, inverse: false, feather: 1, index: -1, selected: -1 });
const copy = (obj) => JSON.parse(JSON.stringify(obj));

export function initRetouch(state, getBase, renderPhoto, apply) {
  const dialog = $('retouch'),
    canvas = $('rtCanvas'),
    ctx = canvas.getContext('2d');
  const loupe = $('rtLoupe'),
    preview = $('rtPreview');
  const tools = [...dialog.querySelectorAll('[data-tool]')];
  let layer, src, ops, path, tool, compare, bg, scale, left, top, w, h, ratio, frame, timer;
  let drag,
    pinch,
    space,
    pointer,
    undo = [],
    redo = [];
  const fingers = new Map();
  const brushes = {
    keep: { size: 28, hardness: 75, opacity: 100 },
    erase: { size: 24, hardness: 65, opacity: 100 },
    edge: { size: 36, hardness: 65, opacity: 90 },
  };
  const settings = {};
  let sizeTimer,
    showSize = false;
  function previewSize() {
    clearTimeout(sizeTimer);
    showSize = true;
    sizeTimer = setTimeout(() => {
      showSize = false;
      draw();
    }, 800);
  }
  function slider(root, key, label, min, max, unit) {
    const row = document.createElement('label');
    row.innerHTML = '<span>' + label + '</span><input type="range"><input type="number"><small>' + unit + '</small>';
    const fields = row.querySelectorAll('input');
    for (const f of fields) {
      // A continuous range drag is one edit of the current path.
      let editingPath = null;
      if (key === 'feather' && f.type === 'range') {
        f.addEventListener('change', () => { editingPath = null; });
        f.addEventListener('blur', () => { editingPath = null; });
      }
      f.min = min;
      f.max = max;
      f.setAttribute('aria-label', label + (f.type === 'range' ? '滑块' : '数值'));
      f.addEventListener(f.type === 'number' ? 'change' : 'input', () => {
        const value = clamp(Math.round(Number(f.value)), min, max);
        if (key === 'feather' && value !== path.feather && editingPath !== path) {
          remember();
          if (f.type === 'range') editingPath = path;
          syncHistory();
        }
        (key === 'feather' ? path : brushes[tool])[key] = value;
        settings[key](value);
        if (key === 'size') previewSize();
        draw();
      });
    }
    settings[key] = (value) => fields.forEach((f) => (f.value = value));
    $(root).append(row);
  }
  slider('rtBrush', 'size', '大小', 1, 300, 'px');
  slider('rtBrush', 'hardness', '硬度', 0, 100, '%');
  slider('rtBrush', 'opacity', '不透明度', 1, 100, '%');
  slider('rtFeather', 'feather', '羽化', 0, 24, 'px');
  const swatches = backgrounds.map((color, i) => {
    const b = document.createElement('button');
    b.title = ['透明', '白色', '蓝色', '红色', '黑色'][i];
    b.style.backgroundColor = color;
    b.onclick = () => setBackground(i);
    dialog.querySelector('.rt-swatches').append(b);
    return b;
  });
  function setBackground(i) {
    bg = i;
    swatches.forEach((b, j) => b.setAttribute('aria-pressed', i === j));
    $('rtBg').title = '预览背景 · ' + swatches[i].title;
    draw();
  }
  $('rtBg').onclick = () => setBackground((bg + 1) % backgrounds.length);
  function notice(text) {
    clearTimeout(timer);
    $('rtNotice').textContent = text;
    $('rtNotice').hidden = false;
    timer = setTimeout(() => ($('rtNotice').hidden = true), 2400);
  }
  let previewDirty = true;
  $('rtShow').onclick = () => {
    const shown = dialog.classList.toggle('show-thumb');
    $('rtShow').setAttribute('aria-pressed', shown);
    previewDirty = true;
    draw();
  };
  function syncHistory() {
    $('rtUndo').disabled = !undo.length;
    $('rtRedo').disabled = !redo.length;
  }
  function sync() {
    previewDirty = true;
    tools.forEach((b) => b.setAttribute('aria-pressed', b.dataset.tool === tool));
    $('rtHeading').textContent = tools.find((b) => b.dataset.tool === tool).textContent;
    $('rtHint').textContent = hints[tool];
    $('rtPen').hidden = tool !== 'pen';
    $('rtBrush').hidden = !brushes[tool];
    syncHistory();
    $('rtCompare').setAttribute('aria-pressed', compare);
    canvas.style.cursor = space || tool === 'move' ? 'grab' : 'crosshair';
    if (brushes[tool]) for (const [key, v] of Object.entries(brushes[tool])) settings[key](v);
    const paths = $('rtPaths');
    paths.replaceChildren(new Option(path.index < 0 && path.nodes.length ? '绘制中' : '新建路径', '-1'));
    let n = 0;
    ops.forEach((op, i) => {
      if (op.nodes) paths.add(new Option('路径 ' + ++n + (op.keep ? ' · 保留' : ' · 擦除'), i));
    });
    paths.value = path.index;
    settings.feather(path.feather);
    $('rtDeletePath').disabled = !path.nodes.length && path.index < 0;
    $('rtClose').disabled = path.nodes.length < 3;
    $('rtClose').textContent = path.closed ? '打开路径' : '闭合路径';
    for (const id of ['rtSmooth', 'rtCorner', 'rtRemove']) $(id).disabled = path.selected < 0;
    $('rtInvert').setAttribute('aria-pressed', path.inverse);
    $('rtKeep').disabled = $('rtErase').disabled = !path.closed;
    $('rtKeep').textContent = path.inverse ? '保留外部' : '保留内部';
    $('rtErase').textContent = path.inverse ? '擦除外部' : '擦除内部';
    draw();
  }
  function snapshot() {
    return { ops, path: copy(path), tool };
  }
  function remember(s = snapshot()) {
    undo.push(s);
    if (undo.length > 80) undo.shift();
    redo = [];
  }
  function restore(s) {
    ops = s.ops;
    path = s.path;
    tool = s.tool;
    layer.replay(ops);
    sync();
  }
  function history(from, to) {
    if (!from.length || drag) return;
    to.push(snapshot());
    restore(from.pop());
  }
  $('rtUndo').onclick = () => history(undo, redo);
  $('rtRedo').onclick = () => history(redo, undo);
  $('rtClear').onclick = () => {
    remember();
    ops = [];
    path = blank();
    layer.replay(ops);
    sync();
  };
  $('rtCompare').onclick = () => {
    compare = !compare;
    sync();
  };
  tools.forEach(
    (b) =>
      (b.onclick = () => {
        tool = b.dataset.tool;
        compare = false;
        sync();
      }),
  );

  // Path changes stay provisional until the user chooses which side to fill.
  function pendingPath() {
    if (path.index < 0) return path.nodes.length > 0;
    const saved = ops[path.index];
    return (
      !path.closed ||
      path.feather !== saved.feather ||
      path.inverse !== saved.inverse ||
      JSON.stringify(path.nodes) !== JSON.stringify(saved.nodes)
    );
  }
  $('rtPaths').onchange = (e) => {
    const i = Number(e.target.value);
    if (pendingPath()) {
      notice('请先应用或删除正在绘制的路径');
      sync();
      return;
    }
    remember();
    path = i < 0 ? blank() : { ...copy(ops[i]), index: i, selected: 0 };
    sync();
  };
  $('rtDeletePath').onclick = () => {
    remember();
    if (path.index >= 0) ops = ops.filter((_, i) => i !== path.index);
    path = blank();
    layer.replay(ops);
    sync();
  };
  $('rtClose').onclick = () => {
    remember();
    path.closed = !path.closed;
    sync();
  };
  $('rtInvert').onclick = () => {
    remember();
    path.inverse = !path.inverse;
    sync();
  };
  $('rtRemove').onclick = () => {
    remember();
    path.nodes.splice(path.selected, 1);
    if (path.nodes.length < 3) path.closed = false;
    path.selected = path.nodes.length - 1;
    sync();
  };
  $('rtCorner').onclick = () => {
    remember();
    const n = path.nodes[path.selected];
    Object.assign(n, point(n.x, n.y));
    sync();
  };
  $('rtSmooth').onclick = () => {
    remember();
    const ns = path.nodes,
      i = path.selected,
      n = ns[i];
    const a = ns[(i + ns.length - 1) % ns.length],
      b = ns[(i + 1) % ns.length];
    n.smooth = true;
    const dx = a === b ? 36 / scale : (b.x - a.x) / 6,
      dy = (b.y - a.y) / 6;
    const factor = clamp(Math.hypot(dx, dy) * scale, 22, 100) / Math.max(0.001, Math.hypot(dx, dy) * scale);
    tangent(n, 'o', { x: n.x + dx * factor, y: n.y + dy * factor });
    sync();
  };
  function commitPath(keep) {
    if (!path.closed) return;
    remember();
    const { nodes, inverse, feather, index } = path;
    const op = { nodes: copy(nodes), inverse, feather, closed: true, keep };
    ops = ops.slice();
    ops[index < 0 ? ops.length : index] = op;
    path = blank();
    layer.replay(ops);
    sync();
    notice('已应用，可从路径列表再次编辑');
  }
  $('rtKeep').onclick = () => commitPath(true);
  $('rtErase').onclick = () => commitPath(false);

  const screen = (p) => ({ x: left + p.x * scale, y: top + p.y * scale });
  const source = (p) => ({ x: (p.x - left) / scale, y: (p.y - top) / scale });
  const center = () => ({ x: w / 2, y: h / 2 });
  function keepVisible() {
    left = clamp(
      left,
      Math.min(32, (src.width * scale) / 2) - src.width * scale,
      w - Math.min(32, (src.width * scale) / 2),
    );
    top = clamp(
      top,
      Math.min(32, (src.height * scale) / 2) - src.height * scale,
      h - Math.min(32, (src.height * scale) / 2),
    );
  }
  function zoom(next, p = center(), anchor = source(p)) {
    scale = clamp(next, Math.min(0.25, w / src.width, h / src.height), 32);
    left = p.x - anchor.x * scale;
    top = p.y - anchor.y * scale;
    keepVisible();
    draw();
  }
  function fit() {
    zoom(Math.min(w / src.width, h / src.height), center(), { x: src.width / 2, y: src.height / 2 });
  }
  $('rtFit').onclick = fit;
  $('rtScale').onclick = () => zoom(1);
  $('rtPlus').onclick = () => zoom(scale * 1.4);
  $('rtMinus').onclick = () => zoom(scale / 1.4);
  function resize() {
    if (!dialog.open) return;
    const anchor = scale ? source(center()) : null;
    previewDirty = true;
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    ratio = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    if (anchor) zoom(scale, center(), anchor);
    else fit();
  }
  new ResizeObserver(resize).observe(canvas);
  function drawPath() {
    const ns = path.nodes;
    ctx.save();
    ctx.translate(left, top);
    ctx.scale(scale, scale);
    curve(ctx, ns, path.closed);
    ctx.lineWidth = 2 / scale;
    ctx.strokeStyle = '#1260ff';
    ctx.stroke();
    ctx.restore();
    ns.forEach((n, i) => {
      const p = screen(n);
      if (i === path.selected)
        for (const key of ['i', 'o']) {
          const q = screen(handle(n, key));
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(q.x, q.y);
          ctx.lineWidth = 1.5;
          ctx.strokeStyle = '#1260ff';
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(q.x, q.y, 4, 0, 2 * Math.PI);
          ctx.fillStyle = '#1260ff';
          ctx.fill();
          ctx.strokeStyle = 'white';
          ctx.stroke();
        }
      ctx.fillStyle = i === path.selected ? '#1260ff' : 'white';
      ctx.strokeStyle = i === path.selected ? 'white' : '#1260ff';
      ctx.lineWidth = 2;
      ctx.fillRect(p.x - 5, p.y - 5, 10, 10);
      ctx.strokeRect(p.x - 5, p.y - 5, 10, 10);
    });
  }
  function draw() {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (!dialog.open || !w || !h) return;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#e2e7ef';
      ctx.beginPath();
      ctx.rect(0, 0, w, h);
      ctx.rect(left, top, src.width * scale, src.height * scale);
      ctx.fill('evenodd');
      if (bg) {
        ctx.fillStyle = backgrounds[bg];
        ctx.fillRect(left, top, src.width * scale, src.height * scale);
      }
      ctx.imageSmoothingEnabled = scale < 5;
      ctx.drawImage(compare ? src : layer.canvas, left, top, src.width * scale, src.height * scale);
      if (!compare && tool === 'pen') drawPath();
      const cursor = pointer || (showSize && center());
      if (!compare && cursor && brushes[tool] && !pinch && !space) {
        const r = Math.max(2, (scale * brushes[tool].size) / 2);
        ctx.beginPath();
        ctx.arc(cursor.x, cursor.y, r, 0, 2 * Math.PI);
        ctx.fillStyle = { keep: '#10b98133', erase: '#ef44442b', edge: '#ffc10742' }[tool];
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'white';
        ctx.stroke();
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = '#111827';
        ctx.stroke();
      }
      $('rtScale').textContent = Math.round(scale * 100) + '%';
      loupe.hidden = !(pointer && drag?.touch && !pinch && drag.kind !== 'pan');
      if (!loupe.hidden) {
        loupe.style.left = pointer.x > w / 2 ? '14px' : 'auto';
        loupe.style.right = pointer.x > w / 2 ? 'auto' : '14px';
        const c = loupe.getContext('2d');
        c.clearRect(0, 0, 288, 288);
        c.drawImage(canvas, (pointer.x - 28) * ratio, (pointer.y - 28) * ratio, 56 * ratio, 56 * ratio, 0, 0, 288, 288);
        c.strokeStyle = '#1260ff';
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(126, 144);
        c.lineTo(162, 144);
        c.moveTo(144, 126);
        c.lineTo(144, 162);
        c.stroke();
      }
      if (previewDirty && preview.offsetWidth) {
        renderPhoto(preview, null, false, layer.canvas);
        previewDirty = false;
      }
    });
  }
  function local(e) {
    const box = canvas.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  }
  function penStart(p, touch) {
    const ns = path.nodes,
      limit = (touch ? 15 : 9) / scale;
    const active = ns[path.selected];
    if (active)
      for (const key of ['i', 'o']) {
        const q = handle(active, key);
        if (distance(q, p) < limit && distance(q, p) < distance(active, p)) return { kind: key };
      }
    const hit = ns.findIndex((n) => distance(n, p) < limit);
    if (hit >= 0) {
      if (hit === 0 && ns.length >= 3 && !path.closed) path.closed = true;
      path.selected = hit;
      return { kind: 'anchor', offset: { x: ns[hit].x - p.x, y: ns[hit].y - p.y } };
    }
    const inserted = insert(ns, path.closed, p, limit * 0.7);
    if (inserted >= 0) {
      path.selected = inserted;
      return { kind: 'anchor', offset: { x: 0, y: 0 } };
    }
    if (path.closed) {
      notice('拖动锚点修改轮廓，或选择保留、擦除');
      return null;
    }
    ns.push(point(p.x, p.y));
    path.selected = ns.length - 1;
    return { kind: 'new' };
  }
  function gesture() {
    const [a, b] = fingers.values();
    return { mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, span: Math.max(1, distance(a, b)) };
  }
  function finish(cancel = false) {
    if (drag && drag.kind !== 'pan') {
      if (cancel) restore(drag.before);
      else {
        remember(drag.before);
        if (drag.stroke) ops = ops.concat(drag.stroke);
      }
    }
    drag = null;
    sync();
  }
  canvas.oncontextmenu = (e) => e.preventDefault();
  canvas.onpointerdown = (e) => {
    if (e.button !== 0 && e.button !== 1) return;
    if (document.activeElement?.matches('input,select')) document.activeElement.blur();
    canvas.setPointerCapture(e.pointerId);
    pointer = local(e);
    fingers.set(e.pointerId, pointer);
    if (fingers.size > 1) {
      if (drag) finish(true);
      const { mid, span } = gesture();
      pinch = { anchor: source(mid), scale, span };
      draw();
      return;
    }
    const p = source(pointer),
      touch = e.pointerType !== 'mouse';
    if (space || tool === 'move' || e.button === 1 || compare) {
      drag = { kind: 'pan', x: pointer.x - left, y: pointer.y - top };
    } else {
      if (p.x < 0 || p.y < 0 || p.x > src.width || p.y > src.height) return;
      const before = snapshot();
      if (brushes[tool]) {
        const stroke = { ...brushes[tool], mode: tool, points: [p] };
        previewDirty = true;
        layer.begin();
        layer.segment(stroke, p, p);
        drag = { kind: 'paint', stroke, before, touch };
      } else {
        const info = penStart(p, touch);
        if (info) drag = { ...info, before, touch };
      }
    }
    draw();
  };
  canvas.onpointermove = (e) => {
    pointer = local(e);
    if (fingers.has(e.pointerId)) fingers.set(e.pointerId, pointer);
    if (pinch) {
      if (fingers.size >= 2) {
        const { mid, span } = gesture();
        zoom((pinch.scale * span) / pinch.span, mid, pinch.anchor);
      }
      return;
    }
    if (drag && fingers.has(e.pointerId)) {
      const p = source(pointer);
      if (drag.kind === 'pan') {
        left = pointer.x - drag.x;
        top = pointer.y - drag.y;
        keepVisible();
      } else if (drag.stroke) {
        const s = drag.stroke;
        previewDirty = true;
        layer.segment(s, s.points[s.points.length - 1], p);
        s.points.push(p);
      } else {
        const n = path.nodes[path.selected];
        if (drag.kind === 'anchor') {
          n.x = clamp(p.x + drag.offset.x, 0, src.width);
          n.y = clamp(p.y + drag.offset.y, 0, src.height);
        } else if (drag.kind === 'new') {
          if (distance(p, n) * scale > 3) {
            n.smooth = true;
            tangent(n, 'o', p);
          }
        } else tangent(n, drag.kind, p);
      }
    }
    draw();
  };
  function end(e) {
    if (!fingers.delete(e.pointerId)) return;
    if (!fingers.size) {
      if (e.pointerType !== 'mouse') pointer = null;
      pinch = null;
      if (drag) finish(e.type !== 'pointerup');
      draw();
    }
  }
  canvas.onpointerup = canvas.onpointercancel = canvas.onlostpointercapture = end;
  canvas.onpointerleave = () => {
    if (!drag) {
      pointer = null;
      draw();
    }
  };
  canvas.onwheel = (e) => {
    e.preventDefault();
    if (!drag) zoom(scale * Math.exp(-clamp(e.deltaY, -150, 150) * 0.0025), local(e));
  };
  dialog.onkeydown = (e) => {
    if (e.target.matches('input[type=number],select')) return;
    const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && (k === 'z' || k === 'y')) {
      e.preventDefault();
      $(k === 'y' || e.shiftKey ? 'rtRedo' : 'rtUndo').click();
    } else if (k === ' ' && !space) {
      e.preventDefault();
      space = true;
      canvas.style.cursor = 'grab';
    } else if ((k === '[' || k === ']') && brushes[tool]) {
      const b = brushes[tool];
      b.size = clamp(b.size + (k === '[' ? -1 : 1) * Math.max(1, Math.round(b.size * 0.1)), 1, 300);
      settings.size(b.size);
      previewSize();
      draw();
    } else if ((k === 'delete' || k === 'backspace') && tool === 'pen' && !drag) {
      e.preventDefault();
      $('rtRemove').click();
    }
  };
  function releaseSpace() {
    if (space) {
      space = false;
      sync();
    }
  }
  dialog.onkeyup = (e) => {
    if (e.key === ' ') releaseSpace();
  };
  window.addEventListener('blur', () => {
    if (dialog.open) releaseSpace();
  });
  function open() {
    if (dialog.open || !state.srcCanvas || !$('processingMask').hidden) return;
    src = state.srcCanvas;
    layer = createMatte(src, getBase());
    ops = state.edits;
    layer.replay(ops);
    preview.width = $('previewCanvas').width;
    preview.height = $('previewCanvas').height;
    path = blank();
    undo = [];
    redo = [];
    space = false;
    pointer = drag = pinch = null;
    scale = 0;
    compare = false;
    tool = 'edge';
    $('rtNotice').hidden = true;
    dialog.classList.remove('show-thumb');
    $('rtShow').setAttribute('aria-pressed', 'false');
    dialog.showModal();
    setBackground(0);
    resize();
    sync();
  }
  $('btnRetouch').onclick = open;
  $('rtCancel').onclick = () => dialog.close();
  dialog.onclose = () => {
    if (dialog.open) return;
    fingers.clear();
    drag = pinch = pointer = null;
    layer = ops = src = path = null;
    undo = [];
    redo = [];
  };
  $('rtDone').onclick = () => {
    if (drag) return;
    if (pendingPath()) {
      tool = 'pen';
      sync();
      notice('请先应用或删除当前路径');
      return;
    }
    apply(ops, layer.alpha);
    dialog.close();
  };
}
