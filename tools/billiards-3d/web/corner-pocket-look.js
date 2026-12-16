// Decorative quarter caps and woven, open-top bags. No physics, input or game-state changes.
import { ORBITAL_TABLE } from './orbital-table-look.js';

export function cornerPocketLook(THREE, radius, capHeight, railFit) {
  const arc = Math.PI * .42;
  const capFace = new THREE.RingGeometry(radius * 1.17, radius * 1.44, 24, 1, 0, arc);
  const capRoll = new THREE.TorusGeometry(radius * 1.19, .0038, 6, 24, arc);
  const rimMetal = new THREE.MeshStandardMaterial({
    color: ORBITAL_TABLE.pocketRim, roughness: .49, metalness: .53,
  });
  const leather = new THREE.MeshStandardMaterial({
    color: ORBITAL_TABLE.pocketLining, roughness: .84, metalness: .03, side: THREE.DoubleSide,
  });
  const cord = new THREE.LineBasicMaterial({ color: ORBITAL_TABLE.pocketWeave, transparent: true, opacity: .85, depthWrite: false });
  const rawBag = [
    [1.095, -.015], [1.073, -.036], [1.031, -.069], [.962, -.104],
    [.887, -.140], [.767, -.174], [.668, -.199], [.48, -.211], [0, -.213],
  ];
  const bagShell = new THREE.LatheGeometry(
    rawBag.slice().reverse().map(([r,y])=>new THREE.Vector2(r * radius, y)), 20,
  );
  const stitches = [];
  const nodes = rawBag.slice(1, 7);
  const n = 18, step = 2 * Math.PI / n;
  const pt = (row, col) => {
    const [r, y] = nodes[row], a = (col + (row % 2) / 2) * step;
    const edge = r * radius + .0021;
    return [Math.sin(a) * edge, y, Math.cos(a) * edge];
  };
  for (let layer = 0; layer < nodes.length - 1; layer++) {
    for (let j = 0; j < n; j++) {
      const start = pt(layer, j);
      const rear = j + (layer % 2 === 0 ? -1 : 1);
      stitches.push(...start, ...pt(layer + 1, rear), ...start, ...pt(layer + 1, j));
    }
  }
  const cordGeo = new THREE.BufferGeometry();
  cordGeo.setAttribute('position', new THREE.Float32BufferAttribute(stitches, 3));
  function railToBagStraps() {
    // One dark support mesh per corner. Covers neither the bed nor the mouth:
    // each strap starts inside an existing rail end, takes an
    // outward path through the underside of the thin cap, and ends inside the
    // upper bag wall. Anchor .012 is the existing corner center offset.
    const r = radius, anchor = .012, tube = .0062;
    const points = [
      [-railFit.railRecess - anchor - .024, railFit.railMidHeight, railFit.railMidOffset - anchor],
      [-.008, capHeight - .011, Math.max(1.14 * r, railFit.railMidOffset - anchor - .018)],
      [.73 * r, capHeight - .004, 1.02 * r],
      [.692 * r, -.027, .834 * r],
    ];
    const xyz = [], faces = [], count = 10;
    for (const swap of [false, true]) {
      const spine = points.map(([x,y,z])=>new THREE.Vector3(swap ? z : x, y, swap ? x : z));
      const base = xyz.length / 3;
      for (let i = 0; i < spine.length; i++) {
        const c = spine[i], tangent = spine[Math.min(i+1,spine.length-1)].clone().sub(spine[Math.max(0,i-1)]).normalize();
        const side = new THREE.Vector3().crossVectors(tangent,new THREE.Vector3(0,1,0)).normalize();
        const normal = new THREE.Vector3().crossVectors(side,tangent).normalize();
        for (let j = 0; j < count; j++) {
          const phase = j * 2 * Math.PI / count;
          const v = c.clone().addScaledVector(side,tube * Math.cos(phase)).addScaledVector(normal,tube * Math.sin(phase));
          xyz.push(v.x,v.y,v.z);
        }
      }
      for (let i = 0; i < spine.length - 1; i++) for (let j = 0; j < count; j++) {
        const a=base+i*count+j,b=base+i*count+(j+1)%count;
        faces.push(a,b,a+count,b,b+count,a+count);
      }
      const end = base + (spine.length - 1) * count;
      for (let j = 1; j < count - 1; j++) faces.push(base,base+j+1,base+j,end,end+j,end+j+1);
    }
    const shape=new THREE.BufferGeometry();
    shape.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
    shape.setIndex(faces);
    shape.computeVertexNormals();
    return shape;
  }
  const strapShape = railToBagStraps();
  function addTo(group, x, z) {
    // Center each partial arc along the outward quadrant bisector. Both
    // axes are outside the cloth from the original pocket center onwards.
    const out = Math.atan2(Math.sign(z), Math.sign(x));
    for (const [geom, name] of [[capFace,'corner-pocket-satin-cap'],[capRoll,'corner-pocket-round-lip']]) {
      const mesh = new THREE.Mesh(geom, rimMetal);
      mesh.name = name;
      mesh.rotation.set(-Math.PI / 2, 0, -out - arc / 2);
      mesh.position.set(x, capHeight, z);
      group.add(mesh);
    }
    const bag = new THREE.Mesh(bagShell, leather);
    bag.name = 'corner-pocket-under-bed-bag';
    bag.position.set(x, 0, z);
    const weave = new THREE.LineSegments(cordGeo, cord);
    weave.name = 'corner-pocket-under-bed-weave';
    weave.position.copy(bag.position);
    const straps = new THREE.Mesh(strapShape, leather);
    straps.name = 'corner-pocket-rail-to-bag-straps';
    straps.position.copy(bag.position);
    straps.scale.set(Math.sign(x), 1, Math.sign(z));
    group.add(bag, weave, straps);
  }
  return { addTo };
}
