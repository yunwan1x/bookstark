// Visual-only room and broadcast camera. The physical table and match remain in app.js.
export const CLUB_OVERHEAD_FIXTURE = 'club-overhead-fixture';
export const BROADCAST_ASPECT = 1672 / 941;
export function broadcastFrame(isSnooker, aspect) {
  const scale = isSnooker ? 1 : 2.64 / 3.40;
  const half = 10 * Math.PI / 180;
  const fov = 2 * Math.atan(Math.tan(half) * Math.max(1, BROADCAST_ASPECT / Math.max(.32, aspect))) * 180 / Math.PI;
  return { fov, position: [-5 * scale, 1.212 * scale, 0], target: [0, -.166 * scale, 0] };
}

// Reusable lightweight geometry and a deterministic, small carpet; no photo or extra lights.
export function createClubRoom(THREE, makeWood, floorHeight) {
  const group = new THREE.Group();
  group.name = 'club-walnut-room';
  const unit = new THREE.BoxGeometry(1, 1, 1);
  const standard = (color, roughness = .84, metalness = 0) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const ink = (color) => new THREE.MeshBasicMaterial({ color, toneMapped: false });
  const walnut = new THREE.MeshStandardMaterial({
    color: 0xad8a73, map: makeWood('#382016', '#17110d'), roughness: .67,
  });
  const cap = standard(0x442a1b, .58);
  const bevel = standard(0x5c3a26, .52);
  const seam = standard(0x0f0907);
  const brass = standard(0x84613a, .39, .60);
  const shade = ink(0xffe6ae);
  const shadeEdge = ink(0xc09a65);
  const upholstery = standard(0x2e1915, .55);
  const leatherEdge = standard(0x42241b, .55);
  const cushion = new THREE.SphereGeometry(1, 13, 8);
  const box = (mat, x, y, z, w, h, d, parent = group) => {
    const m = new THREE.Mesh(unit, mat);
    m.position.set(x, y, z);
    m.scale.set(w, h, d);
    parent.add(m);
    return m;
  };
  const soft = (mat, x, y, z, w, h, d) => {
    const m = new THREE.Mesh(cushion, mat);
    m.position.set(x, y, z);
    m.scale.set(w, h, d);
    group.add(m);
  };

  // The visible anchored rear wall: recessed panels and the dark band at floor level.
  const wallX = 2.70;
  box(walnut, wallX, .24, 0, .17, 2.3, 7.2);
  box(seam, wallX - .11, -.76, 0, .045, .22, 7.2);
  box(bevel, wallX - .12, -.34, 0, .041, .038, 7.2);
  for (let i = -3; i <= 3; i++) {
    const z = i * 1.075;
    for (const [y, h] of [[-.56, .33], [.12, .68], [.81, .62]]) {
      box(seam, wallX - .095, y, z, .031, h, .94);
      box(walnut, wallX - .115, y, z, .065, h - .054, .88);
      for (const s of [-1, 1]) {
        box(cap, wallX - .154, y, z + s * .436, .036, h, .019);
        box(cap, wallX - .154, y + s * (h / 2 - .009), z, .036, .018, .885);
      }
    }
    box(cap, wallX - .136, .26, z + .538, .052, 1.97, .046);
  }
  for (const side of [-1, 1]) {
    const z = side * 1.56;
    // Warm decorative sconces, visually emissive only; room lighting uses main rig.
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(.045, .072, .107, 14), shade);
    cone.position.set(wallX - .25, .37, z);
    group.add(cone);
    box(brass, wallX - .212, .279, z, .12, .01, .012);
    box(brass, wallX - .139, .283, z, .028, .093, .075);
    box(cap, wallX - .16, .34, side * 2.95, .067, .49, .56);
    box(seam, wallX - .198, .34, side * 2.95, .032, .428, .495);
    box(walnut, wallX - .220, .34, side * 2.95, .025, .355, .43);

    // Low leather seating belongs to the room, not the play area. Nothing collides.
    const couch = side < 0;
    const width = couch ? .96 : .49, cz = side * (couch ? 2.21 : 2.1);
    const bx = 2.27;
    box(cap, bx, floorHeight + .11, cz, .60, .11, width);
    soft(upholstery, bx + .23, floorHeight + .40, cz, .113, .277, width * .49);
    soft(leatherEdge, bx - .03, floorHeight + .27, cz, .296, .095, width * .49);
    for (const arm of [-1, 1]) soft(upholstery, bx + .015, floorHeight + .35, cz + arm * width * .47, .28, .103, .076);
    if (couch) for (const a of [-2, -1, 0, 1, 2]) soft(leatherEdge, bx + .132, floorHeight + .42, cz + a * .14, .031, .036, .038);
    const little = new THREE.Mesh(new THREE.CylinderGeometry(.19, .176, .032, 24), cap);
    little.position.set(2.10, floorHeight + .385, side * 1.42);
    group.add(little);
    box(cap, 2.1, floorHeight + .19, side * 1.42, .046, .36, .046);
  }

  // The fixture model can be hidden from overhead to keep the playable bed
  // unobstructed. The real spotlight and material reflections are independent.
  const fixture = new THREE.Group();
  fixture.name = CLUB_OVERHEAD_FIXTURE;
  const fixtureBox = (...args) => box(...args, fixture);
  // Real three-pane fixture. The underside is visible above the far rail.
  const fi = .36, fy = .570, wide = 1.65, deep = .46;
  fixtureBox(seam, fi, fy + .077, 0, deep + .036, .044, wide - .046);
  // A real front diffuser, visible from above the near baulk cushion.
  // The canopy remains dark, and the separate underside panels still work
  // from low cue-height cameras.
  const front = fi - deep / 2 - .029;
  for (const z of [-.546, 0, .546]) {
    const panel = fixtureBox(shade, front, fy + .032, z, .010, .058, .525);
    panel.rotation.z = -.10;
  }
  for (const z of [-.831, -.272, .272, .831])
    fixtureBox(shadeEdge, front - .003, fy + .033, z, .009, .066, .019);
  for (const dy of [-.003, .067])
    fixtureBox(shadeEdge, front - .002, fy + dy, 0, .010, .009, wide + .012);
  fixtureBox(brass, fi, fy, 0, deep + .047, .020, wide + .032);
  for (const z of [-.546, 0, .546]) fixtureBox(shade, fi, fy - .011, z, deep, .012, .525);
  for (const z of [-.83, -.275, .275, .83]) fixtureBox(shadeEdge, fi, fy - .020, z, deep + .023, .015, .018);
  for (const x of [fi - deep / 2, fi + deep / 2])
    fixtureBox(shadeEdge, x, fy - .017, 0, .016, .012, wide + .008);
  for (const z of [-.69, .69]) {
    fixtureBox(brass, fi, fy + .23, z, .009, .35, .009);
    fixtureBox(brass, fi, fy + .083, z, .039, .027, .039);
  }
  // Merge static pieces by identical geometry/material to avoid one draw per
  // panel moulding or upholstery shape. All primitives remain real 3D.
  const mergeStatic = (parent) => {
    const groups = new Map();
    for (const item of parent.children) {
      const key = item.geometry.uuid + item.material.uuid;
      let bucket = groups.get(key);
      if (!bucket) groups.set(key, bucket = []);
      bucket.push(item);
    }
    for (const bucket of groups.values()) {
      if (bucket.length === 1) continue;
      const { geometry, material } = bucket[0];
      const merged = new THREE.InstancedMesh(geometry, material, bucket.length);
      bucket.forEach((item, i) => {
        item.updateMatrix();
        merged.setMatrixAt(i, item.matrix);
      });
      merged.instanceMatrix.needsUpdate = true;
      merged.computeBoundingSphere();
      parent.remove(...bucket);
      parent.add(merged);
    }
  };
  mergeStatic(group);
  mergeStatic(fixture);
  group.add(fixture);
  return group;
}

export function makeClubCarpet(THREE) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#32241e'; ctx.fillRect(0, 0, 256, 256);
  // Woven pattern, tileable at 64-pixel boundaries and cheap to cache.
  for (let i = 0; i < 64; i++) {
    ctx.fillStyle = i % 3 === 0 ? '#50382a' : '#392820';
    ctx.fillRect(0, i * 4 + 1, 256, 1);
    ctx.fillRect(i * 4 + 1, 0, 1, 256);
  }
  const motif = (x, y, w, h, color) => {
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.moveTo(x - w, y); ctx.quadraticCurveTo(x - 3, y - 4, x, y - h);
    ctx.quadraticCurveTo(x + 3, y - 4, x + w, y);
    ctx.quadraticCurveTo(x + 3, y + 4, x, y + h);
    ctx.quadraticCurveTo(x - 3, y + 4, x - w, y);
    ctx.stroke();
  };
  for (let z = -1; z <= 8; z++) for (let x = -1; x <= 8; x++) {
    const px = x * 32 + 16, py = z * 32 + 16;
    motif(px, py, 14, 12, '#593c2b');
    motif(px, py, 8, 7, '#694d38');
    motif(px - 16, py - 16, 5, 5, '#513523');
    ctx.fillStyle = '#826040';
    ctx.fillRect(px - 1, py - 1, 2, 2);
  }
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(4, 3.4);
  texture.anisotropy = 4;
  return texture;
}
