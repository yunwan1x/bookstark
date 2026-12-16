// Keep the same perspective and raycasting, but compose the playable bed into
// a free area of the screen. All coordinates are CSS pixels.
export function fitTableViewport(width, height, bed, hud, gap = 8) {
  const bedWidth = bed.right - bed.left;
  const bedHeight = bed.bottom - bed.top;
  if (bedWidth <= 0 || bedHeight <= 0) return null;

  // HUD at the top is full-width for portrait, but the bottom cards can sit
  // beside the table in landscape. Choose the fit that preserves most scale.
  const top = Math.max(0, ...hud.top.map(rect => rect.bottom)) + gap;
  const regions = [
    {
      left: gap, right: width - gap, top,
      bottom: Math.min(height, hud.left?.top ?? height, hud.right?.top ?? height) - gap,
    },
    {
      left: Math.max(0, hud.left?.right ?? 0) + gap,
      right: Math.min(width, hud.right?.left ?? width) - gap,
      top, bottom: height - gap,
    },
  ];

  const cx = width / 2, cy = height / 2;
  const nearestZero = (low, high) => Math.min(Math.max(0, low), high);
  let best = null;
  for (const region of regions) {
    if (region.right <= region.left || region.bottom <= region.top) continue;
    const scale = Math.min(1, (region.right - region.left) / bedWidth, (region.bottom - region.top) / bedHeight);
    const x = nearestZero(region.left - cx - (bed.left - cx) * scale,
      region.right - cx - (bed.right - cx) * scale);
    const y = nearestZero(region.top - cy - (bed.top - cy) * scale,
      region.bottom - cy - (bed.bottom - cy) * scale);
    const displacement = Math.hypot(x, y);
    if (!best || scale > best.scale + 1e-6 || (Math.abs(scale - best.scale) < 1e-6 &&
      displacement < best.displacement)) best = { scale, x, y, displacement };
  }
  if (!best || (best.scale === 1 && best.displacement < 1e-6)) return null;
  const zoomOut = 1 / best.scale;
  return [
    width, height,
    cx * (1 - zoomOut) - best.x * zoomOut,
    cy * (1 - zoomOut) - best.y * zoomOut,
    width * zoomOut, height * zoomOut,
  ];
}
