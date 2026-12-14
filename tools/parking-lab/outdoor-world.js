import * as T from 'three'
import {worldLight} from './world-light.js'
import {buildUrbanBuildings} from './outdoor-buildings.js'

const PI = Math.PI

function seeded(seed = 2026) {
  return () => ((seed = seed * 16807 % 2147483647) / 2147483647)
}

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
function tilePhoto(c, image, w, h, tile, alpha, blend = 'overlay') {
  if (!image?.width || !image?.height) return
  c.save()
  c.globalCompositeOperation = blend
  c.globalAlpha = alpha
  c.imageSmoothingQuality = 'high'
  for (let i = 0; i < w / tile; i++) {
    for (let j = 0; j < h / tile; j++) {
      c.save()
      c.translate((i + i % 2) * tile, (j + j % 2) * tile)
      c.scale(i % 2 ? -1 : 1, j % 2 ? -1 : 1)
      c.drawImage(image, 0, 0, tile, tile)
      c.restore()
    }
  }
  c.restore()
}

// Paired PBR Brick Wall Maps: uses REAL photographic ImageGen Beijing Qing-brick scan
// (textures.brick) + photo-derived bump & roughness maps so walls look 100% genuine!
function brickPBR(theme, textures) {
  const hutong = theme === 'hutong'
  const rows = 20, cols = 8
  const photo = textures?.brick
  const usePhoto = hutong && photo?.width > 0
  const map = makeCanvasTex(1024, 512, (c, w, h) => {
    if (usePhoto) {
      // Seamless 4x2 photographic Beijing Qing-brick masonry straight from ImageGen masterplate (authentic real-world brick courses!)
      const tw = w / 4, th = h / 2
      for (let ty = 0; ty < 2; ty++) {
        for (let tx = 0; tx < 4; tx++) {
          c.drawImage(photo, tx * tw, ty * th, tw, th)
        }
      }
      // Subtle warm sunlight color grading + subtle grime variation across long walls
      tilePhoto(c, textures?.wall, w, h, 512, 0.14, 'overlay')
    } else {
      c.fillStyle = hutong ? '#64625b' : '#9c968a'
      c.fillRect(0, 0, w, h)
      const rand = seeded(hutong ? 711 : 409)
      const rh = h / rows, cw = w / cols
      for (let r = 0; r < rows; r++) {
        const off = (r % 2) * (cw * 0.5)
        for (let col = -1; col <= cols; col++) {
          const bx = col * cw + off, by = r * rh
          const v = (rand() - 0.5) * 30, warm = (rand() - 0.5) * 12
          const base = hutong ? [86, 85, 81] : [138, 130, 118]
          const rr = Math.max(36, Math.min(200, base[0] + v + warm)) | 0
          const gg = Math.max(36, Math.min(200, base[1] + v + warm * 0.35)) | 0
          const bb = Math.max(36, Math.min(200, base[2] + v - warm * 0.4)) | 0
          c.fillStyle = `rgb(${rr},${gg},${bb})`
          c.fillRect(bx + 2.5, by + 2.2, cw - 5, rh - 4.4)
        }
      }
      tilePhoto(c, textures?.wall, w, h, 512, 0.34, 'overlay')
    }
    const rand = seeded(hutong ? 711 : 409)
    // Rain streaks descending from coping eaves
    for (let i = 0; i < 36; i++) {
      const sx = rand() * w, sl = 35 + rand() * 140
      const g = c.createLinearGradient(0, 0, 0, sl)
      g.addColorStop(0, 'rgba(26,28,25,0.32)')
      g.addColorStop(1, 'rgba(26,28,25,0)')
      c.fillStyle = g; c.fillRect(sx, 0, 3 + rand() * 11, sl)
    }
    // Stone foundation plinth (青石勒脚) at base + rising damp AO
    const plinthY = h * 0.85
    c.fillStyle = hutong ? '#656761' : '#8a887f'
    c.fillRect(0, plinthY, w, h - plinthY)
    tilePhoto(c, textures?.concrete, w, h - plinthY, 256, 0.25, 'overlay')
    c.strokeStyle = 'rgba(28,30,28,0.48)'; c.lineWidth = 3
    for (let x = 0; x < w; x += 128) { c.beginPath(); c.moveTo(x, plinthY); c.lineTo(x, h); c.stroke() }
    c.fillStyle = 'rgba(210,210,200,0.20)'; c.fillRect(0, plinthY, w, 4)
    const damp = c.createLinearGradient(0, h * 0.72, 0, h)
    damp.addColorStop(0, 'rgba(20,24,18,0)')
    damp.addColorStop(0.6, 'rgba(20,24,18,0.22)')
    damp.addColorStop(1, 'rgba(12,16,12,0.56)')
    c.fillStyle = damp; c.fillRect(0, h * 0.72, w, h * 0.28)
    // Eave shadow directly under overhanging clay roof tiles
    const eave = c.createLinearGradient(0, 0, 0, 44)
    eave.addColorStop(0, 'rgba(10,14,18,0.56)')
    eave.addColorStop(1, 'rgba(10,14,18,0)')
    c.fillStyle = eave; c.fillRect(0, 0, w, 44)
  })

  const bumpMap = makeCanvasTex(1024, 512, (c, w, h) => {
    if (usePhoto) {
      // Photo-derived masonry bump map matching 4x2 Beijing Qing-brick course layout!
      const tw = w / 4, th = h / 2
      for (let ty = 0; ty < 2; ty++) {
        for (let tx = 0; tx < 4; tx++) {
          c.drawImage(photo, tx * tw, ty * th, tw, th)
        }
      }
      const img = c.getImageData(0, 0, w, h), d = img.data
      for (let i = 0; i < d.length; i += 4) {
        const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]
        // Invert slightly where pale mortar is brighter than dark grey brick? Actually in Qing-brick,
        // mortar crevices have fine contrast — boost local contrast cleanly for tactile stone relief.
        const v = Math.max(20, Math.min(240, (lum - 85) * 2.2 + 128)) | 0
        d[i] = d[i + 1] = d[i + 2] = v
      }
      c.putImageData(img, 0, 0)
    } else {
      c.fillStyle = '#383838'; c.fillRect(0, 0, w, h)
      const rand = seeded(hutong ? 711 : 409)
      const rh = h / rows, cw = w / cols
      for (let r = 0; r < rows; r++) {
        const off = (r % 2) * (cw * 0.5)
        for (let col = -1; col <= cols; col++) {
          const v = (188 + rand() * 44) | 0
          c.fillStyle = `rgb(${v},${v},${v})`
          c.fillRect(col * cw + off + 3, r * rh + 2.5, cw - 6, rh - 5)
        }
      }
    }
    const plinthY = h * 0.85
    c.fillStyle = '#d8d8d8'; c.fillRect(0, plinthY, w, h - plinthY)
    c.fillStyle = '#303030'
    for (let x = 0; x < w; x += 128) c.fillRect(x - 2, plinthY, 4, h - plinthY)
  }, {srgb: false})

  const roughnessMap = makeCanvasTex(512, 256, (c, w, h) => {
    c.fillStyle = '#dedede' // matte weathered masonry (~0.87 roughness)
    c.fillRect(0, 0, w, h)
    const rand = seeded(903)
    for (let i = 0; i < 600; i++) {
      const v = (195 + rand() * 55) | 0
      c.fillStyle = `rgb(${v},${v},${v})`
      c.fillRect(rand() * w, rand() * h, 6 + rand() * 24, 4 + rand() * 14)
    }
    // Slightly smoother stone plinth at bottom
    c.fillStyle = '#b8b8b8'
    c.fillRect(0, h * 0.84, w, h * 0.16)
  }, {srgb: false})

  return {map, bumpMap, roughnessMap}
}

// Traditional grey clay roof tiles (小青瓦) for hutong wall tops & eaves
function roofTilePBR() {
  const map = makeCanvasTex(512, 512, (c, w, h) => {
    c.fillStyle = '#474c51'
    c.fillRect(0, 0, w, h)
    const cols = 16, cw = w / cols
    const rand = seeded(314)
    for (let i = 0; i < cols; i++) {
      const g = c.createLinearGradient(i * cw, 0, (i + 1) * cw, 0)
      g.addColorStop(0, '#32363a')
      g.addColorStop(0.35, '#5b6066')
      g.addColorStop(0.75, '#464a4f')
      g.addColorStop(1, '#26292d')
      c.fillStyle = g; c.fillRect(i * cw, 0, cw, h)
    }
    // Horizontal tile overlap courses
    for (let y = 0; y < h; y += 32) {
      c.fillStyle = 'rgba(15,18,20,0.42)'; c.fillRect(0, y, w, 4)
      c.fillStyle = 'rgba(210,218,225,0.08)'; c.fillRect(0, y + 4, w, 3)
    }
    // Subtle weathering & lichen dust
    for (let i = 0; i < 160; i++) {
      c.fillStyle = rand() > 0.5 ? 'rgba(180,178,165,0.08)' : 'rgba(20,24,26,0.10)'
      c.fillRect(rand() * w, rand() * h, 6 + rand() * 20, 4 + rand() * 14)
    }
  })
  const bumpMap = makeCanvasTex(256, 256, (c, w, h) => {
    const cols = 16, cw = w / cols
    for (let i = 0; i < cols; i++) {
      const g = c.createLinearGradient(i * cw, 0, (i + 1) * cw, 0)
      g.addColorStop(0, '#303030'); g.addColorStop(0.5, '#e8e8e8'); g.addColorStop(1, '#303030')
      c.fillStyle = g; c.fillRect(i * cw, 0, cw, h)
    }
    c.fillStyle = '#202020'
    for (let y = 0; y < h; y += 16) c.fillRect(0, y, w, 2)
  }, {srgb: false})
  return {map, bumpMap}
}

// Photorealistic Granite Curb PBR (Albedo + Bump)
function graniteCurbPBR(textures) {
  const map = makeCanvasTex(512, 128, (c, w, h) => {
    c.fillStyle = '#aeb0aa'
    c.fillRect(0, 0, w, h)
    tilePhoto(c, textures?.concrete, w, h, 256, 0.35, 'overlay')
    const rand = seeded(91)
    for (let i = 0; i < 1400; i++) {
      const v = 115 + (rand() * 90 | 0)
      c.fillStyle = `rgba(${v},${v},${v - 3},0.42)`
      c.fillRect(rand() * w, rand() * h, 2 + rand() * 3, 2 + rand() * 3)
    }
    // Vertical stone slab joints
    for (let x = 0; x < w; x += 128) {
      c.fillStyle = '#535652'; c.fillRect(x, 0, 4, h)
      c.fillStyle = 'rgba(255,255,250,0.24)'; c.fillRect(x + 4, 0, 2, h)
    }
    // Top bevel highlight & tire-scuff / grime along base
    c.fillStyle = 'rgba(255,253,245,0.34)'; c.fillRect(0, 0, w, 10)
    const g = c.createLinearGradient(0, h * 0.65, 0, h)
    g.addColorStop(0, 'rgba(30,32,30,0)'); g.addColorStop(1, 'rgba(22,24,22,0.45)')
    c.fillStyle = g; c.fillRect(0, h * 0.65, w, h * 0.35)
  }, {repeatX: 14, repeatY: 1})
  const bumpMap = makeCanvasTex(256, 64, (c, w, h) => {
    c.fillStyle = '#b4b4b4'; c.fillRect(0, 0, w, h)
    const rand = seeded(92)
    for (let i = 0; i < 900; i++) {
      const v = (120 + rand() * 110) | 0
      c.fillStyle = `rgb(${v},${v},${v})`; c.fillRect(rand() * w, rand() * h, 2, 2)
    }
    c.fillStyle = '#242424'
    for (let x = 0; x < w; x += 64) c.fillRect(x, 0, 3, h)
  }, {srgb: false, repeatX: 14, repeatY: 1})
  return {map, bumpMap}
}

// Photorealistic Weathered Corrugated Steel Gate PBR
function gatePBR(textures) {
  const map = makeCanvasTex(1024, 512, (c, w, h) => {
    c.fillStyle = '#384851'
    c.fillRect(0, 0, w, h)
    // Corrugated steel ribs with realistic sunlit & shaded flanks
    for (let x = 0; x < w; x += 32) {
      const g = c.createLinearGradient(x, 0, x + 32, 0)
      g.addColorStop(0, '#27333a')
      g.addColorStop(0.28, '#4d616c')
      g.addColorStop(0.55, '#3b4c56')
      g.addColorStop(1, '#202a30')
      c.fillStyle = g; c.fillRect(x, 0, 32, h)
    }
    tilePhoto(c, textures?.wall, w, h, 512, 0.22, 'overlay')
    // Subtle weathering & rust stains along lower rail
    const rand = seeded(606)
    for (let i = 0; i < 90; i++) {
      c.fillStyle = `rgba(${105 + rand() * 35 | 0},${58 + rand() * 22 | 0},32,${0.08 + rand() * 0.14})`
      c.fillRect(rand() * w, h * 0.72 + rand() * h * 0.26, 8 + rand() * 38, 6 + rand() * 28)
    }
    // Heavy angle-iron outer frame, middle crossbar & double-door seam
    c.strokeStyle = '#1e282d'; c.lineWidth = 26; c.strokeRect(13, 13, w - 26, h - 26)
    c.fillStyle = '#182025'
    c.fillRect(w / 2 - 7, 0, 14, h)
    c.fillRect(0, h * 0.48, w, 22)
    // High-visibility weathered yellow-black bumper hazard strip
    const y0 = h * 0.72, sh = 54
    c.save(); c.beginPath(); c.rect(26, y0, w - 52, sh); c.clip()
    c.fillStyle = '#e2b329'; c.fillRect(0, y0, w, sh)
    c.fillStyle = '#191e22'
    for (let x = -80; x < w + 80; x += 68) {
      c.beginPath()
      c.moveTo(x, y0 + sh); c.lineTo(x + 32, y0 + sh); c.lineTo(x + 60, y0); c.lineTo(x + 28, y0)
      c.closePath(); c.fill()
    }
    // Scratches on hazard strip
    c.fillStyle = 'rgba(220,215,205,0.22)'
    for (let i = 0; i < 40; i++) c.fillRect(rand() * w, y0 + rand() * sh, 6 + rand() * 24, 2)
    c.restore()
  })
  const bumpMap = makeCanvasTex(512, 256, (c, w, h) => {
    for (let x = 0; x < w; x += 16) {
      const g = c.createLinearGradient(x, 0, x + 16, 0)
      g.addColorStop(0, '#303030'); g.addColorStop(0.5, '#e0e0e0'); g.addColorStop(1, '#303030')
      c.fillStyle = g; c.fillRect(x, 0, 16, h)
    }
    c.fillStyle = '#ffffff'
    c.fillRect(0, h * 0.48, w, 11)
    c.fillRect(w / 2 - 4, 0, 8, h)
  }, {srgb: false})
  return {map, bumpMap}
}

// Reflective Yellow-Black Steel Bollard PBR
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
function facadePBR(textures) {
  const floors = 5, cols = 4
  const map = makeCanvasTex(1024, 1024, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h)
    g.addColorStop(0, '#ebe3d5')
    g.addColorStop(0.65, '#dcd3c3')
    g.addColorStop(1, '#c8bfb0')
    c.fillStyle = g; c.fillRect(0, 0, w, h)
    tilePhoto(c, textures?.concrete, w, h, 512, 0.18, 'overlay')
    const fh = h / floors, cw = w / cols
    const rand = seeded(502)
    for (let r = 0; r < floors; r++) {
      // Concrete floor slab ledge & underside drop shadow
      c.fillStyle = '#cfc7b8'; c.fillRect(0, r * fh, w, 12)
      const sh = c.createLinearGradient(0, r * fh + 12, 0, r * fh + 32)
      sh.addColorStop(0, 'rgba(42,38,34,0.28)'); sh.addColorStop(1, 'rgba(42,38,34,0)')
      c.fillStyle = sh; c.fillRect(0, r * fh + 12, w, 20)
      for (let col = 0; col < cols; col++) {
        const wx = col * cw + 34, wy = r * fh + 42, ww = cw - 68, wh = fh - 74
        // Recessed window reveal shadow
        c.fillStyle = 'rgba(30,32,34,0.34)'; c.fillRect(wx - 4, wy - 4, ww + 8, wh + 8)
        // Reflective sky-tinted double-glazed window with varied curtains/rooms
        const skyRef = c.createLinearGradient(wx, wy, wx, wy + wh)
        const bright = rand() > 0.45
        skyRef.addColorStop(0, bright ? '#6f95b8' : '#4a6884')
        skyRef.addColorStop(0.55, bright ? '#4c6d89' : '#314659')
        skyRef.addColorStop(1, '#263440')
        c.fillStyle = skyRef; c.fillRect(wx, wy, ww, wh)
        // Interior sheer curtain / venetian blind depth hint
        if (rand() > 0.35) {
          c.fillStyle = 'rgba(235,228,215,0.22)'
          const side = rand() > 0.5 ? 0 : ww * 0.62
          c.fillRect(wx + side, wy + 4, ww * 0.38, wh - 8)
        }
        // Diagonal sunlit glass highlight streak
        c.fillStyle = 'rgba(225,242,255,0.20)'
        c.beginPath()
        c.moveTo(wx + 4, wy + 4); c.lineTo(wx + ww * 0.65, wy + 4)
        c.lineTo(wx + ww * 0.28, wy + wh * 0.72); c.lineTo(wx + 4, wy + wh * 0.72)
        c.closePath(); c.fill()
        // Crisp white/champagne aluminum window frame & mullions
        c.strokeStyle = '#e5e2db'; c.lineWidth = 7; c.strokeRect(wx, wy, ww, wh)
        c.lineWidth = 5
        c.beginPath()
        c.moveTo(wx + ww * 0.5, wy); c.lineTo(wx + ww * 0.5, wy + wh)
        c.moveTo(wx, wy + wh * 0.68); c.lineTo(wx + ww, wy + wh * 0.68)
        c.stroke()
        // Concrete windowsill casting subtle shadow
        c.fillStyle = '#ddd7ca'; c.fillRect(wx - 8, wy + wh + 2, ww + 16, 10)
        c.fillStyle = 'rgba(40,36,30,0.24)'; c.fillRect(wx - 6, wy + wh + 12, ww + 12, 8)
        // AC outdoor condenser mounted beside alternate windows
        if ((r + col) % 2 === 0) {
          const ax = wx + ww + 10, ay = wy + wh - 46
          c.fillStyle = '#dde0dd'; c.fillRect(ax, ay, 34, 42)
          c.strokeStyle = '#9ea4a2'; c.lineWidth = 2; c.strokeRect(ax, ay, 34, 42)
          c.fillStyle = '#3c4347'; c.beginPath(); c.arc(ax + 15, ay + 21, 12, 0, PI * 2); c.fill()
        }
      }
    }
  })

  // Glossy windows (roughness ~0.08 -> dark) vs Matte stucco walls (roughness ~0.88 -> bright)
  const roughnessMap = makeCanvasTex(512, 512, (c, w, h) => {
    c.fillStyle = '#e2e2e2'; c.fillRect(0, 0, w, h)
    const fh = h / floors, cw = w / cols
    c.fillStyle = '#181818'
    for (let r = 0; r < floors; r++) {
      for (let col = 0; col < cols; col++) {
        c.fillRect(col * cw + 17, r * fh + 21, cw - 34, fh - 37)
      }
    }
  }, {srgb: false})

  const bumpMap = makeCanvasTex(512, 512, (c, w, h) => {
    c.fillStyle = '#c8c8c8'; c.fillRect(0, 0, w, h)
    const fh = h / floors, cw = w / cols
    for (let r = 0; r < floors; r++) {
      c.fillStyle = '#f2f2f2'; c.fillRect(0, r * fh, w, 6)
      for (let col = 0; col < cols; col++) {
        c.fillStyle = '#404040'; c.fillRect(col * cw + 17, r * fh + 21, cw - 34, fh - 37)
        c.strokeStyle = '#e5e5e5'; c.lineWidth = 4; c.strokeRect(col * cw + 17, r * fh + 21, cw - 34, fh - 37)
      }
    }
  }, {srgb: false})

  return {map, roughnessMap, bumpMap}
}

// Organic dappled foliage texture for street trees & hedges
function foliagePBR(baseHex, hiHex, loHex, seed) {
  const map = makeCanvasTex(256, 256, (c, w, h) => {
    c.fillStyle = loHex; c.fillRect(0, 0, w, h)
    const rand = seeded(seed)
    for (let i = 0; i < 720; i++) {
      const x = rand() * w, y = rand() * h
      const rx = 5 + rand() * 11, ry = 3 + rand() * 7
      c.save(); c.translate(x, y); c.rotate(rand() * PI)
      const t = rand()
      c.fillStyle = t > 0.65 ? hiHex : t > 0.22 ? baseHex : loHex
      c.beginPath(); c.ellipse(0, 0, rx, ry, 0, 0, PI * 2); c.fill()
      c.restore()
    }
  })
  const bumpMap = makeCanvasTex(256, 256, (c, w, h) => {
    c.fillStyle = '#404040'; c.fillRect(0, 0, w, h)
    const rand = seeded(seed)
    for (let i = 0; i < 720; i++) {
      const x = rand() * w, y = rand() * h
      const rx = 5 + rand() * 11, ry = 3 + rand() * 7
      const v = (90 + rand() * 155) | 0
      c.save(); c.translate(x, y); c.rotate(rand() * PI)
      c.fillStyle = `rgb(${v},${v},${v})`
      c.beginPath(); c.ellipse(0, 0, rx, ry, 0, 0, PI * 2); c.fill()
      c.restore()
    }
  }, {srgb: false})
  return {map, bumpMap}
}

// Photorealistic Bark PBR
function barkPBR() {
  const map = makeCanvasTex(256, 256, (c, w, h) => {
    c.fillStyle = '#5a4a3c'; c.fillRect(0, 0, w, h)
    const rand = seeded(219)
    for (let i = 0; i < 260; i++) {
      const v = rand()
      c.fillStyle = v > 0.6 ? '#71604e' : v > 0.25 ? '#483a2f' : '#2f251d'
      c.fillRect(rand() * w, rand() * h, 2 + rand() * 8, 18 + rand() * 64)
    }
  }, {repeatX: 2, repeatY: 3})
  const bumpMap = makeCanvasTex(256, 256, (c, w, h) => {
    c.fillStyle = '#808080'; c.fillRect(0, 0, w, h)
    const rand = seeded(219)
    for (let i = 0; i < 260; i++) {
      const v = (40 + rand() * 195) | 0
      c.fillStyle = `rgb(${v},${v},${v})`
      c.fillRect(rand() * w, rand() * h, 2 + rand() * 8, 18 + rand() * 64)
    }
  }, {srgb: false, repeatX: 2, repeatY: 3})
  return {map, bumpMap}
}

// Photorealistic PBR Asphalt, Sidewalks, Tactile Paving, Storm Drains, Tire Tracks & Contact AO
function outdoorGroundMaterial(layout, textures) {
  const spec = layout.outdoorSpec || {theme: 'street', roads: [{x: -23, z: -9.1, w: 46, l: 18.2}], sidewalks: []}
  const map = makeCanvasTex(2048, 1024, (c, w, h) => {
    // Base courtyard slate or outer concrete
    c.fillStyle = spec.theme === 'hutong' ? '#70706b' : '#969790'
    c.fillRect(0, 0, w, h)

    c.save()
    c.scale(w / 46, h / 18.2)
    c.translate(23, 9.1)

    if (spec.theme === 'hutong') {
      // Natural stone courtyard slabs outside the brick walls
      const rand = seeded(404)
      for (let x = -23; x < 23; x += 1.0) {
        for (let z = -9.1; z < 9.1; z += 1.0) {
          const s = (rand() - 0.5) * 14
          c.fillStyle = `rgb(${112 + s | 0},${111 + s | 0},${106 + s | 0})`
          c.fillRect(x + 0.02, z + 0.02, 0.96, 0.96)
        }
      }
    }

    // Sidewalks: stone paver blocks + authentic yellow Chinese tactile paving strip (盲道)
    for (const sw of spec.sidewalks || []) {
      c.fillStyle = '#9fa096'
      c.fillRect(sw.x, sw.z, sw.w, sw.l)
      const rand = seeded(515)
      for (let x = Math.floor(sw.x * 2) / 2; x < sw.x + sw.w; x += 0.6) {
        for (let z = Math.floor(sw.z * 2) / 2; z < sw.z + sw.l; z += 0.6) {
          const d = (rand() - 0.5) * 10
          c.fillStyle = `rgb(${160 + d | 0},${159 + d | 0},${150 + d | 0})`
          c.fillRect(x + 0.015, z + 0.015, 0.57, 0.57)
        }
      }
      // Subtle yellow tactile paving strip ~0.85m inland from sidewalk edge if sidewalk is wide enough
      if (sw.l >= 2.2) {
        const tz = sw.z > 0 ? sw.z + 0.85 : sw.z + sw.l - 1.25
        c.fillStyle = '#c8aa47'
        c.fillRect(sw.x, tz, sw.w, 0.34)
        c.strokeStyle = 'rgba(110,88,24,0.45)'; c.lineWidth = 0.025
        for (let ry = tz + 0.06; ry < tz + 0.32; ry += 0.07) {
          c.beginPath(); c.moveTo(sw.x, ry); c.lineTo(sw.x + sw.w, ry); c.stroke()
        }
      }
    }

    // Photorealistic Weathered Asphalt Roads using REAL ImageGen asphalt scan (textures.asphalt)!
    const rand = seeded(1337)
    for (const r of spec.roads || []) {
      c.save()
      c.beginPath(); c.rect(r.x, r.z, r.w, r.l); c.clip()
      if (textures?.asphalt?.width > 0) {
        const tileM = 4.6
        for (let tx = Math.floor(r.x / tileM) * tileM; tx < r.x + r.w; tx += tileM) {
          for (let tz = Math.floor(r.z / tileM) * tileM; tz < r.z + r.l; tz += tileM) {
            c.drawImage(textures.asphalt, tx, tz, tileM, tileM)
          }
        }
        // Subtle gutter darkening near road edges
        const edgeGrad = c.createLinearGradient(r.x, r.z, r.x, r.z + r.l)
        edgeGrad.addColorStop(0, 'rgba(18,22,26,0.22)')
        edgeGrad.addColorStop(0.14, 'rgba(18,22,26,0)')
        edgeGrad.addColorStop(0.86, 'rgba(18,22,26,0)')
        edgeGrad.addColorStop(1, 'rgba(18,22,26,0.26)')
        c.fillStyle = edgeGrad; c.fillRect(r.x, r.z, r.w, r.l)
      } else {
        const grad = c.createLinearGradient(r.x, r.z, r.x, r.z + r.l)
        grad.addColorStop(0, '#464c52'); grad.addColorStop(0.5, '#5d646b'); grad.addColorStop(1, '#444a50')
        c.fillStyle = grad; c.fillRect(r.x, r.z, r.w, r.l)
      }

      // Subtle worn twin tire-track lanes along the road's dominant axis
      const horiz = r.w >= r.l
      c.fillStyle = 'rgba(22,26,30,0.12)'
      if (horiz) {
        c.fillRect(r.x, r.z + r.l * 0.28, r.w, 0.55)
        c.fillRect(r.x, r.z + r.l * 0.56, r.w, 0.55)
      } else {
        c.fillRect(r.x + r.w * 0.26, r.z, 0.55, r.l)
        c.fillRect(r.x + r.w * 0.62, r.z, 0.55, r.l)
      }

      // Subtle asphalt tar repair seams
      c.strokeStyle = 'rgba(24,27,30,0.34)'; c.lineWidth = 0.032
      for (let k = 0; k < 5; k++) {
        let px = r.x + rand() * r.w, pz = r.z + rand() * r.l
        c.beginPath(); c.moveTo(px, pz)
        for (let s = 0; s < 5; s++) {
          px += (rand() - 0.5) * 1.4; pz += (rand() - 0.5) * 1.1
          c.lineTo(px, pz)
        }
        c.stroke()
      }

      // Cast-iron storm drain grates (雨水箅子) tucked near the gutter
      if (horiz && r.w > 18) {
        for (let gx = r.x + 5.5; gx < r.x + r.w - 4; gx += 10.5) {
          const gz = r.z + r.l - 0.52
          c.fillStyle = '#2d3236'; c.fillRect(gx, gz, 0.62, 0.36)
          c.fillStyle = '#14171a'
          for (let sx = gx + 0.06; sx < gx + 0.56; sx += 0.08) c.fillRect(sx, gz + 0.04, 0.04, 0.28)
        }
      }
      c.restore()
    }

    // Weathered thermoplastic dashed lane lines
    for (const ln of spec.dashedLines || []) {
      c.save()
      c.strokeStyle = 'rgba(242,244,235,0.82)'
      c.lineWidth = 0.095
      c.setLineDash([0.65, 0.52])
      c.beginPath(); c.moveTo(ln.x1, ln.z1); c.lineTo(ln.x2, ln.z2); c.stroke()
      c.restore()
    }

    // Painted outdoor parking bays (slightly weathered white thermoplastic)
    for (const b of layout.bays || []) {
      if (layout.outdoorKind === 'hutong-90' || layout.outdoorKind === 'hutong-slalom' || layout.outdoorKind === 'deadend-uturn') {
        if (b === layout.slot) continue
      }
      const parallel = Math.abs(Math.cos(b.yaw)) < 0.01
      const bw = parallel ? b.l : b.w, bl = parallel ? b.w : b.l
      c.save()
      c.translate(b.x, b.z)
      c.strokeStyle = 'rgba(240,242,232,0.84)'
      c.lineWidth = 0.095
      c.strokeRect(-bw / 2, -bl / 2, bw, bl)
      if (b.target) {
        c.fillStyle = 'rgba(245,248,240,0.05)'
        c.fillRect(-bw / 2 + 0.08, -bl / 2 + 0.08, bw - 0.16, bl - 0.16)
      }
      c.restore()
    }

    // Ground Contact Ambient Occlusion (crisp darkening at bases of walls, curbs, cars, bollards & trees)
    // Dynamic sun shadows are cast in real-time by PCFSoftShadowMap; this adds physical contact AO!
    for (const wall of layout.walls || []) {
      const pad = wall.kind === 'curb' ? 0.22 : 0.45
      c.fillStyle = wall.kind === 'curb' ? 'rgba(12,16,20,0.34)' : 'rgba(12,16,20,0.44)'
      c.fillRect(wall.x - wall.w / 2 - pad, wall.z - wall.l / 2 - pad, wall.w + pad * 2, wall.l + pad * 2)
    }
    for (const car of layout.parked || []) {
      c.save()
      c.translate(car.x, car.z); c.rotate(car.yaw || 0)
      const g = c.createRadialGradient(0, 0, Math.min(car.w, car.l) * 0.2, 0, 0, Math.max(car.w, car.l) * 0.58)
      g.addColorStop(0, 'rgba(8,12,16,0.58)')
      g.addColorStop(0.75, 'rgba(8,12,16,0.34)')
      g.addColorStop(1, 'rgba(8,12,16,0)')
      c.fillStyle = g
      c.fillRect(-car.w * 0.62, -car.l * 0.56, car.w * 1.24, car.l * 1.12)
      c.restore()
    }
    for (const d of layout.decor || []) {
      c.save(); c.translate(d.x, d.z)
      const r = d.kind === 'tree' ? 0.72 : Math.max(d.w, d.l) * 0.65
      const g = c.createRadialGradient(0, 0, r * 0.2, 0, 0, r)
      g.addColorStop(0, 'rgba(10,14,18,0.42)'); g.addColorStop(1, 'rgba(10,14,18,0)')
      c.fillStyle = g; c.beginPath(); c.arc(0, 0, r, 0, PI * 2); c.fill()
      c.restore()
    }
    c.restore()

    // Blend real photographic mineral grain from bundled floor & concrete scans (zero extra KB!)
    tilePhoto(c, textures?.floor, w, h, 512, 0.30, 'overlay')
    tilePhoto(c, textures?.concrete, w, h, 768, 0.16, 'soft-light')
  })

  // Physical Roughness Map: worn asphalt tire tracks catch afternoon sun sheen (~0.56),
  // sidewalks & unpainted shoulders remain matte (~0.90)
  const roughnessMap = makeCanvasTex(1024, 512, (c, w, h) => {
    c.fillStyle = '#e8e8e8' // ~0.91 roughness default
    c.fillRect(0, 0, w, h)
    c.save()
    c.scale(w / 46, h / 18.2)
    c.translate(23, 9.1)
    const rand = seeded(808)
    for (const r of spec.roads || []) {
      c.fillStyle = '#c4c4c4' // asphalt base ~0.77
      c.fillRect(r.x, r.z, r.w, r.l)
      // Smoother polished wheel paths (~0.56 roughness) for realistic glancing sun glare!
      c.fillStyle = '#929292'
      if (r.w >= r.l) {
        c.fillRect(r.x, r.z + r.l * 0.28, r.w, 0.58)
        c.fillRect(r.x, r.z + r.l * 0.56, r.w, 0.58)
      } else {
        c.fillRect(r.x + r.w * 0.26, r.z, 0.58, r.l)
        c.fillRect(r.x + r.w * 0.62, r.z, 0.58, r.l)
      }
      // Patchy micro-variation across asphalt
      for (let i = 0; i < 320; i++) {
        const v = (145 + rand() * 85) | 0
        c.fillStyle = `rgba(${v},${v},${v},0.45)`
        c.fillRect(r.x + rand() * r.w, r.z + rand() * r.l, 0.35 + rand() * 1.4, 0.25 + rand() * 0.9)
      }
    }
    c.restore()
  }, {srgb: false})

  // Physical Micro-Bump Map for sunlit stone/asphalt grain
  const bumpMap = makeCanvasTex(1024, 512, (c, w, h) => {
    c.fillStyle = '#808080'; c.fillRect(0, 0, w, h)
    const rand = seeded(809)
    for (let i = 0; i < 18000; i++) {
      const v = (70 + rand() * 135) | 0
      c.fillStyle = `rgb(${v},${v},${v})`
      c.fillRect(rand() * w, rand() * h, 2, 2)
    }
  }, {srgb: false})

  return new T.MeshStandardMaterial({
    map, roughnessMap, bumpMap, bumpScale: 0.022,
    roughness: 1.0, metalness: 0.04, envMapIntensity: 0.85,
  })
}

// Physical Rayleigh + Mie Infinite Skybox (`xyww` trick: never clips at any camera far plane!)
function makeSkyDome() {
  const mat = new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, depthFunc: T.LessEqualDepth, fog: false,
    uniforms: {sunDir: worldLight.sunDirW},
    vertexShader: `varying vec3 vDir;
      void main(){
        vDir=normalize(position);
        vec4 clip=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);
        gl_Position=vec4(clip.xy,clip.w*.9999,clip.w);
      }`,
    fragmentShader: `varying vec3 vDir;
      uniform vec3 sunDir;
      float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453123); }
      float noise(vec2 p){
        vec2 i=floor(p), f=fract(p);
        vec2 u=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1.,0.)),u.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),u.x),u.y);
      }
      float fbm(vec2 p){
        float v=0., a=.5;
        mat2 m=mat2(.8,.6,-.6,.8);
        for(int i=0;i<5;i++){ v+=a*noise(p); p=m*p*2.04+vec2(1.7,9.2); a*=.5; }
        return v;
      }
      void main(){
        vec3 dir=normalize(vDir);
        float h=clamp(dir.y,0.,1.);
        // Physical Rayleigh afternoon sky gradient
        vec3 horizon=vec3(.80,.88,.95);
        vec3 midSky=vec3(.38,.62,.88);
        vec3 zenith=vec3(.14,.38,.74);
        vec3 sky=mix(horizon,midSky,smoothstep(0.,.28,h));
        sky=mix(sky,zenith,smoothstep(.22,.85,h));
        // Warm golden Mie scattering glow & crisp solar disc
        float sd=max(dot(dir,normalize(sunDir)),0.);
        sky+=vec3(1.,.90,.72)*pow(sd,6.)*.30;
        sky+=vec3(1.,.94,.80)*pow(sd,48.)*.55;
        sky+=vec3(1.8,1.65,1.35)*smoothstep(.9965,.9992,sd);
        // Sunlit volumetric-look cumulus clouds on projected sky plane
        if(dir.y>.03){
          vec2 uv=dir.xz/(dir.y+.24)*1.35;
          float n1=fbm(uv+vec2(.3,.7));
          float n2=fbm(uv+sunDir.xz*.07+vec2(.3,.7));
          float density=smoothstep(.47,.76,n1)*smoothstep(.03,.24,dir.y)*(1.-smoothstep(.75,.98,dir.y));
          float lit=clamp(.65+(n1-n2)*2.6+pow(sd,4.)*.35,0.,1.2);
          vec3 cloudShadow=vec3(.62,.70,.80);
          vec3 cloudBright=vec3(1.06,1.02,.96);
          vec3 cloudCol=mix(cloudShadow,cloudBright,lit);
          sky=mix(sky,cloudCol,density*.72);
        }
        // Soft atmospheric horizon blend below 0°
        sky=mix(vec3(.56,.60,.63),sky,smoothstep(-.06,.02,dir.y));
        gl_FragColor=vec4(sky,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const dome = new T.Mesh(new T.SphereGeometry(1, 32, 20), mat)
  dome.frustumCulled = false
  dome.renderOrder = -10
  return dome
}

// Alpha-cutout leafy branch sprig texture (real veined pointed leaves + air gaps -> AAA organic trees!)
function leafSprigTexture(palette, seed) {
  return makeCanvasTex(512, 512, (c, w, h) => {
    c.clearRect(0, 0, w, h)
    const rand = seeded(seed)
    // Fine woody inner twigs
    c.strokeStyle = '#3b2e22'; c.lineCap = 'round'
    for (let t = 0; t < 7; t++) {
      const ang = (t / 7) * PI * 2 + rand() * 0.4
      const len = 110 + rand() * 85
      c.lineWidth = 4 + rand() * 3
      c.beginPath(); c.moveTo(w / 2, h / 2)
      c.quadraticCurveTo(w / 2 + Math.cos(ang + 0.25) * len * 0.55, h / 2 + Math.sin(ang + 0.25) * len * 0.55,
        w / 2 + Math.cos(ang) * len, h / 2 + Math.sin(ang) * len)
      c.stroke()
    }
    // 78 individually painted pointed leaves clustered organically around center
    for (let i = 0; i < 78; i++) {
      const a = rand() * PI * 2
      const dist = Math.sqrt(rand()) * 175
      const lx = w / 2 + Math.cos(a) * dist
      const ly = h / 2 + Math.sin(a) * dist
      const lLen = 28 + rand() * 26
      const lWid = 12 + rand() * 11
      const rot = a + (rand() - 0.5) * 1.1
      const col = palette[(rand() * palette.length) | 0]
      c.save(); c.translate(lx, ly); c.rotate(rot)
      c.fillStyle = col
      c.beginPath()
      c.moveTo(-lLen * 0.5, 0)
      c.quadraticCurveTo(0, -lWid, lLen * 0.55, 0)
      c.quadraticCurveTo(0, lWid, -lLen * 0.5, 0)
      c.closePath(); c.fill()
      // Subtle center midrib vein & sunlit edge
      c.strokeStyle = 'rgba(215,235,165,0.22)'; c.lineWidth = 1.4
      c.beginPath(); c.moveTo(-lLen * 0.42, 0); c.lineTo(lLen * 0.42, 0); c.stroke()
      c.restore()
    }
  })
}

// Realistic weathered galvanized steel electric meter / junction box texture
function meterBoxTexture() {
  return makeCanvasTex(256, 320, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h)
    g.addColorStop(0, '#969c99'); g.addColorStop(1, '#7a807e')
    c.fillStyle = g; c.fillRect(0, 0, w, h)
    // Recessed door seam & outer bevel
    c.strokeStyle = '#474c4c'; c.lineWidth = 5; c.strokeRect(10, 10, w - 20, h - 20)
    c.strokeStyle = 'rgba(255,255,255,0.25)'; c.lineWidth = 2; c.strokeRect(14, 14, w - 28, h - 28)
    // Top ventilation louver slots
    c.fillStyle = '#383d3d'
    for (let y = 36; y <= 84; y += 12) c.fillRect(42, y, w - 84, 5)
    // Small yellow-black high-voltage warning triangle
    c.fillStyle = '#d9ae2c'
    c.beginPath(); c.moveTo(w / 2, 118); c.lineTo(w / 2 + 28, 166); c.lineTo(w / 2 - 28, 166); c.closePath(); c.fill()
    c.strokeStyle = '#1f2326'; c.lineWidth = 3; c.stroke()
    c.fillStyle = '#1f2326'; c.fillRect(w / 2 - 2, 134, 4, 18); c.fillRect(w / 2 - 2, 156, 4, 4)
    // Small stainless latch handle on right
    c.fillStyle = '#3c4143'; c.fillRect(w - 34, 142, 12, 34)
    // Subtle weathering streak along bottom
    const d = c.createLinearGradient(0, h - 60, 0, h)
    d.addColorStop(0, 'rgba(30,32,28,0)'); d.addColorStop(1, 'rgba(30,32,28,0.35)')
    c.fillStyle = d; c.fillRect(0, h - 60, w, 60)
  })
}

function seamlessAsphaltTexture(textures) {
  if (textures?.asphalt?.width > 0) {
    const t = new T.Texture(textures.asphalt)
    t.colorSpace = T.SRGBColorSpace
    t.wrapS = t.wrapT = T.RepeatWrapping
    t.repeat.set(6, 3)
    t.anisotropy = 16
    t.needsUpdate = true
    return t
  }
  return makeCanvasTex(512, 512, (c, w, h) => {
    c.fillStyle = '#535a60'; c.fillRect(0, 0, w, h)
    tilePhoto(c, textures?.floor, w, h, 256, 0.28, 'overlay')
  }, {repeatX: 6, repeatY: 3})
}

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
  g.position.set(x, 0, z)
  const pole = new T.Mesh(new T.CylinderGeometry(0.055, 0.09, 6.2, 10), metalMat)
  pole.position.y = 3.1; pole.castShadow = true; g.add(pole)
  const arm = new T.Mesh(new T.CylinderGeometry(0.032, 0.042, 1.45, 8), metalMat)
  arm.rotation.z = PI / 2 - 0.18 * armDir
  arm.position.set(0.68 * armDir, 6.08, 0); g.add(arm)
  const head = new T.Mesh(new T.BoxGeometry(0.46, 0.10, 0.22), new T.MeshStandardMaterial({color: 0x3b4248, roughness: 0.4, metalness: 0.6}))
  head.position.set(1.36 * armDir, 6.18, 0); g.add(head)
  parent.add(g)
}

// Traditional Beijing / Chinese courtyard subtle wall props (strictly flush ≤ 3 cm, visual-only)
function decorateBrickWall(w, h, parent, meterMat) {
  if (Math.max(w.w, w.l) < 8) return
  const darkTrim = new T.MeshStandardMaterial({color: 0x3b4043, roughness: 0.65, metalness: 0.35})
  const alongX = w.w >= w.l
  const faceSign = alongX ? (w.z < 0 ? 1 : -1) : (w.x < 0 ? 1 : -1)
  const span = alongX ? w.w : w.l
  const step = 12.5
  for (let off = -span * 0.28; off <= span * 0.28; off += step) {
    const box = new T.Mesh(new T.BoxGeometry(alongX ? 0.38 : 0.03, 0.48, alongX ? 0.03 : 0.38), meterMat)
    if (alongX) box.position.set(w.x + off, 1.48, w.z + faceSign * (w.l / 2 + 0.015))
    else box.position.set(w.x + faceSign * (w.w / 2 + 0.015), 1.48, w.z + off)
    box.receiveShadow = true
    parent.add(box)
    const pipe = new T.Mesh(new T.CylinderGeometry(0.011, 0.011, 1.35, 6), darkTrim)
    pipe.position.copy(box.position); pipe.position.y = 0.72
    parent.add(pipe)
  }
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
  sun.shadow.normalBias = 0.035
  sun.shadow.radius = 2.6
  root.add(hemi, sun)

  // Rayleigh + Mie atmospheric sky dome inside ceiling so top-down ortho hides it cleanly
  ceiling.add(makeSkyDome())

  // Photorealistic PBR ground asphalt + outer apron (both receive dynamic real-time shadows!)
  const floor = new T.Mesh(new T.PlaneGeometry(46, 18.2), outdoorGroundMaterial(layout, textures))
  floor.rotation.x = -PI / 2
  floor.receiveShadow = true
  floor.userData.sensorLabel = '室外路面'
  root.add(floor)
  const apron = new T.Mesh(
    new T.PlaneGeometry(180, 140),
    new T.MeshStandardMaterial({color: 0x73766f, roughness: 0.92, metalness: 0.02})
  )
  apron.rotation.x = -PI / 2
  apron.position.y = -0.022
  apron.receiveShadow = true
  root.add(apron)

  // Target / Exit zone ground highlight
  root.add(makeTargetOverlay(layout))

  // Shared PBR Materials
  const spec = layout.outdoorSpec || {theme: 'street'}
  const brick = brickPBR(spec.theme, textures)
  const roof = roofTilePBR()
  const curb = graniteCurbPBR(textures)
  const gate = gatePBR(textures)
  const bark = barkPBR()
  const bollardTex = bollardTexture()
  const foliageSun = foliagePBR('#4c853b', '#7cb34f', '#2e5928', 101)
  const foliageMid = foliagePBR('#3c7132', '#629842', '#234720', 202)
  const foliageDeep = foliagePBR('#2c5928', '#467a37', '#1a3519', 303)
  const hedgePbr = foliagePBR('#376434', '#568942', '#214021', 404)

  const hedgeMat = new T.MeshStandardMaterial({
    map: hedgePbr.map, bumpMap: hedgePbr.bumpMap, bumpScale: 0.05, roughness: 0.88, metalness: 0.02,
  })
  const soilMat = new T.MeshStandardMaterial({color: 0x43382e, roughness: 0.96, metalness: 0.0})
  const barkMat = new T.MeshStandardMaterial({
    map: bark.map, bumpMap: bark.bumpMap, bumpScale: 0.045, roughness: 0.92, metalness: 0.02,
  })
  const leafMats = [
    new T.MeshStandardMaterial({map: foliageSun.map, bumpMap: foliageSun.bumpMap, bumpScale: 0.06, roughness: 0.84, metalness: 0.02}),
    new T.MeshStandardMaterial({map: foliageMid.map, bumpMap: foliageMid.bumpMap, bumpScale: 0.06, roughness: 0.88, metalness: 0.02}),
    new T.MeshStandardMaterial({map: foliageDeep.map, bumpMap: foliageDeep.bumpMap, bumpScale: 0.05, roughness: 0.92, metalness: 0.02}),
  ]
  const sprigTexSun = leafSprigTexture(['#5a913d', '#6fa847', '#447933', '#7cb851', '#346128'], 111)
  const sprigTexMid = leafSprigTexture(['#417532', '#52893b', '#336028', '#2a5022', '#5e9643'], 222)
  const sprigTexDeep = leafSprigTexture(['#2e5826', '#3a6a2e', '#23461e', '#467936', '#1c3918'], 333)
  const sprigMats = [sprigTexSun, sprigTexMid, sprigTexDeep].map((tex, idx) => new T.MeshStandardMaterial({
    map: tex, alphaTest: 0.42, side: T.DoubleSide, roughness: 0.82 + idx * 0.04, metalness: 0.01,
  }))
  const meterMat = new T.MeshStandardMaterial({map: meterBoxTexture(), roughness: 0.52, metalness: 0.42})
  const metalMat = new T.MeshStandardMaterial({color: 0x9aa3aa, roughness: 0.34, metalness: 0.78})
  const chromeCapMat = new T.MeshStandardMaterial({color: 0xd8dfe4, roughness: 0.16, metalness: 0.92})
  const eaveWoodMat = new T.MeshStandardMaterial({color: 0x4e3c30, roughness: 0.82, metalness: 0.04})
  const extRoadMat = new T.MeshStandardMaterial({map: seamlessAsphaltTexture(textures), roughness: 0.80, metalness: 0.04})

  function cloneTex(src, rx, ry) {
    const t = src.clone(); t.needsUpdate = true
    t.wrapS = t.wrapT = T.RepeatWrapping
    t.repeat.set(rx, ry)
    return t
  }

  function makeBrickWallGroup(w, h, l, label, addEaves = true) {
    const g = new T.Group()
    const rxX = Math.max(1, Math.round(l / 3.4))
    const rxZ = Math.max(1, Math.round(w / 3.4))
    const mX = new T.MeshStandardMaterial({
      map: cloneTex(brick.map, rxX, 1),
      bumpMap: cloneTex(brick.bumpMap, rxX, 1), bumpScale: 0.045,
      roughnessMap: cloneTex(brick.roughnessMap, rxX, 1), roughness: 0.92, metalness: 0.02,
    })
    const mZ = new T.MeshStandardMaterial({
      map: cloneTex(brick.map, rxZ, 1),
      bumpMap: cloneTex(brick.bumpMap, rxZ, 1), bumpScale: 0.045,
      roughnessMap: cloneTex(brick.roughnessMap, rxZ, 1), roughness: 0.92, metalness: 0.02,
    })
    const mTop = new T.MeshStandardMaterial({
      map: cloneTex(roof.map, Math.max(1, Math.round(w / 2.2)), Math.max(1, Math.round(l / 2.2))),
      bumpMap: cloneTex(roof.bumpMap, Math.max(1, Math.round(w / 2.2)), Math.max(1, Math.round(l / 2.2))),
      bumpScale: 0.04, roughness: 0.80, metalness: 0.05,
    })
    const body = new T.Mesh(new T.BoxGeometry(w, h, l), [mX, mX, mTop, mTop, mZ, mZ])
    body.position.y = h / 2
    body.castShadow = true; body.receiveShadow = true
    if (label) body.userData.sensorLabel = label
    g.add(body)

    // Traditional overhanging grey-tile wall coping eave cap (visual architectural crown above car height)
    if (addEaves && h >= 2.1) {
      const cap = new T.Mesh(new T.BoxGeometry(w + 0.14, 0.11, l + 0.14), mTop)
      cap.position.y = h + 0.055; cap.castShadow = true; cap.receiveShadow = true
      g.add(cap)
      const lip = new T.Mesh(new T.BoxGeometry(w + 0.08, 0.06, l + 0.08), eaveWoodMat)
      lip.position.y = h - 0.01
      g.add(lip)
    }
    return g
  }

  // Visual-only outer road continuations & scenery walls (eliminates horizon clipping in all mirrors!)
  for (const sr of spec.sceneryRoads || []) {
    const m = new T.Mesh(new T.PlaneGeometry(sr.w, sr.l), extRoadMat)
    m.rotation.x = -PI / 2; m.receiveShadow = true
    m.position.set(sr.x + sr.w / 2, -0.008, sr.z + sr.l / 2)
    root.add(m)
  }
  for (const r of spec.roads || []) {
    if (r.x <= -22.5) {
      const m = new T.Mesh(new T.PlaneGeometry(34, r.l), extRoadMat)
      m.rotation.x = -PI / 2; m.receiveShadow = true; m.position.set(-40, -0.008, r.z + r.l / 2); root.add(m)
    }
    if (r.x + r.w >= 22.5) {
      const m = new T.Mesh(new T.PlaneGeometry(34, r.l), extRoadMat)
      m.rotation.x = -PI / 2; m.receiveShadow = true; m.position.set(40, -0.008, r.z + r.l / 2); root.add(m)
    }
  }
  for (const sw of spec.sceneryWalls || []) {
    const wg = makeBrickWallGroup(sw.w, sw.h || 2.35, sw.l, null, true)
    wg.position.set(sw.x, 0, sw.z)
    root.add(wg)
  }

  // Physical Walls, Curbs, Flowerbeds, Dead-End Gate
  const curbMat = new T.MeshStandardMaterial({
    map: curb.map, bumpMap: curb.bumpMap, bumpScale: 0.025, roughness: 0.84, metalness: 0.04,
  })
  const bollardMat = new T.MeshStandardMaterial({
    map: bollardTex, roughness: 0.34, metalness: 0.28,
  })
  const gateMat = new T.MeshStandardMaterial({
    map: gate.map, bumpMap: gate.bumpMap, bumpScale: 0.04, roughness: 0.44, metalness: 0.62,
  })

  for (const w of layout.walls || []) {
    const h = w.h || 2.35
    if (w.kind === 'curb') {
      const mesh = new T.Mesh(new T.BoxGeometry(w.w, h, w.l), curbMat)
      mesh.position.set(w.x, h / 2, w.z)
      mesh.castShadow = true; mesh.receiveShadow = true
      mesh.userData.sensorLabel = w.name
      root.add(mesh)
    } else if (w.kind === 'flowerbed') {
      const base = new T.Mesh(new T.BoxGeometry(w.w, 0.34, w.l), curbMat)
      base.position.set(w.x, 0.17, w.z); base.castShadow = true; base.receiveShadow = true
      base.userData.sensorLabel = w.name; root.add(base)
      const soil = new T.Mesh(new T.BoxGeometry(w.w - 0.18, 0.06, w.l - 0.18), soilMat)
      soil.position.set(w.x, 0.34, w.z); soil.receiveShadow = true
      soil.userData.sensorLabel = w.name; root.add(soil)
      // Sculpted organic hedge row along flowerbed
      const hedge = new T.Mesh(new T.BoxGeometry(w.w - 0.24, 0.40, w.l - 0.24), hedgeMat)
      hedge.position.set(w.x, 0.55, w.z); hedge.castShadow = true; hedge.receiveShadow = true
      hedge.userData.sensorLabel = w.name; root.add(hedge)
      const hRand = seeded(331)
      const count = Math.min(34, Math.max(6, Math.round(w.w / 1.1)))
      const shrubPlane = new T.PlaneGeometry(0.76, 0.58)
      for (let i = 0; i < count; i++) {
        const px = w.x - w.w / 2 + 0.7 + (i / Math.max(1, count - 1)) * (w.w - 1.4)
        for (let k = 0; k < 2; k++) {
          const card = new T.Mesh(shrubPlane, sprigMats[(i + k) % 2])
          card.position.set(px + (hRand() - 0.5) * 0.2, 0.72 + hRand() * 0.08, w.z + (hRand() - 0.5) * 0.25)
          card.rotation.set((hRand() - 0.5) * 0.45, k * (PI / 2) + hRand() * 0.9, (hRand() - 0.5) * 0.25)
          card.castShadow = true; card.receiveShadow = true
          root.add(card)
        }
      }
    } else if (w.kind === 'gate') {
      const mesh = new T.Mesh(new T.BoxGeometry(w.w, h, w.l), gateMat)
      mesh.position.set(w.x, h / 2, w.z); mesh.castShadow = true; mesh.receiveShadow = true
      mesh.userData.sensorLabel = w.name
      root.add(mesh)
    } else {
      const wg = makeBrickWallGroup(w.w, h, w.l, w.name, true)
      wg.position.set(w.x, 0, w.z)
      root.add(wg)
      if (spec.theme === 'hutong') decorateBrickWall(w, h, root, meterMat)
    }
  }

  // Physical Outdoor Decor Props (Bollards, Organic Sculpted Trees, Scooters)
  const treeRand = seeded(777)
  for (const d of layout.decor || []) {
    if (d.kind === 'bollard') {
      const h = d.h || 0.72
      if (d.w > 0.8) {
        const box = new T.Mesh(new T.BoxGeometry(d.w, 0.52, d.l), curbMat)
        box.position.set(d.x, 0.26, d.z); box.castShadow = true; box.receiveShadow = true
        box.userData.sensorLabel = d.name; root.add(box)
        const shrub = new T.Mesh(new T.BoxGeometry(d.w - 0.22, 0.58, d.l - 0.22), hedgeMat)
        shrub.position.set(d.x, 0.74, d.z); shrub.castShadow = true; shrub.receiveShadow = true
        shrub.userData.sensorLabel = d.name; root.add(shrub)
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
      // Granite tree pit + textured bark trunk + branching upper limbs
      const pit = new T.Mesh(new T.BoxGeometry(d.w, 0.16, d.l), curbMat)
      pit.position.set(d.x, 0.08, d.z); pit.castShadow = true; pit.receiveShadow = true
      pit.userData.sensorLabel = d.name; root.add(pit)
      const dirt = new T.Mesh(new T.BoxGeometry(d.w - 0.16, 0.17, d.l - 0.16), soilMat)
      dirt.position.set(d.x, 0.085, d.z); dirt.receiveShadow = true; root.add(dirt)
      const trunk = new T.Mesh(new T.CylinderGeometry(0.13, 0.21, 2.85, 12), barkMat)
      trunk.position.set(d.x, 1.42, d.z); trunk.castShadow = true; trunk.receiveShadow = true
      trunk.userData.sensorLabel = d.name; root.add(trunk)
      // Forked upper boughs & multi-layered dappled foliage canopy (inside ceiling so top-down plan stays clear!)
      for (let b = 0; b < 4; b++) {
        const ang = b * (PI / 2) + treeRand() * 0.5
        const limb = new T.Mesh(new T.CylinderGeometry(0.045, 0.085, 1.35, 8), barkMat)
        limb.position.set(d.x + Math.cos(ang) * 0.42, 3.05, d.z + Math.sin(ang) * 0.42)
        limb.rotation.set(Math.sin(ang) * 0.55, 0, -Math.cos(ang) * 0.55)
        limb.castShadow = true; ceiling.add(limb)
      }
      // AAA Organic Canopy: 46 dense multi-tier alpha-cutout leafy branch cards (inner shaded core + sunlit crown, zero spherical core!)
      const cardGeo = new T.PlaneGeometry(1.65, 1.65)
      for (let k = 0; k < 46; k++) {
        const inner = k < 12
        const phi = Math.acos(1 - 2 * (((k % 34) + 0.5) / 34))
        const theta = PI * (1 + Math.sqrt(5)) * k + treeRand() * 0.45
        const rad = inner ? (0.18 + treeRand() * 0.52) : (0.72 + treeRand() * 1.18)
        const ox = Math.sin(phi) * Math.cos(theta) * rad * 1.18
        const oy = Math.cos(phi) * rad * 0.88
        const oz = Math.sin(phi) * Math.sin(theta) * rad * 1.18
        const tier = inner ? 2 : (oy > 0.32 ? 0 : oy > -0.32 ? 1 : 2)
        const card = new T.Mesh(cardGeo, sprigMats[tier])
        card.position.set(d.x + ox, 4.12 + oy, d.z + oz)
        card.rotation.set((treeRand() - 0.5) * 1.7, treeRand() * PI * 2, (treeRand() - 0.5) * 1.7)
        const sc = inner ? (0.95 + treeRand() * 0.40) : (0.82 + treeRand() * 0.55)
        card.scale.setScalar(sc)
        card.castShadow = true; card.receiveShadow = true
        ceiling.add(card)
      }
    } else if (d.kind === 'scooter') {
      buildScooter(d, root)
    }
  }

  // Streetlamps along outer sidewalks in street/lot scenes (visual-only, zero collision impact)
  if (spec.theme === 'street') {
    buildStreetLamp(-15.5, 4.2, -1, metalMat, ceiling)
    buildStreetLamp(13.5, 4.2, -1, metalMat, ceiling)
  }

  // Authentic High-Gloss Convex Corner Traffic Mirror (Hutong 90°)
  if (spec.convexMirror) {
    const cm = spec.convexMirror
    const pole = new T.Mesh(new T.CylinderGeometry(0.04, 0.042, 2.45, 12), metalMat)
    pole.position.set(cm.x, 1.225, cm.z); pole.castShadow = true; root.add(pole)
    const head = new T.Group()
    head.position.set(cm.x, 2.18, cm.z)
    head.lookAt(cm.aimX ?? (cm.x - 1.5), 1.55, cm.aimZ ?? (cm.z + 5.0))
    const rim = new T.Mesh(
      new T.CylinderGeometry(0.41, 0.41, 0.11, 28),
      new T.MeshStandardMaterial({color: 0xe64820, roughness: 0.34, metalness: 0.08})
    )
    rim.rotation.x = PI / 2; rim.position.z = -0.025; rim.castShadow = true
    const visor = new T.Mesh(
      new T.CylinderGeometry(0.42, 0.42, 0.18, 24, 1, true, -PI * 0.42, PI * 0.84),
      new T.MeshStandardMaterial({color: 0xe64820, roughness: 0.36, metalness: 0.06, side: T.DoubleSide})
    )
    visor.rotation.x = PI / 2; visor.position.z = 0.04
    const dome = new T.Mesh(
      new T.SphereGeometry(0.36, 24, 16, 0, PI * 2, 0, PI * 0.44),
      new T.MeshPhysicalMaterial({
        color: 0xdce6ee, metalness: 0.94, roughness: 0.04, clearcoat: 1.0, clearcoatRoughness: 0.03,
        envMapIntensity: 1.35,
      })
    )
    dome.rotation.x = PI / 2; dome.position.z = -0.06
    head.add(rim, visor, dome)
    root.add(head)
  }

  // Rich varied urban city buildings with 4 architectural styles, 3D streetfront shops (沿街底商门面),
  // awnings, pilasters, balconies, AC units, rooftop penthouses & plug-and-play ImageGen facade slots
  buildUrbanBuildings(spec, textures, ceiling)

  root.userData.updateSensors = () => {}
  return root
}
