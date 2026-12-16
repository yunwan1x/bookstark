// Visual-only orbital observation room and unchanged broadcast lens.
import { orbitalVista } from './orbital-vista.js';

export const CLUB_OVERHEAD_FIXTURE = 'club-overhead-fixture';
export const BROADCAST_ASPECT = 1672 / 941;
export function broadcastFrame(isSnooker, aspect) {
  const scale = isSnooker ? 1 : 2.64 / 3.40;
  const half = 10 * Math.PI / 180;
  const fov = 2 * Math.atan(Math.tan(half) * Math.max(1, BROADCAST_ASPECT / Math.max(.32, aspect))) * 180 / Math.PI;
  return { fov, position: [-5 * scale, 1.212 * scale, 0], target: [0, -.166 * scale, 0] };
}

// Bake each wall separately, so a cutaway never costs one draw per bolt.
// Only untextured static shapes are combined. Preserve linear vertex colors,
// transform normals correctly under non-uniform scale, and keep independent
// lighting models for brushed metal, leather/paint and white/cyan emitters.
function batch(THREE, parent, finishes) {
  const buckets = new Map();
  for (const mesh of parent.children) {
    if (!mesh.isMesh || mesh.material.map) continue;
    const finish = mesh.material.isMeshBasicMaterial ? finishes.lit
      : mesh.material.metalness > .25 ? finishes.alloy : finishes.matte;
    if (!buckets.has(finish)) buckets.set(finish, []);
    buckets.get(finish).push(mesh);
  }
  const vector = new THREE.Vector3(), normalMatrix = new THREE.Matrix3();
  for (const [material, items] of buckets) {
    const vertices = [], normals = [], colors = [], indices = [];
    for (const mesh of items) {
      const { attributes: { position, normal }, index } = mesh.geometry;
      const offset = vertices.length / 3;
      mesh.updateMatrix();
      normalMatrix.getNormalMatrix(mesh.matrix);
      for (let i = 0; i < position.count; i++) {
        vector.fromBufferAttribute(position, i).applyMatrix4(mesh.matrix);
        vertices.push(vector.x, vector.y, vector.z);
        vector.fromBufferAttribute(normal, i).applyNormalMatrix(normalMatrix);
        normals.push(vector.x, vector.y, vector.z);
        const color = mesh.material.color;
        colors.push(color.r, color.g, color.b);
      }
      for (let i = 0; i < (index ? index.count : position.count); i++) {
        indices.push(offset + (index ? index.getX(i) : i));
      }
    }
    const combined = new THREE.BufferGeometry();
    combined.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    combined.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    combined.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    combined.setIndex(indices);
    combined.computeBoundingSphere();
    parent.remove(...items);
    parent.add(new THREE.Mesh(combined, material));
  }
}

// A rounded pressure window with raked stiles. The central aperture narrows
// toward the roof; the smaller side lights share the same sloping separators.
function port(THREE, side, inset) {
  const left = side ? 1.59 + inset : -1.46 + inset;
  const right = side ? 2.42 - inset : 1.46 - inset;
  const low = -.466 + inset, high = 1.26 - inset, radius = .135;
  const rake = .29, rise = high - low;
  const topL = left + (side ? -1 : 1) * rise * rake;
  const topR = right - rise * rake;
  const path = new THREE.Path();
  const p = (x, y) => [side < 0 ? -x : x, y];
  path.moveTo(...p(left + radius, low));
  path.lineTo(...p(right - radius, low));
  path.quadraticCurveTo(...p(right, low), ...p(right - radius * rake, low + radius));
  path.lineTo(...p(topR + radius * rake, high - radius));
  path.quadraticCurveTo(...p(topR, high), ...p(topR - radius, high));
  path.lineTo(...p(topL + radius, high));
  path.quadraticCurveTo(...p(topL, high), ...p(topL + radius * rake * (side ? 1 : -1), high - radius));
  path.lineTo(...p(left + radius * rake * (side ? -1 : 1), low + radius));
  path.quadraticCurveTo(...p(left, low), ...p(left + radius, low));
  return path;
}

export function createClubRoom(THREE, floor, contactShadow) {
  const group = new THREE.Group();
  group.name = 'club-walnut-room'; // Stable scene key for the viewport visibility tests.
  const sub = name => {
    const part = new THREE.Group();
    part.name = name;
    group.add(part);
    return part;
  };
  const front = sub('observation-window'), aft = sub('airlock');
  const sides = [sub('port-wall'), sub('starboard-wall')];
  const roof = sub('overhead'), fixture = sub(CLUB_OVERHEAD_FIXTURE);
  const vista = orbitalVista(THREE);
  group.add(vista);

  const unit = new THREE.BoxGeometry();
  const cylinder = new THREE.CylinderGeometry(1, 1, 1, 18);
  const standard = (color, roughness = .65, metalness = .12) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const lit = color => new THREE.MeshBasicMaterial({ color, toneMapped: false });
  const seam = standard(0x181e27), steel = standard(0x717782, .39, .47);
  const pale = standard(0x777a7e, .47, .31), gasket = standard(0x25282d);
  const bright = standard(0xc5cbd0, .29, .61), edge = lit(0x88919e);
  const ice = lit(0x82ddff), warm = lit(0xece6dd);
  const fabric = standard(0x44464d, .64, 0);
  const shadow = new THREE.MeshBasicMaterial({
    map: contactShadow, transparent: true, depthWrite: false, opacity: .85,
  });
  const pad = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const place = (part, geo, mat, x, y, z, w = 1, h = 1, d = 1) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    part.add(mesh);
    return mesh;
  };
  const box = (parent, ...args) => place(parent, unit, ...args);
  const disc = (parent, mat, x, y, z, radius, height) =>
    place(parent, cylinder, mat, x, y, z, radius, height, radius);
  const footprint = (part, x, z, w, d) => place(part, pad, shadow, x, floor + .003, z, w, 1, d);

  // Independent skin below the pocket baskets. The original legs, six
  // mouths and all simulation geometry remain in their original groups.
  const base = sub('graphite-plinth');
  const profile = new THREE.Shape();
  profile.moveTo(-.94, -1);
  for (const [x, z] of [[.94,-1], [1,-.89], [1,.89], [.94,1], [-.94,1], [-1,.89], [-1,-.89]]) {
    profile.lineTo(x, z);
  }
  profile.closePath();
  const body = new THREE.ExtrudeGeometry(profile, {
    depth: 1, bevelSize: .008, bevelThickness: .005, bevelSegments: 2,
  }).rotateX(-Math.PI / 2);
  const graphite = standard(0x242932, .62, .16);
  graphite.emissive.setHex(0x161a20);
  graphite.emissiveIntensity = .56;
  const trim = standard(0x98a2ad, .33, .55);
  trim.emissive.setHex(0x38414c);
  trim.emissiveIntensity = .51;
  place(base, body, trim, 0, floor + .004, 0, .988, .035, .989);
  place(base, body, graphite, 0, floor + .039, 0, 1, -floor - .314, 1);
  box(base, graphite, 0, -.248, 0, 1.94, .057, 1.58);
  group.userData.fitPlinth = (width, depth) => base.scale.set(width / 2, 1, depth / 2 + .084);

  // Four real, stepped hull layers: no transparent glass billboard in front
  // of the playfield. The vista is only exposed through these cutouts.
  for (const [x, inset, mat] of [[3.62, .066, gasket], [3.58, .046, bright],
    [3.55, .041, seam], [3.50, 0, pale]]) {
    const skin = new THREE.Shape();
    skin.moveTo(-3.27, floor); skin.lineTo(-3.27, 2.25);
    skin.lineTo(3.27, 2.25); skin.lineTo(3.27, floor); skin.closePath();
    for (const side of [-1, 0, 1]) skin.holes.push(port(THREE, side, inset));
    const sheet = new THREE.ExtrudeGeometry(skin, {
      depth: .022, bevelThickness: .009, bevelSize: .008, bevelSegments: 1, curveSegments: 4,
    }).rotateY(-Math.PI / 2);
    place(front, sheet, mat, x, 0, 0);
  }
  box(front, seam, 3.43, floor + .133, 0, .14, .266, 6.54);
  box(front, steel, 3.38, floor + .13, 0, .095, .17, 6.54);
  box(front, bright, 3.33, floor + .21, 0, .023, .012, 6.54);
  for (const sign of [-1, 1]) {
    box(front, warm, 3.32, floor + .075, sign * 1.57, .017, .018, .22);
    for (const [stile, height] of [[1.525, .28], [2.475, .06], [2.475, .95]]) {
      const z = sign * (stile - (height + .466) * .29);
      box(front, gasket, 3.455, height, z, .045, .206, .055).rotation.x = -sign * .282;
      box(front, ice, 3.429, height, z, .008, .137, .024).rotation.x = -sign * .282;
    }
    for (let row = 0; row < 6; row++) {
      const y = floor + .18 + row * .40;
      box(front, steel, 3.446, y, sign * (3.05 - .116 * row), .042, .392, .766);
      for (const z of [-.349, .349]) {
        box(front, seam, 3.422, y - .166, sign * (3.05 - .116 * row + z), .009, .011, .011);
      }
    }
  }

  // Split the two pendant blades around the scoreboard rather than
  // putting the brightest part of a lamp directly behind the numerals.
  for (const sign of [-1, 1]) {
    const z = sign * .765;
    box(fixture, seam, .36, .606, z, .20, .035, .36);
    box(fixture, bright, .255, .605, z, .014, .035, .36);
    box(fixture, edge, .247, .623, z, .004, .003, .352);
    box(fixture, warm, .36, .584, z, .198, .010, .34);
    box(fixture, warm, .251, .588, z, .009, .009, .34);
    disc(fixture, steel, .346, 1.426, z, .006, 1.63);
    disc(fixture, bright, .346, .632, z, .014, .023);
  }

  // The remaining walls give the player a coherent view when orbiting away
  // from Earth. A near-side cutaway never moves the player's chosen camera.
  for (const sign of [-1, 1]) {
    const wall = sides[sign < 0 ? 0 : 1];
    box(wall, seam, 0, .69, sign * 3.25, 7.1, 3.14, .06);
    for (let bay = -3; bay <= 3; bay++) {
      for (let row = 0; row < 4; row++) {
        const x = bay * 1.01;
        const y = floor + .41 + row * .78;
        box(wall, row === 1 ? steel : pale, x, y, sign * 3.208, 1.002, .770, .046);
        for (const end of [-1, 1]) {
          box(wall, seam, x + .46 * end, y - .345, sign * 3.18, .016, .016, .01);
        }
      }
      box(wall, gasket, bay * 1.01, floor + .10, sign * 3.15, 1.01, .20, .083);
      box(wall, warm, bay * 1.01, floor + .118, sign * 3.102, .97, .013, .015);
    }
    box(aft, pale, -3.528, .69, sign * 2.16, .12, 3.14, 2.28);
    box(aft, seam, -3.50, .69, sign * .51, .13, 3.14, 1.02);
    box(aft, steel, -3.42, .33, sign * .456, .08, 2.4, .892);
    box(aft, gasket, -3.375, .573, sign * .456, .026, .39, .62);
    box(aft, ice, -3.39, .18, sign * .96, .04, 1.98, .018);
    for (let i = 0; i < 4; i++) {
      box(aft, steel, -3.447, .68, sign * (1.24 + i * .55), .079, 3.14, .023);
    }
    box(roof, warm, 0, 2.17, sign * 1.954, 6.58, .014, .043);
  }
  box(roof, gasket, 0, 2.24, 0, 7.1, .11, 6.54);
  for (let i = -3; i <= 3; i++) box(roof, steel, i, 2.187, 0, .988, .016, 6.4);

  const puff = new THREE.SphereGeometry(1, 14, 9);
  // Superellipsoids hold a flat seat and a rounded, upholstered seam.
  const pos = puff.attributes.position;
  for (let i = 0; i < pos.count * 3; i++) {
    const value = pos.array[i];
    pos.array[i] = Math.sign(value) * Math.sqrt(Math.abs(value));
  }
  puff.computeVertexNormals();
  for (const sign of [-1, 1]) {
    const wall = sides[sign < 0 ? 0 : 1];
    const sofa = sign < 0, x = sofa ? 1.72 : 2.16, z = sign * 2.22;
    const w = sofa ? .92 : .445;
    footprint(wall, x, z, w * 3, 1.33);
    disc(wall, bright, x, floor + .12, z, .066, .24);
    if (!sofa) disc(wall, steel, x, floor + .024, z, .30, .048);
    else {
      box(wall, gasket, x, floor + .154, z, 1.62, .185, .59);
      box(wall, steel, x, floor + .059, z, 1.56, .035, .55);
      for (const side of [-1, 1]) {
        const cushion = place(wall, puff, side < 0 ? steel : gasket, x + .51 * side,
          floor + .615, z + .047, .179, .169, .076);
        cushion.rotation.set(-.23, .16 * side, .14 * side);
      }
    }
    place(wall, puff, gasket, x, floor + .30, z, w, .098, .39);
    place(wall, puff, fabric, x, floor + .388, z - sign * .044, w * .86, .085, .307);
    place(wall, puff, fabric, x, floor + .622, z + sign * .254, w, .315, .098)
      .rotation.x = sign * .21;
    for (const arm of [-1, 1]) {
      place(wall, puff, fabric, x + arm * (w - .065), floor + .45, z, .082, .171, .36)
        .rotation.x = -sign * .21;
    }
    const tx = sofa ? 1.11 : 2.695, tz = sign * 1.59;
    footprint(wall, tx, tz, .8, .65);
    disc(wall, steel, tx, floor + .193, tz, .122, .386);
    disc(wall, bright, tx, floor + .394, tz, .201, .021);
    if (sofa) {
      disc(wall, seam, tx, floor + .425, tz, .044, .045);
      disc(wall, warm, tx, floor + .50, tz, .046, .105);
    }
  }

  const finishes = {
    lit: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
    alloy: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .42, metalness: .4 }),
    matte: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .69, metalness: .08 }),
  };
  for (const part of [front, aft, ...sides, roof, fixture]) batch(THREE, part, finishes);
  group.userData.setEye = eye => {
    vista.position.copy(eye);
    front.visible = eye.x < 3.30;
    aft.visible = eye.x > -3.31;
    sides[0].visible = eye.z > -1.22;
    sides[1].visible = eye.z < 1.22;
    roof.visible = eye.y < 2.12;
  };
  return group;
}

export function deckTexture(THREE) {
  const size = 256;
  const data = new Uint8Array(size * size * 4);
  let seed = 1774;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    seed = Math.imul(seed, 1664525) + 1013904223;
    const line = x === 0 || y === 0 ? -22 : x === 1 || y === 1 ? 6 : 0;
    const shade = 75 + line + (seed >>> 28) * .56;
    const i = (y * size + x) * 4;
    data.set([shade - 4, shade - 2, shade + 1, 255], i);
  }
  const map = new THREE.DataTexture(data, size, size);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(18.45, 28);
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}
