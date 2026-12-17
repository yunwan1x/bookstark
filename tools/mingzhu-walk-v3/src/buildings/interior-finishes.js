import {textureImage} from '../rendering/texture-image.js';
import {indoorPhotos} from './indoor-prints.js';
import {waterState} from '../roads/road-water.js';

const tiles = {
  terrazzo: [0, 0], granite: [1, 0], porcelain: [2, 0], steel: [3, 0],
  stone: [0, 1], wood: [1, 1], fabric: [2, 1], diamond: [3, 1],
  rubber: [0, 2], seatWeave: [1, 2], ribs: [2, 2], perforations: [3, 2],
  brick: [0, 3], whitewashedBrick: [0, 3], greyBrick: [0, 3], laminate: [1, 3], resin: [2, 3], vinyl: [3, 3],
};
const zhengdaTiles = {mallStone:[0,0],mallPaint:[1,0],mallVeneer:[0,1],mallSatin:[1,1]};
const detailTiles = {
  concrete: [0, 0], powderCoat: [1, 0], glazedCeramic: [2, 0], quartz: [3, 0],
  terminalCarpet: [0, 1], conveyorRubber: [1, 1], coachMoquette: [2, 1], coachCarpet: [3, 1],
};
const granite = {tile: 'granite', metres: [.94, .94], joints: [1.2, .6, .003], roughness: .62, bump: .002};
const terrazzo = {tile: 'terrazzo', metres: [.73, .73], joints: [1.15, 1.15, .003], roughness: .49, bump: .0018};
const porcelain = {tile: 'porcelain', metres: [.85, .85], joints: [.60, .60, .0025], roughness: .55, bump: .0018};
const oak = {tile: 'wood', metres: [2.45, 1.31], roughness: .63, bump: .0035};
// Height, spacing and offset of the light rows, then the length and center of their fixtures.
const shopLights = {height: 3.18, rows: [3.5, -4.15, -4.15, 3.0], bars: [1.06, 1.88, 0], strength: .115};
const finishes = {
  terrazzo,
  stone: {tile: 'stone', metres: [4.8, 4.8], roughness: .48, metalness: .06, bump: .003},
  wood: oak,
  oakPlanks: {...oak, joints:[.168,1.31,.0014],stagger:true},
  livingOak: {tile:'wood', metres:[2.35,.98], joints:[1.45,.184,.0019], stagger:true, roughness:.61, bump:.0013},
  cabinetOak: {tile:'laminate', metres:[1.16,.44], roughness:.53, bump:.0018},
  paintedWall: {tile:'powderCoat', metres:[1.64,1.64], roughness:.93, bump:.0006, ambient:.10},
  steel: {tile: 'steel', metres: [1.25, .34], roughness: .45, metalness: .38, bump: .001},
  fabric: {tile: 'fabric', metres: [.45, .45], roughness: .95, bump: .0035},
  metroHall: {...granite, joints: [.90, .90, .0028],
    light: {height: -3.43, rows: [3.96, -5.82, -5.9, 5.9], bars: [26.5, 0, -1], strength: .12}},
  metroPlatform: {...granite, roughness: .67, joints: [.90, .60, .0035],
    light: {height: -9.96, rows: [5.28, -2.64, -2.70, 2.70], bars: [58.7, 0, 0], strength: .089}},
  terminalCourt: {tile:'stone', roughness:.29, joints:[1.20,.90,.005],metres:[1.20,.90],bump:.00085},
  terminalAsh: {tile:'wood', metres:[1.92,.48], roughness:.47, bump:.0012},
  terminalSatin: {tile:'steel', metres:[1.24,.26], roughness:.31, metalness:.54, bump:.00075},
  rollingEnamel: {tile:'powderCoat',metres:[.57,.52],joints:[3.21,1.34,.002],roughness:.32,metalness:.17,bump:.00053},
  soffitMetal: {tile:'steel',metres:[2.1,.84],joints:[2.1,.84,.0034],roughness:.69,metalness:.07,bump:.0011,ambient:.55},
  canopyMetal: {tile:'steel',metres:[2.1,.84],joints:[2.1,.84,.0034],roughness:.45,metalness:.26,bump:.0011},
  terminalTerrazzo: {...terrazzo,
    light: {height: 7.75, rows: [5.5, -16, -16.1, 17.1], bars: [2.49, 9.85, 0], strength: .14}},
  gateTerrazzo: {...terrazzo,
    light: {height: 4.95, rows: [4.8, 12.8, 12.7, 27.3], bars: [11.2, 0, 32.67], strength: .13},
    daylight: {z: 29.95, y: [.92, 3.36], x: [32.7, 12.45], mullions: [2.64, 20.60], minHeight: -.05, strength: .16}},
  railGranite: {...granite, roughness: .47,
    light: {height: 11.81, rows: [6, .19, -30.0, 36.4], bars: [5.9, 8.6, 0], strength: .135},
    daylight: {z: -34.94, y: [4.86, 10.28], x: [0, 30.5], mullions: [3.22, -27.43], strength: .20}},
  // Ten horizontal courses on the 11.36 m through-piers; no vertical
  // splice across the .84/.85 m visible faces in this hall.
  railLiner: {tile:'powderCoat', metres:[.336,.336], joints:[32,1.136,.0022], roughness:.39, bump:.00028},
  platformGranite: granite,
  polishedLobbyStone: {tile: 'stone', metres: [1.36, 1.36], joints: [1.36, 1.36, .0017], roughness: .31, bump: .0014},
  // Light floor and fine straight joints seen beside the Hefei atrium. The
  // floor module is retained; only the material parameters are site-specific.
  mallAtriumStone: {tile:'mallStone', metres:[1.64,1.64], roughness:.40, bump:.00065},
  mallAtriumPaint: {tile:'mallPaint', metres:[1.04,1.04], roughness:.84, bump:.00027},
  mallMillwork: {tile:'mallVeneer', metres:[.41,.85], roughness:.57, bump:.00066},
  mallSatinTrim: {tile:'mallSatin', metres:[.68,.22], roughness:.37, metalness:.32, bump:.00034},
  outdoorPavers: {...granite, metres: [1.16, 1.16], joints: [.64, .39, .0042], roughness: .88,
    bump: .0045, stagger: true},
  porcelain,
  ceramics: {...porcelain, roughness: .48, light: shopLights},
  oakFloor: {...oak, joints: [1.44, .19, .0015], stagger: true, light: shopLights},
  wallTile: {...porcelain, joints: [.63, .32, .0022], roughness: .42, stagger: true},
  enamel: {...porcelain, joints: [1.20, .72, .0022], roughness: .48},
  acoustic: {tile: 'perforations', metres: [.40, .40], joints: [1.20, .60, .0026], roughness: .85, bump: .00035, ambient: .18},
  perforatedSeat: {tile: 'perforations', metres: [.46, .46], roughness: .47, metalness: .34, bump: .00056},
  ribbedMetal: {tile: 'ribs', metres: [.46, .23], roughness: .54, metalness: .26, bump: .0016},
  bridgeDeck: {tile: 'diamond', metres: [1.06, 1.06], roughness: .59, metalness: .21, bump: .0015},
  rubberDeck: {tile: 'rubber', metres: [.76, .76], roughness: .78, bump: .0017},
  sportCourt: {tile: 'rubber', metres: [.612, .612], joints: [.306, .306, .0018], roughness: .79, bump: .00115},
  seatWeave: {tile: 'seatWeave', metres: [.11, .11], roughness: .89, bump: .0009},
  seatVinyl: {tile: 'vinyl', metres: [.135, .135], roughness: .64, bump: .00105},
  brick: {tile: 'brick', metres: [.47, .66], roughness: .91, bump: .0039},
  whitewashedBrick: {tile: 'whitewashedBrick', metres: [.60, .52], roughness: .91, bump: .0042, ambient: .14},
  greyBrick: {tile: 'greyBrick', metres: [.67, .64], roughness: .88, bump: .0047},
  clayTile: {tile: 'ribs', metres: [.49, .66], roughness: .89, bump: .0032},
  limePlaster: {tile: 'concrete', metres: [2.14, 1.69], roughness: .86, bump: .0013, ambient: .19},
  laminate: {tile: 'laminate', metres: [1.77, .59], roughness: .52, bump: .0019},
  warehouseResin: {tile: 'resin', metres: [1.13, 1.13], roughness: .67, bump: .0015},
  concrete: {tile: 'concrete', metres: [1.35, 1.35], joints: [1.20, .64, .0025], roughness: .87, bump: .0039},
  powderCoat: {tile: 'powderCoat', metres: [.38, .38], roughness: .54, metalness: .03, bump: .0014},
  glazedCeramic: {tile: 'glazedCeramic', metres: [.54, .36], joints: [.27, .12, .0035], stagger: true, roughness: .36, bump: .0013},
  quartz: {tile: 'quartz', metres: [.57, .57], roughness: .33, bump: .0006},
  terminalCarpet: {tile: 'terminalCarpet', metres: [.20, .20], joints: [.48, .48, .0018], roughness: .95, bump: .0021},
  conveyorRubber: {tile: 'conveyorRubber', metres: [.24, .24], roughness: .88, bump: .0023},
  coachMoquette: {tile: 'coachMoquette', metres: [.30, .30], roughness: .95, bump: .0015},
  coachCarpet: {tile: 'coachCarpet', metres: [.29, .29], roughness: .96, bump: .0022},
  tactile: {tile: 'tactile', metres: [.048, .048], roughness: .82, bump: .0065},
};
// Preserve the station's actual fixture and glazing alignment, but give
// the waiting deck its own polished finish. Grain and slab pitch are independent.
finishes.railPolished = {...finishes.railGranite, metres:[.315,.315], joints:[.9,.9,.0025], roughness:.33, bump:.00052};
const catalog = new WeakMap();
const atlases = new Map();

function materialsFor(T) {
  if (!catalog.has(T)) catalog.set(T, {maps: new Map(), materials: new Map()});
  return catalog.get(T);
}

function finishMaps(T, tile) {
  const {maps} = materialsFor(T);
  if (maps.has(tile)) return maps.get(tile);
  const localMall = Object.hasOwn(zhengdaTiles, tile);
  const size = tile === 'tactile' ? 48 : localMall ? 192 : 112;
  function canvas(fill, readback = false) {
    const image = document.createElement('canvas');
    image.width = image.height = size;
    const ctx = image.getContext('2d', {willReadFrequently: readback});
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, size, size);
    return ctx;
  }
  const color = canvas('#dedede', true), response = canvas('#80ed00');
  function texture(ctx, colorSpace) {
    const map = new T.CanvasTexture(ctx.canvas);
    map.colorSpace = colorSpace;
    map.wrapS = map.wrapT = tile === 'tactile' ? T.RepeatWrapping : T.MirroredRepeatWrapping;
    map.anisotropy = 4;
    return map;
  }
  const map = texture(color, T.SRGBColorSpace);
  const relief = texture(response, T.NoColorSpace);
  map.name = 'Interior finish / ' + tile;
  relief.name = 'Surface relief / ' + tile;
  function update(reliefFor) {
    const rgb = color.getImageData(0, 0, size, size).data;
    const encoded = response.createImageData(size, size);
    for (let i = 0; i < rgb.length; i += 4) {
      const luma = (rgb[i] * .213 + rgb[i + 1] * .715 + rgb[i + 2] * .072) / 255;
      encoded.data[i] = reliefFor(i / 4, luma);
      encoded.data[i + 1] = 244 - luma * 29;
      encoded.data[i + 3] = 255;
    }
    response.putImageData(encoded, 0, 0);
    map.userData.decoded = relief.userData.decoded = true;
    map.needsUpdate = relief.needsUpdate = true;
  }
  if (tile === 'tactile') {
    const gradient = color.createRadialGradient(24, 24, 10, 24, 24, 14);
    gradient.addColorStop(0, '#f2f2f2');
    gradient.addColorStop(1, '#dedede');
    color.fillStyle = gradient;
    color.fillRect(0, 0, size, size);
    update(index => 128 + 125 * Math.max(0, Math.min(1, (14 - Math.hypot(index % size + .5 - 24, Math.floor(index / size) + .5 - 24)) / 4)));
  } else {
    const positions = localMall ? zhengdaTiles[tile] : detailTiles[tile] ?? tiles[tile];
    const file = localMall ? 'interior-photos.webp' : detailTiles[tile] ? 'venue-finish-details.webp' : 'venue-surfaces.webp';
    if (!atlases.has(file)) {
      const image = localMall ? indoorPhotos() : textureImage();
      if (!localMall) image.src = new URL('./assets/' + file, import.meta.url);
      atlases.set(file, image.decode().then(() => image));
    }
    atlases.get(file).then(image => {
      const [column, row] = positions;
      const side = localMall ? 192 : image.width / 4;
      const startY = localMall ? 512 : 0;
      color.drawImage(image, column * side, startY + row * side, side, side, 0, 0, size, size);
      if (tile === 'whitewashedBrick' || tile === 'greyBrick') {
        const washed = color.getImageData(0, 0, size, size);
        const rgb = washed.data;
        const grey = tile === 'greyBrick';
        for (let i = 0; i < rgb.length; i += 4) {
          const chroma = Math.min(1, Math.max(0, (rgb[i] - rgb[i + 2] - 8) / 60));
          const wear = (rgb[i] + rgb[i + 1] + rgb[i + 2]) / 3;
          const light = grey ? 148 + .32 * wear - 14 * chroma : 171 + 65 * chroma + .10 * wear;
          rgb[i] = light - (grey ? 3 : 0);
          rgb[i + 1] = light - 1.5;
          rgb[i + 2] = light + (grey ? 1 : -4);
        }
        color.putImageData(washed, 0, 0);
      }
      update((_, luma) => 128 + (luma - .5) * (localMall ? 82 : 178));
    }).catch(() => {});
  }
  const pair = {map, relief};
  maps.set(tile, pair);
  return pair;
}

const gl = number => number.toFixed(4);
const vec = values => `vec${values.length}(${values.map(gl).join(',')})`;

function jointsShader(metres, [width, length, gap], stagger) {
  return `
    vec2 slabUv = vMapUv * ${vec([metres[0]/width, metres[1]/length])};
    ${stagger?'slabUv.x += mod(floor(slabUv.y), 2.) * .5;':''}
    vec2 edge = abs(fract(slabUv + .5) - .5) * ${vec([width,length])};
    vec2 aa = max(fwidth(vMapUv) * ${vec(metres)} * .53, vec2(.001));
    float joint = 1. - min(smoothstep(${gl(gap*.38)}, ${gl(gap)} + aa.x, edge.x),
                          smoothstep(${gl(gap*.38)}, ${gl(gap)} + aa.y, edge.y));
    joint *= 1. - smoothstep(${gl(gap*2)}, .043, max(aa.x, aa.y));
    float slab = fract(sin(dot(floor(slabUv + .04), vec2(13.39, 29.71))) * 14253.3);
    diffuseColor.rgb *= 1. + (slab - .5) * .061 - joint * .20;
  `;
}

function reflectedLights({height, rows: [spacing,offset,start,end], bars: [width,center,middle], strength}) {
  return `
    if (finishSurface.w > .8) {
      vec3 toEye = cameraPosition - finishSurface.xyz;
      float toLight = ${gl(height)} - finishSurface.y;
      vec2 mirrorSpot = finishSurface.xz - toEye.xz * (toLight / max(.12, toEye.y));
      float grazing = 1. - clamp(normalize(toEye).y, 0., 1.);
      float blur = .09 + toLight * .023;
      float row = abs(fract((mirrorSpot.y - ${gl(offset)}) / ${gl(spacing)} + .5) - .5) * ${gl(spacing)};
      float strip = 1. - smoothstep(blur * .22, blur + .34, row);
      float ends = 1. - smoothstep(${gl(width)} - .23, ${gl(width)} + blur,
        abs(abs(mirrorSpot.x - (${gl(middle)})) - ${gl(center)}));
      float hall = step(${gl(start-.55)}, mirrorSpot.y) * (1. - step(${gl(end+.55)}, mirrorSpot.y));
      float softReflection = strip * ends * hall * smoothstep(.05, .82, grazing) * step(0., toLight);
      outgoingLight += vec3(1.0, .96, .88) * ${gl(strength)} * softReflection;
    }
  `;
}

function reflectedWindows({z, y: [sill, lintel], x: [middle, halfWidth], mullions: [pitch, offset], minHeight = sill - .32, strength}) {
  return `
    if (finishSurface.w > .8 && finishSurface.y >= ${gl(minHeight)}) {
      vec3 ray = normalize(vec3(finishSurface.x - cameraPosition.x, max(.12, cameraPosition.y - finishSurface.y), finishSurface.z - cameraPosition.z));
      float wall = ${gl(z)} - finishSurface.z;
      // Invert the eye ray about the horizontal floor, then intersect the glazing.
      vec3 onGlass = finishSurface.xyz + ray * (wall / (sign(ray.z) * max(.015, abs(ray.z)) + .00001));
      float blur = .16 + abs(wall) * .034;
      float top = (1. - smoothstep(${gl(lintel)} - blur, ${gl(lintel)} + blur, onGlass.y));
      float bottom = smoothstep(${gl(sill)} - blur, ${gl(sill)} + blur, onGlass.y);
      float edge = 1. - smoothstep(${gl(halfWidth)} - blur, ${gl(halfWidth)} + blur, abs(onGlass.x - ${gl(middle)}));
      float bar = abs(fract((onGlass.x - ${gl(offset)}) / ${gl(pitch)} + .5) - .5) * ${gl(pitch)};
      float pane = .44 + .56 * smoothstep(.036, blur * 1.4, bar);
      float sheen = step(.002, ray.z * wall) * top * bottom * edge * pane * (1. - smoothstep(.32,.99,ray.y));
      float daylight = .14 * exp(-abs(wall) * .18);
      outgoingLight += vec3(.73, .89, 1.) * ${gl(strength)} * (sheen + daylight);
    }
  `;
}

export function applyFinish(T, material, kind) {
  const {tile, metres, roughness, metalness = .01, bump, joints, light, daylight, stagger, ambient} = finishes[kind];
  const {map, relief} = finishMaps(T, tile);
  Object.assign(material, {map, roughness, metalness, roughnessMap: relief, bumpMap: relief, bumpScale: bump});
  material.name = 'Interior finish / ' + kind;
  material.userData.finish = kind;
  material.userData.reflectsFixtures = Boolean(light);
  material.userData.reflectsWindows = Boolean(daylight);
  const before = material.onBeforeCompile;
  const cacheKey = material.customProgramCacheKey();
  material.customProgramCacheKey = () => cacheKey + '/finish/' + kind;
  material.onBeforeCompile = function (shader, renderer) {
    before.call(this, shader, renderer);
    shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', `
      #include <uv_vertex>
      vec3 finishPoint = position;
      #ifdef USE_INSTANCING
        // Resolve true metres along the three local axes of each part.
        vec3 finishX = instanceMatrix[0].xyz, finishY = instanceMatrix[1].xyz;
        vec3 finishZ = instanceMatrix[2].xyz, finishOrigin = instanceMatrix[3].xyz;
        finishPoint = position * vec3(length(finishX), length(finishY), length(finishZ))
          + vec3(dot(finishOrigin, normalize(finishX)), dot(finishOrigin, normalize(finishY)),
                 dot(finishOrigin, normalize(finishZ)));
      #endif
      vec3 finishNormal = abs(normal);
      vec2 finishUV = finishNormal.y > .55 ? vec2(finishPoint.x, -finishPoint.z)
                     : finishNormal.x > .55 ? finishPoint.zy : finishPoint.xy;
      vMapUv = finishUV / ${vec(metres)};
      vRoughnessMapUv = vBumpMapUv = vMapUv;
    `);
    if (kind==='cabinetOak'||kind==='livingOak'||kind==='paintedWall') {
      // The finish tint comes from the room palette. Preserve variation
      // without baking the orange cast of a wood sample into every door.
      const contrast=kind==='paintedWall'?'.102':kind==='livingOak'?'.49':'.76';
      shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>', `
        float grain=dot(diffuseColor.rgb,vec3(.213,.715,.072));
        diffuseColor.rgb=diffuse*clamp(1.+(grain-.77)*${contrast},.59,1.14);
        #include <color_fragment>
      `);
    }
    if (joints) {
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <map_fragment>', '#include <map_fragment>\n' + jointsShader(metres, joints, stagger))
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = min(1., roughnessFactor + .24 * joint);');
    }
    if (kind === 'railPolished') {
      // Reduce the contrast of the cached granite sample in linear light,
      // before the physical joints and per-instance floor/strip colours.
      shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>',
        '#include <map_fragment>\ndiffuseColor.rgb = mix(.49 * diffuse, diffuseColor.rgb, .32);');
    }
    if (ambient) shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * ' + gl(ambient) + ';');
    if (kind === 'outdoorPavers') {
      shader.uniforms.pavingWater = waterState.open;
      shader.fragmentShader = 'uniform float pavingWater;\n' + shader.fragmentShader
        .replace('#include <color_fragment>', `#include <color_fragment>
          float pooled = sin(vMapUv.x*.83+sin(vMapUv.y*.64))*sin(vMapUv.y*.92);
          float wetPatch = pavingWater * mix(.36, .87, smoothstep(-.36, .71, pooled));
          diffuseColor.rgb *= 1. - .30 * wetPatch;
        `).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor,.36,wetPatch);');
    }
    if(kind==='terminalSatin'){
      // Broad, view-dependent environment bands: these interiors have no
      // environment cube. Keep the brushed map, normals and surface roughness.
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>', `
        vec3 r=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
        float sky=smoothstep(-.28,.36,r.y);
        float rim=1.-smoothstep(.015,.16,abs(r.y+.24));
        outgoingLight+=mix(vec3(.045,.052,.057),vec3(.34,.40,.46),sky)
          +vec3(.22,.25,.26)*rim*(1.-roughnessFactor);
        #include <opaque_fragment>`);
    }
    if(kind==='terminalCourt'){
      // Fictional T2, 1F only. The four existing carousels are centred at
      // (+/-34, -94), (+/-89, -94). Inlay the stone into the original floor:
      // no second depth surface, no offset and no raised edge underfoot.
      shader.uniforms.claimStone={value:finishMaps(T,'terrazzo').map};
      shader.fragmentShader='uniform sampler2D claimStone;\n'+shader.fragmentShader.replace('#include <color_fragment>', `
        diffuseColor.rgb*=1.-.33*joint;
        vec2 chipUV=hallPoint.xz/vec2(.73,-.73);
        vec2 chipDx=dFdx(chipUV),chipDy=dFdy(chipUV);
        float claimZ=abs(hallPoint.z+94.);
        if(abs(hallPoint.y)<.05&&claimZ<5.2){
          float ax=abs(hallPoint.x);
          vec2 q=max(vec2(min(abs(ax-34.),abs(ax-89.)),claimZ)-vec2(10.08,1.91),vec2(0.));
          float r=length(q);
          if(r<3.28){
            float feather=clamp(dot(aa,q/max(.001,r)),.001,.22);
            float cover=1.-smoothstep(3.03-feather,3.03+feather,r);
            float pale=smoothstep(1.88-feather,1.88+feather,r);
            float stripe=max(0.,min(feather,1.40-r)-max(-feather,1.32-r))/(2.*feather);
            vec3 stone=mix(vec3(.22,.227,.216),vec3(.738,.665,.55),pale);
            stone=mix(stone,vec3(1.,.70,.032),stripe);
            vec3 chips=textureGrad(claimStone,chipUV,chipDx,chipDy).rgb;
            diffuseColor.rgb=mix(diffuseColor.rgb,stone*chips,cover);
            totalEmissiveRadiance*=1.-cover;
            joint*=1.-cover;
          }
        }
        #include <color_fragment>`);
      // Reflect the actual six light strips and centre light on polished stone.
      // Fade the highlight with view angle and distance, without another render pass.
      shader.vertexShader='varying vec3 hallPoint;\n'+shader.vertexShader.replace('#include <project_vertex>',
        '#include <project_vertex>\nhallPoint=(modelMatrix*vec4(transformed,1.)).xyz;');
      shader.fragmentShader='varying vec3 hallPoint;\n'+shader.fragmentShader.replace('#include <opaque_fragment>', `
        vec3 fromEye=hallPoint-cameraPosition;
        if(fromEye.y<-.03){
          vec2 p=hallPoint.xz+fromEye.xz*((40.-hallPoint.y)/(-fromEye.y));
          float r=length(p);
          float a=abs(atan(p.x,p.y));
          float strip=min(min(a,3.14159-a),min(abs(a-.90757),abs(a-1.81514)));
          float gleam=max(1.-smoothstep(16.,28.,r), (1.-smoothstep(.1,7.6,strip*r))*(1.-smoothstep(112.,168.,r)));
          // The lower baggage hall has a solid overhead slab. In the star
          // pier, add a soft, grazing reflection of its two glazed side walls.
          float pier=smoothstep(83.,99.,hallPoint.z)*(1.-smoothstep(150.,169.,hallPoint.z));
          if(pier>0.&&abs(hallPoint.x)<21.&&abs(fromEye.x)>.15){
            float t=(21.-sign(fromEye.x)*hallPoint.x)/abs(fromEye.x);
            float glassY=hallPoint.y-fromEye.y*t;
            float glassZ=hallPoint.z+fromEye.z*t;
            float pane=smoothstep(.02,.19,abs(fract(glassZ/3.6)-.5));
            float glow=pier*(1.-smoothstep(19.,30.,glassY))*(.33+.67*pane);
            outgoingLight+=vec3(.104,.158,.191)*glow*(1.-joint);
          }
          if(hallPoint.y>1.||length(hallPoint.xz)<16.)
            outgoingLight+=vec3(.118,.151,.168)*gleam*(1.-smoothstep(18.,69.,length(fromEye)))*(1.-joint);
        }
        #include <opaque_fragment>`);
    }
    if (light || daylight) {
      const varying = 'varying vec4 finishSurface;\n';
      shader.vertexShader = varying + shader.vertexShader.replace('#include <project_vertex>', `
        #include <project_vertex>
        vec4 finishWorld = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
          finishWorld = instanceMatrix * finishWorld;
        #endif
        finishSurface = vec4((modelMatrix * finishWorld).xyz, normal.y);
      `);
      shader.fragmentShader = varying + shader.fragmentShader.replace('#include <opaque_fragment>',
        (light ? reflectedLights(light) : '') + (daylight ? reflectedWindows(daylight) : '') + '\n#include <opaque_fragment>');
    }
  };
  return material;
}

export function interiorFinish(T, kind, color = 0xffffff) {
  const {materials} = materialsFor(T);
  const key = kind + '/' + color;
  if (!materials.has(key)) materials.set(key, applyFinish(T, new T.MeshStandardMaterial({color}), kind));
  return materials.get(key);
}

export function interiorLight(T) {
  const cache = materialsFor(T);
  return cache.fixture ??= new T.MeshBasicMaterial({color: 0xffffff});
}

export function interiorContact(T) {
  const cache = materialsFor(T);
  if (cache.contact) return cache.contact;
  const canvas = document.createElement('canvas');
  const size = canvas.width = canvas.height = 64;
  const g = canvas.getContext('2d'), image = g.createImageData(size, size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const px = Math.max(0, Math.abs((x + .5) / 32 - 1) - .36);
    const py = Math.max(0, Math.abs((y + .5) / 32 - 1) - .36);
    const edge = Math.min(1, Math.hypot(px, py) / .63);
    const i = 4 * (y * size + x);
    image.data[i] = image.data[i + 1] = image.data[i + 2] = 255;
    image.data[i + 3] = Math.round(224 * (1 - edge * edge * (3 - 2 * edge)));
  }
  g.putImageData(image, 0, 0);
  const map = new T.CanvasTexture(canvas);
  cache.contact = new T.MeshBasicMaterial({map, color: 0x292526, transparent: true, opacity: .54, depthWrite: false, toneMapped: false});
  cache.contact.name = '室内 · 软接触阴影';
  return cache.contact;
}

export function shopFloorFinish(kind) {
  if (kind === 'cafe' || kind === 'books') return 'oakFloor';
  if (kind === 'grocery' || kind === 'service') return 'warehouseResin';
  return 'ceramics';
}
