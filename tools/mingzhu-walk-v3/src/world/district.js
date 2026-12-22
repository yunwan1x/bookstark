import {waterState} from '../roads/road-water.js';
import { puddleMaterial } from '../environment/atmosphere.js';

// Site offsets are in metres, along the local walkway. Shop names are fictional.
export const PLACES = [
  { id: 'coffee', key: 'mall', name: '珠岸咖啡', area: '正大广场', side: 6.2, ahead: 9.5, yaw: -0.18,
    trim: 0x28665b, wall: 0x343933, sign: 0x254f43, subtitle: 'COFFEE  /  合肥经开',
    note: '沿广场的石板路向前，能看见金寨路高架。推荐入夜后拍下咖啡亭和玻璃立面的暖光。' },
  { id: 'books', key: 'oufengWestPlaza', name: '巷口书摊', area: '欧风街西入口', side: 3.8, ahead: 3.6, yaw: -1.96,
    trim: 0x843d37, wall: 0x494039, sign: 0x65342d, subtitle: 'BOOKS  /  旧书与明信片',
    note: '欧风街的拱门、红顶和巷道适合低机位取景。沿街往东可继续走到连廊。' },
  { id: 'flowers', key: 'mingzhuMusicFountain', name: '明珠花房', area: '明珠广场音乐喷泉', side: -6.8, ahead: -2, yaw: -2.15,
    trim: 0x3b6e45, wall: 0x484841, sign: 0x365540, subtitle: 'FLOWERS  /  鲜切花与绿植',
    note: '从广场边拍喷泉，水珠在斜光下最明显。雨夜可以试着把花房和地面的倒影放在同一张照片里。' },
  { id: 'print', key: 'hechaiEastwalk', name: '厂房印社', area: '合柴 1972', side: 4.8, ahead: 5.0, yaw: -2.25,
    trim: 0x915f38, wall: 0x473c34, sign: 0x65462f, subtitle: 'PRINT STUDIO  /  原创版画',
    note: '红砖、厂房和工业构件适合在黄昏拍出层次。墙边的展板是街区里的虚构版画摊。' },
  { id: 'park', key: 'feicuiNorthwestPlaza', name: '湖畔补给站', area: '翡翠公园', side: 4.1, ahead: 4.8, yaw: 2.71,
    trim: 0x416477, wall: 0x3d484a, sign: 0x344e5b, subtitle: 'LAKESIDE  /  简餐与饮水',
    note: '沿湖边慢走，早上的薄雾和草地适合拍风景。补给亭边留有座椅和自行车架。' },
  { id: 'metro', key: 'mingzhuD1Walk', name: '莲花路候车点', area: '明珠广场站 D1 口', side: -6.4, ahead: 5.8, yaw: -1.34,
    subtitle: '莲花路  /  明珠广场',
    note: '地铁口连接沿街人行道。步行靠近 D1 入口后，可按原有交互键进站。' },
];

const oufengZhengdaCrossing = {id:'oufeng-zhengda-crossing',name:'从欧风街西口走到正大南侧（游戏步行线）',radius:2.25,groundOnly:true,stops:[
  ['oufengWestLink','欧风北街西口 · 欧风街侧等候区'],
  ['oufengMallFront','观察来车，沿斑马线过街 · 正大南侧前坪'],
]};
const zhengdaFrontWalk = {id:'zhengda-front-walk',name:'从正大南侧前坪走到一号门（游戏步行线）',radius:1.25,groundOnly:true,stops:[
  ['oufengMallFront','正大南侧前坪'],
  ['zhengdaSouthPaving','留意辅路来车，走到前坪铺地内侧'],
  ['zhengdaGateOneApron','沿商场前场到一号门 · 向门内走即到一层'],
]};
// Reuse existing verified game checkpoints, not a new passage or an indoor teleport.
const oufengZhengdaDoorWalk = {
  id:'oufeng-zhengda-door',name:'欧风街西口走到正大一号门（游戏步行线）',
  radius:zhengdaFrontWalk.radius,stopRadii:[oufengZhengdaCrossing.radius],groundOnly:true,
  stops:[...oufengZhengdaCrossing.stops,...zhengdaFrontWalk.stops.slice(1)],
  finishHint:'已到一号门外。走入一层，在中庭前向左找 B1 扶梯。',
};

export const WALKS = [
  {id:'runyuan-public-beihai-lotus',name:'北海路街面 · 从润园南门到西门',radius:9,stops:[
    ['runyuanGate','北海路 · 润园南门外'],['runyuanBooks','北海路 · 默墨书房所在街段（外观示意）'],
    ['runyuanWestGate','莲花路 · 润园西门外'],
  ]},
  {id:'mingzhu-lotus-runyuan',name:'出地铁走到华地润园',radius:9,stops:[
    ['mingzhuD1Guide','明珠广场站 D1 导览'],['lotusWalkCrossing','繁华大道 × 莲花路 · 游戏过街等候区'],['runyuanGate','华地润园南门'],
  ]},
  { id:'huaihe-old-town',name:'沿淮河路走进逍遥津',radius:8.5,stops:[
    ['oldTownStreet','淮河路步行街东段'],['oldTownMingjiao','明教寺'],['oldTownLi','李府门楼'],
    ['oldTownNorthOil','北油坊巷'],['oldTownGate','逍遥津南门'],['oldTownPavilion','逍遥阁'],
  ] },
  { id:'d1-oufeng',name:'从 D1 走到欧风街',radius:3.5,stops:[
    ['mingzhuD1Guide','明珠广场站 D1 导览'],['oufengDTower','欧风街 · D 区红顶圆塔'],
  ],finishHint:'接着去正大：到欧风北街西口等候区，再从手记开启「欧风街西口走到正大一号门」。' },
  oufengZhengdaDoorWalk,
  oufengZhengdaCrossing,
  zhengdaFrontWalk,
  { id: 'arcade', name: '欧风街慢走', stops: [
    ['oufengWestPlaza', '欧风街西入口'],
    ['oufengCLink', 'C 区内街'],
    ['chapelNorth', '婚礼堂北侧'],
  ] },
  { id: 'plaza', name: '明珠广场一圈', stops: [
    ['westGate', '金寨路石门'],
    ['mingzhuMusicFountain', '音乐喷泉'],
    ['mingzhuSwissGarden', '瑞士酒店花园'],
  ] },
  { id:'runyuan-walk',name:'从南门走进华地润园',radius:4.5,stops:[
    ['runyuanGate','华地润园南门'],['runyuanParcels','南门快递柜'],['runyuanBooks','邻里书架'],['runyuanCourt','紫藤棋廊'],
  ] },
  { id:'station-square',name:'从地铁口到喷泉广场',radius:4.5,stops:[
    ['mingzhuD1Guide','D1 出口导览'],['mingzhuWaterWalk','喷泉观景步道'],['mingzhuPigeons','池畔鸽群'],['mingzhuFanClass','广场扇舞'],
  ] },
  { id:'culture-park',name:'从省博物院站走进安徽文博园',radius:9,stops:[
    ['museumStationA','省博物院站 A 口'],['cultureWest','文博园西门'],['cultureDinos','恐龙雕塑'],
    ['cultureGeology','安徽省地质博物馆'],['cultureBridge','跨池连桥'],['cultureHistory','安徽博物院'],
  ] },
  { id:'feicui-island',name:'翡翠湖跨岛步行线',radius:8.5,stops:[
    ['feicuiLakePlaza','东岸临水广场'],['feicuiLakeBridge','东岸步行桥'],
    ['feicuiLakeIsland','琴岛步道'],['feicuiLakeWest','西岸步行桥'],
  ] },
  { id:'qingyuan-campus',name:'从安大地铁站走进磬苑',radius:8.5,stops:[
    ['qingyuanExit3','安大磬苑校区站 3 口'],['qingyuanSouth','磬苑南门'],
    ['qingyuanWendiange','文典阁东门'],['qingyuanMingqing','鸣磬广场'],
    ['qingyuanGeese','鹅池'],['qingyuanRun','北体育场起跑线'],
  ] },
  // End at the registered entrance approach, not the campus tour's facade waypoint.
  { id:'qingyuan-library-east-walk',name:'文典阁东广场到东门阅览（游戏步行线）',radius:1,stopRadii:[2],groundOnly:true,stops:[
    ['qingyuanLibrarySquare','文典阁东广场'],['visit-qingyuanWendiange','沿石铺直走到文典阁东门外'],
  ],finishHint:'已到东门外。按 F 进馆，沿中轴找馆藏索引，取书后可在阅览席坐下。' },
];

// Use registered place IDs and existing weather/season art; the route adds no assets.
export const SEASON_WALKS = [
  {id:'season-mingzhu-bloom',name:'春日 · 明珠花市',label:'春季 · 午间',season:0,stage:1,radius:10,
    story:'从金寨路石门穿过广场，到喷泉旁给春日花市留一张照片。',
    stops:[['westGate','金寨路石门'],['mingzhuWaterWalk','喷泉观景步道'],['mingzhuMusicFountain','音乐喷泉','photo']]},
  {id:'season-nanyan-egret',name:'秋日 · 南艳湖寻鹭',label:'秋季 · 清晨',season:2,stage:0,radius:12,
    story:'沿西岸绿道过中堤，到白鹭洲拍下秋日水岸。不必等白鹭出现。',
    stops:[['nanyanWestGate','西岸绿道'],['nanyanCauseway','中堤春晓'],['nanyanEgret','白鹭洲观鸟台','photo']]},
  {id:'season-old-town-lantern',name:'冬夜 · 庐州灯市',label:'冬季 · 夜间',season:3,stage:3,radius:10,
    story:'从淮河路步行街逛到明教寺外，再去逍遥津南门拍下冬夜的灯光。',
    stops:[['oldTownStreet','淮河路步行街东段'],['oldTownMingjiao','明教寺外'],['oldTownGate','逍遥津南门','photo']]},
];

// Both walks share the path round the D1 canopy and across the painted
// south end of 欧风东街. These are in-game turns, not surveyed directions.
const d1Turns=[
  [316.8,253.2],[311,253.7,'沿站口向西'],[306.5,250,'绕过站口西端'],
  [305.7,245.6,'接入人行道'],[290,245.6,'沿人行道向西'],
  [240.8,243.08,'欧风东街南口'],[215.3,243.78,'观察来车，走斑马线'],
  [214.4,239,'过街后右转'],[221.7,223.5,'接入西侧步道'],[223.1,141.5,'沿西侧人行道向北'],
];
const fountainTurns=[...d1Turns,
  [161,141,'左转绕过楼北侧'],[103,112,'向西北进广场'],[74,100,'绕到观景台南侧'],
  [70.6,89.4]
];
// Do not aim straight at the tower from the end of the original walk:
// keep west of the street furniture and cross 北海路 on the west arm.
const oufengTurns=[...d1Turns,
  [228.3,134,'沿步道右转'],[233.25,126,'顺着弯道向北'],
  [233.35,114.5,'沿步道直行'],[234.25,108,'沿步道直行'],
  [239.5,73,'沿欧风东街向北'],[241.25,66,'沿步道稍向右'],
  [244.4,35,'沿欧风东街向北'],[241.4,16,'靠左走向北海路'],
  [233,8,'从左侧绕行'],[235,-13,'向北到路边'],
  [257.28,-17.2,'右转到北海路斑马线'],[257.82,-28,'观察来车，过北海路'],
  [229.64,-37.34],
];

export const fountainApproach=(x,z)=>approach(fountainTurns,x,z);
export const oufengApproach=(x,z)=>approach(oufengTurns,x,z);

function approach(turns,x,z){
  // Project onto the nearest leg so the arrow also works when backtracking.
  // Off this short route, keep the usual destination and its real distance.
  let best=8*8,next;
  for(let i=1;i<turns.length;i++){
    const [a,b]=turns[i-1],[u,v]=turns[i];
    const dx=u-a,dz=v-b,len2=dx*dx+dz*dz;
    const t=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/len2));
    const d=(x-a-t*dx)**2+(z-b-t*dz)**2;
    if(d<best){
      best=d;
      next=turns[i+((1-t)**2*len2<.75**2?1:0)];
    }
  }
  return next?.[2]?next:null;
}

export function walkCheckpoint(route,index,places,state,photographed=false){
  const stop=route.stops[index];
  if(!stop||!state||state.inside||state.overview||state.driving)return false;
  if(route.groundOnly&&(state.ridingTransit||!Number.isFinite(state.elevation)||Math.abs(state.elevation)>.65))return false;
  const goal=places[stop[0]];
  const radius=route.stopRadii?.[index]??route.radius??11;
  if(!goal||Math.hypot(goal[0]-state.x,goal[1]-state.z)>=radius)return false;
  return stop[2]==='photo' ? photographed : !photographed;
}

function seededRandom(initial) {
  let seed = initial;
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function makeSign(THREE, title, subtitle, background, menu = false) {
  const canvas = document.createElement('canvas');
  canvas.width = menu ? 240 : 512;
  canvas.height = menu ? 288 : 128;
  const ink = canvas.getContext('2d');
  const { width, height } = canvas;
  ink.fillStyle = background;
  ink.fillRect(0, 0, width, height);
  ink.strokeStyle = '#efd7a7';
  ink.lineWidth = menu ? 3 : 4;
  ink.strokeRect(8, 8, width - 16, height - 16);
  ink.fillStyle = '#fff2d9';
  ink.textAlign = 'center';
  ink.font = (menu ? '700 28px' : '700 55px') + ' "Noto Sans CJK SC", "Microsoft YaHei", sans-serif';
  ink.fillText(title, width * .5, menu ? 59 : 68);
  ink.font = '500 20px sans-serif';
  ink.fillText(subtitle, width * .5, menu ? 94 : 100);
  if (menu) {
    ink.fillStyle = '#e2b675';
    for (let row = 0; row < 5; row++) {
      ink.fillRect(28, 124 + row * 22, 92 + (row * 19) % 68, 2);
      ink.fillRect(178, 124 + row * 22, 22, 2);
    }
    ink.font = '500 15px sans-serif';
    ink.fillText('明 珠 · 合 肥', width * .5, 263);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createDistrict({ THREE, scene, places, ground, loadModel, makeWalker, registerBox, glowTexture, treeCover }) {
  const draw = new THREE.Object3D();
  const warmTaskLight = new THREE.PointLight(0xffb96f, 0, 12, 2);
  const streetLight = new THREE.PointLight(0xffdcab, 0, 21, 2);
  scene.add(warmTaskLight, streetLight);
  const wetSurface = puddleMaterial(THREE);
  const puddleGeometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const unit = new THREE.BoxGeometry(1, 1, 1);
  const cylinder = new THREE.CylinderGeometry(.5, .5, 1, 10);
  const tapered = new THREE.CylinderGeometry(.45, .5, 1, 11);
  const board = new THREE.PlaneGeometry(1, 1);
  const utilityLid = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const utilityCanvas = document.createElement('canvas');
  utilityCanvas.width = utilityCanvas.height = 128;
  const paint = utilityCanvas.getContext('2d');
  const utilityRandom = seededRandom(14212);
  paint.fillStyle = '#494843';
  paint.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 1600; i++) {
    paint.fillStyle = i % 2 ? '#a28c6c4b' : '#1b1b193d';
    paint.fillRect(utilityRandom() * 128, utilityRandom() * 128, 1 + utilityRandom() * 2, 1);
  }
  paint.strokeStyle = '#938274';
  paint.lineWidth = 2;
  paint.strokeRect(6, 6, 116, 116);
  paint.strokeStyle = '#151916';
  paint.lineWidth = 3;
  paint.strokeRect(11, 11, 106, 106);
  for (let slot = 0; slot < 11; slot++) {
    const y = 21 + slot * 8.6;
    paint.fillStyle = '#171c1b';
    paint.fillRect(18, y, 92, 4);
    paint.fillStyle = '#96806c';
    paint.fillRect(19, y + 4, 90, 1);
  }
  const utilityTexture = new THREE.CanvasTexture(utilityCanvas);
  utilityTexture.colorSpace = THREE.SRGBColorSpace;
  const foliage = new THREE.BufferGeometry();
  foliage.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0, 0, -0.24, 0.04, .32, -.18, .05, .72, 0, .14, 1,
    .18, .05, .72, .24, .04, .32, 0, .105, .49,
  ], 3));
  foliage.setIndex([0, 6, 1, 1, 6, 2, 2, 6, 3, 3, 6, 4, 4, 6, 5, 5, 6, 0]);
  foliage.computeVertexNormals();

  const common = {
    frame: new THREE.MeshStandardMaterial({ color: 0x313c3a, metalness: .42, roughness: .54 }),
    oak: new THREE.MeshStandardMaterial({ color: 0xa4774e, roughness: .73 }),
    plaster: new THREE.MeshStandardMaterial({ color: 0x958982, roughness: .86 }),
    stone: new THREE.MeshStandardMaterial({ color: 0x6a6c61, roughness: .78 }),
    soil: new THREE.MeshStandardMaterial({ color: 0x3a332b, roughness: 1 }),
    glass: new THREE.MeshPhysicalMaterial({
      color: 0x95b5ae, metalness: .13, roughness: .13, transparent: true,
      opacity: .24, depthWrite: false, clearcoat: .6,
    }),
    bulbs: new THREE.MeshStandardMaterial({ color: 0xffdf9d, emissive: 0xffa34b, emissiveIntensity: .5 }),
    leaves: new THREE.MeshStandardMaterial({ color: 0xc3d9aa, roughness: .83, side: THREE.DoubleSide }),
    darkPaint: new THREE.MeshStandardMaterial({ color: 0x434e47, roughness: .45, metalness: .3 }),
    cream: new THREE.MeshStandardMaterial({ color: 0xf0dfb8, roughness: .85 }),
    cover: new THREE.MeshStandardMaterial({ map: utilityTexture, metalness: .20, roughness: .63, polygonOffset: true, polygonOffsetFactor: -3 }),
  };
  common.leaves.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 leafWorld;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      leafWorld=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;`,
    );
    shader.fragmentShader = 'varying vec3 leafWorld;\n' + shader.fragmentShader.replace(
      '#include <clipping_planes_fragment>',
      `#include <clipping_planes_fragment>
      float foliageDither=fract(dot(floor(gl_FragCoord.xy),vec2(.75488,.56984)));
      if(foliageDither>smoothstep(.30,1.65,distance(leafWorld,cameraPosition))) discard;`,
    );
  };
  const leafColors = [0x2d5c36, 0x44794a, 0x68884a, 0x49652c, 0x60874c].map(color => new THREE.Color(color));
  const petalColors = [0xc0633e, 0xc89e59, 0xc4a8a5, 0xe9d9b5].map(color => new THREE.Color(color));
  const sites = PLACES.map((def, index) => {
    const source = places[def.key];
    if (!source) return null;
    const [x, z] = source;
    const yaw = def.yaw;
    const sin = Math.sin(yaw), cos = Math.cos(yaw);
    const root = new THREE.Group();
    const centerX = x + cos * def.side + sin * def.ahead;
    const centerZ = z - sin * def.side + cos * def.ahead;
    const startY = ground(centerX, centerZ) + 0.108;
    root.name = def.name;
    root.position.set(centerX, startY, centerZ);
    root.rotation.y = yaw;
    root.visible = false;
    scene.add(root);

    const random = seededRandom(3109 + index * 17);
    const batches = new Map();
    const lamps = [];
    const props = [];
    const wetPatches = [];
    const warmBoard = new THREE.MeshStandardMaterial({ color: def.trim ?? 0x2d6271, roughness: .66, metalness: .12 });
    const wall = new THREE.MeshStandardMaterial({ color: def.wall ?? 0x393c36, roughness: .78 });
    const lum = new THREE.MeshBasicMaterial({
      color: index === 5 ? 0xbbded4 : 0xffb76d,
      map: glowTexture, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      opacity: .37, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3,
    });
    const signMat = new THREE.MeshStandardMaterial({
      map: makeSign(THREE, def.name, def.subtitle, '#' + (def.sign ?? 0x1e4f59).toString(16).padStart(6, '0')),
      roughness: .65, emissive: 0xffd097, emissiveIntensity: .12,
    });
    signMat.emissiveMap = signMat.map;
    const labelMaterial = new THREE.MeshStandardMaterial({
      map: makeSign(THREE, index === 5 ? '交通换乘' : ['今日供应','今日书目','当季花材','本周展售','今日供应'][index],
        index === 5 ? 'D1  /  莲花路' : '14:00 — 22:00', '#293932', true),
      roughness: .8, side: THREE.DoubleSide,
    });
    function world(localX, localZ) {
      return [centerX + cos * localX + sin * localZ, centerZ - sin * localX + cos * localZ];
    }
    function height(localX, localZ) {
      const [wx, wz] = world(localX, localZ);
      return ground(wx, wz) + .108 - startY;
    }
    function item(geom, material, x, y, z, sx, sy, sz, pitch = 0, yaw = 0, roll = 0, color) {
      const key = geom.id + ':' + material.id;
      if (!batches.has(key)) batches.set(key, { geom, material, matrices: [], colors: [] });
      const batch = batches.get(key);
      draw.position.set(x, y, z);
      draw.scale.set(sx, sy, sz);
      draw.rotation.set(pitch, yaw, roll);
      draw.updateMatrix();
      batch.matrices.push(draw.matrix.clone());
      batch.colors.push(color);
    }
    function block(material, x, y, z, w, h, depth, yaw = 0, pitch = 0) {
      item(unit, material, x, y, z, w, h, depth, pitch, yaw);
    }
    function planter(x, z, size, flowers = false) {
      const y = height(x, z);
      item(tapered, common.stone, x, y + .24, z, size, .48, size);
      item(cylinder, common.stone, x, y + .46, z, size * 1.025, .07, size * 1.025);
      item(cylinder, common.soil, x, y + .50, z, size * .92, .015, size * .92);
      for (let i = 0; i < 108; i++) {
        const a = random() * Math.PI * 2;
        const r = Math.sqrt(random()) * size * .52;
        const t = .13 + random() * .27;
        const color = flowers && i > 85 ? petalColors[i % 4] : leafColors[i % 5];
        item(foliage, common.leaves, x + Math.sin(a) * r * .7, y + .47 + random() * .14, z + Math.cos(a) * r * .7,
          t, t, t, -.92 + random() * 1.45, a, (random() - .5) * .6, color);
      }
    }
    function tree(x, z, scale) {
      const [wx,wz]=world(x,z),kinds=['camphor','magnolia','goldenrain','plane','osmanthus','maple'];
      const kind=kinds[(index+Math.floor(Math.abs(x-z)))%kinds.length];
      treeCover.add(wx,ground(wx,wz)+.108,wz,4.62*scale,kind,wx*.87-wz*.69,.91,'pit');
    }
    function shadowPatch(x, z, width, length, light = false) {
      const geometry = new THREE.PlaneGeometry(width, length, 5, 5).rotateX(-Math.PI / 2);
      const pos = geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        pos.setY(i, height(x + pos.getX(i), z + pos.getZ(i)) + (light ? .044 : .026));
      }
      geometry.computeBoundingSphere();
      const mat = light ? lum : new THREE.MeshBasicMaterial({
        color: 0x272119, map: glowTexture, transparent: true, opacity: .40, depthWrite: false, toneMapped: false,
      });
      const mesh = new THREE.Mesh(geometry, mat);
      mesh.position.set(x, 0, z);
      mesh.visible = !light;
      mesh.renderOrder = light ? 4 : 2;
      root.add(mesh);
      if (light) lamps.push(mesh);
    }
    function furnish(kind, x, z, rotation = 0) {
      props.push({ kind, x, y: height(x, z), z, rotation });
    }
    function solid(x, z, halfWidth, halfLength, tall) {
      const [wx, wz] = world(x, z);
      registerBox(wx, wz, halfWidth, halfLength, tall, 0, yaw);
    }
    function pavementMarks() {
      // Cluster standing water along the curb and at utility covers.
      const points = [[-5.0, -4.2], [-1.8, -5.4], [3.0, -3.45], [5.4, -5.0], [-3.0, 4.5], [1.32, 4.6]];
      if (index === 0) points.push([-9.7, -3.4], [-8.0, 11.7], [-10.3, 14.0], [-7.5, 18.8]);
      const puddles = new THREE.InstancedMesh(puddleGeometry, wetSurface, points.length);
      puddles.name = '积水';
      puddles.visible = false;
      puddles.renderOrder = 5;
      for (let i = 0; i < points.length; i++) {
        const [x, z] = points[i];
        draw.position.set(x, height(x, z) + .058, z);
        draw.rotation.set(0, random() * 3, 0);
        draw.scale.set(1.16 + random() * 1.47, 1, 1.08 + random() * .92);
        draw.updateMatrix();
        puddles.setMatrixAt(i, draw.matrix);
        if (i % 3 === 1) {
          item(utilityLid, common.cover, x + .8, height(x + .8, z) + .045, z, .56, 1, .42, 0, .065);
        }
      }
      wetPatches.push(puddles);
      root.add(puddles);
    }
    function cafeSet(x, z) {
      const y = height(x, z);
      item(cylinder, common.frame, x, y + .34, z, .11, .67, .11);
      item(cylinder, common.oak, x, y + .72, z, .86, .05, .86);
      item(cylinder, common.cream, x + .18, y + .79, z + .15, .11, .10, .11);
      for (const side of [-1, 1]) {
        const cx = x + side * .75;
        block(common.oak, cx, y + .44, z, .40, .055, .43);
        block(common.oak, cx + side * .21, y + .66, z, .051, .39, .42);
        for (const rear of [-1, 1]) {
          for (const s of [-1, 1]) block(common.frame, cx + s * .15, y + .22, z + rear * .17, .035, .45, .036);
        }
      }
    }
    if (def.id === 'metro') {
      furnish('shelter', 0, 0, Math.PI);
      furnish('bike', -3.8, -.3, -Math.PI / 2);
      furnish('bike', -4.6, -.3, -Math.PI / 2);
      planter(3.3, .10, 1.12);
      solid(0, .56, 2.27, .18, 2.6);
      const sign = new THREE.Mesh(board, signMat);
      sign.position.set(.34, 2.24, -.72);
      sign.rotateY(Math.PI);
      sign.scale.set(2.84, .60, 1);
      root.add(sign);
      shadowPatch(0, -.8, 7, 5, true);
    } else {
      // The front opens toward the walkway, with the counter and shelving visible behind it.
      block(common.stone, 0, .10, 0, 4.7, .16, 2.62);
      block(common.frame, 0, 2.95, 0, 4.58, .20, 2.52);
      block(common.oak, 0, 2.79, 0, 4.39, .07, 2.38);
      block(wall, 0, 1.47, 1.13, 4.35, 2.62, .14);
      for (const side of [-1, 1]) {
        for (const front of [-1, 1]) block(common.frame, 2.11 * side, 1.48, 1.09 * front, .14, 2.72, .14);
        block(wall, 2.11 * side, .48, 0, .13, .73, 2.16);
        block(common.glass, 2.10 * side, 1.79, .015, .049, 1.91, 2.06);
        block(common.frame, 2.11 * side, 1.08, 0, .093, .066, 2.18);
      }
      block(warmBoard, 0, .55, -1.10, 4.27, .88, .18);
      block(common.oak, 0, 1.02, -1.15, 4.48, .085, .42);
      for (let i = 0; i < 28; i++) {
        block(common.oak, (i - 13.5) * .144, .53, -1.205, .039, .78, .035);
      }
      for (let row = 0; row < 3; row++) {
        const y = 1.12 + row * .52;
        block(common.oak, 0, y, .94, 3.71, .055, .40);
        for (let i = 0; i < 10; i++) {
          const x = (i - 4.5) * .342 + (random() - .5) * .13;
          const jar = [.12, .18, .24][i % 3];
          const material = [warmBoard, common.cream, common.oak, common.darkPaint][(i + row) % 4];
          if (index === 1 || index === 3) block(material, x, y + jar * .65, .82, .084 + random() * .1, jar * 1.2, .15, .09);
          else item(cylinder, material, x, y + jar * .56, .80, .09 + random() * .085, jar, .13);
        }
      }
      block(common.frame, 0, 2.72, -1.18, 4.42, .54, .115);
      const sign = new THREE.Mesh(board, signMat);
      sign.position.set(0, 2.72, -1.249);
      sign.rotateY(Math.PI);
      sign.scale.set(3.05, .52, 1);
      root.add(sign);
      // A thin fabric canopy casts a shadow across the open front.
      block(warmBoard, 0, 2.36, -1.64, 4.5, .065, 1.10, 0, -.145);
      block(warmBoard, 0, 2.19, -2.18, 4.49, .16, .046);
      for (let i = 0; i < 8; i++) {
        block(common.cream, (i - 3.5) * .56, 2.386, -1.644, .18, .023, 1.08, 0, -.145);
      }
      for (const side of [-1, 1]) {
        block(common.bulbs, side * 1.41, 2.27, -1.84, 1.03, .026, .036);
        planter(side * 2.48, -1.23, .67, true);
        shadowPatch(side * 2.48, -1.23, 1.24, 1.24);
      }
      for (let i = 0; i < 5; i++) {
        const x = -1.52 + i * .20;
        item(tapered, common.cream, x, 1.12, -1.23, .096, .14, .096);
      }
      const info = new THREE.Mesh(board, labelMaterial);
      const boardY = height(-2.73, -1.89);
      info.position.set(-2.73, boardY + .73, -1.93);
      info.rotation.set(-.16, Math.PI, 0);
      info.scale.set(.53, .64, 1);
      root.add(info);
      block(common.frame, -2.73, boardY + .53, -1.85, .57, .97, .078, 0, .14);
      shadowPatch(0, 0, 6.6, 4.12);
      shadowPatch(0, -1.95, 7.9, 5.55, true);
      shadowPatch(0, -1.65, 4.10, 3.30, true);
      solid(0, -.56, 2.19, .68, 2.65);
      solid(0, .62, 2.18, .55, 2.65);
      cafeSet(3.9, -.3);
      cafeSet(4.65, -2.65);
      if (index === 0 || index === 2 || index === 4) {
        planter(5.0, 1.06, 1.70);
        tree(5.0, 1.06, 1.25);
        const secondTree = index === 0 ? -7.6 : -4.15;
        planter(secondTree, -.30, 1.56, index === 2);
        tree(secondTree, -.30, .94);
        shadowPatch(5.0, 1.06, 5, 5);
        shadowPatch(secondTree, -.30, 4.4, 3.8);
      }
      furnish('bench', -4.55, -2.75, Math.PI);
      furnish('trash', -5.85, -2.56);
      furnish('bike', 5.90, -1.55, Math.PI / 2);
      furnish('bike', 6.62, -1.55, Math.PI / 2);
      furnish('lamp', 6.35, .9);
      shadowPatch(6.35, -.55, 8.6, 8.6, true);
      if (index === 0) {
        for (let i = 0; i < 3; i++) {
          const x = -10.1 + i * .11, z = 8.7 + i * 15.4;
          furnish('lamp', x + .2, z + 3.4, .3);
          planter(x, z, 1.58, true);
          tree(x, z, 1.44 - i * .105);
          shadowPatch(x + .42, z - .85, 6.5, 5.35);
          shadowPatch(x + .44, z + 3.57, 10, 9, true);
        }
        furnish('bench', -8.6, 8.6, -.62);
      }
    }
    pavementMarks();

    for (const { geom, material, matrices, colors } of batches.values()) {
      const mesh = new THREE.InstancedMesh(geom, material, matrices.length);
      for (let i = 0; i < matrices.length; i++) {
        mesh.setMatrixAt(i, matrices[i]);
        if (colors[i]) mesh.setColorAt(i, colors[i]);
      }
      mesh.castShadow = material !== common.glass && material !== common.leaves;
      mesh.receiveShadow = true;
      root.add(mesh);
    }

    const people = index === 0 || index === 1 || index === 2 ? [0, 1, 2, 3] : [0, 1];
    const walkers = people.map(i => {
      const actor = makeWalker((i + index) % 4);
      actor.name = def.name + ' · 行人';
      scene.add(actor);
      actor.visible = false;
      return actor;
    });
    return {
      ...def, x: centerX, z: centerZ, anchorX: x, anchorZ: z,
      root, world, signMat, lamps, walkers, props, lum, wetPatches,
      taskLight: [...world(0, -.92), startY + 2.1],
      streetLight: [...world(index === 0 ? -10.1 : index === 5 ? 0 : 5.75, index === 0 ? 9.5 : -.5),
        startY + (index === 5 ? 2.32 : 4.5)],
      walk: people.map(i => ({
        x: i % 2 === 0 ? -3.9 - (i * 1.12) : 3.55 + i * .68,
        z: i > 1 ? -3.7 : -4.5,
        speed: 0.77 + i * 0.11, phase: i * 1.93 + index * 4.23,
      })),
    };
  }).filter(Boolean);

  loadModel('street-props').then(model => {
    for (const site of sites) {
      for (const spec of site.props) {
        const template = model.getObjectByName('prop_' + spec.kind);
        if (!template) continue;
        const placement = new THREE.Group();
        const prop = template.clone(true);
        prop.traverse(child => {
          if (!child.isMesh) return;
          child.receiveShadow = true;
          child.castShadow = !child.material.transparent;
        });
        placement.add(prop);
        placement.position.set(spec.x, spec.y, spec.z);
        placement.rotation.y = spec.rotation;
        site.root.add(placement);
      }
    }
  }).catch(console.warn);

  let weather = 'sunny';
  let lighting = false;
  return {
    sites,
    setWeather(key) {
      weather = key;
      lighting = key === 'night' || key === 'dusk' || key === 'rain';
      common.bulbs.emissiveIntensity = lighting ? 3 : .20;
      for (const s of sites) {
        s.signMat.emissiveIntensity = lighting ? .85 : .035;
        s.lum.opacity = key === 'rain' ? .53 : key === 'night' ? .39 : .27;
        for (const mesh of s.lamps) mesh.visible = lighting;
      }
    },
    update({ x, z, time, camera, overview, smooth }) {
      let litSite;
      let closest = 34;
      for (const site of sites) {
        const distance = Math.hypot(site.x - x, site.z - z);
        site.root.visible = !overview && distance < (smooth ? 115 : 165);
        for (const patch of site.wetPatches) patch.visible = waterState.open.value > .024;
        if (lighting && !overview && distance < closest) {
          closest = distance;
          litSite = site;
        }
        for (let i = 0; i < site.walkers.length; i++) {
          const actor = site.walkers[i];
          const path = site.walk[i];
          actor.visible = site.root.visible && distance < 58 && !(weather === 'rain' && i > 1);
          if (!actor.visible) continue;
          const pathTime = time * path.speed + path.phase;
          const wave = Math.sin(pathTime * .22);
          const direction = Math.cos(pathTime * .22);
          const [wx, wz] = site.world(path.x + wave * 3.2, path.z - (i % 2) * 1.15);
          actor.position.set(wx, ground(wx, wz) + .115, wz);
          const look = site.yaw + (direction > 0 ? Math.PI / 2 : -Math.PI / 2);
          actor.userData.face(camera, look, time, Math.abs(direction) > .14);
        }
      }
      const falloff = Math.min(1, Math.max(0, (34 - closest) / 8));
      if (litSite) {
        const [x0, z0, y0] = litSite.taskLight;
        const [x1, z1, y1] = litSite.streetLight;
        warmTaskLight.position.set(x0, y0, z0);
        streetLight.position.set(x1, y1, z1);
      }
      warmTaskLight.intensity = (weather === 'dusk' ? 15 : 48) * falloff;
      streetLight.intensity = (weather === 'dusk' ? 38 : 96) * falloff;
    },
  };
}
