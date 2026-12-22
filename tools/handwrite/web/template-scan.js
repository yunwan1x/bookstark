// Printable A4 Handwriting Template PDF Generator + Photo Perspective Dewarp & Auto-Slicer.
// Brings the yashlamba/handwrite paper-template workflow 100% locally into the browser.

export const TEMPLATE_COLS = 7;
export const TEMPLATE_ROWS = 6;
export const CELLS_PER_PAGE = TEMPLATE_COLS * TEMPLATE_ROWS; // 42 cells per A4 page

// Normalized canonical warped sheet dimensions (A4 ratio)
export const SHEET_W = 1400;
export const SHEET_H = 1980;

// Corner finder marker centers in canonical sheet coordinates
export const MARKER_MARGIN_X = 76;
export const MARKER_MARGIN_Y = 76;
export const MARKER_SIZE = 54;
export const CANONICAL_MARKERS = [
  [MARKER_MARGIN_X, MARKER_MARGIN_Y],                         // TL
  [SHEET_W - MARKER_MARGIN_X, MARKER_MARGIN_Y],               // TR
  [SHEET_W - MARKER_MARGIN_X, SHEET_H - MARKER_MARGIN_Y],     // BR
  [MARKER_MARGIN_X, SHEET_H - MARKER_MARGIN_Y],               // BL
];

// Grid bounding box inside canonical sheet
export const GRID_LEFT = 88;
export const GRID_TOP = 186;
export const GRID_RIGHT = SHEET_W - 88;
export const GRID_BOTTOM = SHEET_H - 134;

/**
 * Draw one A4 template page onto a Canvas (or OffscreenCanvas) at SHEET_W x SHEET_H.
 */
export function drawTemplatePage(canvas, chars, { pageNum = 1, totalPages = 1, title = 'BookStark 手写采字模板' } = {}) {
  canvas.width = SHEET_W;
  canvas.height = SHEET_H;
  const ctx = canvas.getContext('2d');

  // Crisp white sheet
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, SHEET_W, SHEET_H);

  // Draw 4 high-contrast nested square finder markers (Black outer -> White ring -> Black core)
  for (const [cx, cy] of CANONICAL_MARKERS) {
    const half = MARKER_SIZE / 2;
    ctx.fillStyle = '#000000';
    ctx.fillRect(cx - half, cy - half, MARKER_SIZE, MARKER_SIZE);
    const inner1 = MARKER_SIZE * 0.64;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cx - inner1 / 2, cy - inner1 / 2, inner1, inner1);
    const inner2 = MARKER_SIZE * 0.34;
    ctx.fillStyle = '#000000';
    ctx.fillRect(cx - inner2 / 2, cy - inner2 / 2, inner2, inner2);
  }

  // Header text between top markers
  ctx.fillStyle = '#334155';
  ctx.font = 'bold 26px "Noto Sans CJK SC", "PingFang SC", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(`${title}  (${pageNum} / ${totalPages})`, 148, 76);

  ctx.fillStyle = '#64748b';
  ctx.font = '20px "Noto Sans CJK SC", "PingFang SC", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('请用深色笔写在方框中央 · 拍照包含四个黑角标', SHEET_W - 148, 76);

  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(GRID_LEFT, 134);
  ctx.lineTo(GRID_RIGHT, 134);
  ctx.stroke();

  // Draw 7 x 6 character cells
  const cellW = (GRID_RIGHT - GRID_LEFT) / TEMPLATE_COLS;
  const cellH = (GRID_BOTTOM - GRID_TOP) / TEMPLATE_ROWS;
  const gap = 14;

  for (let idx = 0; idx < CELLS_PER_PAGE; idx++) {
    const r = Math.floor(idx / TEMPLATE_COLS);
    const c = idx % TEMPLATE_COLS;
    const x = GRID_LEFT + c * cellW + gap / 2;
    const y = GRID_TOP + r * cellH + gap / 2;
    const w = cellW - gap;
    const h = cellH - gap;
    const ch = chars[idx] || '';

    // Cell outer box (light blue/slate so easy to filter from dark ink)
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(x, y, w, h);

    // Subtle baseline & center crosshair inside cell
    ctx.save();
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(x + w / 2, y + 36);
    ctx.lineTo(x + w / 2, y + h - 12);
    ctx.moveTo(x + 12, y + h * 0.74);
    ctx.lineTo(x + w - 12, y + h * 0.74);
    ctx.stroke();
    ctx.restore();

    if (ch) {
      // Reference character printed in light gray at top-left corner (masked out during slicing)
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 26px "Noto Sans CJK SC", "PingFang SC", monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(ch, x + 8, y + 6);
    }
  }

  // Footer note
  ctx.fillStyle = '#94a3b8';
  ctx.font = '18px "Noto Sans CJK SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('BookStark Handwrite Studio v2.0 · 100% 本地离线提取 · 照片不上传', SHEET_W / 2, SHEET_H - 76);

  return canvas;
}

/**
 * Solve 8-DOF homography matrix H mapping dstPts -> srcPts (for inverse-warping).
 * Returns 9-element Float64Array [h0..h8] with h8 = 1.
 */
export function computeHomography(dstPts, srcPts) {
  const A = [];
  const b = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = dstPts[i];
    const [u, v] = srcPts[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  }

  // Gaussian elimination with partial pivoting
  const n = 8;
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(A[r][col]) > Math.abs(A[pivot][col])) pivot = r;
    }
    if (Math.abs(A[pivot][col]) < 1e-10) {
      throw new Error('Degenerate corner points for perspective transform');
    }
    [A[col], A[pivot]] = [A[pivot], A[col]];
    [b[col], b[pivot]] = [b[pivot], b[col]];

    const div = A[col][col];
    for (let c = col; c < n; c++) A[col][c] /= div;
    b[col] /= div;

    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = A[r][col];
      for (let c = col; c < n; c++) A[r][c] -= factor * A[col][c];
      b[r] -= factor * b[col];
    }
  }

  return new Float64Array([b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7], 1]);
}

/**
 * Detect the 4 nested black finder markers in the 4 corner quadrants of a photographed sheet.
 * Falls back gracefully to inset corner estimates if markers are obscured.
 */
export function detectCornerMarkers(rgba, w, h) {
  // Grayscale buffer
  const gray = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    gray[i] = Math.round(0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2]);
  }

  // Search each quadrant for the dark square finder marker closest to that corner
  const qW = Math.floor(w * 0.36);
  const qH = Math.floor(h * 0.34);
  const quadrants = [
    { x0: 0, y0: 0, x1: qW, y1: qH, ideal: [w * 0.06, h * 0.04] },
    { x0: w - qW, y0: 0, x1: w, y1: qH, ideal: [w * 0.94, h * 0.04] },
    { x0: w - qW, y0: h - qH, x1: w, y1: h, ideal: [w * 0.94, h * 0.96] },
    { x0: 0, y0: h - qH, x1: qW, y1: h, ideal: [w * 0.06, h * 0.96] },
  ];

  const found = [];
  let detectedCount = 0;

  for (const q of quadrants) {
    // Compute quadrant brightness stats for adaptive dark threshold
    let sum = 0;
    let cnt = 0;
    for (let y = q.y0; y < q.y1; y += 2) {
      const ro = y * w;
      for (let x = q.x0; x < q.x1; x += 2) { sum += gray[ro + x]; cnt++; }
    }
    const mean = sum / Math.max(1, cnt);
    const darkTh = Math.min(130, mean * 0.62);

    // Connected components of dark pixels in quadrant
    const qw = q.x1 - q.x0;
    const qh = q.y1 - q.y0;
    const visited = new Uint8Array(qw * qh);
    const minSide = Math.max(8, Math.round(Math.min(w, h) * 0.015));
    const maxSide = Math.round(Math.min(w, h) * 0.14);

    let best = null;
    let bestScore = -Infinity;
    const stack = [];

    for (let ly = 1; ly < qh - 1; ly++) {
      for (let lx = 1; lx < qw - 1; lx++) {
        const li = ly * qw + lx;
        if (visited[li] || gray[(q.y0 + ly) * w + (q.x0 + lx)] >= darkTh) continue;

        visited[li] = 1;
        stack.push(lx, ly);
        let minX = lx, maxX = lx, minY = ly, maxY = ly;
        let area = 0;

        while (stack.length) {
          const cy = stack.pop();
          const cx = stack.pop();
          area++;
          if (cx < minX) minX = cx;
          if (cx > maxX) maxX = cx;
          if (cy < minY) minY = cy;
          if (cy > maxY) maxY = cy;

          const nbs = [[cx - 1, cy], [cx + 1, cy], [cx, cy - 1], [cx, cy + 1]];
          for (const [nx, ny] of nbs) {
            if (nx < 0 || ny < 0 || nx >= qw || ny >= qh) continue;
            const ni = ny * qw + nx;
            if (!visited[ni] && gray[(q.y0 + ny) * w + (q.x0 + nx)] < darkTh) {
              visited[ni] = 1;
              stack.push(nx, ny);
            }
          }
        }

        const bw = maxX - minX + 1;
        const bh = maxY - minY + 1;
        if (bw < minSide || bh < minSide || bw > maxSide || bh > maxSide) continue;
        const ratio = bw / bh;
        if (ratio < 0.72 || ratio > 1.38) continue;

        // Check hollow ring + dark core signature of our nested square marker
        const fillRatio = area / (bw * bh);
        if (fillRatio < 0.25 || fillRatio > 0.85) continue;

        const gcx = q.x0 + (minX + maxX) / 2;
        const gcy = q.y0 + (minY + maxY) / 2;
        const centerDark = gray[Math.round(gcy) * w + Math.round(gcx)] < darkTh + 25;
        const ringSampleX = Math.round(gcx + bw * 0.26);
        const ringBright = ringSampleX < w && gray[Math.round(gcy) * w + ringSampleX] > darkTh + 20;

        const distNorm = Math.hypot(gcx - q.ideal[0], gcy - q.ideal[1]) / Math.hypot(w, h);
        const score = (centerDark ? 4 : 0) + (ringBright ? 4 : 0) + (1 - Math.abs(1 - ratio)) * 2 - distNorm * 6;
        if (score > bestScore) {
          bestScore = score;
          best = [gcx, gcy];
        }
      }
    }

    if (best && bestScore > 2.5) {
      found.push(best);
      detectedCount++;
    } else {
      found.push(q.ideal);
    }
  }

  return { corners: found, detectedCount };
}

/**
 * Perspective-warp source RGBA photo into canonical SHEET_W x SHEET_H RGBA buffer.
 */
export function warpTemplateSheet(srcRgba, srcW, srcH, srcCorners) {
  const H = computeHomography(CANONICAL_MARKERS, srcCorners);
  const out = new Uint8ClampedArray(SHEET_W * SHEET_H * 4);
  const h0 = H[0], h1 = H[1], h2 = H[2];
  const h3 = H[3], h4 = H[4], h5 = H[5];
  const h6 = H[6], h7 = H[7];

  for (let y = 0; y < SHEET_H; y++) {
    const rowOff = y * SHEET_W * 4;
    for (let x = 0; x < SHEET_W; x++) {
      const denom = h6 * x + h7 * y + 1;
      const sx = (h0 * x + h1 * y + h2) / denom;
      const sy = (h3 * x + h4 * y + h5) / denom;
      const o = rowOff + x * 4;

      if (sx < 0 || sy < 0 || sx >= srcW - 1 || sy >= srcH - 1) {
        out[o] = 255; out[o + 1] = 255; out[o + 2] = 255; out[o + 3] = 255;
        continue;
      }
      const ix = sx | 0;
      const iy = sy | 0;
      const fx = sx - ix;
      const fy = sy - iy;
      const p00 = (iy * srcW + ix) * 4;
      const p10 = p00 + 4;
      const p01 = p00 + srcW * 4;
      const p11 = p01 + 4;

      const w00 = (1 - fx) * (1 - fy);
      const w10 = fx * (1 - fy);
      const w01 = (1 - fx) * fy;
      const w11 = fx * fy;

      out[o] = Math.round(srcRgba[p00] * w00 + srcRgba[p10] * w10 + srcRgba[p01] * w01 + srcRgba[p11] * w11);
      out[o + 1] = Math.round(srcRgba[p00 + 1] * w00 + srcRgba[p10 + 1] * w10 + srcRgba[p01 + 1] * w01 + srcRgba[p11 + 1] * w11);
      out[o + 2] = Math.round(srcRgba[p00 + 2] * w00 + srcRgba[p10 + 2] * w10 + srcRgba[p01 + 2] * w01 + srcRgba[p11 + 2] * w11);
      out[o + 3] = 255;
    }
  }
  return out;
}

/**
 * Slice the canonical warped A4 sheet into individual 128x128 binary glyph masks.
 * Automatically masks out cell border lines and the top-left reference label corner.
 */
export function sliceTemplateCells(warpedRgba, chars, thresholdPct = 62) {
  const cellW = (GRID_RIGHT - GRID_LEFT) / TEMPLATE_COLS;
  const cellH = (GRID_BOTTOM - GRID_TOP) / TEMPLATE_ROWS;
  const gap = 14;
  const outSize = 128;
  const results = [];

  // Map thresholdPct (20..90) to ink contrast delta below local paper white
  const delta = Math.round(18 + (thresholdPct / 100) * 68);

  for (let idx = 0; idx < Math.min(CELLS_PER_PAGE, chars.length); idx++) {
    const ch = chars[idx];
    if (!ch) continue;
    const r = Math.floor(idx / TEMPLATE_COLS);
    const c = idx % TEMPLATE_COLS;
    const bx = GRID_LEFT + c * cellW + gap / 2;
    const by = GRID_TOP + r * cellH + gap / 2;
    const bw = cellW - gap;
    const bh = cellH - gap;

    // Inset crop to avoid cell frame border
    const cropX = Math.round(bx + bw * 0.08);
    const cropY = Math.round(by + bh * 0.08);
    const cropW = Math.round(bw * 0.84);
    const cropH = Math.round(bh * 0.84);

    // Estimate local paper white (85th percentile luminance inside cell)
    const lumas = [];
    for (let y = 0; y < cropH; y += 2) {
      const sy = cropY + y;
      for (let x = 0; x < cropW; x += 2) {
        const o = (sy * SHEET_W + (cropX + x)) * 4;
        lumas.push(Math.round(0.299 * warpedRgba[o] + 0.587 * warpedRgba[o + 1] + 0.114 * warpedRgba[o + 2]));
      }
    }
    lumas.sort((a, b) => a - b);
    const paperWhite = lumas[Math.floor(lumas.length * 0.85)] || 240;
    const cutoff = Math.max(30, paperWhite - delta);

    // Resample to 128x128 binary mask, masking top-left reference label zone
    const mask = new Uint8Array(outSize * outSize);
    const labelCutX = Math.round(outSize * 0.25);
    const labelCutY = Math.round(outSize * 0.21);

    for (let y = 0; y < outSize; y++) {
      const sy = Math.min(SHEET_H - 1, cropY + Math.floor((y / outSize) * cropH));
      for (let x = 0; x < outSize; x++) {
        if (x < labelCutX && y < labelCutY) continue; // ignore reference character label
        const sx = Math.min(SHEET_W - 1, cropX + Math.floor((x / outSize) * cropW));
        const o = (sy * SHEET_W + sx) * 4;
        const luma = 0.299 * warpedRgba[o] + 0.587 * warpedRgba[o + 1] + 0.114 * warpedRgba[o + 2];
        // Ignore very pale blue/gray template dashes too
        if (luma < cutoff) mask[y * outSize + x] = 255;
      }
    }

    // Remove isolated 1px speckles (keep pixels with >= 2 dark neighbors in 3x3)
    const clean = new Uint8Array(outSize * outSize);
    let inkPixels = 0;
    let borderTouches = 0;
    for (let y = 1; y < outSize - 1; y++) {
      for (let x = 1; x < outSize - 1; x++) {
        const i = y * outSize + x;
        if (!mask[i]) continue;
        let nb = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (mask[(y + dy) * outSize + (x + dx)]) nb++;
          }
        }
        if (nb >= 3) {
          clean[i] = 255;
          inkPixels++;
          if (x <= 2 || x >= outSize - 3 || y <= 2 || y >= outSize - 3) borderTouches++;
        }
      }
    }

    const isSmallPunct = '.,:;·\'"`~-!'.includes(ch);
    let status = 'ok';
    if (inkPixels < (isSmallPunct ? 8 : 28)) status = 'empty';
    else if (inkPixels < (isSmallPunct ? 12 : 55) || borderTouches > 28) status = 'warn';

    results.push({
      ch,
      index: idx,
      mask: clean,
      width: outSize,
      height: outSize,
      inkPixels,
      status,
    });
  }

  return results;
}
