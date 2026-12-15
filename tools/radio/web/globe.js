// Interactive orthographic globe. Projection is shared by the ceramic tiles,
// the station pins and the inverse hit test, with no network or WebGL required.
(() => {
  'use strict';

  const { points, rows } = window.radioGlobeAtlas;
  const W = 660, H = 700, CX = 340, CY = 302, R = 260;
  const DEG = Math.PI / 180;
  const clamp = (value, lo, hi) => Math.max(lo, Math.min(value, hi));
  const wrap = lon => lon - 360 * Math.floor((lon + 180) / 360);
  const cosLat = Array.from({ length: 181 }, (_, i) => Math.cos((90 - i) * DEG));
  const sinLat = Array.from({ length: 181 }, (_, i) => Math.sin((90 - i) * DEG));

  function ramp(gradient, colors) {
    colors.forEach((color, i) => gradient.addColorStop(i / (colors.length - 1), color));
    return gradient;
  }

  // Static pieces of the stand use the same drawing coordinates as the globe.
  function drawStand(ctx) {
    const brass = ['#743104', '#fcb22c', '#fff5a4', '#da7513', '#ffbc38', '#783100', '#ffb036', '#fff0a3', '#8c3a05'];
    const arc = (r, color, width) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.arc(0, 0, r, Math.PI / 2, Math.PI * 1.5);
      ctx.stroke();
    };
    ctx.save();
    ctx.scale(1, .15);
    ctx.fillStyle = ramp(ctx.createRadialGradient(0, 2470, 10, 0, 2470, 255), ['#1a0802f5','#1b0801c9','#1b080100']);
    ctx.fillRect(-255, 2200, 510, 530);
    ctx.restore();

    arc(278, '#441b05', 38);
    arc(281, ramp(ctx.createLinearGradient(0, -300, 0, 300), brass), 30);
    arc(296, '#ffda59', 3);
    arc(269, '#a4570d', 7);
    arc(265, '#ffe26e', 2);
    for (let i = 0; i < 18; i++) {
      ctx.save();
      ctx.rotate((i * 10 - 90) * DEG);
      ctx.fillStyle = '#7c3605';
      ctx.fillRect(-298, 0, 34, 3);
      ctx.fillStyle = '#ffdc79';
      ctx.fillRect(-298, 3, 34, 2);
      ctx.restore();
    }
    function ring(y, w, h, bevel, color) {
      ctx.fillStyle = ramp(ctx.createLinearGradient(-w, 0, w, 0), color);
      ctx.beginPath();
      ctx.ellipse(0, y + h, w, bevel, 0, 0, Math.PI);
      ctx.lineTo(-w, y);
      ctx.ellipse(0, y, w, bevel, 0, Math.PI, 2 * Math.PI);
      ctx.fill();
      ctx.strokeStyle = '#632800';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, y, w, bevel, 0, 0, 2 * Math.PI);
      ctx.fillStyle = ramp(ctx.createLinearGradient(0, y - bevel, 0, y + bevel), ['#591c08','#cf730d','#ffbb51']);
      ctx.fill();
      ctx.strokeStyle = '#ffd96c';
      ctx.stroke();
    }
    const dark = ['#291309','#84471b','#331409','#522509','#160e0b','#974d17','#2d1609'];
    ring(-272, 48, 18, 5, dark);
    ring(-282, 54, 10, 6, brass);
    ring(-300, 22, 18, 2, brass);
    ring(341, 184, 29, 16, dark);
    ring(337, 186, 10, 15, brass);
    ring(313, 156, 17, 14, dark);
    ring(305, 135, 9, 14, brass);
    ring(276, 63, 20, 10, brass);
    ring(258, 78, 14, 8, dark);
    ring(254, 86, 8, 6, brass);
  }

  // Cache one-degree vertex positions in screen space. A 6° tile is subdivided
  // into 1° coastline steps so small islands survive the voxel treatment.
  function createMesh() {
    const stride = 361;
    const size = stride * 181;
    const x = new Float32Array(size), y = new Float32Array(size), z = new Float32Array(size);
    const sinLon = new Float32Array(stride), cosLon = new Float32Array(stride);
    function project(lon, lat) {
      const tilt = Math.sin(lat * DEG), front = Math.cos(lat * DEG);
      for (let j = 0; j < stride; j++) {
        const a = (j - 180 - lon) * DEG;
        sinLon[j] = Math.sin(a);
        cosLon[j] = Math.cos(a);
      }
      for (let i = 0, k = 0; i <= 180; i++) {
        const s = sinLat[i], c = cosLat[i];
        for (let j = 0; j < stride; j++, k++) {
          x[k] = R * c * sinLon[j];
          y[k] = R * (tilt * c * cosLon[j] - front * s);
          z[k] = tilt * s + front * c * cosLon[j];
        }
      }
    }
    function graticule() {
      const path = new Path2D();
      function line(k, count, step) {
        let visible = false;
        for (let i = 0; i <= count; i++, k += step) {
          if (z[k] >= 0) {
            if (visible) path.lineTo(x[k], y[k]);
            else path.moveTo(x[k], y[k]);
          }
          visible = z[k] >= 0;
        }
      }
      for (let i = 6; i < 180; i += 6) line(i * stride, 60, 6);
      for (let j = 0; j < 360; j += 6) {
        // Fewer joins near the poles, where all meridians would converge.
        const skip = j % 12 ? 30 : j % 24 ? 12 : 0;
        line(skip * stride + j, (180 - 2 * skip) / 6, stride * 6);
      }
      return path;
    }
    function land(selected) {
      const dry = new Path2D(), chosen = new Path2D();
      rows.forEach((row, i) => {
        for (let t = 0; t < row.length; t += 3) {
          const end = i * stride + row[t + 1];
          let k = i * stride + row[t];
          while (k < end) {
            if (z[k] < 0) { k++; continue; }
            const first = k;
            while (k < end && z[k] >= 0) k++;
            // Combine each uninterrupted stretch of land into a single outline.
            const span = new Path2D();
            span.moveTo(x[first], y[first]);
            for (let p = first + 1; p < k; p++) {
              if ((p % stride) % 4 === 0) span.lineTo(x[p], y[p]);
            }
            span.lineTo(x[k], y[k]);
            span.lineTo(x[k + stride], y[k + stride]);
            for (let p = k - 1; p > first; p--) {
              if ((p % stride) % 4 === 0) span.lineTo(x[p + stride], y[p + stride]);
            }
            span.lineTo(x[first + stride], y[first + stride]);
            span.closePath();
            dry.addPath(span);
            if (row[t + 2] === selected) chosen.addPath(span);
          }
        }
      });
      return { dry, chosen };
    }
    return { project, graticule, land };
  }

  function drawSphere(ctx, mesh, selected, moving) {
    function disk(fill) {
      ctx.beginPath();
      ctx.arc(0, 0, R, 0, 2 * Math.PI);
      ctx.fillStyle = fill;
      ctx.fill();
    }
    const grid = mesh.graticule();
    const { dry, chosen } = mesh.land(selected);
    disk(ramp(ctx.createRadialGradient(-92, -109, 12, -60, -69, 360),
      ['#089599', '#006e77', '#004953', '#011c25', '#0d1614']));
    ctx.save();
    ctx.scale(1.012, 1.012);
    ctx.save();
    if (!moving) {
      ctx.translate(2, 6);
      ctx.fillStyle = '#2a1309ac';
      ctx.fill(dry);
      ctx.translate(-2, -6);
    }
    ctx.translate(1, 3);
    ctx.fillStyle = '#9c4c13';
    ctx.fill(dry);
    ctx.restore();
    ctx.fillStyle = ramp(ctx.createRadialGradient(-95, -113, 24, -50, -57, 339),
      ['#ffe9a3', '#ffce7c', '#ef9e44', '#aa531b', '#502007']);
    ctx.fill(dry);
    ctx.fillStyle = '#74ffd7';
    ctx.fill(chosen);
    ctx.restore();
    ctx.save();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#160c0070';
    ctx.stroke(grid);
    if (!moving) {
      ctx.translate(.82, 1.39);
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = '#fff7d28a';
      ctx.stroke(grid);
    }
    ctx.restore();

    // Separate glazes for the warm window reflection and the rounded shadow.
    disk(ramp(ctx.createRadialGradient(-136, -129, 0, -127, -122, 109),
      ['#fff7b280', '#ffc55f35', '#ffd89100']));
    disk(ramp(ctx.createRadialGradient(0, 0, .70 * R, 0, 0, R),
      ['#03102300', '#11051e19', '#34130657', '#35100070', '#fff57496']));
  }

  function pin(ctx, x, y, active) {
    ctx.save();
    ctx.translate(x, y);
    const circle = (radius, fill) => {
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
    };
    if (active) {
      circle(42, ramp(ctx.createRadialGradient(0, 0, 2, 0, 0, 42), ['#00ffcd','#00ffb600']));
      for (const radius of [19, 30]) {
        circle(radius, '#0ffff324');
        ctx.strokeStyle = '#a2ffebbf';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = '#713605';
      ctx.fillRect(-2, 2, 4, 12);
      ctx.fillStyle = '#fff094';
      ctx.fillRect(-2, 2, 1, 12);
      circle(21, ramp(ctx.createRadialGradient(0, 0, 1, 0, 0, 21), ['#ffcc38', '#ffb00000']));
    }
    circle(active ? 12 : 8, active ? '#15fadd' : '#f0870b');
    circle(active ? 8 : 5, active ? '#f4ffff' : '#fff9ae');
    ctx.restore();
  }

  window.createRadioGlobe = (element, onSelect) => {
    const root = document.createElement('div');
    root.className = 'radio-globe';
    root.innerHTML = `
      <div class="rg-frame">
        <canvas tabindex="0" role="group" aria-label="全球电台，拖动地球并点选国家或地区，用左右方向键切换"></canvas>
        <div class="rg-label" hidden><span></span></div>
        <button type="button" class="rg-arrow rg-prev" aria-label="上一个国家或地区"></button>
        <button type="button" class="rg-arrow rg-next" aria-label="下一个国家或地区"></button>
        <div class="rg-plate">全球电台</div>
      </div>`;
    element.append(root);
    const canvas = root.querySelector('canvas');
    const label = root.querySelector('.rg-label');
    const prev = root.querySelector('.rg-prev'), next = root.querySelector('.rg-next');
    const ctx = canvas.getContext('2d');
    const mesh = createMesh();
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const names = new Map();
    let countries = [], selected = '', hover = '', targets = [];
    let lon = 0, lat = 25, drag, turn, frame = 0, destroyed = false;

    function locationOf(code) {
      if (!points[code]) return null;
      const [east, north] = points[code];
      const c = Math.cos(lat * DEG), s = Math.sin(lat * DEG);
      const az = (east - lon) * DEG;
      const u = Math.cos(north * DEG), v = Math.sin(north * DEG);
      const front = u * Math.cos(az);
      if (v * s + front * c < .18) return null;
      return {
        code, active: code === selected,
        x: R * u * Math.sin(az),
        y: R * (front * s - v * c)
      };
    }
    function displayLabel() {
      const target = locationOf(hover) || locationOf(selected);
      label.hidden = !target;
      if (!target) return;
      label.querySelector('span').textContent = names.get(target.code);
      label.classList.toggle('rg-left', target.x > -R * .2);
      label.style.left = ((CX + target.x) / W * 100) + '%';
      label.style.top = ((CY + target.y) / H * 100) + '%';
    }

    function drawPins() {
      const gap = Math.max(28, 16 * W / canvas.clientWidth);
      targets = [];
      function place(code) {
        const next = locationOf(code);
        if (!next) return;
        if (targets.some(p => Math.hypot(p.x - next.x, p.y - next.y) < (p.active ? gap * 1.35 : gap))) return;
        targets.push(next);
      }
      if (selected) place(selected);
      for (const code of countries) {
        if (targets.length >= 19) break;
        if (code !== selected) place(code);
      }
      for (const p of targets) pin(ctx, p.x, p.y, p.active);
      displayLabel();
    }

    function draw(now) {
      frame = 0;
      if (!canvas.clientWidth || !canvas.clientHeight || destroyed) return;
      if (turn) {
        const t = clamp((now - turn.start) / turn.duration, 0, 1);
        const mix = t * t * (3 - 2 * t);
        lon = wrap(turn.lon + turn.dx * mix);
        lat = turn.lat + turn.dy * mix;
        if (t < 1) resize();
        else turn = null;
      }
      const pixelRatio = Math.min(devicePixelRatio || 1, 2);
      const width = Math.round(canvas.clientWidth * pixelRatio);
      const height = Math.round(canvas.clientHeight * pixelRatio);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      ctx.setTransform(width / W, 0, 0, height / H, CX * width / W, CY * height / H);
      ctx.clearRect(-CX, -CY, W, H);
      drawStand(ctx);
      mesh.project(lon, lat);
      drawSphere(ctx, mesh, selected, turn || drag?.moved);
      drawPins();
    }
    function resize() {
      if (!destroyed && !frame) frame = requestAnimationFrame(draw);
    }
    function select(code) {
      code = String(code || '').toUpperCase();
      if (!points[code]) {
        turn = null;
        selected = hover = '';
        canvas.setAttribute('aria-label', '全球电台，用左右方向键切换国家或地区');
        resize();
        return;
      }
      if (!names.has(code)) names.set(code, code);
      const [east, north] = points[code];
      const endLat = clamp(north - 15, -72, 72);
      const dx = wrap(east - lon), dy = endLat - lat;
      const distance = Math.hypot(dx, dy);
      if (selected && !reduced.matches && distance > .1 && canvas.clientWidth) {
        turn = { lon, lat, dx, dy, start: performance.now(), duration: 230 + 2.4 * distance };
      } else {
        turn = null;
        lon = east;
        lat = endLat;
      }
      hover = '';
      canvas.style.cursor = '';
      selected = code;
      canvas.setAttribute('aria-label', '全球电台，' + names.get(code) + '，用左右方向键切换国家或地区');
      resize();
    }
    function setCountries(list) {
      names.clear();
      for (const item of list) {
        const code = String(item.code || '').toUpperCase();
        if (points[code]) names.set(code, item.name || item.nameZh || code);
      }
      countries = [...names.keys()];
      prev.disabled = next.disabled = countries.length < 2;
      if (!names.has(selected)) selected = '';
      resize();
    }
    function choose(code) {
      if (!code) return;
      select(code);
      onSelect(code);
    }
    function step(delta) {
      if (!countries.length) return;
      const i = Math.max(delta > 0 ? -1 : 0, countries.indexOf(selected));
      const index = (i + delta + countries.length) % countries.length;
      choose(countries[index]);
    }
    function hit(event) {
      const box = canvas.getBoundingClientRect();
      const x = W * (event.clientX - box.left) / box.width - CX;
      const y = H * (event.clientY - box.top) / box.height - CY;
      let nearest = '', radius = Math.max(10, W / box.width * (event.pointerType === 'touch' ? 14 : 8));
      for (const p of targets) {
        const d = Math.hypot(x - p.x, y - p.y);
        if (d < radius) { radius = d; nearest = p.code; }
      }
      if (nearest || x * x + y * y >= R * R) return nearest;
      const z = Math.sqrt(R * R - x * x - y * y);
      const s = Math.sin(lat * DEG), c = Math.cos(lat * DEG);
      const east = wrap(lon + Math.atan2(x, z * c + y * s) / DEG);
      const north = Math.asin(clamp((z * s - y * c) / R, -1, 1)) / DEG;
      const row = rows[clamp(Math.floor(90 - north), 0, 179)];
      for (let i = 0; i < row.length; i += 3) {
        if (east + 180 >= row[i] && east + 180 < row[i+1] && names.has(row[i+2])) return row[i+2];
      }
      return '';
    }
    function setHover(code) {
      if (hover === code) return;
      hover = code;
      canvas.style.cursor = code ? 'pointer' : '';
      displayLabel();
    }
    prev.onclick = () => step(-1);
    next.onclick = () => step(1);
    canvas.onkeydown = event => {
      if (!['ArrowLeft', 'ArrowRight', 'Enter', ' '].includes(event.key)) return;
      event.preventDefault();
      if (event.key === 'ArrowLeft') step(-1);
      else if (event.key === 'ArrowRight') step(1);
      else choose(selected || countries[0]);
    };
    canvas.onpointerdown = event => {
      if (event.button !== 0 || !event.isPrimary) return;
      turn = null;
      setHover('');
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, lon, lat, moved: false };
      canvas.setPointerCapture(event.pointerId);
    };
    canvas.onpointermove = event => {
      if (!drag) { setHover(hit(event)); return; }
      if (drag.id !== event.pointerId) return;
      const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx,dy) < 5) return;
      drag.moved = true;
      const scale = 165 / canvas.getBoundingClientRect().width;
      lon = wrap(drag.lon - dx * scale);
      lat = clamp(drag.lat + dy * scale, -86, 86);
      resize();
    };
    canvas.onpointerup = event => {
      if (drag?.id !== event.pointerId) return;
      if (!drag.moved) choose(hit(event));
      drag = null;
    };
    canvas.onlostpointercapture = () => { drag = null; resize(); };
    canvas.onpointerleave = () => setHover('');
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    setCountries([]);
    return {
      setCountries, select, resize,
      destroy() {
        destroyed = true;
        observer.disconnect();
        cancelAnimationFrame(frame);
        root.remove();
      }
    };
  };
})();
