import {
  BufferGeometry,
  Float32BufferAttribute,
  Mesh,
  MeshStandardMaterial,
  Color,
} from '../vendor/three/three.module.min.js';

// Successive rounded contours form the tapered skirt, shoulder and face.
// Coordinates are in CSS pixels, with a fixed camera looking down the Z axis.
export function capGeometry(w, h, lever = false) {
  const points = [],
    indices = [],
    uv = [],
    shades = [];
  const radius = Math.min(w / 4, h / 4, lever ? h * 0.26 : Math.min(w, h) * 0.145);
  const loops = lever
    ? [
        [0, 0, 0, 0.55],
        [1, 1, 3, 0.84],
        [3, 3, 5, 1],
      ]
    : [
        [0, 0, 0, 0.40],
        [1, 1, 2, 0.67],
        [w * 0.013, h * 0.022, 6, 0.84],
        [w * 0.034, h * 0.06, 13, 0.94],
        [w * 0.052, h * 0.087, 18, 1.03],
        [w * 0.069, h * 0.103, 19.6, 1.08],
        [w * 0.085, h * 0.115, 20, 1],
        [w * 0.123, h * 0.15, 19.35, 0.976],
      ];
  const count = 32;
  loops.forEach(([dx, dy, z, tone], layer) => {
    const r = Math.max(2, radius - dx * 0.53);
    for (let i = 0; i < count; i++) {
      const corner = Math.floor(i / 8);
      const angle = ((corner + (i % 8) / 7) * Math.PI) / 2;
      const x = (corner === 0 || corner === 3 ? 1 : -1) * (w / 2 - dx - r) + r * Math.cos(angle);
      const y = (corner < 2 ? 1 : -1) * (h / 2 - dy - r) + r * Math.sin(angle);
      points.push(x, y + dy * 0.51, z);
      uv.push(0.5 + x / w, 0.5 + (y + dy * 0.51) / h);
      const light = tone * (1 + (y / h) * 0.16 - (x / w) * 0.1);
      shades.push(light, light, light);
      if (!layer) continue;
      const a = (layer - 1) * count + i,
        b = (layer - 1) * count + ((i + 1) % count);
      indices.push(a, b, b + count, a, b + count, a + count);
    }
  });
  const start = (loops.length - 1) * count;
  // A centered fan keeps the shallow dish and its highlights symmetric.
  const center = points.length / 3;
  points.push(0, lever ? 1.53 : h * 0.074, lever ? 5 : 18.4);
  uv.push(0.5, 0.5 + points[center * 3 + 1] / h);
  shades.push(1, 1, 1);
  for (let i = 0; i < count; i++) indices.push(center, start + i, start + ((i + 1) % count));
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(points, 3));
  g.setAttribute('color', new Float32BufferAttribute(shades, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

export function createKey(geometry, map) {
  const mesh = new Mesh(
    geometry,
    new MeshStandardMaterial({ map, vertexColors: true, roughness: 0.53 }),
  );
  const orange = new Color(0xff8800);
  const face = new Color();
  return {
    mesh,
    paint(dark, hover, pressed, frame) {
      mesh.material.roughness = dark ? 0.39 : 0.53;
      face.set(dark ? 0x313133 : 0xffffff);
      if (hover) face.copy(orange);
      mesh.material.color.lerp(face, frame);
      const target = pressed ? -0.055 : hover ? 0.025 : 0;
      mesh.rotation.x += (target - mesh.rotation.x) * frame;
      mesh.scale.z += ((pressed ? 0.32 : 1) - mesh.scale.z) * frame;
      return (
        Math.abs(mesh.rotation.x - target) > 0.001 || Math.abs(mesh.material.color.g - face.g) > 0.003
      );
    },
  };
}
