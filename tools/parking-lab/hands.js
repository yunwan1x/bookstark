import * as T from 'three'
import {steeringGrip} from './hands-pose.js'
import {worldLight} from './world-light.js'

const V = T.Vector3, Q = T.Quaternion, M4 = T.Matrix4
const rad = Math.PI / 180, tau = 2 * Math.PI
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))

function makeImageTex(img, fallbackRgb) {
  if (img && img.width > 0) {
    const tex = new T.Texture(img)
    tex.wrapS = tex.wrapT = T.RepeatWrapping
    tex.anisotropy = 16
    tex.needsUpdate = true
    return {tex, has: 1}
  }
  const d = new T.DataTexture(new Uint8Array([...fallbackRgb, 255]), 1, 1)
  d.wrapS = d.wrapT = T.RepeatWrapping
  d.needsUpdate = true
  return {tex: d, has: 0}
}

// Photorealistic GPU-skinned human skin (real ImageGen macro skin albedo + pore/furrow photo normal bump +
// pre-integrated RGB subsurface scattering + keratin nails) and real ImageGen ribbed knit sweater sleeve!
function skinMaterial(textures) {
  const skin = makeImageTex(textures?.handSkin, [196, 152, 122])
  const knit = makeImageTex(textures?.sleeveKnit, [62, 62, 64])
  return new T.ShaderMaterial({
    uniforms: {
      outdoorEnv: worldLight.outdoorEnv,
      sunDirW: worldLight.sunDirW,
      alleyShade: worldLight.alleyShade,
      skinMap: {value: skin.tex},
      knitMap: {value: knit.tex},
      hasSkinMap: {value: skin.has},
      hasKnitMap: {value: knit.has},
    },
    vertexShader: `
      #include <common>
      #include <skinning_pars_vertex>
      attribute vec3 tint;
      attribute float cloth;
      varying vec3 base, N, V, P, NW, VW, NO;
      varying vec2 tex;
      varying float yarn;
      void main() {
        vec3 objectNormal = normal;
        vec3 transformed = position;
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <skinning_vertex>
        vec4 w = modelMatrix * vec4(transformed, 1.);
        vec4 mv = viewMatrix * w;
        N = normalMatrix * objectNormal;
        V = -mv.xyz;
        NW = mat3(modelMatrix) * objectNormal;
        VW = cameraPosition - w.xyz;
        P = position;
        NO = normal;
        base = tint;
        tex = uv;
        yarn = cloth;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform float outdoorEnv, alleyShade, hasSkinMap, hasKnitMap;
      uniform vec3 sunDirW;
      uniform sampler2D skinMap, knitMap;
      varying vec3 base, N, V, P, NW, VW, NO;
      varying vec2 tex;
      varying float yarn;
      float hash3(vec3 p) {
        vec3 q = fract(p * vec3(.1031, .1030, .0973));
        q += dot(q, q.yxz + 33.33);
        return fract((q.x + q.y) * q.z);
      }
      float vnoise(vec3 p) {
        vec3 i = floor(p), f = fract(p);
        f = f * f * (3. - 2. * f);
        float a = mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y);
        float b = mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y);
        return mix(a, b, f.z) - .5;
      }
      // Triplanar photographic macro skin lookup in bind-pose object space (zero UV seams or stretching!)
      vec3 triSkinSample(vec3 p, vec3 wn) {
        vec3 b = pow(abs(wn), vec3(4.));
        b /= max(b.x + b.y + b.z, 1e-4);
        vec3 sx = texture2D(skinMap, p.zy).rgb;
        vec3 sy = texture2D(skinMap, p.xz).rgb;
        vec3 sz = texture2D(skinMap, p.xy).rgb;
        return sx * b.x + sy * b.y + sz * b.z;
      }
      float luma(vec3 c) { return dot(c, vec3(.299, .587, .114)); }
      void main() {
        vec3 n = normalize(N), v = normalize(V);
        vec3 nw = normalize(NW), vw = normalize(VW);
        vec3 no = normalize(NO);
        vec3 albedo = pow(max(base, vec3(.001)), vec3(2.2));
        float px = max(length(dFdx(P)), length(dFdy(P)));
        float aaPore = 1. - smoothstep(.35, 2.2, px);

        vec3 lW = outdoorEnv > .5 ? normalize(sunDirW) : normalize(vec3(-.35, .87, .41));
        vec3 Nuse = outdoorEnv > .5 ? nw : n;
        vec3 Vuse = outdoorEnv > .5 ? vw : v;

        vec3 c;
        if (yarn < .5) {
          float nail = step(yarn, -1.5);
          // Real ImageGen macro skin albedo + photo-luminance-derived pore & epidermal micro-crease normal bump!
          vec3 sp = P * .0185;
          vec3 photoSrgb = triSkinSample(sp, no);
          vec3 photoLin = pow(max(photoSrgb, vec3(.001)), vec3(2.2));
          float h0 = luma(photoSrgb);
          float eps = .0038;
          vec3 photoGrad = vec3(
            luma(triSkinSample(sp + vec3(eps, 0., 0.), no)) - h0,
            luma(triSkinSample(sp + vec3(0., eps, 0.), no)) - h0,
            luma(triSkinSample(sp + vec3(0., 0., eps), no)) - h0
          ) * 2.4 * hasSkinMap * aaPore;

          // Fine high-frequency micro-pore backup + subtle anatomical joint creases (thumb IP & dorsal wrist)
          float g0 = vnoise(P * 1.45);
          float wristFold = exp(-pow((P.y + 44.) / 3.8, 2.)) * (.5 + .5 * sin(P.y * 2.1 + g0 * 1.6));
          float thumbFold = exp(-pow((P.y - 18.) / 3.2, 2.)) * exp(-pow((abs(P.x) - 18.) / 12., 2.)) * (.5 + .5 * sin(P.y * 2.8));
          float knuckleFold = exp(-pow((P.y - 22.) / 4.6, 2.)) * smoothstep(-5., 26., P.z) * (.5 + .5 * sin(P.y * 1.85));
          float crease = (wristFold * .04 + thumbFold * .055 + knuckleFold * .035) * (1. - nail);

          vec3 Np = normalize(Nuse - photoGrad * (nail > .5 ? .04 : .46) + vec3(0., crease * 1.4, 0.));
          float nv = clamp(dot(Np, Vuse), 0., 1.);
          float edge = pow(1. - nv, 3.6);
          float fres = .028 + .972 * pow(1. - nv, 5.);
          float ndl = dot(Np, lW);
          float nh = max(dot(Np, normalize(Vuse + lW)), 0.);
          float up = clamp(Np.y * .5 + .5, 0., 1.);

          // Pre-integrated dual-band RGB Subsurface Scattering (realistic warm hemoglobin scatter at shadow terminator)
          vec3 wrapDiff = vec3(
            clamp((ndl + .48) / 1.48, 0., 1.),
            clamp((ndl + .26) / 1.26, 0., 1.),
            clamp((ndl + .15) / 1.15, 0., 1.)
          );
          float term = exp(-pow((ndl + .09) * 3.3, 2.));
          vec3 sssTint = vec3(.125, .036, .015) * term * (1. - nail * .78);

          // Combine real photographic skin albedo with vertex AO (inter-finger valleys, palm rim occlusion, cuff shadow)
          float shadeAO = clamp(dot(base, vec3(.333)) / .65, .52, 1.08);
          vec3 basePhoto = mix(albedo, photoLin * shadeAO, hasSkinMap * (1. - nail * .82));
          float palm = smoothstep(0., 22., P.z);
          float occ = .66 + .34 * smoothstep(14., 46., length(P.xz));
          float vein = .018 * sin(abs(P.x) * 1.45 + P.y * .28 + 2. * sin(P.y * .048)) * smoothstep(-16., 18., P.y) * (1. - palm);
          float blush = exp(-pow((abs(P.x) - 21.) / 14., 2.)) * smoothstep(-18., 34., P.y) * (1. - nail);
          vec3 skinTone = basePhoto * mix(vec3(1.), vec3(1.032, .964, .946), blush * .34);
          skinTone *= 1. - crease - vec3(.022, .005, -.005) * max(vein, 0.);
          skinTone *= mix(1., occ, palm);

          if (outdoorEnv > .5) {
            float sunK = 1. - alleyShade * .36;
            vec3 sunLight = vec3(.86, .80, .71) * wrapDiff * sunK;
            vec3 skyAmb = mix(vec3(.21, .20, .20), vec3(.39, .46, .57), up) * .70;
            float backLit = pow(clamp(dot(-lW, Vuse), 0., 1.), 3.) * edge * .055 * (1. - nail);
            c = skinTone * (skyAmb + sunLight + sssTint * (.68 + .25 * sunK)) + vec3(.60, .20, .09) * backLit * basePhoto;
            // Matte-satin realistic human skin specular (subtle lipid sheen, crisp keratin gloss on nails)
            float specBroad = pow(nh, 11.) * .022 * (1. - nail);
            float specOil = pow(nh, mix(44., 180., nail)) * mix(.055, .44, nail) * (.28 + .72 * fres);
            c += vec3(1., .96, .91) * (specBroad + specOil) * (.55 + .45 * sunK);
            c += edge * vec3(.062, .076, .094) * (.35 + .65 * up) * (1. - nail * .55);
          } else {
            vec3 garageKey = vec3(.93, .92, .95) * wrapDiff * .72;
            vec3 garageAmb = mix(vec3(.26, .25, .25), vec3(.44, .48, .54), up) * .76;
            c = skinTone * (garageAmb + garageKey + sssTint * .58);
            float specBroad = pow(nh, 10.) * .024 * (1. - nail);
            float specOil = pow(nh, mix(38., 155., nail)) * mix(.052, .38, nail) * (.30 + .70 * fres);
            c += vec3(.94, .97, 1.) * (specBroad + specOil) + edge * vec3(.06, .072, .090) * (.4 + .5 * up);
          }
          if (nail > .5) {
            float cuticle = smoothstep(.0, .18, tex.y);
            float lunula = smoothstep(.05, .26, tex.y) * (1. - smoothstep(.24, .44, tex.y));
            float tip = smoothstep(.78, .98, tex.y);
            c *= .82 + .18 * cuticle;
            c = mix(c, c * vec3(1.04, 1.00, .99) + vec3(.026, .022, .020), .20 + .22 * lunula + .20 * tip);
          }
        } else {
          // Real ImageGen dark charcoal ribbed-knit wool/cotton sweater sleeve & cuff!
          float ribScale = yarn > 1.5 ? 2.4 : 2.1;
          vec2 kuv = vec2(tex.x * ribScale, tex.y * .0115);
          vec3 kSrgb = texture2D(knitMap, kuv).rgb;
          vec3 kLin = pow(max(kSrgb, vec3(.001)), vec3(2.2));
          float kh0 = luma(kSrgb);
          float kx = luma(texture2D(knitMap, kuv + vec2(.006, 0.)).rgb) - kh0;
          float ky = luma(texture2D(knitMap, kuv + vec2(0., .006)).rgb) - kh0;
          vec3 Np = normalize(Nuse + vec3(kx * 1.45, ky * .85, 0.) * hasKnitMap);
          float nv = clamp(dot(Np, Vuse), 0., 1.);
          float edge = pow(1. - nv, 2.6);
          float ndl = max(dot(Np, lW), 0.);
          float up = clamp(Np.y * .5 + .5, 0., 1.);
          float cuffShade = clamp(dot(base, vec3(.333)) / .22, .62, 1.15);
          vec3 clothCol = mix(albedo, kLin * cuffShade * (yarn > 1.5 ? .88 : 1.02), hasKnitMap);
          if (outdoorEnv > .5) {
            float sunK = 1. - alleyShade * .36;
            vec3 lit = mix(vec3(.20, .23, .28), vec3(.40, .48, .58), up) + vec3(1.06, .96, .83) * ndl * .92 * sunK;
            c = clothCol * lit + edge * mix(vec3(.16, .19, .24), vec3(.42, .38, .32), ndl * sunK) * .42;
          } else {
            vec3 lit = mix(vec3(.26, .28, .31), vec3(.46, .49, .54), up) + vec3(.80, .84, .88) * ndl * .66;
            c = clothCol * lit + edge * vec3(.10, .11, .13) * .46;
          }
        }
        gl_FragColor = vec4(max(c, vec3(.001)), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
}

// Skinned geometry builder: stores position, tint, cloth, uv, skinIndex (vec4), skinWeight (vec4).
// Always builds clean positive-winding right-handed geometry for both left (side=-1) and right (side=+1) hands.
function skinnedBuilder(side) {
  const xyz = [], tris = [], tint = [], cloth = [], uv = [], sIdx = [], sWgt = []
  function strip(steps, count, sample) {
    const offset = xyz.length / 3
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const section = sample(t)
      for (let j = 0; j <= count; j++) {
        const u = j / count
        const [v, color, fade = 1, type = 0, weights = [[0, 1]], dist = t] = section(u * tau)
        xyz.push(side * v.x, v.y, v.z)
        for (let k = 16; k >= 0; k -= 8) tint.push(((color >> k) & 255) / 255 * fade)
        cloth.push(type)
        uv.push(u, dist)
        // Normalize up to 4 bone influences per vertex
        let wSum = 0
        const b = [0, 0, 0, 0], w = [0, 0, 0, 0]
        for (let k = 0; k < Math.min(4, weights.length); k++) {
          b[k] = weights[k][0]; w[k] = Math.max(0, weights[k][1]); wSum += w[k]
        }
        if (wSum < 1e-6) { w[0] = 1; wSum = 1 }
        for (let k = 0; k < 4; k++) { sIdx.push(b[k]); sWgt.push(w[k] / wSum) }
        const a = offset + i * (count + 1) + j
        if (i && j) {
          if (side > 0) tris.push(a - count - 2, a - count - 1, a - 1, a - count - 1, a, a - 1)
          else tris.push(a - count - 2, a - 1, a - count - 1, a - count - 1, a - 1, a)
        }
      }
    }
  }
  function geometry() {
    const g = new T.BufferGeometry()
    g.setIndex(tris)
    g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
    g.setAttribute('tint', new T.Float32BufferAttribute(tint, 3))
    g.setAttribute('cloth', new T.Float32BufferAttribute(cloth, 1))
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    g.setAttribute('skinIndex', new T.Uint16BufferAttribute(sIdx, 4))
    g.setAttribute('skinWeight', new T.Float32BufferAttribute(sWgt, 4))
    g.computeVertexNormals()
    return g
  }
  return {strip, geometry}
}

function interpRow(nodes, t) {
  const u = t * (nodes.length - 1), i = Math.min(nodes.length - 2, Math.floor(u)), x = u - i
  const a = nodes[Math.max(i - 1, 0)], b = nodes[i], c = nodes[i + 1], d = nodes[Math.min(i + 2, nodes.length - 1)]
  return b.map((v, k) => v + .5 * x * (c[k] - a[k] + x * (2 * a[k] - 5 * v + 4 * c[k] - d[k] + x * (3 * (v - c[k]) + d[k] - a[k]))))
}

function skinnedBand(mesh, path, color, axis, weightFn, detail, steps = 4, sections = 18, type = 0) {
  const curve = new T.CatmullRomCurve3(path.map(p => new V(...p.slice(0, 3))), false, 'catmullrom')
  let across = new V(...axis)
  mesh.strip((path.length - 1) * steps, sections, t => {
    const tangent = curve.getTangent(t), mid = curve.getPoint(t)
    across = across.addScaledVector(tangent, -across.dot(tangent)).normalize()
    const deep = new V().crossVectors(tangent, across)
    const [,,, rx, ry, shade = 1] = interpRow(path, t)
    const w = weightFn(t)
    return q => {
      const v = mid.clone().addScaledVector(across, rx * Math.cos(q)).addScaledVector(deep, (ry ?? rx) * Math.sin(q))
      const local = detail?.(v, t, q) ?? 1
      return [v, color, shade * local, type, w, t]
    }
  })
}

// Smooth 3-bone chain skinning weights across joints t1 (MCP->PIP) and t2 (PIP->DIP)
function chainWeights(b0, b1, b2, b3, t, t0 = 0.14, t1 = 0.44, t2 = 0.72, blend = 0.11) {
  const s = (x, c) => clamp((x - (c - blend)) / (2 * blend), 0, 1)
  const k0 = s(t, t0), k1 = s(t, t1), k2 = s(t, t2)
  return [
    [b0, 1 - k0],
    [b1, k0 * (1 - k1)],
    [b2, k1 * (1 - k2)],
    [b3, k2],
  ]
}

const skinHex = 0xc7a38d
const nailHex = 0xdcb6a7
const cuffHex = 0x2c3037
const sleeveHex = 0x343942

// Closed anatomical palm centerline: slim sculpted ulnar wrist -> organic metacarpal dorsal knuckle ridge
const palmLine = [
  [27, -56, 53, .4, .4, .92],
  [26, -52, 50, 17.5, 14.0, .93],
  [25, -49, 48, 22.8, 18.0, .94],
  [23, -42, 43, 25.5, 19.0, .96],
  [20, -31, 38, 29.8, 19.8, .98],
  [17, -20, 34, 33.2, 20.5, 1.00],
  [14, -7,  29, 34.8, 19.8, 1.00],
  [12, 8,   26, 33.8, 18.8, 1.00],
  [10, 22,  23, 29.2, 16.6, .98],
  [10, 32,  21, 23.2, 13.8, .94],
  [12, 38,  19, 13.5, 8.8,  .92],
  [15, 40,  17, .4, .4, .82],
]

// Build 16-bone anatomical hand Skeleton & SkinnedMesh (wrist + 5 fingers × 3 phalangeal bones!)
function buildRiggedHand(side, mat) {
  const bones = []
  const makeBone = (name, parent, x, y, z) => {
    const b = new T.Bone()
    b.name = name
    b.position.set(x, y, z)
    if (parent) parent.add(b)
    bones.push(b)
    return b
  }
  // Bone 0: wrist / palm root
  const wrist = makeBone('wrist', null, 0, 0, 0)

  // Bones 1..3: Thumb (CMC -> MCP -> IP)
  const thumbCmc = makeBone('thumb_cmc', wrist, side * 7, -20, 35)
  const thumbMcp = makeBone('thumb_mcp', thumbCmc, side * (-19), 22, -1)
  const thumbIp  = makeBone('thumb_ip',  thumbMcp, side * (-7), 20, -3)

  // Bones 4..15: Index, Middle, Ring, Pinky (each MCP -> PIP -> DIP)
  const fingerSpecs = [
    ['index',  30, 9.6],
    ['middle', 11, 10.0],
    ['ring',  -8,  9.3],
    ['pinky', -27, 8.3],
  ]
  const fingerChains = []
  for (const [fname, fy] of fingerSpecs) {
    const fx = -fy * fy / 332
    const mcp = makeBone(`${fname}_mcp`, wrist, side * (18 + fx), fy - 3, 23)
    const pip = makeBone(`${fname}_pip`, mcp,   side * 12, 3, -24)
    const dip = makeBone(`${fname}_dip`, pip,   side * (-9), 1, -28)
    fingerChains.push({fname, mcp, pip, dip})
  }
  wrist.updateMatrixWorld(true)

  // Build anatomical hand mesh skinned cleanly to the 16 bones
  const mesh = skinnedBuilder(side)

  // 1. Palm dorsum, sculpted extensor tendon ridges, 4 MCP knuckle domes & natural thenar eminence
  skinnedBand(mesh, palmLine, skinHex, [.77, 0, -.64], t => [[0, 1]], (p, t, q) => {
    const dorsal = Math.sin(q) < 0
    const d = p.x + .26 * p.y - 5
    const tendons = (.5 + .5 * Math.sin(d * .39)) ** 3
    const env = Math.sin(Math.PI * clamp((t - .08) * 1.12, 0, 1))
    // Sculpted dorsal metacarpal-phalangeal (MCP) knuckle domes along distal ridge
    const knuckleRow = Math.exp(-(((p.y - 16) / 14) ** 2)) * (.5 + .5 * Math.cos((p.x - 10) * .42))
    if (dorsal) p.z += tendons * 1.65 * env + knuckleRow * 1.85
    const thenar = Math.exp(-(((p.y + 12) / 22) ** 2)) * Math.exp(-(((p.x - 4) / 18) ** 2))
    if (!dorsal) p.z += thenar * 2.8
    return (.90 - .024 * Math.cos(q) + tendons * .048 * env + knuckleRow * .032) * (dorsal ? 1 : .88)
  }, 4, 34)

  // 2. Sculpted anatomical thumb-index skin web (虎口) blending seamlessly from palm to thumb CMC/MCP
  skinnedBand(mesh, [
    [13, -12, 33, 12, 10, .93],
    [4,  -2,  34, 15, 11, .96],
    [-4, 10,  33, 12, 9.5, .95],
    [-9, 20,  30, 6.5, 6.0, .90],
  ], skinHex, [.85, .35, -.15], t => chainWeights(0, 1, 2, 2, t, 0.20, 0.65, 0.95, 0.20), null, 3, 14)

  // 3. Four articulated fingers wrapping anatomically around the steering rim + dorsal fingernails!
  for (let i = 0; i < 4; i++) {
    const [, y, r] = fingerSpecs[i]
    const x = -y * y / 332
    const bMcp = 4 + i * 3, bPip = bMcp + 1, bDip = bMcp + 2
    const path = [
      [5 + x, y - 12, 29, r * .48, r * .44, .82],
      [18 + x, y - 4, 24, r * 1.12, r * 1.16, .98],
      [27 + x, y, 15, r * 1.02, r * 1.04, 1.00],
      [30 + x, y, 3, r * .97, r * .95, .96],
      [29 + x, y + 1, -12, r * .98, r * .94, .90],
      [24 + x, y + 2, -23, r * .90, r * .90, .82],
      [12 + x, y + 1, -31, r * .86, r * .84, .73],
      [x, y, -33, r * .88, r * .81, .68],
      [x - 11 + i * 2.6, y - 2, -30, r * .75, r * .77, .66],
      [x - 15 + i * 2.6, y - 3, -27, r * .40, r * .38, .62],
      [x - 16 + i * 2.6, y - 3, -26, .2, .2, .60],
    ]
    skinnedBand(
      mesh, path, skinHex, [0, 1, 0],
      t => chainWeights(0, bMcp, bPip, bDip, t, 0.14, 0.44, 0.72, 0.10),
      (p, t, q) => {
        // Knuckle fold creases at MCP, PIP & DIP joints + crisp inter-finger AO
        const c1 = Math.exp(-(((t - .20) * 40) ** 2)) * .11
        const c2 = Math.exp(-(((t - .46) * 44) ** 2)) * .10
        const c3 = Math.exp(-(((t - .72) * 46) ** 2)) * .08
        return (.81 + .19 * Math.abs(Math.sin(q))) * (1 - c1 - c2 - c3)
      }, 4, 18
    )
    // Subtle glossy dorsal fingernail plate near distal phalanx of each finger (bone bDip)
    const nx = x - 8 + i * 2.2
    skinnedBand(mesh, [
      [nx + 5, y - 1, -34.2, 1.2, .5, .90],
      [nx + 2, y - 1.5, -34.0, r * .48, .7, .96],
      [nx - 3, y - 2.0, -32.6, r * .46, .7, 1.00],
      [nx - 6, y - 2.3, -31.2, r * .34, .5, 1.04],
      [nx - 7, y - 2.4, -30.5, .2, .2, .98],
    ], nailHex, [0, 1, 0], () => [[bDip, 1]], null, 2, 10, -2)
  }

  // 4. Articulated thumb (bones 1..3) + anatomical keratin thumbnail (cloth=-2)
  skinnedBand(mesh, [
    [15, -26, 34, 3, 5, .92],
    [7,  -22, 36, 12, 11.5, .88],
    [-3, -12, 35, 16, 14, .95],
    [-11, 0,  34, 14, 11.5, 1.00],
    [-16, 13, 33, 11.5, 10.5, .96],
    [-18, 19, 32, 11, 10.2, .92],
    [-20, 26, 30, 10.4, 9.9, .98],
    [-21, 34, 27, 9.6, 9.3, 1.00],
    [-21, 40, 25, 7.4, 7.3, 1.00],
    [-21, 43, 24, .6, .6, .91],
  ], skinHex, [1, .25, -.03],
    t => chainWeights(0, 1, 2, 3, t, 0.12, 0.42, 0.68, 0.12),
    (p, t) => {
      const f1 = Math.exp(-(((t - .55) * 86) ** 2)) * .14
      const f2 = Math.exp(-(((t - .51) * 80) ** 2)) * .06
      return 1 - f1 - f2
    }, 5, 24)

  skinnedBand(mesh, [
    [-19, 23.8, 39.4, 1.1, .38, .92],
    [-19, 25.8, 39.2, 4.8, .54, .97],
    [-20, 31.0, 37.0, 5.4, .54, 1.00],
    [-20, 34.6, 35.4, 4.9, .48, 1.02],
    [-20, 36.6, 34.3, 3.8, .42, 1.03],
    [-20, 37.2, 34.0, .25, .25, .98],
  ], nailHex, [1, .14, 0], () => [[3, 1]], null, 3, 16, -2)

  const geo = mesh.geometry()
  const skinned = new T.SkinnedMesh(geo, mat)
  skinned.name = side < 0 ? 'Left hand rig' : 'Right hand rig'
  skinned.frustumCulled = false
  const skeleton = new T.Skeleton(bones)
  skinned.add(wrist)
  skinned.bind(skeleton)

  // Animate all 15 finger bones + thumb opposition smoothly via skeletal rotation on release
  function poseFingers(release) {
    const r = clamp(release, 0, 1)
    // Thumb abducts and lifts smoothly off the rim during regrip
    thumbCmc.rotation.set(-0.22 * r, side * 0.28 * r, side * (-0.18 * r))
    thumbMcp.rotation.set(0.14 * r, side * 0.16 * r, 0)
    thumbIp.rotation.set(0.10 * r, side * 0.12 * r, 0)
    // Four fingers uncurl sequentially (index opens slightly wider than pinky!)
    fingerChains.forEach(({mcp, pip, dip}, i) => {
      const spread = (1.5 - i) * 0.045 * r
      const flex = (1.0 - i * 0.08) * r
      mcp.rotation.set(0, side * (-0.42 * flex), spread)
      pip.rotation.set(0, side * (-0.38 * flex), 0)
      dip.rotation.set(0, side * (-0.24 * flex), 0)
    })
  }

  return {mesh: skinned, skeleton, wrist, bones, poseFingers}
}

// Build 4-bone anatomical forearm + ribbed knit sweater sleeve SkinnedMesh!
// Bones: 0=wrist (locked to hand wrist!), 1=midForearm (pronation twist), 2=elbow, 3=shoulder
function buildRiggedSleeve(side, mat) {
  const L_FORE = 265, L_UPPER = 300
  const bones = []
  const mk = (name, parent, z) => {
    const b = new T.Bone()
    b.name = name
    b.position.set(0, 0, z)
    if (parent) parent.add(b)
    bones.push(b)
    return b
  }
  const bShoulder = mk('arm_shoulder', null, 0)
  const bElbow    = mk('arm_elbow',    bShoulder, L_UPPER)
  const bTwist    = mk('arm_forearm',  bElbow,    L_FORE * 0.5)
  const bWrist    = mk('arm_wrist',    bTwist,    L_FORE * 0.5)
  bShoulder.updateMatrixWorld(true)

  // Profile stations ordered from shoulder (u=2, zBind=0) -> elbow (u=1) -> ribbed cuff -> wrist skin (u=-0.075, zBind=585)
  // Strictly increasing zBind ensures OUTWARD-facing normals on both left (side=-1) and right (side=+1) sleeves!
  const nodes = [
    [2.000, 44.0, .66, 1], [1.900, 66.0, .84, 1], [1.720, 65.0, .96, 1],
    [1.460, 59.0, 1.00, 1], [1.280, 56.0, 1.00, 1], [1.140, 54.0, .98, 1],
    [1.020, 52.5, .94, 1], [0.940, 53.0, .98, 1], [0.840, 50.0, .88, 1],
    [0.720, 49.5, 1.00, 1], [0.600, 46.5, .96, 1], [0.510, 45.5, 1.00, 1],
    [0.430, 43.5, 1.02, 1], [0.370, 40.5, .95, 1], [0.310, 41.5, 1.00, 1],
    [0.260, 39.0, .96, 1], [0.242, 36.4, .88, 1],
    // Woven ribbed sweater cuff resting naturally at the anatomical wrist crease (zero awkward gap or wrist step!)
    [0.215, 34.6, .94, 2], [0.180, 34.0, 1.00, 2], [0.120, 32.6, .98, 2],
    [0.070, 30.8, .95, 2], [0.042, 28.8, .86, 2],
    // Slim seamless bare wrist skin entering palm cleanly with soft cuff contact shadow
    [0.036, 23.4, .78, -1], [0.020, 23.0, .90, -1], [0.000, 22.8, .95, -1],
    [-0.042, 21.4, .96, -1], [-0.072, 16.5, .94, -1],
  ]

  const mesh = skinnedBuilder(side)
  mesh.strip(nodes.length - 1, 32, t => {
    const idx = Math.round(t * (nodes.length - 1))
    const [u, r, shade, type] = nodes[idx]
    // Map u in [2..-0.075] (shoulder->wrist socket) to strictly increasing bind-pose Z in [0..L_UPPER+L_FORE+20]
    const zBind = u <= 1 ? (L_UPPER + L_FORE * (1 - u)) : (L_UPPER * (2 - u))
    // Smooth skeletal skin weights across wrist(3), forearmTwist(2), elbow(1), shoulder(0)
    const s = (val, c, bw) => clamp((val - (c - bw)) / (2 * bw), 0, 1)
    let weights
    if (u <= 1.0) {
      const kTwist = s(u, 0.35, 0.28)
      const kElbow = s(u, 0.85, 0.25)
      weights = [[3, 1 - kTwist], [2, kTwist * (1 - kElbow)], [1, kElbow]]
    } else {
      const kSh = s(u, 1.45, 0.42)
      weights = [[1, 1 - kSh], [0, kSh]]
    }
    const color = type < 0 ? skinHex : (type === 2 ? cuffHex : sleeveHex)
    return q => {
      // Natural draped knit fabric creases along forearm & upper arm; anatomically elliptical wrist skin
      const fold = u > 0.25 ? 1 + .042 * Math.sin(q * 5 + u * 24) + .025 * Math.sin(q * 3 - u * 12) + .020 * Math.cos(q * 2 + u * 30) : 1
      const aspect = type < 0 ? 0.85 : 0.92
      const rx = r * fold, ry = r * aspect * fold
      return [new V(Math.cos(q) * rx, Math.sin(q) * ry, zBind), color, shade, type, weights, Math.max(0, u) * 250]
    }
  })

  const geo = mesh.geometry()
  const skinned = new T.SkinnedMesh(geo, mat)
  skinned.name = side < 0 ? 'Left arm rig' : 'Right arm rig'
  skinned.frustumCulled = false
  const skeleton = new T.Skeleton(bones)
  skinned.add(bShoulder)
  skinned.bind(skeleton)

  // Analytical 2-bone arm IK solver driving shoulder -> elbow -> forearmTwist -> wrist bones!
  const vUpper = new V(), vFore = new V(), xAxis = new V(), yAxis = new V(), zAxis = new V()
  const mRot = new M4(), qWorld = new Q(), qInv = new Q(), poleDir = new V()

  function orientBone(bone, from, to, upHint, parentWorldQ) {
    zAxis.subVectors(to, from)
    const len = zAxis.length() || 1
    zAxis.divideScalar(len)
    xAxis.crossVectors(upHint, zAxis)
    if (xAxis.lengthSq() < 1e-6) xAxis.set(1, 0, 0)
    else xAxis.normalize()
    yAxis.crossVectors(zAxis, xAxis).normalize()
    mRot.makeBasis(xAxis, yAxis, zAxis)
    qWorld.setFromRotationMatrix(mRot)
    if (parentWorldQ) {
      qInv.copy(parentWorldQ).invert()
      bone.quaternion.copy(qInv).multiply(qWorld)
    } else {
      bone.quaternion.copy(qWorld)
    }
    return {len, worldQ: qWorld.clone()}
  }

  function solveIK(wristPos, elbowPos, shoulderPos, handAngle) {
    bShoulder.position.copy(shoulderPos)
    poleDir.set(side * 0.45, -1, 0.15).normalize()
    // 1. Upper arm bone: shoulder -> elbow
    const upper = orientBone(bShoulder, shoulderPos, elbowPos, poleDir, null)
    bElbow.position.set(0, 0, upper.len)
    // 2. Forearm bone: elbow -> wrist
    const foreUp = new V(side * 0.25, 0.9, 0.3).normalize()
    const fore = orientBone(bElbow, elbowPos, wristPos, foreUp, upper.worldQ)
    bTwist.position.set(0, 0, fore.len * 0.5)
    bWrist.position.set(0, 0, fore.len * 0.5)
    // 3. Natural forearm pronation/supination twist following steering wheel hand angle
    const twistAngle = clamp(handAngle * 0.35, -0.55, 0.55)
    bTwist.rotation.set(0, 0, twistAngle)
    bWrist.rotation.set(0, 0, twistAngle * 0.35)
    bShoulder.updateMatrixWorld(true)
  }

  return {mesh: skinned, skeleton, bones, solveIK}
}

function elbowAt(shoulder, wrist, side) {
  const axis = wrist.clone().sub(shoulder), d = axis.length()
  axis.normalize()
  const pole = new V(side * .46, -1, .07)
  pole.addScaledVector(axis, -pole.dot(axis)).normalize()
  const arm = Math.max(298, d * .54), fore = Math.max(263, d * .47)
  const projection = (arm * arm - fore * fore + d * d) / (2 * d)
  return shoulder.clone().addScaledVector(axis, projection)
    .addScaledVector(pole, Math.sqrt(Math.max(0, arm * arm - projection ** 2)))
}

export function makeHands(mount, car, textures) {
  const root = new T.Group()
  root.name = 'Driver hands'
  root.scale.setScalar(.001)
  mount.add(root)

  const arms = [-1, 1].map(side => {
    const mat = skinMaterial(textures)
    const handRig = buildRiggedHand(side, mat)
    const sleeveRig = buildRiggedSleeve(side, mat)
    root.add(handRig.mesh, sleeveRig.mesh)

    const shoulder = new V(), wristWorld = new V()
    const pose = steeringGrip(side)

    const update = (s, cfg) => {
      const {elevation, open: release} = pose(s.wheel, cfg.handsLoose, s.returnMotion?.start)
      const angle = rad * elevation
      const radius = 163 + 9 * release
      handRig.mesh.position.set(side * Math.cos(angle) * radius, Math.sin(angle) * radius, release * 10)
      handRig.mesh.rotation.z = side * angle
      handRig.poseFingers(release)
      handRig.mesh.updateMatrix()
      handRig.mesh.updateMatrixWorld(true)

      // Exact wrist joint target inside palm base (keeps rigged forearm locked seamlessly into palm!)
      wristWorld.set(side * 25, -49, 48).applyMatrix4(handRig.mesh.matrix)
      shoulder.set(
        .186 * side + (cfg.side ?? 0) / 150,
        car.eye + (cfg.height ?? 0) / 100 - .188 - mount.position.y,
        .05 - (cfg.seat ?? 0) / 100 - mount.position.z
      )
      shoulder.applyAxisAngle(new V(1, 0, 0), -mount.rotation.x).multiplyScalar(1000)
      sleeveRig.solveIK(wristWorld, elbowAt(shoulder, wristWorld, side), shoulder, side * angle)
    }

    return {update, fist: handRig.mesh, arm: sleeveRig.mesh, handRig, sleeveRig}
  })

  let last
  return (s, cfg) => {
    const on = cfg.hands !== false
    for (const {arm, fist} of arms) arm.visible = fist.visible = on
    if (!on) return
    const key = [s.wheel, s.returnMotion?.start, cfg.handsLoose, cfg.side, cfg.height, cfg.seat].join('/')
    if (last === key) return
    last = key
    for (const arm of arms) arm.update(s, cfg)
  }
}
