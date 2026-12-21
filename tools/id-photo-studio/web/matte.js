// All coordinates and brush diameters are in source pixels. Store edits as
// replayable strokes/paths, never a full-resolution bitmap per undo step.
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export function curve(ctx, nodes, closed) {
  ctx.beginPath();
  if (!nodes.length) return;
  ctx.moveTo(nodes[0].x, nodes[0].y);
  for (let i = 1; i < nodes.length + Number(closed); i++) {
    const a = nodes[i - 1],
      b = nodes[i % nodes.length];
    ctx.bezierCurveTo(a.x + a.ox, a.y + a.oy, b.x + b.ix, b.y + b.iy, b.x, b.y);
  }
  if (closed) ctx.closePath();
}

// Estimate opacity along the local background-to-foreground RGB line.
// Reject low-contrast or unrelated samples, preserving the model's prior.
function estimate(data, prior, w, h, x, y, radius, fallback, unit = 1) {
  const p = y * w + x;
  let fg = -1,
    bg = -1;
  for (let d = 1; d <= radius; d *= 2) {
    for (let dy = -d; dy <= d; dy += d) {
      if (y + dy < 0 || y + dy >= h) continue;
      for (let dx = -d; dx <= d; dx += d) {
        if ((!dx && !dy) || x + dx < 0 || x + dx >= w) continue;
        const k = p + dy * w + dx;
        if (prior[k] >= 0.88 * unit && fg === -1) fg = k;
        if (prior[k] <= 0.12 * unit && bg === -1) bg = k;
      }
    }
    if (fg !== -1 && bg !== -1) break;
  }
  if (fg === -1 || bg === -1) return fallback;
  let length = 0,
    dot = 0,
    norm = 0;
  for (let c = 0; c < 3; c++) {
    const delta = data[4 * fg + c] - data[4 * bg + c];
    const v = data[4 * p + c] - data[4 * bg + c];
    length += delta * delta;
    dot += v * delta;
    norm += v * v;
  }
  if (length < 900) return fallback;
  const a = clamp(dot / length, 0, 1);
  const residual = norm - 2 * a * dot + a * a * length;
  return fallback + (255 * a - fallback) * clamp(1 - residual / 3600, 0, 1) * Math.min(1, length / 4900);
}

export function autoMatte(src, prior, feather, softAlpha = false) {
  // MODNet predicts alpha, not class confidence. At the default slider
  // position keep all partial coverage, including fine hair.
  if (softAlpha) {
    const strength = (feather - 35) / 100;
    return Uint8ClampedArray.from(prior, a => {
      const soft = a + strength * 4 * a * (1-a) * (.5-a);
      return 255 * clamp(soft, 0, 1);
    });
  }
  const { width: w, height: h } = src;
  const data = src.getContext('2d').getImageData(0, 0, w, h).data;
  const alpha = new Uint8ClampedArray(w * h);
  const span = 0.06 + feather * 0.0044;
  for (let k = 0; k < alpha.length; k++) {
    const f = prior[k];
    const t = clamp((f - 0.5) / span + 0.55, 0, 1);
    const original = 255 * t * t * (3 - 2 * t);
    // Only adjust ambiguous edge pixels automatically. Keep solid areas intact.
    alpha[k] =
      f > 0.04 && f < 0.96
        ? original * 0.55 + 0.45 * estimate(data, prior, w, h, k % w, Math.floor(k / w), 32, original)
        : original;
  }
  return alpha;
}

function fillPath(alpha, w, h, op) {
  const mask = document.createElement('canvas');
  mask.width = w;
  mask.height = h;
  const ctx = mask.getContext('2d');
  curve(ctx, op.nodes, true);
  ctx.fill('evenodd');
  const pixels = ctx.getImageData(0, 0, w, h).data;
  const weights = new Uint8ClampedArray(w * h);
  for (let i = 0; i < weights.length; i++) weights[i] = pixels[4 * i + 3];
  // Separable box feather, also works on browsers without canvas.filter.
  const r = op.feather;
  if (r) {
    const tmp = new Uint8ClampedArray(w * h);
    function blur(input, output, n, lines, step, stride) {
      for (let l = 0; l < lines; l++) {
        const start = l * stride;
        const sample = (i) => input[start + step * clamp(i, 0, n - 1)];
        let sum = 0;
        for (let i = -r; i <= r; i++) sum += sample(i);
        for (let i = 0; i < n; i++) {
          output[start + i * step] = sum / (2 * r + 1);
          sum += sample(i + r + 1) - sample(i - r);
        }
      }
    }
    blur(weights, tmp, w, h, 1, w);
    blur(tmp, weights, h, w, w, 1);
  }
  for (let i = 0; i < alpha.length; i++) {
    const mix = op.inverse ? 255 - weights[i] : weights[i];
    alpha[i] += ((op.keep ? 255 - alpha[i] : -alpha[i]) * mix) / 255;
  }
}

export function createMatte(src, base) {
  const { width: w, height: h } = src;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const image = src.getContext('2d').getImageData(0, 0, w, h);
  const alpha = base.slice();
  // Smart strokes consult the current mask so prior keep/erase marks
  // supply local foreground and background samples.
  const coverage = new Uint8ClampedArray(w * h);
  let before;
  function begin() {
    coverage.fill(0);
    before = alpha.slice();
  }
  function update(x = 0, y = 0, right = w, bottom = h) {
    if (right <= x || bottom <= y) return;
    for (let row = y; row < bottom; row++) {
      for (let k = row * w + x; k < row * w + right; k++) image.data[k * 4 + 3] = alpha[k];
    }
    ctx.putImageData(image, 0, 0, x, y, right - x, bottom - y);
  }
  // Paint the capsule joining successive points, avoiding holes and repeated
  // opacity build-up on slow drags. Only upload the affected rectangle.
  function segment(op, a, b, live = true) {
    const r = op.size / 2,
      dx = b.x - a.x,
      dy = b.y - a.y;
    const x0 = Math.max(0, Math.floor(Math.min(a.x, b.x) - r));
    const x1 = Math.min(w, Math.ceil(Math.max(a.x, b.x) + r));
    const y0 = Math.max(0, Math.floor(Math.min(a.y, b.y) - r));
    const y1 = Math.min(h, Math.ceil(Math.max(a.y, b.y) + r));
    const len = dx * dx + dy * dy || 1;
    for (let y = y0; y < y1; y++)
      for (let x = x0; x < x1; x++) {
        const u = x + 0.5 - a.x,
          v = y + 0.5 - a.y;
        const t = clamp((u * dx + v * dy) / len, 0, 1);
        const dist = Math.sqrt((u - t * dx) ** 2 + (v - t * dy) ** 2);
        const weight = Math.round(255 * clamp((r + 0.5 - dist) / Math.max(1, r * (1 - op.hardness / 100)), 0, 1));
        const k = y * w + x;
        if (weight <= coverage[k]) continue;
        coverage[k] = weight;
        const target =
          op.mode === 'edge'
            ? estimate(image.data, before, w, h, x, y, clamp(op.size, 32, 128), before[k], 255)
            : op.mode === 'keep'
              ? 255
              : 0;
        alpha[k] = before[k] + ((target - before[k]) * weight * op.opacity) / 25500;
      }
    if (live) update(x0, y0, x1, y1);
  }
  function replay(ops) {
    alpha.set(base);
    for (const op of ops) {
      if (op.nodes) fillPath(alpha, w, h, op);
      else {
        begin();
        op.points.forEach((point, i) => segment(op, op.points[i - 1] || point, point, false));
      }
    }
    update();
  }
  return { alpha, canvas, begin, segment, replay };
}
