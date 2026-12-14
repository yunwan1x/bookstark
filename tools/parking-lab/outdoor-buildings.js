import * as T from 'three'

const PI = Math.PI

function seeded(seed = 2026) {
  return () => ((seed = seed * 16807 % 2147483647) / 2147483647)
}

function makeTex(w, h, paint, {srgb = true, repeatX = 1, repeatY = 1, aniso = 16} = {}) {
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

// 4 authentic Chinese urban architectural styles:
// 0: Warm cream sandstone/stucco residential + convenience/bakery/pharmacy streetfront
// 1: 1990s-2000s terracotta/ochre ceramic-tile neighborhood block + lively noodle/fruit/hardware shops
// 2: Contemporary pale-grey stone & charcoal aluminum spandrel apartment + boutique coffee/bank/tea shops
// 3: Classic cool-white / pale-slate mosaic-tile community block + supermarket/print/laundry shops
const STYLES = [
  {
    name: 'warm-stucco',
    wallTop: '#ebe1cf', wallMid: '#dfd3be', wallBot: '#cec1ab',
    trim: '#f4ede0', trimShadow: '#afa38e',
    mullion: '#3a4149', balconyRail: '#56606b',
    glassTop: '#7ea5be', glassBot: '#334d63',
    tileMode: 'stucco', baseStone: '#999286', podiumHex: 0xd8d0c2,
    signBg: ['#1f6f54', '#5c3c28', '#226f5a'],
  },
  {
    name: 'terracotta-brick',
    wallTop: '#c98b70', wallMid: '#b8785e', wallBot: '#a1664e',
    trim: '#e4dbd0', trimShadow: '#7b4c3a',
    mullion: '#dcddd9', balconyRail: '#c6c9cc',
    glassTop: '#6e93ad', glassBot: '#293f52',
    tileMode: 'ceramic-red', baseStone: '#7d7a74', podiumHex: 0xcbc2b5,
    signBg: ['#9e2c22', '#2d7a44', '#b55220'],
  },
  {
    name: 'modern-grey',
    wallTop: '#d7dbe0', wallMid: '#c6cbd2', wallBot: '#aeb5be',
    trim: '#3c434d', trimShadow: '#2a3038',
    mullion: '#262b33', balconyRail: '#323944',
    glassTop: '#8db4cf', glassBot: '#2d475e',
    tileMode: 'modern-panel', baseStone: '#5a6068', podiumHex: 0x454b54,
    signBg: ['#23272c', '#184e68', '#3c4f44'],
  },
  {
    name: 'white-tile',
    wallTop: '#e3e5e4', wallMid: '#d5d8d8', wallBot: '#c1c5c6',
    trim: '#9ea5ac', trimShadow: '#7d858c',
    mullion: '#454d56', balconyRail: '#6a747e',
    glassTop: '#7ca2ba', glassBot: '#31495d',
    tileMode: 'white-mosaic', baseStone: '#868b90', podiumHex: 0xcbd0d4,
    signBg: ['#1f4f82', '#2b6178', '#7d373c'],
  },
]

// Authentic Chinese neighborhood streetfront shops (3D projecting fascia signboards + awnings)
const SHOP_CATALOG = [
  {title: '全时便利', sub: '24H CONVENIENCE', bg: '#186a4b', stripe: '#f2992e', fg: '#ffffff', awning: ['#1a6d4d', '#f5f2ea']},
  {title: '麦香烘焙', sub: 'ARTISAN BAKERY', bg: '#4e3322', stripe: '#d9a45b', fg: '#fff6e8', awning: ['#6b442a', '#efe3cf']},
  {title: '益民大药房', sub: '医保定点 · PHARMACY', bg: '#167a54', stripe: '#ffffff', fg: '#ffffff', awning: null},
  {title: '老街牛肉面', sub: '手工拉面 · 特色小吃', bg: '#a3261d', stripe: '#eab84a', fg: '#fff6e0', awning: ['#9c271e', '#f2e8d5']},
  {title: '鲜果时光', sub: '精品水果 · 每日直采', bg: '#2c7a38', stripe: '#f4bd2a', fg: '#ffffff', awning: ['#2f823c', '#f5c736']},
  {title: '街角咖啡', sub: 'SPECIALTY COFFEE', bg: '#23262b', stripe: '#c5985b', fg: '#f4e7d2', awning: ['#292d33', '#383d45']},
  {title: '邻里生活超市', sub: '生鲜日百 · FRESH MART', bg: '#1b537a', stripe: '#eb6c3d', fg: '#ffffff', awning: ['#1e5880', '#edf1f5']},
  {title: '晨光图文快印', sub: '打印复印 · 广告装订', bg: '#214c8c', stripe: '#42b8e8', fg: '#ffffff', awning: null},
  {title: '净衣坊干洗', sub: '奢护洗鞋 · LAUNDRY', bg: '#2c5a70', stripe: '#77d1c6', fg: '#ffffff', awning: ['#2f5f75', '#eaf3f6']},
  {title: '花间茶社', sub: '鲜花绿植 · TEA & FLOWER', bg: '#3e5948', stripe: '#d6c19e', fg: '#f7f2e8', awning: ['#45614f', '#eee8dc']},
  {title: '民生社区银行', sub: '24H 自助服务 · ATM', bg: '#144c6e', stripe: '#22a699', fg: '#ffffff', awning: null},
  {title: '好邻居五金', sub: '水电日杂 · 锁具维修', bg: '#9e4722', stripe: '#f0c254', fg: '#fff9ec', awning: ['#944423', '#efe5d4']},
]

function drawWallTextureBase(c, w, h, st, textures, rand) {
  const g = c.createLinearGradient(0, 0, 0, h)
  g.addColorStop(0, st.wallTop)
  g.addColorStop(0.62, st.wallMid)
  g.addColorStop(1, st.wallBot)
  c.fillStyle = g
  c.fillRect(0, 0, w, h)

  if (st.tileMode === 'ceramic-red') {
    const rw = 16, rh = 28
    for (let y = 0; y < h; y += rh) {
      for (let x = 0; x < w; x += rw) {
        const d = (rand() - 0.5) * 18
        c.fillStyle = `rgba(${d > 0 ? 255 : 40},${d > 0 ? 235 : 20},${d > 0 ? 215 : 15},${Math.abs(d) / 210})`
        c.fillRect(x + 1, y + 1, rw - 2, rh - 2)
      }
      c.fillStyle = 'rgba(72,42,30,0.22)'
      c.fillRect(0, y, w, 1.5)
    }
    c.fillStyle = 'rgba(72,42,30,0.14)'
    for (let x = 0; x < w; x += rw) c.fillRect(x, 0, 1, h)
    tilePhoto(c, textures?.brick || textures?.wall, w, h, 512, 0.14, 'overlay')
  } else if (st.tileMode === 'white-mosaic') {
    const step = 18
    for (let y = 0; y < h; y += step) { c.fillStyle = 'rgba(70,78,86,0.13)'; c.fillRect(0, y, w, 1) }
    for (let x = 0; x < w; x += step) { c.fillStyle = 'rgba(70,78,86,0.10)'; c.fillRect(x, 0, 1, h) }
    tilePhoto(c, textures?.concrete, w, h, 512, 0.22, 'overlay')
  } else if (st.tileMode === 'modern-panel') {
    c.strokeStyle = 'rgba(38,44,52,0.22)'
    c.lineWidth = 2
    for (let y = 0; y < h; y += 64) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke() }
    for (let x = 0; x < w; x += 128) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke() }
    tilePhoto(c, textures?.concrete, w, h, 512, 0.12, 'overlay')
  } else {
    tilePhoto(c, textures?.concrete, w, h, 512, 0.20, 'overlay')
  }
}

function drawUpperResidential(c, w, h, st, floors, cols, rand, isGable = false) {
  const fh = h / floors
  const cw = w / cols

  if (isGable) {
    c.fillStyle = 'rgba(28,32,36,0.10)'
    c.fillRect(w * 0.48, 0, 4, h)
    for (let f = 0; f < floors; f++) {
      const fy = f * fh
      c.fillStyle = st.trim
      c.fillRect(0, fy + fh - 6, w, 5)
      const wx = w * 0.43, wy = fy + fh * 0.24, ww = w * 0.14, wh = fh * 0.48
      c.fillStyle = '#333b44'; c.fillRect(wx - 4, wy - 4, ww + 8, wh + 8)
      const wg = c.createLinearGradient(wx, wy, wx, wy + wh)
      wg.addColorStop(0, st.glassTop); wg.addColorStop(1, st.glassBot)
      c.fillStyle = wg; c.fillRect(wx, wy, ww, wh)
      c.fillStyle = 'rgba(255,255,255,0.22)'; c.fillRect(wx + 3, wy + 3, ww * 0.3, wh - 6)
      c.fillStyle = st.mullion; c.fillRect(wx, wy + wh * 0.5, ww, 3)
    }
    return
  }

  for (let f = 0; f < floors; f++) {
    const fy = f * fh
    if (st.tileMode === 'modern-panel') {
      c.fillStyle = st.trim; c.fillRect(0, fy + fh - 26, w, 22)
      c.fillStyle = 'rgba(255,255,255,0.16)'; c.fillRect(0, fy + fh - 26, w, 3)
    } else {
      c.fillStyle = st.trim; c.fillRect(0, fy + fh - 12, w, 8)
      c.fillStyle = 'rgba(25,28,32,0.18)'; c.fillRect(0, fy + fh - 4, w, 4)
    }

    for (let col = 0; col < cols; col++) {
      const isBalcony = (col % 2 === 1) && st.tileMode !== 'modern-panel'
      const padX = st.tileMode === 'modern-panel' ? cw * 0.08 : (isBalcony ? cw * 0.07 : cw * 0.14)
      const wx = col * cw + padX
      const ww = cw - padX * 2
      const wy = fy + fh * (st.tileMode === 'modern-panel' ? 0.13 : 0.16)
      const wh = fh * (isBalcony ? 0.70 : 0.58)

      c.fillStyle = 'rgba(22,26,30,0.44)'
      c.fillRect(wx - 4, wy - 4, ww + 8, wh + 6)
      c.fillStyle = st.mullion
      c.fillRect(wx - 2, wy - 2, ww + 4, wh + 4)

      const wg = c.createLinearGradient(wx, wy, wx + ww * 0.3, wy + wh)
      const warmRoom = rand() > 0.72
      wg.addColorStop(0, warmRoom ? '#97aebc' : st.glassTop)
      wg.addColorStop(0.55, warmRoom ? '#6b757a' : '#4a6b84')
      wg.addColorStop(1, warmRoom ? '#524940' : st.glassBot)
      c.fillStyle = wg
      c.fillRect(wx, wy, ww, wh)

      const curtain = rand()
      if (curtain > 0.34) {
        c.fillStyle = curtain > 0.7 ? 'rgba(242,235,220,0.36)' : 'rgba(218,224,230,0.25)'
        const cW = ww * (0.19 + rand() * 0.22)
        c.fillRect(wx + 2, wy + 2, cW, wh - 4)
        if (curtain > 0.54) c.fillRect(wx + ww - cW - 2, wy + 2, cW, wh - 4)
      }

      c.fillStyle = 'rgba(235,246,255,0.22)'
      c.beginPath()
      c.moveTo(wx + 3, wy + 3); c.lineTo(wx + ww * 0.48, wy + 3)
      c.lineTo(wx + ww * 0.22, wy + wh - 3); c.lineTo(wx + 3, wy + wh - 3)
      c.closePath(); c.fill()

      c.fillStyle = st.mullion
      const panes = st.tileMode === 'modern-panel' ? 3 : 2
      for (let p = 1; p < panes; p++) c.fillRect(wx + (ww * p) / panes - 2, wy, 4, wh)
      c.fillRect(wx, wy + wh * 0.28, ww, 3)

      if (isBalcony) {
        const bH = wh * 0.36, bY = wy + wh - bH
        c.fillStyle = st.trim; c.fillRect(wx - 2, bY, ww + 4, bH + 2)
        c.fillStyle = 'rgba(24,28,32,0.18)'; c.fillRect(wx - 2, bY + bH - 4, ww + 4, 4)
        c.fillStyle = st.balconyRail; c.fillRect(wx - 2, bY - 4, ww + 4, 4)
      }

      c.fillStyle = '#e7e2d8'; c.fillRect(wx - 5, wy + wh + 2, ww + 10, 6)
      c.fillStyle = 'rgba(32,34,34,0.14)'
      c.fillRect(wx - 4, wy + wh + 8, 10, 16)
      c.fillRect(wx + ww - 6, wy + wh + 8, 10, 16)
    }
  }
}

// Dedicated 1024x512 Ground-Floor Streetfront Commercial Podium (always exact 3.90 m tall!)
function drawShopPodiumCanvas(c, w, h, st, textures, rand) {
  c.fillStyle = st.baseStone
  c.fillRect(0, 0, w, h)
  tilePhoto(c, textures?.concrete, w, h, 256, 0.22, 'overlay')

  // Top fascia signboard transom band (top 26% = y 2.88..3.90m, behind 3D projecting signboards)
  const fasciaH = Math.round(h * 0.27)
  c.fillStyle = '#2a2f36'
  c.fillRect(0, 0, w, fasciaH)
  c.fillStyle = 'rgba(255,255,255,0.12)'
  c.fillRect(0, 0, w, 5)
  c.fillStyle = 'rgba(0,0,0,0.35)'
  c.fillRect(0, fasciaH - 6, w, 6)

  const shopCount = 3
  const sw = w / shopCount
  for (let i = 0; i < shopCount; i++) {
    const sx = i * sw
    const pier = 20
    c.fillStyle = st.signBg[i % st.signBg.length]
    c.fillRect(sx + pier * 0.5, 12, sw - pier, fasciaH - 24)

    const gx = sx + pier
    const gy = fasciaH + 10
    const gw = sw - pier * 2
    const gh = h - fasciaH - 26

    // Warm/cool inviting retail interior depth
    const warmInterior = i % 2 === 0
    const ig = c.createLinearGradient(gx, gy, gx, gy + gh)
    if (warmInterior) {
      ig.addColorStop(0, '#6a5337')
      ig.addColorStop(0.32, '#9b7b4e')
      ig.addColorStop(0.76, '#504132')
      ig.addColorStop(1, '#26221f')
    } else {
      ig.addColorStop(0, '#465e6b')
      ig.addColorStop(0.32, '#73909c')
      ig.addColorStop(0.76, '#3a4a54')
      ig.addColorStop(1, '#20272d')
    }
    c.fillStyle = ig
    c.fillRect(gx, gy, gw, gh)

    // Soft ambient interior ceiling pendant halos & retail atmosphere (no blocky CG squares!)
    for (let l = 0; l < 3; l++) {
      const lx = gx + gw * (0.20 + l * 0.30), ly = gy + gh * 0.14
      const lg = c.createRadialGradient(lx, ly, 2, lx, ly, gw * 0.24)
      lg.addColorStop(0, warmInterior ? 'rgba(255,236,196,0.72)' : 'rgba(224,244,255,0.62)')
      lg.addColorStop(0.45, warmInterior ? 'rgba(225,182,122,0.24)' : 'rgba(150,196,216,0.20)')
      lg.addColorStop(1, 'rgba(0,0,0,0)')
      c.fillStyle = lg
      c.fillRect(gx, gy, gw, gh * 0.55)
    }

    // Subtle shadowed interior wall depth, display shelves & warm wooden counter silhouette
    c.fillStyle = 'rgba(24,20,18,0.44)'
    c.fillRect(gx + 6, gy + gh * 0.30, gw * 0.56, gh * 0.44)
    for (let s = 0; s < 3; s++) {
      const sy = gy + gh * (0.38 + s * 0.14)
      c.fillStyle = warmInterior ? 'rgba(182,148,108,0.26)' : 'rgba(155,185,202,0.24)'
      c.fillRect(gx + 12, sy, gw * 0.50, 3)
      c.fillStyle = 'rgba(218,198,172,0.18)'
      for (let m = 0; m < 8; m++) {
        const bw = 6 + ((m * 7 + i * 3 + s * 5) % 9)
        const bh = 7 + ((m * 5 + s * 7) % 10)
        c.fillRect(gx + 14 + m * (gw * 0.060), sy - bh, bw, bh)
      }
    }
    // Softly lit menu board / promotional poster inside storefront window
    c.fillStyle = warmInterior ? 'rgba(235,212,175,0.26)' : 'rgba(205,228,242,0.24)'
    c.fillRect(gx + gw * 0.10, gy + gh * 0.46, gw * 0.16, gh * 0.24)
    c.fillStyle = 'rgba(32,28,24,0.34)'
    c.fillRect(gx + gw * 0.12, gy + gh * 0.52, gw * 0.12, 3)
    c.fillRect(gx + gw * 0.12, gy + gh * 0.58, gw * 0.09, 3)
    c.fillStyle = warmInterior ? '#362a21' : '#28333c'
    c.fillRect(gx + 4, gy + gh * 0.74, gw * 0.58, gh * 0.26)

    // Realistic daytime sky & street glass reflection glazed over dark retail interior
    const rg = c.createLinearGradient(gx, gy, gx + gw * 0.85, gy + gh)
    rg.addColorStop(0, 'rgba(196,222,242,0.44)')
    rg.addColorStop(0.42, 'rgba(132,164,188,0.22)')
    rg.addColorStop(0.75, 'rgba(56,74,90,0.18)')
    rg.addColorStop(1, 'rgba(28,38,48,0.34)')
    c.fillStyle = rg
    c.fillRect(gx, gy, gw, gh)

    c.fillStyle = 'rgba(244,250,255,0.22)'
    c.beginPath()
    c.moveTo(gx + 10, gy); c.lineTo(gx + gw * 0.34, gy)
    c.lineTo(gx + gw * 0.12, gy + gh); c.lineTo(gx + 4, gy + gh)
    c.closePath(); c.fill()

    // Storefront mullion frame + glass entrance door on right 38%
    c.strokeStyle = '#23282e'; c.lineWidth = 7
    c.strokeRect(gx + 3, gy + 3, gw - 6, gh - 6)
    const doorX = gx + gw * 0.62
    c.fillStyle = '#23282e'
    c.fillRect(doorX, gy, 7, gh)
    c.fillRect(doorX + (gw * 0.38) * 0.5, gy, 4, gh)
    // Door safety decal stripe + chrome push handles
    c.fillStyle = 'rgba(255,255,255,0.45)'
    c.fillRect(doorX + 6, gy + gh * 0.52, gw * 0.38 - 12, 4)
    c.fillStyle = '#d8e0e6'
    c.fillRect(doorX + (gw * 0.38) * 0.5 - 12, gy + gh * 0.44, 5, gh * 0.20)
    c.fillRect(doorX + (gw * 0.38) * 0.5 + 11, gy + gh * 0.44, 5, gh * 0.20)

    // Granite dividing pilaster
    c.fillStyle = st.baseStone
    c.fillRect(sx, fasciaH, pier, h - fasciaH)
    c.fillStyle = 'rgba(255,255,255,0.16)'; c.fillRect(sx + 2, fasciaH, 3, h - fasciaH)
    c.fillStyle = 'rgba(15,18,22,0.30)'; c.fillRect(sx + pier - 3, fasciaH, 3, h - fasciaH)
  }

  // Sidewalk contact granite threshold + grounded AO shadow
  c.fillStyle = '#6a6e70'; c.fillRect(0, h - 16, w, 16)
  const ao = c.createLinearGradient(0, h - 36, 0, h)
  ao.addColorStop(0, 'rgba(18,20,22,0)')
  ao.addColorStop(1, 'rgba(12,14,16,0.54)')
  c.fillStyle = ao; c.fillRect(0, h - 36, w, 36)
}

// Build paired PBR material sets for one architectural style.
// Plug-and-play ready for genuine ImageGen orthographic facades via `textures.facade1..4`!
function makeStylePBR(styleIdx, textures) {
  const st = STYLES[styleIdx % STYLES.length]
  const photo = textures?.[`facade${(styleIdx % 4) + 1}`]
  const hasPhoto = Boolean(photo?.width > 0)
  const floors = 4, cols = 4
  const seedBase = 1200 + styleIdx * 137

  // Upper residential tower PBR (4 floors per tile = ~11.2 m real-world height; exact 0..0.72 crop on ImageGen photos!)
  const upperMap = makeTex(1024, 1024, (c, w, h) => {
    if (hasPhoto) {
      c.drawImage(photo, 0, 0, photo.width, photo.height * 0.72, 0, 0, w, h)
      return
    }
    const rand = seeded(seedBase)
    drawWallTextureBase(c, w, h, st, textures, rand)
    drawUpperResidential(c, w, h, st, floors, cols, rand, false)
  })

  const upperRough = makeTex(512, 512, (c, w, h) => {
    c.fillStyle = '#dcdcdc'; c.fillRect(0, 0, w, h)
    if (hasPhoto) {
      c.drawImage(photo, 0, 0, photo.width, photo.height * 0.72, 0, 0, w, h)
      const img = c.getImageData(0, 0, w, h), d = img.data
      for (let i = 0; i < d.length; i += 4) {
        const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]
        const glassy = (lum < 120 && d[i + 2] - d[i] > 6) || lum < 68
        d[i] = d[i + 1] = d[i + 2] = glassy ? 38 : 222
      }
      c.putImageData(img, 0, 0)
      return
    }
    const fh = h / floors, cw = w / cols
    c.fillStyle = '#242424'
    for (let f = 0; f < floors; f++)
      for (let col = 0; col < cols; col++)
        c.fillRect(col * cw + cw * 0.14, f * fh + fh * 0.16, cw * 0.72, fh * 0.54)
  }, {srgb: false})

  const upperBump = makeTex(512, 512, (c, w, h) => {
    c.fillStyle = '#d4d4d4'; c.fillRect(0, 0, w, h)
    if (hasPhoto) {
      c.drawImage(photo, 0, 0, photo.width, photo.height * 0.72, 0, 0, w, h)
      const img = c.getImageData(0, 0, w, h), d = img.data
      for (let i = 0; i < d.length; i += 4) {
        const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]
        const v = Math.max(25, Math.min(235, (lum - 115) * 1.5 + 128)) | 0
        d[i] = d[i + 1] = d[i + 2] = v
      }
      c.putImageData(img, 0, 0)
      return
    }
    const fh = h / floors, cw = w / cols
    for (let f = 0; f < floors; f++) {
      c.fillStyle = '#f2f2f2'; c.fillRect(0, f * fh + fh - 8, w, 6)
      c.fillStyle = '#363636'
      for (let col = 0; col < cols; col++)
        c.fillRect(col * cw + cw * 0.14, f * fh + fh * 0.16, cw * 0.72, fh * 0.54)
    }
  }, {srgb: false})

  // Dedicated 1F Ground-Floor Commercial Shopfront Podium PBR (exact 3.90 m tall, 0.72..1.00 crop of ImageGen photo!)
  const shopMap = makeTex(1024, 512, (c, w, h) => {
    if (hasPhoto) {
      c.drawImage(photo, 0, photo.height * 0.72, photo.width, photo.height * 0.28, 0, 0, w, h)
      return
    }
    const rand = seeded(seedBase + 77)
    drawShopPodiumCanvas(c, w, h, st, textures, rand)
  })

  const shopRough = makeTex(512, 256, (c, w, h) => {
    c.fillStyle = '#d0d0d0'; c.fillRect(0, 0, w, h)
    if (hasPhoto) {
      c.drawImage(photo, 0, photo.height * 0.72, photo.width, photo.height * 0.28, 0, 0, w, h)
      const img = c.getImageData(0, 0, w, h), d = img.data
      for (let y = 0; y < h; y++) {
        const glassZone = y > h * 0.34 && y < h * 0.96
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4
          const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]
          const v = (glassZone && lum < 135) ? 44 : 206
          d[i] = d[i + 1] = d[i + 2] = v
        }
      }
      c.putImageData(img, 0, 0)
      return
    }
    c.fillStyle = '#181818' // crisp reflective shop vitrine glass
    c.fillRect(0, h * 0.29, w, h * 0.64)
  }, {srgb: false})

  const shopBump = makeTex(512, 256, (c, w, h) => {
    c.fillStyle = '#d6d6d6'; c.fillRect(0, 0, w, h)
    if (hasPhoto) {
      c.drawImage(photo, 0, photo.height * 0.72, photo.width, photo.height * 0.28, 0, 0, w, h)
      const img = c.getImageData(0, 0, w, h), d = img.data
      for (let i = 0; i < d.length; i += 4) {
        const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]
        const v = Math.max(28, Math.min(235, (lum - 110) * 1.45 + 128)) | 0
        d[i] = d[i + 1] = d[i + 2] = v
      }
      c.putImageData(img, 0, 0)
      return
    }
    c.fillStyle = '#363636'; c.fillRect(0, h * 0.29, w, h * 0.64)
    c.fillStyle = '#f2f2f2'
    for (let i = 0; i <= 3; i++) c.fillRect(i * (w / 3) - 6, h * 0.27, 12, h * 0.73)
  }, {srgb: false})

  // Side gable wall PBR (no shopfronts on perpendicular gable ends!)
  const gableMap = makeTex(512, 1024, (c, w, h) => {
    const rand = seeded(seedBase + 55)
    drawWallTextureBase(c, w, h, st, textures, rand)
    drawUpperResidential(c, w, h, st, 4, 2, rand, true)
    c.fillStyle = st.baseStone; c.fillRect(0, h * 0.88, w, h * 0.12)
  })

  return {st, hasPhoto, upperMap, upperRough, upperBump, shopMap, shopRough, shopBump, gableMap}
}

function makeSignboardTexture(shop) {
  return makeTex(512, 128, (c, w, h) => {
    c.fillStyle = shop.bg
    c.fillRect(0, 0, w, h)
    const ov = c.createLinearGradient(0, 0, 0, h)
    ov.addColorStop(0, 'rgba(255,255,255,0.14)')
    ov.addColorStop(0.5, 'rgba(255,255,255,0.02)')
    ov.addColorStop(1, 'rgba(0,0,0,0.24)')
    c.fillStyle = ov; c.fillRect(0, 0, w, h)
    c.fillStyle = shop.stripe
    c.fillRect(0, 0, w, 10)
    c.fillRect(0, h - 8, w, 8)
    c.fillRect(26, 26, 12, h - 52)
    c.fillStyle = shop.fg
    c.font = '700 48px "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif'
    c.textBaseline = 'middle'
    c.fillText(shop.title, 54, 53)
    c.fillStyle = 'rgba(255,255,255,0.84)'
    c.font = '600 18px system-ui, -apple-system, "Noto Sans SC", sans-serif'
    c.fillText(shop.sub, 56, 97)
  }, {aniso: 16})
}

function makeAwningTexture(colors) {
  return makeTex(256, 128, (c, w, h) => {
    const stripes = 12, sw = w / stripes
    for (let i = 0; i < stripes; i++) {
      c.fillStyle = colors[i % 2]
      c.fillRect(i * sw, 0, sw, h)
    }
    const g = c.createLinearGradient(0, 0, 0, h)
    g.addColorStop(0, 'rgba(0,0,0,0.22)')
    g.addColorStop(0.7, 'rgba(255,255,255,0.05)')
    g.addColorStop(1, 'rgba(0,0,0,0.28)')
    c.fillStyle = g; c.fillRect(0, 0, w, h)
  }, {aniso: 8})
}

function cloneTex(src, rx, ry) {
  const t = src.clone()
  t.needsUpdate = true
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.repeat.set(rx, ry)
  return t
}

// Add 3D architectural relief: projecting fascia signboards, sloped awnings, shop pilasters,
// podium cornice ledge, upper-floor balcony ledges, hanging AC outdoor units, rooftop penthouse!
function addBuildingRelief(b, bIdx, set, faceDir, shopCount, podiumH, parent, mats, signCache, awningCache) {
  const alongX = faceDir === '+z' || faceDir === '-z'
  const span = alongX ? b.w : b.l
  const depth = alongX ? b.l : b.w
  const sign = (faceDir === '+z' || faceDir === '+x') ? 1 : -1

  const placeOnFace = (mesh, u, y, out) => {
    if (alongX) {
      mesh.position.set(b.x + u, y, b.z + sign * (depth / 2 + out))
      mesh.rotation.y = sign > 0 ? 0 : PI
    } else {
      mesh.position.set(b.x + sign * (depth / 2 + out), y, b.z - sign * u)
      mesh.rotation.y = sign > 0 ? PI / 2 : -PI / 2
    }
    parent.add(mesh)
  }

  // 1. 3D Ground-Floor Streetfront Shops (skip duplicate 3D signboards if ImageGen photo already painted shops, keep subtle 3D cornice & pilasters!)
  if (shopCount > 0) {
    // 3D commercial podium top cornice belt separating 1F shops from 2F apartments
    const belt = new T.Mesh(new T.BoxGeometry(span + 0.16, 0.22, 0.30), mats.podiumTrim[bIdx % 4])
    belt.castShadow = true; belt.receiveShadow = true
    placeOnFace(belt, 0, podiumH + 0.04, 0.15)

    const bayW = span / shopCount
    if (!set.hasPhoto) {
      const signY = 3.46, signH = 0.80
      for (let i = 0; i < shopCount; i++) {
        const shop = SHOP_CATALOG[(bIdx * 3 + i * 5 + (b.style ?? 0) * 2) % SHOP_CATALOG.length]
        const uCenter = -span / 2 + (i + 0.5) * bayW
        const sW = Math.max(1.8, bayW - 0.34)

        let sMat = signCache.get(shop.title)
        if (!sMat) {
          const sTex = makeSignboardTexture(shop)
          sMat = new T.MeshStandardMaterial({
            map: sTex, roughness: 0.34, metalness: 0.08,
            emissive: new T.Color(0xffffff), emissiveMap: sTex, emissiveIntensity: 0.14,
          })
          signCache.set(shop.title, sMat)
        }
        const box = new T.Mesh(
          new T.BoxGeometry(sW, signH, 0.22),
          [mats.frame, mats.frame, mats.frame, mats.frame, sMat, mats.frame]
        )
        box.castShadow = true; box.receiveShadow = true
        placeOnFace(box, uCenter, signY, 0.11)

        // 3D Sloped Fabric Storefront Awning (projected 0.44m cleanly over sidewalk, clear of trees & cars)
        if (shop.awning && (i + bIdx) % 2 === 0 && bayW >= 2.5) {
          const aKey = shop.awning.join('-')
          let aMat = awningCache.get(aKey)
          if (!aMat) {
            aMat = new T.MeshStandardMaterial({
              map: makeAwningTexture(shop.awning), roughness: 0.84, metalness: 0.02, side: T.DoubleSide,
            })
            awningCache.set(aKey, aMat)
          }
          const aw = new T.Mesh(new T.BoxGeometry(sW - 0.16, 0.06, 0.46), aMat)
          aw.rotation.x = 0.32
          aw.castShadow = true; aw.receiveShadow = true
          const awWrap = new T.Group()
          awWrap.add(aw)
          placeOnFace(awWrap, uCenter, 2.68, 0.22)
        }
      }
    }

    // 3D Stone Pilasters dividing ground-floor shops (only for canvas fallback; ImageGen photos already carry authentic pilasters!)
    if (!set.hasPhoto) {
      for (let i = 0; i <= shopCount; i++) {
        const u = -span / 2 + i * bayW
        const pil = new T.Mesh(new T.BoxGeometry(0.28, 2.95, 0.14), mats.pilaster)
        pil.castShadow = true; pil.receiveShadow = true
        placeOnFace(pil, u, 1.475, 0.07)
      }
    }
  }

  // 2. 3D Upper-Floor Balcony Ledges & Hanging White AC Outdoor Units (fallback only; ImageGen photos already have real aligned balconies & AC!)
  if (!set.hasPhoto) {
    const startY = shopCount > 0 ? (podiumH + 0.25) : 3.2
    const upperFloors = Math.max(1, Math.min(4, Math.floor((b.h - startY) / 2.85)))
    const bayCount = Math.max(2, Math.round(span / 3.8))
    const uStep = span / bayCount
    for (let f = 0; f < upperFloors; f++) {
      const fy = startY + f * 2.85
      if (fy + 1.4 > b.h) break
      for (let j = 0; j < bayCount; j++) {
        const u = -span / 2 + (j + 0.5) * uStep
        if ((j + bIdx) % 2 === 1 && uStep >= 2.6) {
          const slab = new T.Mesh(new T.BoxGeometry(uStep * 0.68, 0.14, 0.34), mats.parapet)
          slab.castShadow = true; slab.receiveShadow = true
          placeOnFace(slab, u, fy, 0.17)
        } else if ((f + j + bIdx) % 3 === 0) {
          const ac = new T.Mesh(new T.BoxGeometry(0.76, 0.54, 0.30), mats.acUnit)
          ac.castShadow = true
          placeOnFace(ac, u + uStep * 0.28, fy + 0.52, 0.15)
        }
      }
    }
  }

  // 3. Rooftop Parapet Crown + Asymmetric Elevator/Stairwell Penthouse Silhouette
  const crown = new T.Mesh(new T.BoxGeometry(b.w + 0.28, 0.38, b.l + 0.28), mats.parapet)
  crown.position.set(b.x, b.h + 0.19, b.z)
  parent.add(crown)

  if (b.h >= 9.5) {
    const pw = Math.min(4.2, b.w * 0.34)
    const pl = Math.min(2.2, b.l * 0.65)
    const ph = 1.5 + (bIdx % 3) * 0.55
    const pent = new T.Mesh(new T.BoxGeometry(pw, ph, pl), mats.penthouse)
    const shift = ((bIdx % 2 === 0 ? -1 : 1) * (b.w * 0.18))
    pent.position.set(b.x + (alongX ? shift : 0), b.h + ph / 2, b.z + (alongX ? 0 : shift))
    pent.castShadow = true
    parent.add(pent)
  }
}

export function buildUrbanBuildings(spec, textures, ceiling) {
  const isHutong = spec.theme === 'hutong'
  const showShops = !isHutong
  const PODIUM_H = 3.90

  const styleSets = [0, 1, 2, 3].map(i => makeStylePBR(i, textures))

  const mats = {
    parapet: new T.MeshStandardMaterial({color: 0xd6cfc3, roughness: 0.88, metalness: 0.02}),
    penthouse: new T.MeshStandardMaterial({color: 0xc8c2b7, roughness: 0.90, metalness: 0.02}),
    frame: new T.MeshStandardMaterial({color: 0x262b32, roughness: 0.48, metalness: 0.38}),
    pilaster: new T.MeshStandardMaterial({color: 0x86837c, roughness: 0.86, metalness: 0.04}),
    acUnit: new T.MeshStandardMaterial({color: 0xe2e4e0, roughness: 0.56, metalness: 0.12}),
    podiumTrim: STYLES.map(s => new T.MeshStandardMaterial({color: s.podiumHex, roughness: 0.82, metalness: 0.06})),
  }
  const signCache = new Map()
  const awningCache = new Map()

  // Varied distant horizon city blocks (distinct styles, heights & streetfront shops — eliminates cloned skyline!)
  const horizonExtras = isHutong ? [] : [
    {x: -31, z: -10.2, w: 11, h: 15.6, l: 8.2, style: 2, face: '+z', shops: 3},
    {x: -43, z: -10.6, w: 10, h: 11.2, l: 8.2, style: 1, face: '+z', shops: 2},
    {x: -31, z:  10.2, w: 11, h: 12.4, l: 8.2, style: 1, face: '-z', shops: 3},
    {x: -43, z:  10.6, w: 10, h: 14.8, l: 8.2, style: 3, face: '-z', shops: 2},
    {x:  31, z: -10.2, w: 11, h: 13.8, l: 8.2, style: 3, face: '+z', shops: 3},
    {x:  43, z: -10.6, w: 10, h: 16.4, l: 8.2, style: 0, face: '+z', shops: 2},
    {x:  31, z:  10.2, w: 11, h: 10.6, l: 8.2, style: 2, face: '-z', shops: 3},
    {x:  43, z:  10.6, w: 10, h: 14.4, l: 8.2, style: 0, face: '-z', shops: 2},
    // Far-end cross-avenue buildings closing both street horizons naturally in warm haze
    {x: -55, z:  -4.8, w: 9, h: 17.8, l: 13, style: 2, face: '+x', shops: 3},
    {x: -56, z:   9.0, w: 9, h: 12.6, l: 12, style: 1, face: '+x', shops: 2},
    {x:  55, z:   4.8, w: 9, h: 16.5, l: 13, style: 0, face: '-x', shops: 3},
    {x:  56, z:  -9.0, w: 9, h: 13.0, l: 12, style: 3, face: '-x', shops: 2},
  ]

  const allBuildings = [...(spec.buildings || []), ...horizonExtras]
  allBuildings.forEach((b, idx) => {
    const styleIdx = b.style != null ? b.style : (isHutong ? (idx % 2 === 0 ? 1 : 3) : (idx % 4))
    const set = styleSets[styleIdx % 4]

    const faceDir = b.face || (
      Math.abs(b.z) >= Math.abs(b.x) * 0.22
        ? (b.z > 0 ? '-z' : '+z')
        : (b.x > 0 ? '-x' : '+x')
    )
    const alongX = faceDir === '+z' || faceDir === '-z'
    const frontSpan = alongX ? b.w : b.l
    const sideSpan = alongX ? b.l : b.w
    const wantShops = showShops && (b.shops !== 0) && b.h > PODIUM_H + 2.0
    const shopCount = wantShops ? (b.shops || Math.max(2, Math.min(4, Math.round(frontSpan / 3.8)))) : 0

    const tintPalette = [0xffffff, 0xfaf4ea, 0xf3f6f9, 0xf8efe8, 0xeef2f0]
    const tint = new T.Color(tintPalette[idx % tintPalette.length])
    if (isHutong) tint.multiplyScalar(0.92)

    const repSide = Math.max(1, Math.round(sideSpan / 6.0))

    if (wantShops) {
      // TIER 1: Fixed real-world 3.90m Ground-Floor Commercial Shopfront Podium (exact ImageGen 1F storefront strip!)
      const repShopX = Math.max(1, Math.round(frontSpan / 11.8))
      const shopFrontMat = new T.MeshStandardMaterial({
        map: cloneTex(set.shopMap, repShopX, 1),
        roughnessMap: cloneTex(set.shopRough, repShopX, 1),
        bumpMap: cloneTex(set.shopBump, repShopX, 1), bumpScale: 0.035,
        color: tint, roughness: 0.88, metalness: 0.10, envMapIntensity: 1.15,
      })
      const shopSideMat = new T.MeshStandardMaterial({
        color: new T.Color(set.st.baseStone).multiply(tint), roughness: 0.90, metalness: 0.04,
      })
      const podiumMats = [
        faceDir === '+x' ? shopFrontMat : shopSideMat,
        faceDir === '-x' ? shopFrontMat : shopSideMat,
        mats.parapet, mats.parapet,
        faceDir === '+z' ? shopFrontMat : shopSideMat,
        faceDir === '-z' ? shopFrontMat : shopSideMat,
      ]
      const podium = new T.Mesh(new T.BoxGeometry(b.w, PODIUM_H, b.l), podiumMats)
      podium.position.set(b.x, PODIUM_H / 2, b.z)
      podium.receiveShadow = true
      ceiling.add(podium)

      // TIER 2: Accurately scaled Upper Residential Floors (quarter-floor snapped so rooflines NEVER cut windows!)
      const upperH = b.h - PODIUM_H
      const repUpperX = Math.max(1, Math.round(frontSpan / 11.8))
      const repUpperY = Math.max(2, Math.round(upperH / 2.8)) / 4
      const upperFrontMat = new T.MeshStandardMaterial({
        map: cloneTex(set.upperMap, repUpperX, repUpperY),
        roughnessMap: cloneTex(set.upperRough, repUpperX, repUpperY),
        bumpMap: cloneTex(set.upperBump, repUpperX, repUpperY), bumpScale: 0.04,
        color: tint, roughness: 0.90, metalness: 0.10, envMapIntensity: 1.05,
      })
      const gableMat = new T.MeshStandardMaterial({
        map: cloneTex(set.gableMap, repSide, Math.max(1, Math.round(upperH / 10.5))),
        color: tint, roughness: 0.92, metalness: 0.04, envMapIntensity: 0.7,
      })
      const upperMats = [
        faceDir === '+x' ? upperFrontMat : gableMat,
        faceDir === '-x' ? upperFrontMat : gableMat,
        mats.parapet, mats.parapet,
        faceDir === '+z' ? upperFrontMat : gableMat,
        faceDir === '-z' ? upperFrontMat : gableMat,
      ]
      const upper = new T.Mesh(new T.BoxGeometry(b.w, upperH, b.l), upperMats)
      upper.position.set(b.x, PODIUM_H + upperH / 2, b.z)
      upper.receiveShadow = true
      ceiling.add(upper)
    } else {
      // Pure residential / hutong surrounding block (quarter-floor snapped real ImageGen upper elevation!)
      const repFrontX = Math.max(1, Math.round(frontSpan / 11.8))
      const repFrontY = Math.max(2, Math.round(b.h / 2.8)) / 4
      const frontMat = new T.MeshStandardMaterial({
        map: cloneTex(set.upperMap, repFrontX, repFrontY),
        roughnessMap: cloneTex(set.upperRough, repFrontX, repFrontY),
        bumpMap: cloneTex(set.upperBump, repFrontX, repFrontY), bumpScale: 0.04,
        color: tint, roughness: 0.90, metalness: 0.10, envMapIntensity: 1.05,
      })
      const gableMat = new T.MeshStandardMaterial({
        map: cloneTex(set.gableMap, repSide, Math.max(1, Math.round(b.h / 10.5))),
        color: tint, roughness: 0.92, metalness: 0.04, envMapIntensity: 0.7,
      })
      const faceMats = [
        faceDir === '+x' ? frontMat : gableMat,
        faceDir === '-x' ? frontMat : gableMat,
        mats.parapet, mats.parapet,
        faceDir === '+z' ? frontMat : gableMat,
        faceDir === '-z' ? frontMat : gableMat,
      ]
      const body = new T.Mesh(new T.BoxGeometry(b.w, b.h, b.l), faceMats)
      body.position.set(b.x, b.h / 2, b.z)
      body.receiveShadow = true
      ceiling.add(body)
    }

    if (Math.abs(b.x) < 48) {
      addBuildingRelief(b, idx, set, faceDir, shopCount, PODIUM_H, ceiling, mats, signCache, awningCache)
    } else {
      const crown = new T.Mesh(new T.BoxGeometry(b.w + 0.25, 0.35, b.l + 0.25), mats.parapet)
      crown.position.set(b.x, b.h + 0.17, b.z)
      ceiling.add(crown)
    }
  })
}
