// A single, deterministic orbital vista. No per-frame shader noise, downloaded
// imagery or secondary render pass. Slope-space concentrates texels around the
// visible limb, while the outskirts blend back to the room's deep-space color.
export const SPACE = 0x080e18;

export function orbitalVista(THREE) {
  const W = 1792, H = 640;
  const rgba = new Uint8ClampedArray(W * H * 4);
  let seed = 0x5e17;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const lattice = Float32Array.from({ length: 256 * 256 }, random);
  const saturate = x => Math.min(1, Math.max(0, x));
  const noise = (x, y) => {
    const i = Math.floor(x), j = Math.floor(y);
    const a = i & 255, b = (i + 1) & 255;
    const c = (j & 255) << 8, d = ((j + 1) & 255) << 8;
    x -= i; y -= j;
    x *= x * (3 - 2 * x); y *= y * (3 - 2 * y);
    return (1 - y) * (lattice[c + a] * (1 - x) + lattice[c + b] * x)
      + y * (lattice[d + a] * (1 - x) + lattice[d + b] * x);
  };
  const fbm = (x, y) => {
    let sum = 0, weight = .52;
    for (let level = 0; level < 5; level++) {
      sum += weight * noise(x, y);
      const t = x;
      x = x * 1.78 + y * 1.07;
      y = y * 1.78 - t * 1.07;
      weight *= .49;
    }
    return sum;
  };
  const sx = u => .46 * u + .94 * u ** 5;
  const sy = v => -.14 + .152 * v + .80 * v ** 5;
  const lights = [];
  for (let i = 0; i < W; i++) {
    const u = (2 * i + 1) / W - 1, x = sx(u);
    const edge = -.136 - .59 * (x + .052) ** 2;
    const day = saturate(.30 + x * 2.21);
    for (let j = 0; j < H; j++) {
      const v = (2 * j + 1) / H - 1;
      const y = sy(v), depth = edge - y;
      const pixel = (i + W * j) * 4;
      const mask = saturate((1 - Math.max(Math.abs(u), Math.abs(v))) * 8);
      const grain = random();
      let r = 8, g = 14, b = 24;
      if (depth < 0) {
        const air = Math.exp(depth * 92), core = air ** 5;
        // The vertical slope of the sky grid grows toward the roof. Fade
        // undersampled points there instead of stretching them into streaks.
        const star = grain > .9975
          ? (28 + random() ** 3 * 131) * Math.min(1, .19 / (.152 + 4 * v ** 4))
          : grain * 5 - 2.5;
        r += star + air * 12 + core * 72;
        g += star + air * 79 + core * 112;
        b += star * 1.1 + air * 146 + core * 79;
      } else if (mask) {
        // Compress ground features to the limb. Independent, warped cloud
        // fields leave hints of coastline and clusters of amber city lights.
        const t = Math.sqrt(depth);
        const X = 30 * x / (1 + 1.5 * t), Y = t * 27;
        const ripple = fbm(X * .6, Y * .75);
        const land = fbm(X + 1.2 * ripple, Y + 1.8 * ripple);
        const continent = saturate((land - .49) * 36);
        const vapor = fbm(X * 1.35 - 3 * ripple, Y + 2 * ripple + 14);
        const cloud = saturate((vapor + .12 * ripple - .555) * 5.5);
        const sun = day * (.53 + .47 * Math.exp(-depth * 11));
        const glow = Math.exp(-depth * 86);
        const night = (.45 + .55 * day) * (1 - .67 * saturate(t * 2.4));
        const tint = (10 + 68 * sun) * continent * land;
        const mist = cloud * (22 + 143 * sun);
        const fine = (grain - .5) * (6 + 18 * (sun + cloud));
        r = 7 + 14 * night + tint + mist + fine + glow * (38 + 77 * day);
        g = 12 + 52 * night + tint * .92 + mist + fine + glow * (86 + 65 * day);
        b = 25 + 95 * night + tint * .6 + mist + fine + glow * (110 + 34 * day);
        if (land > .494 && land < .546 && cloud < .4 && grain > .938 && day < .61 && depth > .009) {
          lights.push([i, j, (1 - day) * random() ** 1.7 * mask]);
        }
      }
      rgba[pixel] = 8 + (r - 8) * mask;
      rgba[pixel + 1] = 14 + (g - 14) * mask;
      rgba[pixel + 2] = 24 + (b - 24) * mask;
      rgba[pixel + 3] = 255;
    }
  }
  for (const [x, y, power] of lights) {
    if (power < .09 || x < 3 || y < 3 || x > W - 4 || y > H - 4) continue;
    for (let i = -3; i <= 3; i++) for (let j = -2; j <= 2; j++) {
      const p = 4 * (x + i + W * (y + j));
      const intensity = power * 387 / (1 + 2 * i * i + 4 * j * j);
      rgba[p] += intensity;
      rgba[p + 1] += intensity * .65;
      rgba[p + 2] += intensity * .29;
    }
  }

  const map = new THREE.DataTexture(new Uint8Array(rgba.buffer), W, H);
  map.colorSpace = THREE.SRGBColorSpace;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  const plane = new THREE.PlaneGeometry(1, 1, 42, 26);
  const { position, uv } = plane.attributes;
  for (let i = 0; i < position.count; i++) {
    position.setXYZ(i, 14, 14 * sy(2 * uv.getY(i) - 1), 14 * sx(2 * uv.getX(i) - 1));
  }
  const vista = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({
    map, toneMapped: false, depthWrite: false,
  }));
  // Fixed angular size, never parented to the camera's rotation. Place after
  // opaque objects for early depth rejection outside the glazed openings.
  vista.name = 'earth-limb';
  vista.renderOrder = 1;
  return vista;
}
