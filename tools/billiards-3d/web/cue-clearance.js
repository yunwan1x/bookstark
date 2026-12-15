export const RAIL_TOP = 0.065;
export const CUSHION_DEPTH = 0.055;
export const CUE_LENGTH = 1.48;

export function railDepth(mode) {
  return CUSHION_DEPTH + (mode === 'snooker' ? 0.105 : 0.17);
}

export function distanceToRail(x, z, dx, dz, halfLength, halfWidth) {
  const toEnd = Math.abs(dx) < 1e-6 ? Infinity : (Math.sign(dx) * halfLength - x) / dx;
  const toSide = Math.abs(dz) < 1e-6 ? Infinity : (Math.sign(dz) * halfWidth - z) / dz;
  return Math.min(toEnd, toSide);
}

export function cueClearance(game, origin, angle, spinX, spinY, requested) {
  const radius = game.ballR;
  const dx = -Math.cos(angle);
  const dz = -Math.sin(angle);
  const x = origin.x + dz * spinX * radius * 0.45;
  const z = origin.z - dx * spinX * radius * 0.45;
  const tipHeight = radius * (1 + spinY * 0.45);
  const insideRail = distanceToRail(x, z, dx, dz, game.tableW / 2, game.tableH / 2);
  const woodDepth = railDepth(game.mode);
  const outsideRail = distanceToRail(x, z, dx, dz, game.tableW / 2 + woodDepth, game.tableH / 2 + woodDepth);

  let slope = Math.max(Math.tan(requested * Math.PI / 180), (RAIL_TOP + 0.018 - tipHeight) / Math.max(insideRail, 0.008));
  for (const ball of game.balls) {
    if (ball.kind === 'cue' || ball.pocketed) continue;
    const ox = ball.x - x;
    const oz = ball.z - z;
    const along = ox * dx + oz * dz;
    if (along <= 0 || along > outsideRail || Math.abs(ox * dz - oz * dx) > radius + 0.015) continue;
    slope = Math.max(slope, (2 * radius + 0.016 - tipHeight) / Math.max(along - radius * 0.42, 0.012));
  }

  return { x, z, dx, dz, tipHeight, slope, outsideRail, elevation: Math.atan(slope) * 180 / Math.PI };
}
