import * as T from 'three'
import { GLTFLoader } from '../../vendor-local/examples/jsm/loaders/GLTFLoader.js'

const yaw = { '-Z': 0, '+Z': Math.PI, '-X': -Math.PI / 2, '+X': Math.PI / 2 }
const dataURI = /^data:(?:image\/(?:jpeg|png|webp|avif)|application\/(?:octet-stream|gltf-buffer));base64,/i
const external = '请选择自含式 GLB，贴图和几何数据必须内嵌在文件里。'

// Inspect the JSON chunk first. GLTFLoader can otherwise silently drop a
// missing texture and return a partially loaded model.
function checkGLB(buffer) {
  const invalid = '文件不是有效的 GLB 2.0 车模。'
  const v = new DataView(buffer)
  const number = offset => v.getUint32(offset, true)
  if (v.byteLength < 24 || number(0) !== 0x46546c67 || number(4) !== 2 ||
      number(8) !== v.byteLength || number(16) !== 0x4e4f534a) throw Error(invalid)
  const end = 20 + number(12)
  if (end > v.byteLength || end % 4) throw Error(invalid)
  // No extra JSON chunk may supersede the one checked below.
  if (end !== v.byteLength && (end + 8 > v.byteLength || number(end + 4) !== 0x004e4942 ||
      end + 8 + number(end) !== v.byteLength)) throw Error(invalid)
  let gltf
  try {
    gltf = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, end - 20)))
  } catch { throw Error(invalid) }
  if (gltf?.asset?.version !== '2.0' || !gltf.meshes?.length) throw Error(invalid)
  for (const ref of [...(gltf.buffers || []), ...(gltf.images || [])]) {
    if (ref.uri !== undefined && (typeof ref.uri !== 'string' || !dataURI.test(ref.uri))) throw Error(external)
  }
  const compression = (gltf.extensionsRequired || []).find(s => /draco|meshopt|basisu/i.test(s))
  if (compression) throw Error('请重新导出不使用 Draco、Meshopt 和 KTX2 压缩的 GLB。')
}

const vec = () => new T.Vector3()
function metrics(box) {
  return { box, center: box.getCenter(vec()), size: box.getSize(vec()) }
}

// Use actual vertices. Rotating the eight corners of a node's local AABB
// overestimates the dimensions of wheels, wing mirrors and sloped glass.
function partsOf(scene, angle) {
  const rotation = new T.Matrix4().makeRotationY(angle)
  const parts = []
  scene.updateMatrixWorld(true)
  scene.traverseVisible(node => {
    if (!node.isMesh || !node.geometry.attributes.position) return
    let geometry = node.geometry
    if (node.isSkinnedMesh || node.morphTargetInfluences?.some(v => v !== 0)) {
      // A local vehicle uses the authored pose. Flatten skin and morph weights.
      geometry = geometry.clone()
      const pos = geometry.attributes.position, p = vec()
      for (let i = 0; i < pos.count; i++) {
        node.getVertexPosition(i, p)
        pos.setXYZ(i, p.x, p.y, p.z)
      }
      geometry.morphAttributes = {}
      geometry.computeVertexNormals()
      geometry.boundingBox = geometry.boundingSphere = null
    }
    const pos = geometry.attributes.position
    for (let k = 0; k < (node.isInstancedMesh ? node.count : 1); k++) {
      const matrix = new T.Matrix4().multiplyMatrices(rotation, node.matrixWorld)
      if (node.isInstancedMesh) {
        const instance = new T.Matrix4()
        node.getMatrixAt(k, instance)
        matrix.multiply(instance)
      }
      const box = new T.Box3(), p = vec()
      for (let i = 0; i < pos.count; i++) box.expandByPoint(p.fromBufferAttribute(pos, i).applyMatrix4(matrix))
      if (box.isEmpty()) continue
      const label = node.name + ' ' + node.material.name
      const size = box.getSize(vec())
      if (/shadow|groundplane|阴影|地面/i.test(label) && size.y < .1 * Math.max(size.x, size.z)) continue
      parts.push({ name: node.name, geometry, material: node.material, matrix, ...metrics(box) })
    }
  })
  // Some configurators bake an unnamed shadow rectangle into the GLB.
  const bounds = new T.Box3()
  for (const part of parts) bounds.union(part.box)
  const size = bounds.getSize(vec())
  return parts.filter(p => !(p.box.max.y <= bounds.min.y + size.y * .025 &&
    p.size.x > size.x * .55 && p.size.z > size.z * .55))
}

function dimensions(parts) {
  const box = new T.Box3()
  for (const part of parts) box.union(part.box)
  const { center, size } = metrics(box)
  if (![size.x, size.y, size.z].every(n => Number.isFinite(n) && n > 0))
    throw Error('没有找到完整的立体车身，请检查模型的可见网格。')
  // Estimate the body width across the lower doors and fenders. A separate
  // mirror mesh is not required. Limit how much an unusual body can expand.
  const body = new T.Box3(), p = vec()
  for (const {geometry, matrix} of parts) {
    const pos = geometry.attributes.position
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i).applyMatrix4(matrix)
      const y = (p.y - box.min.y) / size.y
      if (y > .09 && y < .53) body.expandByPoint(p)
    }
  }
  const width = body.getSize(vec()).x
  if (width >= size.x * .80) {
    size.x = width
    center.x = body.getCenter(vec()).x
  }
  center.y = box.min.y
  return { center, size }
}

// Some exporters merge all four tyres into one primitive. Split only when
// every triangle stays within its quadrant, all occupied quadrants fit within
// wheel-sized volumes, and the mesh stays clear of both body centre planes.
function splitWheels(part, frame) {
  const { size: s, center: c } = frame
  const { matrix, geometry: g, size, box } = part
  if (box.max.y - c.y > s.y * .62 || size.y < s.y * .12 ||
      (size.z < s.z * .45 && size.x < s.x * .55) || g.groups.length ||
      Object.keys(g.morphAttributes).length) return [part]
  const pos = g.attributes.position, region = new Uint8Array(pos.count)
  const bins = Array.from({length:4}, () => ({box:new T.Box3(), ids:new Map(), indices:[]}))
  const p = vec()
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i).applyMatrix4(matrix)
    if (Math.abs(p.x-c.x) < s.x*.18 || Math.abs(p.z-c.z) < s.z*.09) return [part]
    region[i] = (p.x > c.x ? 1 : 0) + (p.z > c.z ? 2 : 0)
    bins[region[i]].box.expandByPoint(p)
  }
  const used = bins.filter(b => !b.box.isEmpty())
  for (const b of used) {
    const d = b.box.getSize(vec())
    if (d.x > s.x*.27 || d.z > s.z*.26 || d.y > s.y*.62) return [part]
  }
  const index = g.index?.array
  for (let i = 0; i < (index?.length ?? pos.count); i++) {
    const id = index ? index[i] : i
    if (i % 3 && region[id] !== region[index ? index[i-1] : i-1]) return [part]
    const b = bins[region[id]]
    if (!b.ids.has(id)) b.ids.set(id, b.ids.size)
    b.indices.push(b.ids.get(id))
  }
  return used.filter(b => b.indices.length).map(b => {
    const geometry = new T.BufferGeometry()
    for (const [name, attr] of Object.entries(g.attributes)) {
      const values = new attr.array.constructor(b.ids.size * attr.itemSize)
      const a = new T.BufferAttribute(values, attr.itemSize, attr.normalized)
      for (const [old, current] of b.ids)
        for (let j = 0; j < attr.itemSize; j++) a.setComponent(current, j, attr.getComponent(old, j))
      geometry.setAttribute(name, a)
    }
    geometry.setIndex(b.indices)
    return {...part, geometry, ...metrics(b.box)}
  })
}

// Choose the outer tyre by ground contact and shape, including nameless
// meshes. Spokes, lug nuts, discs and callipers follow the same pivot.
function findAxle(parts, {center:c, size:s}) {
  const candidates = parts.filter(({box, center:p, size:d}) =>
    p.z < c.z - s.z*.11 && Math.abs(p.x - c.x) > s.x*.25 &&
    box.min.y < c.y + s.y*.055 && d.y > s.y*.20 && d.y < s.y*.63 &&
    d.y > d.z*.77 && d.y < d.z*1.26 && d.z < s.z*.26 &&
    d.x > s.x*.025 && d.x < s.x*.27)
  candidates.sort((a,b) => b.size.y - a.size.y)
  for (const left of candidates) {
    if (left.center.x >= c.x) continue
    const right = candidates.find(r => r.center.x > c.x &&
      Math.abs(r.center.z-left.center.z) < s.z*.035 &&
      Math.abs(r.center.x+left.center.x-2*c.x) < s.x*.07 &&
      Math.abs(r.size.y-left.size.y) < s.y*.055)
    if (right) return [left, right]
  }
  return []
}

function assemble(scene, car, angle) {
  const parts = partsOf(scene, angle)
  const frame = dimensions(parts)
  const {center:c, size:s} = frame
  const normalize = new T.Matrix4().makeScale(car.w/s.x, car.h/s.y, car.l/s.z)
    .multiply(new T.Matrix4().makeTranslation(-c.x, -c.y, -c.z))
  const components = parts.flatMap(p => splitWheels(p, frame))
  const axle = findAxle(components, frame)
  const group = new T.Group(), left = new T.Group(), right = new T.Group()
  group.add(left, right)
  group.userData = { left, right, staticWheels: !axle.length,
    dimensions: { w:car.w, l:car.l, h:car.h } }
  const wheels = axle.map((wheel,i) => {
    const pivot = i ? right : left
    pivot.position.copy(wheel.center).applyMatrix4(normalize)
    const margin = vec().set(s.x*.052, s.y*.017, s.z*.009)
    return {pivot, box:wheel.box.clone().expandByVector(margin)}
  })
  for (const part of components) {
    const mesh = new T.Mesh(part.geometry, part.material)
    mesh.name = part.name
    // Keeping the full affine transform avoids shear and handedness errors
    // on mirrored glTF nodes after non-uniform scaling to real car dimensions.
    mesh.matrixAutoUpdate = false
    mesh.matrix.multiplyMatrices(normalize, part.matrix)
    const parent = wheels.find(w => w.box.containsBox(part.box))?.pivot ?? group
    if (parent !== group) {
      const {x,y,z} = parent.position
      mesh.matrix.premultiply(new T.Matrix4().makeTranslation(-x,-y,-z))
    }
    parent.add(mesh)
  }
  group.updateMatrixWorld(true)
  return group
}

export async function loadLocal(file, car, direction = '-Z') {
  if (!Object.hasOwn(yaw, direction)) throw Error('请指定模型的车头朝向。')
  if (![car.w, car.l, car.h].every(n => Number.isFinite(n) && n > 0)) throw Error('请先设置有效的车长、车宽和车高。')
  const buffer = await file.arrayBuffer()
  checkGLB(buffer)
  const manager = new T.LoadingManager()
  manager.setURLModifier(url => {
    if (url.startsWith('blob:') || dataURI.test(url)) return url
    throw Error(external)
  })
  const loader = new GLTFLoader(manager)
  let model
  try {
    model = await loader.parseAsync(buffer, '')
  } catch {
    throw Error('无法解析车模，请导出带内嵌贴图的未压缩 GLB 2.0 文件。')
  }
  const group = assemble(model.scene, car, yaw[direction])
  // Match a re-imported model by contents and orientation, without saving
  // names, paths or mesh data. UUID fallback limits matches to this session.
  if (globalThis.crypto?.subtle) {
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', buffer))
    group.userData.markId = direction + ':' + Array.from(hash, x => x.toString(16).padStart(2, '0')).join('')
  }
  return group
}
