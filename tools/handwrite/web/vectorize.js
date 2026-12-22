// Pure-JS Bitmap Contour Vectorizer + TrueType (.ttf) Compiler via opentype.js.
// Produces valid, installable TrueType fonts with proper CW/CCW winding for holes (口/日/O/8).

import { isCjk } from './markup.js';

const DESCENDERS = new Set([...'gjpqy']);
const SHORT_LOWER = new Set([...'acemnorsuvwxz']);
const ASCENDERS = new Set([...'bdfhklt']);

/**
 * Trace exact closed polygonal loops around foreground pixels (val > 0) using
 * directed grid edges. In image coordinates (Y down):
 * - Outer boundaries trace clockwise (signed area > 0)
 * - Inner holes trace counter-clockwise (signed area < 0)
 * When Y is flipped to font coordinates (Y up), outer becomes CCW and holes CW;
 * we flip orientation to TrueType convention (outer CW, holes CCW) cleanly.
 */
export function traceBitmapContours(binary, w, h) {
  // Build map from start vertex key -> array of end vertex keys
  const nextEdges = new Map();
  const key = (x, y) => (y * (w + 1)) + x;
  const addEdge = (x0, y0, x1, y1) => {
    const k = key(x0, y0);
    let arr = nextEdges.get(k);
    if (!arr) { arr = []; nextEdges.set(k, arr); }
    arr.push([x1, y1]);
  };

  const at = (x, y) => (x >= 0 && y >= 0 && x < w && y < h && binary[y * w + x] > 0);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!at(x, y)) continue;
      // Top edge (left -> right) if pixel above is empty
      if (!at(x, y - 1)) addEdge(x, y, x + 1, y);
      // Right edge (top -> bottom)
      if (!at(x + 1, y)) addEdge(x + 1, y, x + 1, y + 1);
      // Bottom edge (right -> left)
      if (!at(x, y + 1)) addEdge(x + 1, y + 1, x, y + 1);
      // Left edge (bottom -> top)
      if (!at(x - 1, y)) addEdge(x, y + 1, x, y);
    }
  }

  const loops = [];
  for (const [startKey, targets] of nextEdges.entries()) {
    while (targets.length > 0) {
      const sx = startKey % (w + 1);
      const sy = Math.floor(startKey / (w + 1));
      const first = targets.pop();
      const loop = [[sx, sy]];
      let cx = first[0];
      let cy = first[1];
      let px = sx;
      let py = sy;
      let guard = 0;
      const maxSteps = (w + h) * 8 + 64;

      while ((cx !== sx || cy !== sy) && guard++ < maxSteps) {
        loop.push([cx, cy]);
        const ck = key(cx, cy);
        const outs = nextEdges.get(ck);
        if (!outs || outs.length === 0) break;

        let pickIdx = outs.length - 1;
        if (outs.length > 1) {
          // Prefer turning right (staying on tightest boundary) at saddle corners
          const dx = cx - px;
          const dy = cy - py;
          let bestScore = -9;
          for (let i = 0; i < outs.length; i++) {
            const ndx = outs[i][0] - cx;
            const ndy = outs[i][1] - cy;
            const cross = dx * ndy - dy * ndx; // >0 = right turn in Y-down
            const dot = dx * ndx + dy * ndy;
            const score = cross > 0 ? 3 : dot > 0 ? 2 : 1;
            if (score > bestScore) { bestScore = score; pickIdx = i; }
          }
        }
        const [nx, ny] = outs.splice(pickIdx, 1)[0];
        px = cx; py = cy;
        cx = nx; cy = ny;
      }

      if (loop.length >= 4) {
        loops.push(compressCollinear(loop));
      }
    }
  }
  return loops;
}

function compressCollinear(pts) {
  const n = pts.length;
  const out = [];
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n];
    const cur = pts[i];
    const next = pts[(i + 1) % n];
    const dx1 = cur[0] - prev[0];
    const dy1 = cur[1] - prev[1];
    const dx2 = next[0] - cur[0];
    const dy2 = next[1] - cur[1];
    if (dx1 * dy2 - dy1 * dx2 !== 0) out.push(cur);
  }
  return out;
}

function chaikinClosed(pts, iterations = 2) {
  let cur = pts;
  for (let it = 0; it < iterations; it++) {
    const n = cur.length;
    if (n < 3) break;
    const next = [];
    for (let i = 0; i < n; i++) {
      const a = cur[i];
      const b = cur[(i + 1) % n];
      next.push([0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]]);
      next.push([0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1]]);
    }
    cur = next;
  }
  return cur;
}

function pointLineDist(p, a, b) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-9) return Math.hypot(p[0] - a[0], p[1] - a[1]);
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / lenSq));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

function rdpOpen(pts, eps) {
  if (pts.length <= 2) return pts;
  let maxD = -1;
  let idx = 0;
  const last = pts.length - 1;
  for (let i = 1; i < last; i++) {
    const d = pointLineDist(pts[i], pts[0], pts[last]);
    if (d > maxD) { maxD = d; idx = i; }
  }
  if (maxD > eps) {
    const left = rdpOpen(pts.slice(0, idx + 1), eps);
    const right = rdpOpen(pts.slice(idx), eps);
    return left.slice(0, -1).concat(right);
  }
  return [pts[0], pts[last]];
}

function simplifyClosed(pts, eps = 0.85) {
  if (pts.length <= 4) return pts;
  // Split at farthest point from pts[0] so closed simplification is symmetric
  let farIdx = Math.floor(pts.length / 2);
  let farDist = -1;
  for (let i = 1; i < pts.length; i++) {
    const d = (pts[i][0] - pts[0][0]) ** 2 + (pts[i][1] - pts[0][1]) ** 2;
    if (d > farDist) { farDist = d; farIdx = i; }
  }
  const half1 = rdpOpen(pts.slice(0, farIdx + 1), eps);
  const half2 = rdpOpen([...pts.slice(farIdx), pts[0]], eps);
  const merged = half1.slice(0, -1).concat(half2.slice(0, -1));
  return merged.length >= 3 ? merged : pts;
}

export function polygonSignedArea(pts) {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % pts.length];
    a += x0 * y1 - x1 * y0;
  }
  return a * 0.5;
}

/**
 * Convert a binary bitmap mask (w x h, 0 or 255) into normalized font-space smooth contours.
 * Returns { contours: Array<Array<[x,y]>>, advanceWidth: number } in 1000 UPM font coordinates.
 */
export function vectorizeGlyphMask(binary, w, h, ch, normalizeSize = true) {
  // Compute tight ink bounding box
  let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      if (binary[row + x] > 0) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) {
    return { contours: [], advanceWidth: isCjk(ch) ? 900 : 480 };
  }

  const rawLoops = traceBitmapContours(binary, w, h);
  const inkW = Math.max(1, maxX - minX + 1);
  const inkH = Math.max(1, maxY - minY + 1);
  const cjk = isCjk(ch);

  // Target font metrics (UPM = 1000, ascender = 820, descender = -180)
  let targetH = 740;
  let targetBottomY = 10; // baseline ~ 0
  let sideBearing = 70;

  if (cjk) {
    targetH = 780;
    targetBottomY = -30;
    sideBearing = 75;
  } else if (DESCENDERS.has(ch)) {
    targetH = 660;
    targetBottomY = -165;
    sideBearing = 55;
  } else if (SHORT_LOWER.has(ch)) {
    targetH = 470;
    targetBottomY = 0;
    sideBearing = 55;
  } else if (ASCENDERS.has(ch) || /[A-Z0-9]/.test(ch)) {
    targetH = 700;
    targetBottomY = 0;
    sideBearing = 60;
  } else if ('.,_\'".-'.includes(ch)) {
    targetH = Math.max(110, Math.min(340, (inkH / h) * 860));
    targetBottomY = '\'"'.includes(ch) ? 480 : ch === '-' ? 260 : 0;
    sideBearing = 65;
  } else {
    targetH = 640;
    targetBottomY = 0;
    sideBearing = 55;
  }

  let scale;
  let offsetX;
  let offsetY;
  let advanceWidth;

  if (normalizeSize) {
    const maxBoxW = cjk ? 840 : 760;
    scale = Math.min(targetH / inkH, maxBoxW / inkW);
    if (inkH / inkW > 3.5 && !cjk) scale = Math.min(scale, targetH / inkH);
    if (inkW / inkH > 3.5 && cjk) scale = Math.min(scale, 760 / inkW);
    const scaledW = inkW * scale;
    const scaledH = inkH * scale;
    if (cjk) {
      advanceWidth = Math.round(Math.max(880, scaledW + sideBearing * 2));
      offsetX = (advanceWidth - scaledW) / 2;
      const cjkCenter = 375;
      offsetY = cjkCenter + scaledH / 2;
    } else {
      advanceWidth = Math.round(Math.max(240, scaledW + sideBearing * 2));
      offsetX = sideBearing;
      offsetY = targetBottomY + scaledH;
    }
  } else {
    scale = 920 / Math.max(w, h);
    offsetX = 40;
    offsetY = 820;
    advanceWidth = Math.round(Math.max(300, inkW * scale + 110));
  }

  const contours = [];
  for (const loop of rawLoops) {
    if (Math.abs(polygonSignedArea(loop)) < 2.2) continue;
    const smoothed = simplifyClosed(chaikinClosed(loop, 2), 0.75);
    if (smoothed.length < 3) continue;

    // Map image (x, y) [Y-down] -> font (fx, fy) [Y-up]
    const mapped = smoothed.map(([px, py]) => [
      Math.round(offsetX + (normalizeSize ? (px - minX) : px) * scale),
      Math.round(offsetY - (normalizeSize ? (py - minY) : py) * scale),
    ]);
    // Reverse order so outer contours are CCW (area > 0 in Y-up) and holes are CW (area < 0),
    // matching OpenType CFF (OTTO) standard winding rules cleanly.
    mapped.reverse();
    const dedup = [];
    for (const p of mapped) {
      const prev = dedup[dedup.length - 1];
      if (!prev || prev[0] !== p[0] || prev[1] !== p[1]) dedup.push(p);
    }
    if (dedup.length >= 3) contours.push(dedup);
  }

  return { contours, advanceWidth };
}

/**
 * Build a valid OpenType/TrueType (.ttf/.otf) ArrayBuffer from a Map<char, { contours, advanceWidth }>.
 * Uses exact cubic Bezier elevation (CFF-native curveTo) for crisp, artifact-free strokes.
 */
export function compileTtfBuffer(opentypeLib, { familyName = 'MyHandwriting', glyphMap }) {
  const { Font, Glyph, Path } = opentypeLib;

  const notdefPath = new Path();
  notdefPath.moveTo(100, 0);
  notdefPath.lineTo(500, 0);
  notdefPath.lineTo(500, 700);
  notdefPath.lineTo(100, 700);
  notdefPath.close();

  const glyphs = [
    new Glyph({ name: '.notdef', unicode: 0, advanceWidth: 600, path: notdefPath }),
    new Glyph({ name: 'space', unicode: 32, advanceWidth: 360, path: new Path() }),
  ];

  const entries = [...glyphMap.entries()]
    .filter(([ch, g]) => ch && ch !== ' ' && g && g.contours && g.contours.length > 0)
    .sort((a, b) => a[0].codePointAt(0) - b[0].codePointAt(0));

  for (const [ch, data] of entries) {
    const cp = ch.codePointAt(0);
    if (cp > 0xFFFF) continue;
    const path = new Path();

    for (const ring of data.contours) {
      const n = ring.length;
      if (n < 3) continue;
      // Elevate quadratic midpoint spline to exact CFF-native cubic Bezier (curveTo)
      let p0x = Math.round((ring[n - 1][0] + ring[0][0]) / 2);
      let p0y = Math.round((ring[n - 1][1] + ring[0][1]) / 2);
      path.moveTo(p0x, p0y);
      for (let i = 0; i < n; i++) {
        const qx = ring[i][0];
        const qy = ring[i][1];
        const nxt = ring[(i + 1) % n];
        const p2x = Math.round((qx + nxt[0]) / 2);
        const p2y = Math.round((qy + nxt[1]) / 2);
        // Exact quadratic (p0, q, p2) -> cubic (p0, c1, c2, p2)
        const c1x = Math.round(p0x + (2 / 3) * (qx - p0x));
        const c1y = Math.round(p0y + (2 / 3) * (qy - p0y));
        const c2x = Math.round(p2x + (2 / 3) * (qx - p2x));
        const c2y = Math.round(p2y + (2 / 3) * (qy - p2y));
        path.curveTo(c1x, c1y, c2x, c2y, p2x, p2y);
        p0x = p2x;
        p0y = p2y;
      }
      path.close();
    }

    glyphs.push(new Glyph({
      name: `uni${cp.toString(16).toUpperCase().padStart(4, '0')}`,
      unicode: cp,
      advanceWidth: Math.max(200, Math.min(1200, Math.round(data.advanceWidth || 860))),
      path,
    }));
  }

  const safeFamily = String(familyName || 'MyHandwriting').replace(/[^\x20-\x7E]/g, '').trim() || 'MyHandwriting';
  const font = new Font({
    familyName: safeFamily,
    styleName: 'Regular',
    unitsPerEm: 1000,
    ascender: 820,
    descender: -180,
    glyphs,
  });

  return font.toArrayBuffer();
}
