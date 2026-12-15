import { distanceToRail } from './cue-clearance.js';

// Walk the shorter way around the outside of the table, including its corners.
export function railWalk(start, cue, angle, halfLength, halfWidth, stance) {
  const length = halfLength * 2;
  const width = halfWidth * 2;
  const perimeter = (length + width) * 2;
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const interpolate = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });

  const dx = -Math.cos(angle);
  const dz = -Math.sin(angle);
  const back = distanceToRail(cue.x, cue.z, dx, dz, halfLength, halfWidth);
  const destination = { x: cue.x + dx * back, z: cue.z + dz * back };

  function closestOffset({x, z}) {
    const px = clamp(x, -halfLength, halfLength);
    const pz = clamp(z, -halfWidth, halfWidth);
    const candidates = [
      [Math.abs(z + halfWidth) + Math.abs(px - x), px + halfLength],
      [Math.abs(x - halfLength) + Math.abs(pz - z), length + pz + halfWidth],
      [Math.abs(z - halfWidth) + Math.abs(px - x), length + width + halfLength - px],
      [Math.abs(x + halfLength) + Math.abs(pz - z), 2 * length + width + halfWidth - pz],
    ];
    return candidates.reduce((nearest, candidate) => candidate[0] < nearest[0] ? candidate : nearest)[1];
  }

  function atRail(distance) {
    const offset = ((distance % perimeter) + perimeter) % perimeter;
    if (offset < length) return { x: -halfLength + offset, z: -halfWidth };
    if (offset < length + width) return { x: halfLength, z: -halfWidth + offset - length };
    if (offset < 2 * length + width) return { x: halfLength - (offset - length - width), z: halfWidth };
    return { x: -halfLength, z: halfWidth - (offset - 2 * length - width) };
  }

  const from = closestOffset(start);
  const to = closestOffset(destination);
  const span = (to - from + perimeter * 1.5) % perimeter - perimeter / 2;
  const entry = atRail(from);
  const exit = atRail(to);
  const end = stance ?? destination;
  const ingress = Math.hypot(entry.x - start.x, entry.z - start.z);
  const egress = Math.hypot(end.x - exit.x, end.z - exit.z);
  const lengthOnRail = Math.abs(span);
  const distance = ingress + lengthOnRail + egress;

  function pointAt(travel) {
    if (travel < ingress) return interpolate(start, entry, travel / ingress);
    if (travel <= ingress + lengthOnRail) return atRail(from + Math.sign(span) * (travel - ingress));
    return egress ? interpolate(exit, end, (travel - ingress - lengthOnRail) / egress) : end;
  }

  return {
    destination: end,
    distance,
    at(progress) {
      const travel = clamp(progress, 0, 1) * distance;
      const point = pointAt(travel);
      const radius = Math.min(0.18, travel, distance - travel);
      if (radius < 0.001) return point;
      // Average neighboring positions to round corners within the rail clearance.
      return interpolate(point, interpolate(pointAt(travel - radius), pointAt(travel + radius), 0.5), 0.5);
    },
  };
}

export const stanceMs = 260;
export const bendMs = 480;
export const strokeMs = 880;

const unit = t => Math.max(0, Math.min(1, t));
export function ease(t) {
  const x = unit(t);
  return x * x * (3 - 2 * x);
}
const blend = (a, b, t) => a + (b - a) * t;
const mix = (a, b, t) => ({ x: blend(a.x, b.x, t), z: blend(a.z, b.z, t) });

export function walkingProgress(fraction) {
  // Take about 15% of the walk to reach cruise speed and another 15% to stop.
  const t = unit(fraction);
  const ramp = 0.15;
  if (t < ramp) return t * t / (2 * ramp * (1 - ramp));
  if (t > 1 - ramp) return 1 - (1 - t) ** 2 / (2 * ramp * (1 - ramp));
  return (t - ramp / 2) / (1 - ramp);
}

export function planFootsteps(path, startFeet, endFeet) {
  const count = Math.max(1, Math.ceil(path.distance / 0.32));
  const steps = [];
  const contacts = startFeet.map(foot => ({ ...foot, lift: 0 }));
  const sample = progress => path.at(unit(progress));

  function makeContact(progress, side) {
    const ground = sample(progress);
    const before = sample(progress - 0.04);
    const after = sample(progress + 0.04);
    const dx = after.x - before.x;
    const dz = after.z - before.z;
    const length = Math.hypot(dx, dz) || 1;
    const spread = side === 0 ? -0.105 : 0.105;
    return { x: ground.x - dz * spread / length, z: ground.z + dx * spread / length, lift: 0 };
  }

  for (let i = 0; i < count; i++) {
    const foot = i % 2;
    const progress = Math.min(1, (i + 1.45) / count);
    const landing = i >= count - 2 ? endFeet[foot] : makeContact(progress, foot);
    const next = { ...landing, lift: 0 };
    steps.push({ foot, from: contacts[foot], to: next, fixed: contacts[1 - foot] });
    contacts[foot] = next;
  }

  return {
    landing: contacts,
    at(progress) {
      const phase = unit(progress) * count;
      const index = Math.min(count - 1, Math.floor(phase));
      const step = steps[index];
      const t = unit((phase - index - 0.08) / 0.76);
      const lift = Math.min(0.047, Math.hypot(step.to.x - step.from.x, step.to.z - step.from.z) * 0.17);
      const swinging = { ...mix(step.from, step.to, ease(t)), lift: Math.sin(Math.PI * t) * lift };
      return step.foot === 0 ? [swinging, step.fixed] : [step.fixed, swinging];
    },
  };
}

export function settleFootsteps(start, end, time) {
  return start.map((foot, index) => {
    const offset = index * 0.47;
    const t = unit((time - offset) / 0.47);
    const dx = Math.hypot(end[index].x - foot.x, end[index].z - foot.z);
    return { ...mix(foot, end[index], ease(t)), lift: Math.sin(Math.PI * t) * Math.min(.045, dx * .18) };
  });
}

export function pullForStroke(time, power) {
  if (time < 175) return power * 0.33 * ease(time / 175);
  if (time < 320) return power * 0.33 * (1 - ease((time - 175) / 145));
  if (time < 415) return 0;
  if (time < 730) return power * 0.72 * ease((time - 415) / 315);
  if (time < 785) return power * 0.72;
  return power * 0.72 * (1 - unit((time - 785) / (strokeMs - 785)) ** 1.55);
}
