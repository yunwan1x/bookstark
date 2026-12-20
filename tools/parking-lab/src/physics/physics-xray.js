import * as T from 'three'
import {curvature, innerRadii, turnArcs} from './physics.js'

const PI = Math.PI

function localToWorld(pose, lx, lz) {
  const c = Math.cos(pose.yaw || 0), s = Math.sin(pose.yaw || 0)
  return [pose.x + c * lx - s * lz, pose.z + s * lx + c * lz]
}

function makeIcrTag() {
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  c.width = 256; c.height = 96
  const g = c.getContext('2d')
  g.fillStyle = 'rgba(10, 22, 20, 0.86)'
  g.beginPath(); g.roundRect(6, 10, 244, 76, 22); g.fill()
  g.strokeStyle = '#84f1cb'; g.lineWidth = 4
  g.stroke()
  g.fillStyle = '#eafff7'
  g.font = '700 38px Arial,"PingFang SC","Microsoft YaHei",sans-serif'
  g.textAlign = 'center'; g.textBaseline = 'middle'
  g.fillText('ICR 瞬心', 128, 49)
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  const mesh = new T.Mesh(
    new T.PlaneGeometry(1.45, 0.54),
    new T.MeshBasicMaterial({map: tex, transparent: true, depthWrite: false, depthTest: false})
  )
  mesh.rotation.x = -PI / 2
  mesh.position.set(0, 0.02, 0.68)
  mesh.renderOrder = 22
  return mesh
}

export function makePhysicsXray(scene) {
  const group = new T.Group()
  group.visible = false
  group.renderOrder = 16
  scene.add(group)

  const mats = []
  const trackMat = m => { mats.push(m); return m }

  // 1. Single ICR marker (glow ring + solid mint center dot + top-down label)
  const icrGroup = new T.Group()
  const icrHalo = new T.Mesh(
    new T.CircleGeometry(0.42, 28),
    trackMat(new T.MeshBasicMaterial({color: 0x84f1cb, side: T.DoubleSide, transparent: true, opacity: 0.22, depthWrite: false}))
  )
  icrHalo.rotation.x = -PI / 2; icrHalo.renderOrder = 19
  const icrRing = new T.Mesh(
    new T.RingGeometry(0.20, 0.34, 28),
    trackMat(new T.MeshBasicMaterial({color: 0x84f1cb, side: T.DoubleSide, transparent: true, opacity: 0.96, depthWrite: false}))
  )
  icrRing.rotation.x = -PI / 2; icrRing.renderOrder = 20
  const icrDot = new T.Mesh(
    new T.CircleGeometry(0.13, 20),
    trackMat(new T.MeshBasicMaterial({color: 0xeafff7, side: T.DoubleSide, depthWrite: false}))
  )
  icrDot.rotation.x = -PI / 2; icrDot.renderOrder = 21
  const icrTag = makeIcrTag()
  icrGroup.add(icrHalo, icrRing, icrDot)
  if (icrTag) icrGroup.add(icrTag)
  icrGroup.position.y = 0.045
  group.add(icrGroup)

  // 2. Three wheel-axis perpendicular lines converging strictly to the single ICR dot
  const rayPos = new T.BufferAttribute(new Float32Array(6 * 3), 3)
  const rayGeo = new T.BufferGeometry()
  rayGeo.setAttribute('position', rayPos)
  const rays = new T.LineSegments(
    rayGeo,
    trackMat(new T.LineBasicMaterial({color: 0x84f1cb, transparent: true, opacity: 0.85, depthWrite: false}))
  )
  rays.renderOrder = 18
  // These small buffers are rewritten in world space each frame. Their
  // first bounding sphere becomes stale on a turn or a switch of lock.
  rays.frustumCulled = false
  group.add(rays)

  // 3. Coral-red Inner-Wheel Difference ribbon (between rear-inner & front-inner tire arcs)
  const SEGS = 48
  const ribbonPos = new T.BufferAttribute(new Float32Array((SEGS + 1) * 2 * 3), 3)
  const ribbonIdx = []
  for (let i = 0; i < SEGS; i++) {
    const a = i * 2, b = a + 1, c = a + 2, d = a + 3
    ribbonIdx.push(a, b, c, c, b, d)
  }
  const ribbonGeo = new T.BufferGeometry()
  ribbonGeo.setAttribute('position', ribbonPos)
  ribbonGeo.setIndex(ribbonIdx)
  const innerRibbon = new T.Mesh(
    ribbonGeo,
    trackMat(new T.MeshBasicMaterial({color: 0xff6b6b, side: T.DoubleSide, transparent: true, opacity: 0.36, depthWrite: false}))
  )
  innerRibbon.renderOrder = 16
  innerRibbon.frustumCulled = false
  group.add(innerRibbon)

  // Ribbon inner/outer border arcs + Amber front-outer swing arc + Mint rear-axle arc
  function makeArcLine(color, width) {
    const pos = new T.BufferAttribute(new Float32Array((SEGS + 1) * 2 * 3), 3)
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', pos)
    geo.setIndex(ribbonIdx)
    const mesh = new T.Mesh(
      geo,
      trackMat(new T.MeshBasicMaterial({color, side: T.DoubleSide, transparent: true, opacity: 0.94, depthWrite: false}))
    )
    mesh.renderOrder = 17
    mesh.frustumCulled = false
    group.add(mesh)
    return (cx, cz, radius, a0, a1, y = 0.036) => {
      const hw = width * 0.5
      for (let i = 0; i <= SEGS; i++) {
        const a = a0 + (a1 - a0) * (i / SEGS)
        const ca = Math.cos(a), sa = Math.sin(a)
        pos.setXYZ(i * 2,     cx + ca * Math.max(0.05, radius - hw), y, cz + sa * Math.max(0.05, radius - hw))
        pos.setXYZ(i * 2 + 1, cx + ca * (radius + hw),               y, cz + sa * (radius + hw))
      }
      pos.needsUpdate = true
    }
  }

  const drawRearArc = makeArcLine(0x84f1cb, 0.075)
  const drawSwingArc = makeArcLine(0xffad30, 0.095)
  const drawInnerEdgeA = makeArcLine(0xff7d7d, 0.058)
  const drawInnerEdgeB = makeArcLine(0xff7d7d, 0.058)

  function update(show, s, car, through = false) {
    if (!show || !s || !car) { group.visible = false; return false }
    const k = curvature(car, s.wheel)
    if (Math.abs(k) < 1e-4) { group.visible = false; return false }
    group.visible = true
    // In top-down ortho view, render X-Ray through walls/obstacles so the single ICR & rays are always legible!
    for (const m of mats) m.depthTest = !through
    if (icrTag) icrTag.visible = !!through
    const pose = s.pose
    const R = 1 / k
    const sign = Math.sign(R), absR = Math.abs(R)
    const dir = Math.sign(s.v) || (s.gear === 'R' ? -1 : 1)
    const rearZ = car.l / 2 - car.rear
    const frontZ = rearZ - car.wb

    const [ix, iz] = localToWorld(pose, R, rearZ)
    const [rx, rz] = localToWorld(pose, 0, rearZ)
    const [flx, flz] = localToWorld(pose, -car.track / 2, frontZ)
    const [frx, frz] = localToWorld(pose,  car.track / 2, frontZ)

    icrGroup.position.set(ix, 0.045, iz)

    // Three wheel normal rays to single ICR
    const yRay = 0.042
    rayPos.setXYZ(0, rx,  yRay, rz);  rayPos.setXYZ(1, ix, yRay, iz)
    rayPos.setXYZ(2, flx, yRay, flz); rayPos.setXYZ(3, ix, yRay, iz)
    rayPos.setXYZ(4, frx, yRay, frz); rayPos.setXYZ(5, ix, yRay, iz)
    rayPos.needsUpdate = true

    // Arcs centered at single ICR
    const baseA = Math.atan2(rz - iz, rx - ix)
    const {sweep, start:a0, end:a1} = turnArcs(car, R, baseA, dir)
    const {rear:rRearIn, front:rFrontIn} = innerRadii(car, absR)

    for (let i = 0; i <= SEGS; i++) {
      const a = a0 + (a1 - a0) * (i / SEGS)
      const ca = Math.cos(a), sa = Math.sin(a)
      ribbonPos.setXYZ(i * 2,     ix + ca * rRearIn,  0.030, iz + sa * rRearIn)
      ribbonPos.setXYZ(i * 2 + 1, ix + ca * rFrontIn, 0.030, iz + sa * rFrontIn)
    }
    ribbonPos.needsUpdate = true
    drawInnerEdgeA(ix, iz, rRearIn, a0, a1, 0.035)
    drawInnerEdgeB(ix, iz, rFrontIn, a0, a1, 0.035)
    drawRearArc(ix, iz, absR, baseA, baseA + sweep, 0.038)

    // Front outer corner swing arc (amber)
    const [ox, oz] = localToWorld(pose, -sign * car.w / 2, -car.l / 2)
    const rOut = Math.hypot(ox - ix, oz - iz)
    const aOut = Math.atan2(oz - iz, ox - ix)
    drawSwingArc(ix, iz, rOut, aOut, aOut + sweep, 0.040)
    return true
  }

  return {group, update}
}
