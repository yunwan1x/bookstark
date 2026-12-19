import * as T from 'three'
import {makeCornerMirror} from '../../mirrors/corner-mirror.js'
import {courtyard} from './courtyard.js'
import {streetGarden} from './street-garden.js'
import {streetExtension} from './street-extension.js'
import {skyVault} from '../../rendering/sky-vault.js'
import {streetSurface} from './street-surface.js'
import {block} from './street-kit.js'
import {worldLight} from '../../rendering/world-light.js'
import {buildUrbanBuildings} from './outdoor-buildings.js'

const PI = Math.PI

function makeCanvasTex(w, h, paint, {srgb = true, repeatX = 1, repeatY = 1, aniso = 16} = {}) {
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  const g = c.getContext('2d')
  paint(g, w, h)
  const tex = new T.CanvasTexture(c)
  if (srgb) tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = aniso
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = tex.wrapT = T.RepeatWrapping
    tex.repeat.set(repeatX, repeatY)
  }
  return tex
}

// Mirror-tile real bundled photographic grain textures without visible seams.
function bollardTexture() {
  return makeCanvasTex(256, 512, (c, w, h) => {
    c.fillStyle = '#edb726'
    c.fillRect(0, 0, w, h)
    c.fillStyle = '#191f24'
    for (const y of [82, 232, 384]) c.fillRect(0, y, w, 66)
    // Specular metallic sheen band + realistic base scuffs
    const g = c.createLinearGradient(0, h * 0.82, 0, h)
    g.addColorStop(0, 'rgba(20,22,20,0)'); g.addColorStop(1, 'rgba(20,22,20,0.45)')
    c.fillStyle = g; c.fillRect(0, h * 0.82, w, h * 0.18)
    c.fillStyle = 'rgba(255,255,255,0.28)'; c.fillRect(0, 0, w, 24)
  })
}

// Photorealistic Sunlit Chinese Residential Apartment Facade PBR (Stucco + Reflective Glass Windows!)
function makeTargetOverlay(layout) {
  const b = layout.target
  const parallel = Math.abs(Math.cos(b.yaw)) < 0.01
  const w = parallel ? b.l : b.w, l = parallel ? b.w : b.l
  const tex = makeCanvasTex(512, 512, (c, W, H) => {
    c.fillStyle = 'rgba(56,232,170,0.16)'
    c.fillRect(0, 0, W, H)
    c.strokeStyle = '#7bf0c8'
    c.lineWidth = 14
    if (b.exit) c.setLineDash([40, 22])
    c.strokeRect(10, 10, W - 20, H - 20)
    c.setLineDash([])
    c.fillStyle = '#eafff8'
    c.font = '700 88px Arial,"PingFang SC","Microsoft YaHei",sans-serif'
    c.textAlign = 'center'; c.textBaseline = 'middle'
    c.fillText(b.exit ? (b.id || '驶出') : 'P', W / 2, H / 2)
  })
  const mesh = new T.Mesh(
    new T.PlaneGeometry(w, l),
    new T.MeshBasicMaterial({map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1})
  )
  mesh.name = 'target'
  mesh.rotation.x = -PI / 2
  mesh.position.set(b.x, 0.018, b.z)
  return mesh
}

function buildScooter(d, group) {
  const root = new T.Group()
  root.position.set(d.x, 0, d.z)
  root.rotation.y = -(d.yaw || 0)
  const bodyMat = new T.MeshStandardMaterial({color: 0x3b4d5c, roughness: 0.28, metalness: 0.25})
  const accentMat = new T.MeshStandardMaterial({color: 0xe2e7ea, roughness: 0.24, metalness: 0.15})
  const rubberMat = new T.MeshStandardMaterial({color: 0x1a1e22, roughness: 0.88, metalness: 0.04})
  const chromeMat = new T.MeshStandardMaterial({color: 0xd0d6dc, roughness: 0.16, metalness: 0.90})
  const seatMat = new T.MeshStandardMaterial({color: 0x262321, roughness: 0.72, metalness: 0.05})
  const lampMat = new T.MeshStandardMaterial({color: 0xf4f8ff, roughness: 0.10, metalness: 0.1, emissive: 0x222a30})
  const tailMat = new T.MeshStandardMaterial({color: 0xb81d18, roughness: 0.22, metalness: 0.1})

  const cluster = d.w > 1.8 && d.l > 1.0
  const slots = cluster ? [[-0.65, 0], [0.55, 0.08]] : [[0, 0]]
  for (const [sx, sz] of slots) {
    const s = new T.Group()
    s.position.set(sx, 0, sz)
    if (cluster) s.rotation.y = 0.14 * (sx < 0 ? 1 : -1)
    // Wheels + alloy hubs
    for (const wz of [-0.52, 0.52]) {
      const wh = new T.Mesh(new T.CylinderGeometry(0.22, 0.22, 0.10, 16), rubberMat)
      wh.rotation.z = PI / 2; wh.position.set(0, 0.22, wz); s.add(wh)
      const hub = new T.Mesh(new T.CylinderGeometry(0.11, 0.11, 0.105, 12), chromeMat)
      hub.rotation.z = PI / 2; hub.position.set(0, 0.22, wz); s.add(hub)
    }
    // Lower deck, rear fairing, leather saddle, front apron & mudguard
    const deck = new T.Mesh(new T.BoxGeometry(0.36, 0.16, 0.96), bodyMat)
    deck.position.set(0, 0.28, 0); s.add(deck)
    const rear = new T.Mesh(new T.BoxGeometry(0.42, 0.34, 0.58), accentMat)
    rear.position.set(0, 0.52, 0.30); s.add(rear)
    const saddle = new T.Mesh(new T.BoxGeometry(0.34, 0.11, 0.48), seatMat)
    saddle.position.set(0, 0.72, 0.22); s.add(saddle)
    const shield = new T.Mesh(new T.BoxGeometry(0.40, 0.62, 0.22), accentMat)
    shield.position.set(0, 0.62, -0.42); s.add(shield)
    const lamp = new T.Mesh(new T.BoxGeometry(0.20, 0.10, 0.04), lampMat)
    lamp.position.set(0, 0.84, -0.53); s.add(lamp)
    const tail = new T.Mesh(new T.BoxGeometry(0.18, 0.08, 0.04), tailMat)
    tail.position.set(0, 0.60, 0.60); s.add(tail)
    // Chrome forks + handlebars + mirror stalks
    for (const fx of [-0.10, 0.10]) {
      const fork = new T.Mesh(new T.CylinderGeometry(0.018, 0.018, 0.44, 8), chromeMat)
      fork.position.set(fx, 0.38, -0.49); fork.rotation.x = 0.22; s.add(fork)
    }
    const bar = new T.Mesh(new T.CylinderGeometry(0.022, 0.022, 0.64, 10), rubberMat)
    bar.rotation.z = PI / 2; bar.position.set(0, 0.98, -0.43); s.add(bar)
    for (const mx of [-0.24, 0.24]) {
      const stalk = new T.Mesh(new T.CylinderGeometry(0.008, 0.008, 0.16, 6), chromeMat)
      stalk.position.set(mx, 1.06, -0.43); stalk.rotation.z = -mx * 0.7; s.add(stalk)
      const mir = new T.Mesh(new T.BoxGeometry(0.09, 0.055, 0.025), rubberMat)
      mir.position.set(mx * 1.22, 1.13, -0.43); s.add(mir)
    }
    // Top box
    const box = new T.Mesh(new T.BoxGeometry(0.36, 0.28, 0.34), bodyMat)
    box.position.set(0, 0.86, 0.58); s.add(box)
    root.add(s)
  }
  root.traverse(o => {
    if (o.isMesh) {
      o.castShadow = true; o.receiveShadow = true
      o.userData.sensorLabel = d.name
    }
  })
  group.add(root)
}

function buildStreetLamp(x, z, armDir, metalMat, parent) {
  const g = new T.Group()
  g.position.set(x, .149, z)
  g.rotation.y=-PI*.5
  const pole = new T.Mesh(new T.CylinderGeometry(0.055, 0.09, 6.2, 10), metalMat)
  pole.position.y = 3.1; pole.castShadow = true; g.add(pole)
  const arm = new T.Mesh(new T.CylinderGeometry(0.032, 0.042, 1.45, 8), metalMat)
  arm.rotation.z = PI / 2 - 0.18 * armDir
  arm.position.set(0.68 * armDir, 6.08, 0); g.add(arm)
  const head = new T.Mesh(new T.BoxGeometry(0.46, 0.10, 0.22), new T.MeshStandardMaterial({color: 0x3b4248, roughness: 0.4, metalness: 0.6}))
  head.position.set(1.36 * armDir, 6.18, 0); g.add(head)
  parent.add(g)
}

export function buildOutdoor(scene, layout, textures) {
  const root = new T.Group()
  root.name = 'outdoorWorld'
  const ceiling = new T.Group()
  ceiling.name = 'ceiling'
  root.add(ceiling)
  scene.add(root)

  // Real-time golden-afternoon directional sun with 2048x2048 PCF soft shadows + cool sky/warm ground fill
  const hemi = new T.HemisphereLight(0xa8ceff, 0x766c5e, 0.88)
  const sun = new T.DirectionalLight(0xfff1d6, 2.35)
  sun.position.copy(worldLight.sunDirW.value).multiplyScalar(38)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.camera.left = -25
  sun.shadow.camera.right = 25
  sun.shadow.camera.top = 14
  sun.shadow.camera.bottom = -14
  sun.shadow.camera.near = 4
  sun.shadow.camera.far = 85
  sun.shadow.bias = -0.0004
  sun.shadow.normalBias = 0.016
  sun.shadow.radius = 2.6
  root.add(hemi, sun)
  root.userData.parkingSun=sun

  const sunlight=worldLight.sunDirW.value
  const sky=skyVault(textures.sky,Math.atan2(sunlight.x,-sunlight.z),new T.Color(0xc4d5e2))
  ceiling.add(sky.sky)
  const resources=[sky.map]
  root.userData.dispose=()=>{
    for(const r of resources)r.dispose()
    sun.shadow.dispose()
  }
  const {stone:curbMat,shadeTrees}=streetSurface(layout,textures,root,resources)

  // Target / Exit zone ground highlight
  root.add(makeTargetOverlay(layout))

  // Shared PBR Materials
  const spec = layout.outdoorSpec || {theme: 'street'}
  const yards=courtyard(root,ceiling,textures,resources,spec,curbMat.map)
  const garden=streetGarden(root,ceiling,textures,curbMat,shadeTrees)
  const bollardTex=bollardTexture()
  const metalMat = new T.MeshStandardMaterial({color: 0x9aa3aa, roughness: 0.34, metalness: 0.78})
  const chromeCapMat = new T.MeshStandardMaterial({color: 0xd8dfe4, roughness: 0.16, metalness: 0.92})
  for(const o of spec.sceneryWalls||[])yards.build(o,false)

  // Physical Walls, Curbs, Flowerbeds, Dead-End Gate
  const bollardMat = new T.MeshStandardMaterial({
    map: bollardTex, roughness: 0.34, metalness: 0.28,
  })
  for (const w of layout.walls || []) {
    const h = w.h || 2.35
    if (w.kind === 'curb') {
      const mesh = new T.Mesh(block(w.w,h,w.l,.67),curbMat)
      mesh.position.set(w.x, h / 2, w.z)
      mesh.castShadow = true; mesh.receiveShadow = true
      mesh.userData.sensorLabel = w.name
      root.add(mesh)
    } else if (w.kind === 'flowerbed') {
      const base = new T.Mesh(block(w.w,.34,w.l,.67),curbMat)
      base.position.set(w.x, 0.17, w.z); base.castShadow = true; base.receiveShadow = true
      base.userData.sensorLabel = w.name; root.add(base)
      garden.bush(w,.372,.89)
    } else yards.build(w)
  }
  yards.finish()

  // Physical Outdoor Decor Props (Bollards, Organic Sculpted Trees, Scooters)
  for (const d of layout.decor || []) {
    if (d.kind === 'bollard') {
      const h = d.h || 0.72
      if (d.w > 0.8) {
        const box = new T.Mesh(new T.BoxGeometry(d.w, 0.52, d.l), curbMat)
        box.position.set(d.x, 0.26, d.z); box.castShadow = true; box.receiveShadow = true
        box.userData.sensorLabel = d.name; root.add(box)
        garden.bush(d,.498,1.52)
        const post = new T.Mesh(new T.CylinderGeometry(0.11, 0.11, 0.85, 16), bollardMat)
        post.position.set(d.x - d.w / 2 + 0.14, 0.425, d.z + d.l / 2 - 0.14)
        post.castShadow = true; post.receiveShadow = true
        post.userData.sensorLabel = d.name; root.add(post)
        const cap = new T.Mesh(new T.SphereGeometry(0.11, 14, 8, 0, PI * 2, 0, PI / 2), chromeCapMat)
        cap.position.set(post.position.x, 0.85, post.position.z); root.add(cap)
      } else {
        const post = new T.Mesh(new T.CylinderGeometry(d.w / 2, d.w / 2, h, 18), bollardMat)
        post.position.set(d.x, h / 2, d.z); post.castShadow = true; post.receiveShadow = true
        post.userData.sensorLabel = d.name; root.add(post)
        const cap = new T.Mesh(new T.SphereGeometry(d.w / 2, 14, 8, 0, PI * 2, 0, PI / 2), chromeCapMat)
        cap.position.set(d.x, h, d.z); root.add(cap)
      }
    } else if (d.kind === 'tree') {
      garden.tree(d)
    } else if (d.kind === 'scooter') {
      buildScooter(d, root)
    }
  }

  // Reserve the whole crown at the entrance and the far end of the lane.
  // A background tree must never intercept a sight line down the road.
  const clear=(x,z,r)=>!spec.sceneryRoads?.some(b=>
    x+r>b.x&&x-r<b.x+b.w&&z+r>b.z&&z-r<b.z+b.l)
  for(const side of [-1,1]){
    if(spec.theme==='hutong'){
      for(const x of [-27,-19,-8,4,17,25])if(clear(x,side*13,5.8))garden.distant(x,side*13,1.49)
      for(const z of [-7.7,-3.4,4.8,9.6])if(clear(side*26,z,4.3))garden.distant(side*26,z,1.12)
    }else{
      // Keep a clear orbit around the ends of the parking aisles.
      for(let x=-22;x<24;x+=7.31)garden.distant(x,side*(spec.theme==='lot'?17:12.6),1.50)
    }
  }
  for(const strip of streetExtension(spec.theme))for(const tree of strip.trees)garden.avenue(tree)
  garden.finish()

  // Streetlamps along outer sidewalks in street/lot scenes (visual-only, zero collision impact)
  if (spec.theme === 'street') {
    buildStreetLamp(-17.3, 4.2, -1, metalMat, ceiling)
    buildStreetLamp(11.71, 4.2, -1, metalMat, ceiling)
    buildStreetLamp(31.9, -4.14, 1, metalMat, ceiling)
    buildStreetLamp(-39.33, -4.14, 1, metalMat, ceiling)
  }

  // Mount the mirror on the masonry so there is no invisible drive-through pole.
  if (spec.convexMirror) {
    const cm = spec.convexMirror
    const {head,captureCorner,rimPoints} = makeCornerMirror(cm)
    const {x,y,z} = head.position
    const plate = new T.Mesh(new T.BoxGeometry(.135,.25,.028),metalMat)
    plate.position.set(x,y-.53,cm.z-.415)
    const stem = new T.Mesh(new T.CylinderGeometry(.03,.03,.59,12),metalMat)
    stem.position.set(x,y-.28,cm.z-.367)
    const arm = new T.Mesh(new T.CylinderGeometry(.031,.031,.295,12),metalMat)
    arm.rotation.x = PI / 2
    arm.position.set(x,y,z-.161)
    plate.castShadow = stem.castShadow = arm.castShadow = true
    root.add(plate,stem,arm,head)
    root.userData.captureCorner = captureCorner
    root.userData.cornerRim = rimPoints
  }

  // Rich varied urban city buildings with 4 architectural styles, 3D streetfront shops (沿街底商门面),
  // awnings, pilasters, balconies, AC units, rooftop penthouses & plug-and-play ImageGen facade slots
  buildUrbanBuildings(spec, textures, ceiling)

  root.userData.updateSensors = () => {}
  return root
}
