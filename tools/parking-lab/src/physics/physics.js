// Metres in the XZ plane. Poses locate the centre of the body, not an axle.
// Yaw starts at -Z and increases towards +X. Right steering is positive.
import {convexGap} from './vehicle-outline.js'
const RAD = Math.PI / 180;
const EPS = 1e-10;

export function curvature(car, wheel) {
  const steering = Math.max(-car.lock, Math.min(car.lock, wheel));
  const curve = car.steeringMap?.[steering < 0 ? 'left' : 'right'];
  if (curve && steering !== 0) {
    // Interpolate signed curvature, not radius, so the zero input stays straight.
    let prev = 0, k = 0;
    for (const [angle, radius] of curve) {
      const next = 1 / radius;
      if (Math.abs(steering) <= angle)
        return Math.sign(steering) * (k + (next - k) * ((Math.abs(steering) - prev) / (angle - prev)));
      prev = angle;
      k = next;
    }
  }
  return Math.tan(steering * RAD / car.ratio) / car.wb;
}

// Optional measured front-wheel angles and trajectory are independent.
export const measuredWheels=car=>car.steeringMap?.left?.[0]?.length===4&&car.steeringMap?.right?.[0]?.length===4
export function angles(car, wheel, axle=0) {
  if (wheel && measuredWheels(car)) {
    const magnitude=Math.min(car.lock,Math.abs(wheel)), sign=Math.sign(wheel)
    const data=car.steeringMap[sign<0?'left':'right']
    let prev=[0,0,0,0]
    for(const row of data){
      if(magnitude<=row[0]){
        const t=(magnitude-prev[0])/(row[0]-prev[0])
        const lerp=i=>sign*RAD*(prev[i]+(row[i]-prev[i])*t)
        return {left:lerp(2),right:lerp(3)}
      }
      prev=row
    }
  }
  const k = curvature(car, wheel);
  const offset = k * car.track / 2;
  if(axle>=1&&car.heavy&&axle>=car.steering)return {left:0,right:0}
  const lever = axle&&car.heavy ? car.l/2-car.rear-car.axles[axle] : car.wb
  return {
    left: Math.atan2(k * lever, 1 + offset),
    right: Math.atan2(k * lever, 1 - offset),
  };
}

// Distances from the instantaneous centre to the two inside hubs. The
// front and rear axles can have different tracks even on a stock car.
export function innerRadii(car, radius) {
  const r = Math.abs(radius);
  return {
    rear: Math.abs(r - (car.rearTrack ?? car.track) / 2),
    front: Math.hypot(r - car.track / 2, car.wb),
  };
}

// The front hub leads the rear hub in azimuth around the ICR. The
// difference band spans both paths, from the trailing hub now to the
// leading hub after the same vehicle rotation. Limit gentle turns by
// metres of rear-axle travel, not a fixed angle covering several blocks.
export function turnArcs(car,radius,base,direction) {
  const r=Math.abs(radius),sign=Math.sign(radius)
  const front=base+sign*Math.atan2(car.wb,r-car.track/2)
  const sweep=sign*direction*Math.min(.85,8/r)
  return {sweep,start:direction<0?front:base,end:(direction<0?base:front)+sweep}
}

// ds is signed travel at the rear axle midpoint. Integrate its circular arc
// via the chord, then add the displacement due to rotating the body offset.
export function advance(pose, car, wheel, ds) {
  const halfTurn = ds * curvature(car, wheel) / 2;
  const mid = (pose.yaw ?? 0) + halfTurn;
  const h = Math.sin(halfTurn);
  const chord = halfTurn === 0 ? ds : ds * h / halfTurn;
  const swing = 2 * (car.l / 2 - car.rear) * h;
  const s = Math.sin(mid), c = Math.cos(mid);
  return {
    x: pose.x + chord * s + swing * c,
    z: pose.z - chord * c + swing * s,
    yaw: (pose.yaw ?? 0) + 2 * halfTurn,
  };
}

// Front left, front right, rear right, rear left.
export function corners({x, z, yaw = 0, w, l}) {
  const s = Math.sin(yaw), c = Math.cos(yaw);
  const rx = c * w / 2, rz = s * w / 2;
  const fx = s * l / 2, fz = -c * l / 2;
  return [
    {x: x + fx - rx, z: z + fz - rz},
    {x: x + fx + rx, z: z + fz + rz},
    {x: x - fx + rx, z: z - fz + rz},
    {x: x - fx - rx, z: z - fz - rz},
  ];
}

// Test the corners of b against the filled rectangle a in a's right/forward frame.
function cornerGapSq(a, b, x, f, c, s) {
  let min = Infinity;
  for (let i = -1; i <= 1; i += 2) {
    for (let j = -1; j <= 1; j += 2) {
      const r = i * b.w / 2, t = j * b.l / 2;
      const dx = Math.max(0, Math.abs(x + c * r + s * t) - a.w / 2);
      const df = Math.max(0, Math.abs(f - s * r + c * t) - a.l / 2);
      min = Math.min(min, dx * dx + df * df);
    }
  }
  return min;
}

export function clearance(a, b) {
  if(a.outline||b.outline)return convexGap(a.outline||corners(a),b.outline||corners(b))
  const yaw = a.yaw ?? 0;
  const ca = Math.cos(yaw), sa = Math.sin(yaw);
  const delta = (b.yaw ?? 0) - yaw;
  const c = Math.cos(delta), s = Math.sin(delta);
  const dx = b.x - a.x, dz = b.z - a.z;
  const x = dx * ca + dz * sa, f = dx * sa - dz * ca;
  const u = -c * x + s * f, v = -s * x - c * f;
  const C = Math.abs(c), S = Math.abs(s);

  // Four separating axes catch crossed rectangles even when no corner is inside.
  if (Math.abs(x) <= (a.w + b.w * C + b.l * S) / 2 + EPS &&
      Math.abs(f) <= (a.l + b.l * C + b.w * S) / 2 + EPS &&
      Math.abs(u) <= (b.w + a.w * C + a.l * S) / 2 + EPS &&
      Math.abs(v) <= (b.l + a.l * C + a.w * S) / 2 + EPS) return 0;

  // For disjoint rectangles a closest pair always includes a corner.
  return Math.sqrt(Math.min(
    cornerGapSq(a, b, x, f, c, s),
    cornerGapSq(b, a, u, v, c, -s),
  ));
}

// Inside means all four corners fit. Angle separately preserves the requested
// parking direction (a reversed heading gives ±180°, not 0°).
export function assess(pose, car, bay) {
  const yaw = bay.yaw ?? 0;
  const dx = pose.x - bay.x, dz = pose.z - bay.z;
  const lateral = dx * Math.cos(yaw) + dz * Math.sin(yaw);
  const longitudinal = dx * Math.sin(yaw) - dz * Math.cos(yaw);
  const delta = (pose.yaw ?? 0) - yaw;
  const c = Math.cos(delta), s = Math.sin(delta);
  const width = car.w * Math.abs(c) + car.l * Math.abs(s);
  const length = car.l * Math.abs(c) + car.w * Math.abs(s);
  return {
    inside: width + 2 * Math.abs(lateral) <= bay.w + EPS &&
            length + 2 * Math.abs(longitudinal) <= bay.l + EPS,
    angle: Math.atan2(s, c) / RAD,
    lateral,
    longitudinal,
  };
}
