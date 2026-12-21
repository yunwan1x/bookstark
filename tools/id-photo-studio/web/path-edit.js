// Cubic handles are offsets from their anchor, so moving an anchor preserves tangents.
export const point = (x, y) => ({ x, y, ix: 0, iy: 0, ox: 0, oy: 0, smooth: false });
const mix = (p, q, t) => ({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
export const handle = (n, k) => ({ x: n.x + n[k + 'x'], y: n.y + n[k + 'y'] });
export function tangent(n, k, p) {
  n[k + 'x'] = p.x - n.x;
  n[k + 'y'] = p.y - n.y;
  if (n.smooth) {
    const other = k === 'i' ? 'o' : 'i';
    n[other + 'x'] = n.x - p.x;
    n[other + 'y'] = n.y - p.y;
  }
}
export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// Split a nearby segment with de Casteljau subdivision, preserving its shape.
export function insert(nodes, closed, p, tolerance) {
  let best;
  for (let i = 0; i < nodes.length - 1 + Number(closed); i++) {
    const a = nodes[i],
      b = nodes[(i + 1) % nodes.length],
      c = handle(a, 'o'),
      d = handle(b, 'i');
    const steps = Math.min(
      600,
      Math.max(16, Math.ceil((distance(a, c) + distance(c, d) + distance(d, b)) / tolerance)),
    );
    for (let j = 1; j < steps; j++) {
      const t = j / steps,
        u = mix(a, c, t),
        v = mix(c, d, t),
        w = mix(d, b, t);
      const left = mix(u, v, t),
        right = mix(v, w, t),
        pos = mix(left, right, t);
      const dist = distance(pos, p);
      if (dist < (best?.dist ?? tolerance)) best = { a, b, u, w, left, right, pos, i, dist };
    }
  }
  if (!best) return -1;
  const { a, b, u, w, left, right, pos, i } = best;
  const n = point(pos.x, pos.y);
  n.ix = left.x - pos.x;
  n.iy = left.y - pos.y;
  n.ox = right.x - pos.x;
  n.oy = right.y - pos.y;
  n.smooth = true;
  a.ox = u.x - a.x;
  a.oy = u.y - a.y;
  b.ix = w.x - b.x;
  b.iy = w.y - b.y;
  nodes.splice(i + 1, 0, n);
  return i + 1;
}
