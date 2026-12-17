export const feicuiWaterLevel = -8.65;
export const feicuiTerrainRect = [-4110, -2385, -820, 2370];

const step = 12;
const clamp = (v, low, high) => Math.max(low, Math.min(high, v));
export const smoothFeicui = (low, high, v) => {
  const f = clamp((v - low) / (high - low), 0, 1);
  return f * f * (3 - 2 * f);
};

// The annex overlaps the original circular map to keep the connecting roads open.
export function feicuiBounds(x, z, inset = 0) {
  return x > -3990 + inset && x < -2180 - inset &&
    z > -655 + inset && z < 2215 - inset;
}

function shoreDistance(segments, x, z) {
  let wet = false, squared = Infinity;
  for (let i = 0; i < segments.length; i++) {
    const s = segments[i], ax = s[0], az = s[1], bz = s[3], dx = s[4], dz = s[5];
    if ((az > z) !== (bz > z) && x < ax + dx * (z - az) / dz) wet = !wet;
    const ex = Math.max(Math.min(ax, s[2]) - x, 0, x - Math.max(ax, s[2]));
    const ez = Math.max(Math.min(az, bz) - z, 0, z - Math.max(az, bz));
    if (ex * ex + ez * ez >= squared) continue;
    const f = clamp(((x - ax) * dx + (z - az) * dz) * s[6], 0, 1);
    squared = Math.min(squared, (ax + dx * f - x) ** 2 + (az + dz * f - z) ** 2);
  }
  return Math.sqrt(squared) * (wet ? -1 : 1);
}

let shore, distances, cols, rows;
export function configureFeicuiGround(map) {
  shore = [map.outer, ...map.islands].flatMap(ring => ring.slice(1).map(([bx, bz], i) => {
    const [ax, az] = ring[i], dx = bx - ax, dz = bz - az;
    return [ax, az, bx, bz, dx, dz, 1 / Math.max(.0001, dx * dx + dz * dz)];
  }));
  const [left, right, north, south] = feicuiTerrainRect;
  cols = Math.ceil((right - left) / step) + 1;
  rows = Math.ceil((south - north) / step) + 1;
  distances = new Float32Array(cols * rows);
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      distances[row * cols + col] = shoreDistance(shore, left + col * step, north + row * step);
    }
  }
}

export function feicuiShoreDistance(x, z) {
  if (!shore || x < -3800 || x > -2550 || z < -15 || z > 1980) return Infinity;
  return shoreDistance(shore, x, z);
}

export function feicuiLandTint(x,z) {
  const [left,,north]=feicuiTerrainRect;
  const col=clamp(Math.round((x-left)/step),0,cols-1),row=clamp(Math.round((z-north)/step),0,rows-1);
  const distance=distances[row*cols+col];
  const blend=(a,b,f)=>a+(b-a)*f;
  const meadow=.5+.27*Math.sin(x*.039+Math.cos(z*.024)*2)+.16*Math.cos(z*.079-x*.017)+.07*Math.sin(z*.65+x*.47);
  const lake=smoothFeicui(1,17,distance)*(1-.38*smoothFeicui(42,188,distance));
  const edge=(1-smoothFeicui(-2670,-2400,x))*smoothFeicui(-760,-390,z)*(1-smoothFeicui(2050,2330,z));
  const tint=[.24+.105*meadow,.30+.13*meadow,.113+.077*meadow];
  return [.564,.534,.364].map((c,i)=>blend(c,tint[i],Math.max(lake*.69,edge*.65)));
}

export function feicuiGround(x, z, original) {
  if (!distances || x < -3890 || x > -2495 || z < -115 || z > 2075) return original;
  const cx = (x - feicuiTerrainRect[0]) / step, cz = (z - feicuiTerrainRect[2]) / step;
  const ix = Math.floor(cx), iz = Math.floor(cz), at = iz * cols + ix;
  const sx = cx - ix, sz = cz - iz;
  const near = distances[at] * (1 - sx) + distances[at + 1] * sx;
  const far = distances[at + cols] * (1 - sx) + distances[at + cols + 1] * sx;
  const sampled = near * (1 - sz) + far * sz;
  const d = Math.abs(sampled) < 19 ? shoreDistance(shore, x, z) : sampled;
  const bank = feicuiWaterLevel + .39 + clamp(d, -42, 72) * (d < 0 ? .28 : .047);
  const blend = smoothFeicui(18, 112, d);
  return bank * (1 - blend) + original * blend;
}

// Make room for the smaller terrain triangles around the shoreline and in the west extension.
export function feicuiTerrainUnderlay(x, z, height) {
  const west = 1 - smoothFeicui(-2670, -2430, x);
  const north = smoothFeicui(-760, -430, z);
  const south = 1 - smoothFeicui(2020, 2320, z);
  return height - 26 * west * north * south;
}
