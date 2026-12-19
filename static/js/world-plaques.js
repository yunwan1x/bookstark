import * as T from '../vendor/three/0.185.1/three.module.min.js';

const english = document.documentElement.lang.startsWith('en');

// gen_world_plaques.py exports one indexed triangle primitive per name. Read
// only this fixed layout, without loading a general-purpose model importer.
async function loadLettering() {
    const url = english ? document.body.dataset.plaquesEn : document.body.dataset.plaquesZh;
    const response = await fetch(url);
    if (!response.ok) throw Error('Cannot load village lettering: ' + response.status);
    const data = await response.arrayBuffer();
    const header = new DataView(data);
    if (header.getUint32(0, true) !== 0x46546c67 || header.getUint32(4, true) !== 2)
        throw Error('Expected GLB 2');
    const size = header.getUint32(12, true);
    const gltf = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 20, size)));
    const start = 28 + size;
    function attribute(id, type, ArrayType, components) {
        const a = gltf.accessors[id],
            view = gltf.bufferViews[a.bufferView];
        if (a.componentType !== type || view.byteStride) throw Error('Unexpected plaque layout');
        const offset = start + (view.byteOffset || 0) + (a.byteOffset || 0);
        return new T.BufferAttribute(new ArrayType(data, offset, a.count * components), components);
    }
    const meshes = new Map();
    for (const {
        name,
        primitives: [part],
    } of gltf.meshes) {
        const geometry = new T.BufferGeometry();
        const pos = attribute(part.attributes.POSITION, 5126, Float32Array, 3);
        geometry.setAttribute('position', pos);
        geometry.setIndex(attribute(part.indices, 5125, Uint32Array, 1));
        geometry.computeBoundingBox();
        const colors = new Float32Array(pos.count * 3);
        const shade = new T.Color(),
            light = new T.Color(0xfff8cf);
        for (let i = 0; i < pos.count; i++) {
            const z = pos.getZ(i);
            if (z < 0) shade.setHex(0x714016);
            else if (z < 0.02) shade.setHex(0xe99021);
            else shade.setHex(0xffd577).lerp(light, 0.5 + pos.getY(i));
            shade.toArray(colors, i * 3);
        }
        geometry.setAttribute('color', new T.BufferAttribute(colors, 3));
        meshes.set(name, geometry);
    }
    return meshes;
}

const lettering = await loadLettering();
const brass = new T.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    roughness: 0.56,
    metalness: 0.18,
    emissive: 0x623604,
});
const wood = new T.MeshLambertMaterial({ vertexColors: true });

function panel(w, h, finish) {
    // Horizontal grain and a lighter upper edge, baked into the vertices.
    const geometry = new T.PlaneGeometry(w, h, 8, 24);
    const positions = geometry.attributes.position;
    const colors = new Float32Array(positions.count * 3);
    const top = new T.Color(finish[0]),
        bottom = new T.Color(finish[1]),
        tint = new T.Color();
    for (let i = 0; i < positions.count; i++) {
        const y = positions.getY(i) / h + 0.5;
        const grain = 0.95 + 0.09 * Math.sin(93 * y + positions.getX(i) * 2);
        tint.copy(bottom)
            .lerp(top, y)
            .multiplyScalar(grain)
            .toArray(colors, i * 3);
    }
    geometry.setAttribute('color', new T.BufferAttribute(colors, 3));
    return new T.Mesh(geometry, wood);
}

// Block Y is the bottom, but the plaque and its keyboard target use the centre.
export function plaque(b, x, y, z, w, h, cn, en, green = false, finish = null) {
    const label = english ? en : cn;
    const face = panel(w, h, finish || (green ? [0x136753, 0x04342e] : [0x823a12, 0x351408]));
    face.position.set(x, y, z + 0.15);
    face.name = 'plaque:' + label;
    b.group.add(face);

    const letters = new T.Mesh(lettering.get(label), brass);
    const size = letters.geometry.boundingBox.getSize(new T.Vector3());
    const width = w * (finish ? 0.55 : 0.85);
    const height = Math.min(h * 0.71, ((width * size.y) / size.x) * 1.17);
    const depth = Math.min(0.066, h * 0.075);
    letters.scale.set(Math.min(height / size.y, width / size.x), height / size.y, depth / size.z);
    letters.position.z = depth / 2;
    face.add(letters);

    // Stepped walnut backing doubles as the building's solid raycast target.
    b(x, y - h / 2 - 0.086, z, w + 0.17, h + 0.172, 0.26, 0x50230f);
    const trim = Math.min(0.046, h * 0.057);
    for (const s of [-1, 1]) {
        b(
            x,
            y + (s * (h + trim)) / 2 - trim / 2,
            z + 0.137,
            w + 2 * trim,
            trim,
            0.068,
            s > 0 ? 0xffbf55 : 0xc97523,
        );
        b(x + (s * (w + trim)) / 2, y - h / 2, z + 0.137, trim, h, 0.068, 0xdb8e32);
        for (const t of [-1, 1]) {
            const u = x + s * (w / 2 - 0.013),
                v = y + t * (h / 2 - 0.013);
            b(u, v - 0.055, z + 0.17, 0.11, 0.11, 0.055, 0x9b5018);
            b(u, v - 0.03, z + 0.21, 0.06, 0.06, 0.038, 0xffd474, Math.PI / 4);
        }
        if (finish) {
            const u = x + s * w * 0.37;
            b(u, y - 0.014, z + 0.17, w * 0.17, 0.028, 0.034, 0xcc7d2a);
            b(u, y - 0.064, z + 0.19, 0.128, 0.128, 0.05, 0xffd170, Math.PI / 4);
        }
    }
    return face;
}
