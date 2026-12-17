import {advanceGait} from '../characters/characters.js';
import { planStorefronts, isFoodShop, entryFixtures, entryFrame } from './shop-layout.js';
import { createSignAtlas, atlasUV } from './shop-signs.js';
import { initialiseLife, sampleLife, shopPoint } from './shop-life.js';
import { portalMaterial, windowGlass, signSurface, makeBatch, streetPanels } from './shop-materials.js';
import { shopHours, servicePhase, shift } from './city-commerce.js';
import {applyFinish,interiorFinish,shopFloorFinish} from '../buildings/interior-finishes.js';

const LIMIT = 23;
const CELL = 58;
const DARK = { sunny: 0, dawn: .29, dusk: .68, night: 1, rain: .87 };
const SALON = new Set(['salon', 'service', 'pharmacy']);
const DISPLAY_COLORS = ['#bf704a', '#d6a55b', '#93a274', '#7b8d9f', '#a8635d', '#e0cfaa'];

function fitout(shop) {
  const parts = [];
  const { back, right, table } = shop.room;
  const { category, board, accent } = shop.theme;
  const inside = shop.portalWidth * 2;
  const height = shop.base + shop.height - shop.floor;
  const color = SALON.has(category) ? '#a6aaa1' : table ? '#777169' : category === 'books' ? '#81766a' : '#9a856e';
  const wood = category === 'dining' ? '#704f3c' : category === 'pharmacy' ? '#bdc3b6' : '#806d51';
  const add = (x, y, z, w, h, d, shade, finish) => parts.push([x, y, z, w, h, d, shade, finish]);
  const floor = shopFloorFinish(category);
  add(0, -.061, -back * .5, inside, .116, back, floor==='oakFloor'?'#c4ab8b':'#bcbbb1',
    floor==='oakFloor'?'laminate':floor==='warehouseResin'?floor:'porcelain');
  if(shop.publicRoom==='runyuanStudy'){
    const width=inside*.52;
    for(const side of [-1,1])add(side*inside*.5,height*.5,-back*.5,.12,height,back,'#dfd9cd');
    add(0,height+.017,-back*.5,inside+.22,.105,back,'#ddd7c9');
    add(0,height*.5,-back,inside,height,.12,'#c1ccc3');
    for(let i=0;i<9;i++){
      const y=(i+1)*.18,z=-.93-i*.322;
      add(-.26,y-.097,z,width,.194,.332,'#b9ada0','porcelain');
      add(-.26,y,z+.116,width,.037,.054,'#947354','wood');
      add(width/2-.25,y+.46,z,.035,.88,.036,'#eeeae4');
      add(width/2-.25,y+.91,z,.066,.051,.37,'#95724f','wood');
    }
    add(0,height-.07,-1.3,inside*.72,.045,.138,'#fff3d0');
    return parts;
  }
  add(0, height + .017, -back * .5, inside + .24, .105, back, '#a7a697');
  add(0, height * .50, -back, inside + .16, height + .08, .12, color, table?'glazedCeramic':undefined);
  add(0, .415, -back + .075, inside * .98, .824, .035, table ? board : wood, 'wood');
  const slats = Math.min(16, Math.round(inside / .30));
  for (let i = 0; i < slats; i++) {
    const x = (.5 + i - slats * .5) * inside / slats;
    add(x, table ? 1.30 : .44, -back + .13, .022, table ? 2.56 : .74, .047, table ? '#8e7658' : '#a89a7b');
  }
  if (isFoodShop(shop) || category === 'grocery') {
    const count = shop.short ? 2 : 3;
    const width = Math.min(.72, inside / (count + .85));
    for (let i = 0; i < count; i++) {
      const x = (i - (count - 1) * .5) * (width + .085);
      const y = Math.min(2.49, height - .47);
      add(x, y, -back + .171, width, .51, .093, '#3c3633');
      add(x, y, -back + .238, width - .066, .441, .033, i % 2 ? '#d7c79e' : '#ded0af');
      add(x, y + .074, -back + .286, width * .71, .19, .032, DISPLAY_COLORS[(i + shop.themeId) % DISPLAY_COLORS.length]);
      add(x - width * .055, y - .102, -back + .286, width * .58, .015, .032, '#675147');
      add(x - width * .105, y - .144, -back + .286, width * .48, .013, .032, '#6f5d4a');
    }
  }
  for (const side of [-1, 1]) {
    add((shop.portalWidth + .036) * side, height * .5, -back * .50, .10, height, back, color);
    add((shop.portalWidth - .014) * side, .11, -back * .51, .023, .21, back, '#796c58');
    add((shop.portalWidth - .024) * side, 1.17, -back * .55, .079, .055, back * .86, board);
  }
  for (let i = 0; i < 2; i++) {
    const z = -back * (.29 + i * .37);
    add(0, height - .064, z, inside * .69, .065, .144, '#474446');
    add(0, height - .106, z, inside * .61, .042, .091, category === 'pharmacy' ? '#e7f0de' : '#fff0c5');
  }
  const counterX = table ? -.45 * right : .46 * right;
  const counterW = Math.min(inside * .65, Math.max(1.25, right * 1.61));
  add(counterX, .475, -back + 1.02, counterW, .945, .55, board);
  if(table)add(counterX,.52,-back+1.305,counterW*.79,.52,.023,'#ddd8c8','glazedCeramic');
  add(counterX, .965, -back + 1.02, counterW + .068, .064, .60, table?'#e6dfd0':'#c2c9c2', table?'quartz':'steel');
  add(counterX, .194, -back + 1.32, counterW * .96, .073, .035, '#514537');
  for (let i = 0; i < (shop.short ? 3 : 7); i++) {
    const step = (i + .5) / (shop.short ? 3 : 7) - .5;
    add(counterX + step * counterW, .52, -back + 1.302, .019, .74, .026, accent);
  }
  add(counterX + counterW * .32, 1.075, -back + 1.23, .28, .185, .09, '#2e3332');
  add(counterX + counterW * .32, 1.082, -back + 1.283, .23, .123, .014, '#7b9c96');

  if (table) {
    const tz = shop.room.activity.z;
    const tableX = right - .55;
    add(tableX, .71, tz, .65, .06, .76, '#b49873', 'wood');
    add(tableX, .349, tz, .076, .62, .076, '#44433a');
    add(tableX, .058, tz, .36, .07, .32, '#47453d');
    add(right + .053, .44, tz, .45, .091, .51, board, 'fabric');
    add(right + .225, .65, tz, .09, .43, .56, board, 'fabric');
    add(right + .035, .20, tz, .36, .38, .45, '#5c4d40');
    add(tableX, .756, tz + .15, .21, .019, .21, '#e7d9bc');
    add(tableX + .15, .79, tz - .13, .09, .08, .08, '#caa77a');
    if (shop.width > 3.6) {
      add(-right, .45, -1.45, .40, .10, .94, board, 'fabric');
      add(-right - .19, .66, -1.45, .085, .40, 1.01, board, 'fabric');
      add(-right, .235, -1.45, .35, .43, .86, '#5b4b3d');
    }
  } else if (category === 'salon') {
    add(-right + .08, 1.42, -2.16, .079, .92, 1.26, '#a8b0ae');
    add(-right + .153, 1.42, -2.16, .032, .85, 1.16, '#7f9194');
    add(-right + .32, .78, -2.16, .57, .091, 1.4, wood);
    add(-right + .62, .53, -2.34, .53, .09, .60, '#4c4140');
    add(-right + .79, .75, -2.34, .09, .47, .61, '#4c4140');
    add(-right + .62, .242, -2.34, .07, .44, .07, '#737974');
  } else {
    const wider = category === 'grocery' || category === 'flowers';
    const produce = category === 'flowers' ? '#71905d' : accent;
    const firstZ = -2.1;
    for (let s = 0; s < (shop.short ? 2 : 3); s++) {
      const y = .56 + s * .42;
      add(right, y, firstZ, .61, .059, 2.06, wood);
      for (let i = 0; i < (wider ? 6 : 5); i++) {
        const z = firstZ + (i - 2.3) * .31;
        const h = .113 + (i % 3) * .062;
        const tint = DISPLAY_COLORS[(i + s * 2 + shop.seed % 4) % DISPLAY_COLORS.length];
        add(right - .16 + (i % 2) * .063, y + .033 + h / 2, z, .13 + i % 2 * .062, h, .21, tint);
        add(right - .25 + (i % 2) * .028, y + .053 + h / 2, z, .032, .041, .116, '#eadfc2');
        if (wider && s === 2 && i % 2 === 0) add(right - .07, y + .23, z, .12, .193, .12, produce);
      }
    }
    for (const z of [firstZ - 1.03, firstZ + 1.03]) add(right + .047, .74, z, .055, 1.51, .059, '#4a4c45');
  }
  return parts;
}

function shutterSkin(THREE) {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=128;
  const paint=canvas.getContext('2d');
  for(let i=0;i<16;i++){
    const y=i*8,gradient=paint.createLinearGradient(0,y,0,y+8);
    gradient.addColorStop(0,'#4e5554');gradient.addColorStop(.17,'#8c9290');
    gradient.addColorStop(.43,'#a3a6a1');gradient.addColorStop(1,'#727973');
    paint.fillStyle=gradient;paint.fillRect(0,y,128,8);
  }
  paint.fillStyle='#464b49';paint.fillRect(1,0,2,128);paint.fillRect(124,0,3,128);
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({map,roughness:.69,metalness:.39});
}

export function createRetail({ THREE, scene, ground, camera, makePerson, glowTexture, media }) {
  const mapped = [], additional = [], buildings = new Map();
  const eye = camera.position;
  const shopActors = new Map(), gaitByVisit = new WeakMap();
  let detailedShops=new Set();
  const profile = new THREE.Object3D();
  const paint = new Map();
  const weather = { value: 0 };
  const clock={value:630};
  let catalog = [], active = [], cells = [];
  let lastX = Infinity, lastZ = Infinity, lastEyeX = Infinity, lastEyeZ = Infinity, lastTime = -Infinity;
  let lastMode = '';
  let produce, vessels, boxes, panes, moving, glow, contact, bags, atlas, shutters;
  const finishes = {};
  const tone = color => {
    if (!paint.has(color)) paint.set(color, new THREE.Color(color));
    return paint.get(color);
  };
  const trim = '#454241';
  const brushed = '#a7a59a';

  function pose(shop, u, y, v, width, height, depth, angle = 0, pitch = 0) {
    const x = shop.x + shop.cos * u + shop.sin * v;
    const z = shop.z - shop.sin * u + shop.cos * v;
    profile.position.set(x, y, z);
    profile.rotation.set(pitch, shop.yaw + angle, 0,'YXZ');
    profile.scale.set(width, height, depth);
    profile.updateMatrix();
    return profile.matrix;
  }
  function support(target, shop, u, y, v, width, height, depth, shade, angle = 0, pitch = 0) {
    target.add(pose(shop, u, shop.floor + y, v, width, height, depth, angle, pitch), shop, tone(shade));
  }
  function meshQuad(xyz, uv) {
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geom.computeBoundingSphere();
    return geom;
  }
  function topBar(shop) {
    const { portalWidth, base, floor, height, theme } = shop;
    const high = base + height - floor;
    const edge = entryFrame(shop);
    if(shop.fozhangBay===1){
      // An unlettered transom below the fascia, not another tenant sign.
      support(finishes.ribbedMetal,shop,0,high-.296,.087,1.62,.395,.072,'#343e42');
    }else support(boxes, shop, 0, high + .26, -.043, portalWidth * 2 + .11, .66, .16, theme.board);
    const head=shop.fozhangBay===1?high-.136:high;
    support(boxes, shop, 0, head + .012, .026, portalWidth * 2 + .07, .077, .144, edge);
    support(finishes.ribbedMetal, shop, 0, -.016, .043, shop.doorWidth + .065, .057, .204, '#92918a');
    for (const s of [-1, 1]) {
      const span = portalWidth - shop.doorWidth / 2;
      support(finishes.outdoorPavers, shop, s * (portalWidth - span / 2), .105, .027, span, .30, .164, shop.fozhangBay?'#575957':'#8d8a80');
      support(boxes, shop, s * (portalWidth - span / 2), .258, .045, span, .041, .125, edge);
      support(boxes, shop, s * (portalWidth + .009), high / 2, .027, .083, high, .125, edge);
      support(boxes, shop, s * (shop.doorWidth / 2 + .023), head / 2, .024, .064, head, .088, edge);
      support(boxes, shop, s * (portalWidth + .08), high / 2, -.12, .082, high, .32, trim);
    }
    if(shop.refit){
      // Retain the existing opening, atlas signage, door animation and schedule.
      const steel=['#474640','#384750','#354642','#684e3b'][shop.seed%4];
      const stone=shop.seed%2?'#c1afa1':'#afa99d';
      const width=portalWidth*2+.11;
      support(boxes,shop,0,high+.623,.089,width,.065,.27,steel);
      support(boxes,shop,0,high-.042,.172,width,.054,.38,steel);
      support(boxes,shop,0,high-.079,.28,width-.15,.026,.057,'#ffe7b9');
      for(const side of [-1,1]){
        const u=side*(portalWidth-.025),span=portalWidth-shop.doorWidth/2;
        support(finishes.ribbedMetal,shop,u,high*.5,.111,.155,high,.143,steel);
        support(boxes,shop,u+side*.061,high*.5,.205,.022,high,.049,theme.accent);
        support(finishes.outdoorPavers,shop,u,.147,.154,.201,.348,.225,stone);
        if(span>.47){
          const p=side*(portalWidth-span/2);
          support(boxes,shop,p,.25,.146,span-.126,.093,.187,stone);
          support(boxes,shop,p,.938,.042,span-.126,.092,.019,theme.board);
          support(boxes,shop,p,.996,.043,span-.126,.018,.019,theme.accent);
        }
      }
      if(!shop.short&&shop.seed%3!==1){
        const u=(shop.seed%2?1:-1)*(portalWidth-.18);
        support(boxes,shop,u,high-.17,.546,.045,.052,1.072,steel);
        support(boxes,shop,u,high-.527,.733,.085,.545,.761,steel);
        support(boxes,shop,u,high-.527,.733,.10,.482,.701,theme.board);
      }
    }
    const y = high * .81;
    support(boxes, shop, 0, y, .027, portalWidth * 2 - .031, .042, .092, edge);
    if(shop.fozhangBay===1||shop.fozhangBay===2){
      // The two canopy panes and outriggers are already fitted. Preserve the
      // reveal below them and wrap the narrow jambs instead of adding box lights.
      for(const side of [-1,1]){
        const u=side*(portalWidth+.008);
        support(finishes.ribbedMetal,shop,u,high*.5,.091,.077,high,.052,'#343e42');
        support(finishes.outdoorPavers,shop,u,.346,.107,.104,.734,.078,'#575957');
        support(boxes,shop,u,.731,.109,.11,.036,.088,'#928873');
      }
    }else if (shop.market || ['cafe','flowers'].includes(theme.category) || shop.seed % 7 === 0) {
      const extension = Math.min(shop.access-.31,shop.market?.93:.72);
      const width=portalWidth*2+.06, hem=high-.19;
      support(boxes,shop,0,high-.077,extension*.51,width,.076,extension,theme.board,0,.23);
      support(boxes,shop,0,hem,extension,width,.16,.064,theme.board);
      for(let i=0;i<8;i++){
        const x=width*((i+.5)/8-.5);
        support(boxes,shop,x,high-.033,extension*.51,width/20,.012,extension,theme.accent,0,.23);
        support(boxes,shop,x,hem,extension+.037,width/20,.153,.012,theme.accent);
      }
      for(const side of [-1,1])support(boxes,shop,width*side*.44,high-.27,extension*.47,.041,.046,extension,'#686658',0,-.25);
    }else{
      for(const side of [-1,1]){
        const x=side*portalWidth*.74;
        support(boxes,shop,x,high+.63,.14,.040,.042,.26,'#54514a');
        support(boxes,shop,x,high+.607,.27,.18,.082,.10,'#938c74');
        support(boxes,shop,x,high+.559,.27,.135,.018,.071,'#f7dfaf');
      }
    }
    if(theme.category==='pharmacy'){
      support(boxes,shop,-portalWidth*.73,high*.78,.082,.27,.082,.04,'#9dddc0');
      support(boxes,shop,-portalWidth*.73,high*.78,.085,.082,.28,.04,'#9dddc0');
    }
    if(shop.district){
      const x=(shop.seed%2?1:-1)*(portalWidth-.16);
      support(boxes,shop,x,2.97,.42,.052,.059,.94,'#544a40');
      support(boxes,shop,x,2.68,.72,.071,.516,shop.district==='leijie'?.73:.84,'#544a40');
      support(boxes,shop,x,2.855,.48,.039,.41,'#6d5b4b',0,.46);
    }
  }
  function merchandise(shop){
    const {table,right,back}=shop.room,cat=shop.theme.category;
    const counterX=table?-.45*right:.46*right,z=-back+1.04;
    const part=(batch,x,y,bz,w,h,d,shade)=>support(batch,shop,x,y,bz,w,h,d,shade);
    if(cat==='cafe'){
      part(boxes,counterX-.24,1.19,z,.47,.37,.34,'#53706a');part(boxes,counterX-.24,1.39,z,.53,.078,.38,'#c4c5b6');
      for(let i=0;i<3;i++){const x=counterX+.12+i*.115;
        part(vessels,x,1.08,z+.07,.092,.14,.092,'#e3d7bf');part(vessels,x,1.157,z+.07,.096,.019,.096,'#6b4936');}
      for(let i=0;i<3;i++)part(produce,counterX-.38+i*.14,1.04,z+.20,.15,.075,.12,i%2?'#bd874c':'#cfa765');
    }else if(cat==='dining'||cat==='food'){
      for(let i=0;i<2;i++){
        const x=counterX-.39+i*.28;
        for(let j=0;j<2;j++)part(vessels,x,1.05+j*.072,z,.25,.067,.25,'#b08a5b');
        for(let j=0;j<3;j++)part(produce,x+.065*Math.cos(2*j),1.166,z+.065*Math.sin(2*j),.077,.062,.074,shop.themeId===0?'#c4884b':'#e2ca9f');
      }
    }else if(cat==='grocery'||cat==='flowers'){
      for(let i=0;i<13;i++){
        const x=right-.14+(i%2)*.14,bz=-2.58+Math.floor(i/2)*.175;
        part(produce,x,1.05+(i%3)*.016,bz,.14,.135,.15,cat==='flowers'?['#dba6b4','#e2c8ac','#b2839d'][i%3]:['#b38a46','#81914d','#b86c43'][i%3]);
      }
    }else if(cat==='books'){
      for(let i=0;i<8;i++)part(boxes,right-.17,1.06+(i%3)*.024,-2.64+i*.13,.27,.21+(i%3)*.045,.067,['#ab6548','#718a7b','#b49d68','#697a90'][i%4]);
    }else{
      for(let i=0;i<4;i++)part(vessels,counterX-.29+i*.12,1.13,z,.074,.20+(i%2)*.045,.074,i%2?'#aac6b7':'#bc9b79');
    }
  }

  function entrancePaving(shop, vertices) {
    const half = Math.min(shop.portalWidth - .035, shop.doorWidth * .53 + .35);
    const end = Math.min(.80, shop.access * .55);
    const paving = [-half, 0, half].map(u => {
      const [x, z] = shopPoint(shop, u, end);
      return [x, ground(x, z) + .066, z];
    });
    if (paving.some(([, y]) => shop.floor - y > .34 || y - shop.floor > .09)) return;
    const sill = [-half, 0, half].map(u => {
      const [x, z] = shopPoint(shop, u, .106);
      return [x, shop.floor + .006, z];
    });
    for (let i = 0; i < paving.length - 1; i++) {
      vertices.push(...sill[i], ...paving[i], ...sill[i+1], ...sill[i+1], ...paving[i], ...paving[i+1]);
    }
  }

  function card(shop, el, tile, xyz, uv) {
    const [u0, v0, u1, v1] = atlasUV(tile);
    for (const [du, dy, tu, tv] of [
      [-1, -1, u0, v0], [1, -1, u1, v0], [1, 1, u1, v1],
      [-1, -1, u0, v0], [1, 1, u1, v1], [-1, 1, u0, v1],
    ]) {
      const [x, z] = shopPoint(shop, el.u + du * el.w / 2, el.v);
      xyz.push(x, el.y + dy * el.h / 2, z);
      uv.push(tu, tv);
    }
  }
  function fitGraphics(shop, xyz, uv) {
    const half = Math.min(.44, shop.portalWidth * .32);
    const u = shop.portalWidth - half - .12;
    const elements = [
      { u: -u, y: shop.floor + 1.26, w: Math.min(.32,half), h: .126, v: .058 },
      { u: shop.doorWidth / 2 + .19, y: shop.floor + 1.51, w: .33, h: .226, v: .052 },
    ];
    if (shop.short) elements.pop();
    for(const el of elements)card(shop,el,atlas.posterStart+shop.themeId%12,xyz,uv);
  }
  let decals,openingSigns,aprons,lastSigns='';
  function rebuildRooms() {
    boxes.clear();produce.clear();vessels.clear();
    for (const batch of Object.values(finishes)) batch.clear();
    const coords = [], uv = [], paving = [];
    for (const shop of active) {
      if (!shop.room) initialiseLife(shop);
      if (shop.legacy) continue;
      shop.props ??= fitout(shop);
      topBar(shop);merchandise(shop);
      for (const [x,y,z,w,h,d,shade,finish] of shop.props) {
        support(finish ? finishes[finish] : boxes, shop, x, y, z, w, h, d, shade);
      }
      entryFixtures(shop,
        (x,y,z,w,h,d,shade,finish)=>support(finish?finishes[finish]:boxes,shop,x,y,z,w,h,d,shade),
        (...part)=>support(vessels,shop,...part),
        (...part)=>support(produce,shop,...part));
      entrancePaving(shop, paving);
      fitGraphics(shop, coords, uv);
    }
    boxes.flush();produce.flush();vessels.flush();
    for (const batch of Object.values(finishes)) batch.flush();
    decals.geometry.dispose();
    decals.geometry = meshQuad(coords, uv);
    decals.visible = coords.length > 0;
    aprons.geometry.dispose();
    aprons.geometry = meshQuad(paving,new Float32Array(paving.length*2/3));
    aprons.geometry.computeVertexNormals();
    aprons.visible = paving.length > 0;
  }
  function updateSigns(){
    const shops=active.filter(shop=>!shop.legacy);
    const signature=shops.map(shop=>shop.id+':'+shop.service).join(',');
    if(signature===lastSigns)return;
    lastSigns=signature;
    const xyz=[],uv=[];
    for(const shop of shops){
      const width=Math.min(.68,shop.portalWidth*.61),u=shop.portalWidth-width*.55-.04;
      card(shop,{u,y:shop.floor+1.31,w:width,h:width*.50,v:.158},atlas.hoursStart+shop.service,xyz,uv);
    }
    openingSigns.geometry.dispose();
    openingSigns.geometry=meshQuad(xyz,uv);
    openingSigns.visible=xyz.length>0;
  }

  function drawDoors(shop) {
    const top = shop.base + shop.height - shop.floor;
    const full = shop.doorWidth * .5;
    const glassWidth = shop.portalWidth - full - .075;
    const glassY = top * .5;
    const slide = shop.door * (full * .94);
    const edge = entryFrame(shop);
    for (const side of [-1, 1]) {
      if (glassWidth > .045) {
        panes.add(pose(shop, side * (full + glassWidth * .5 + .035),
          shop.floor + glassY, .015, glassWidth, top - .045, 1));
      }
      const angle = shop.hinged ? -side * shop.door * 1.41 : 0;
      const rotationCos = Math.cos(angle), rotationSin = Math.sin(angle);
      const leafCenter = shop.hinged ? side * full * (1 - .5 * rotationCos) : side * (full * .5 + slide);
      const leafDepth = .039 + (shop.hinged ? side * full * .5 * rotationSin : 0);
      const leafX = x => leafCenter + rotationCos * x;
      const leafZ = (x, z) => leafDepth - rotationSin * x + z;
      panes.add(pose(shop, leafCenter, shop.floor + glassY, leafDepth, full - .033, top - .128, 1, angle));
      for (const side of [-1, 1]) {
        const x = side * (full * .5 - .02);
        support(moving, shop, leafX(x), top * .49, leafZ(x,.013), .042, top * .98, .054, edge, angle);
      }
      support(moving, shop, leafCenter, top - .043, leafZ(0,.013), full, .073, .057, edge, angle);
      support(moving, shop, leafCenter, .061, leafZ(0,.013), full, .09, .062, edge, angle);
      support(moving, shop, leafCenter, 1.016, leafZ(0,.018), full-.054, .046, .009, '#d9d5c8', angle);
      const grip = -side * (full * .5 - .11);
      support(moving, shop, leafX(grip), 1.05, leafZ(grip,.051), .034, shop.refit?.45:.263, .059, shop.refit?'#c7ad82':brushed, angle);
    }
  }
  function drawShutter(shop){
    const top=shop.base+shop.height-shop.floor,span=shop.portalWidth*2;
    if(shop.shutter>.012){
      const h=(top-.061)*shop.shutter;
      shutters.add(pose(shop,0,shop.floor+top-h*.5,.103,span+.005,h,.052));
      support(moving,shop,0,top-h,.112,span+.024,.066,.069,'#515753');
    }
  }

  function shopPerson(style,detailed) {
    if(!shopActors.has(style))shopActors.set(style,{people:[],used:0});
    const pool=shopActors.get(style),index=pool.used++;
    if(!pool.people[index]){
      const actor=makePerson(style);
      actor.group.name='临街店铺 · 行人';
      scene.add(actor.group);pool.people[index]=actor;
    }
    const person=pool.people[index];
    person.group.visible=true;
    person.group.children[0].castShadow=detailed;
    return person;
  }
  function animatePerson(shop, x, z, yaw, time, stride, walk, sit, style, activity, visit) {
    const detailed=detailedShops.has(shop);
    const person=shopPerson(style,detailed);
    const [wx, wz] = shopPoint(shop, x, z);
    const streetY = ground(wx, wz) + .12;
    const sameLevel = Math.abs(shop.floor - streetY) < .54;
    const climb = Math.max(0, Math.min(1, (.72 - z) / .71));
    const floor = sameLevel ? streetY * (1 - climb) + shop.floor * climb : shop.floor;
    person.group.position.set(wx, floor - sit * .397, wz);
    person.group.rotation.y = shop.yaw + yaw;
    if(detailed&&visit){
      if(!gaitByVisit.has(visit))gaitByVisit.set(visit,{});
      person.pose(advanceGait(gaitByVisit.get(visit),time,wx,wz,walk));
    }else person.pose({ time, stride, walk });
    if (sit > .001) {
      for (const side of ['L', 'R']) {
        person.rig['thigh' + side].rotation.x = -1.48 * sit;
        person.rig['shin' + side].rotation.x = 1.44 * sit;
        person.rig['foot' + side].rotation.x = .04 * sit;
        person.rig['arm' + side].rotation.x = -.34 * sit;
        person.rig['forearm' + side].rotation.x = -.67 * sit;
      }
    }
    if (activity === 'visit' || activity === 'staff' || activity === 'shutter' || (activity === 'at-door' && shop.hinged)) {
      const gesture = Math.max(0, Math.sin(time * 1.28 + shop.phase) - .37);
      const reach = activity === 'shutter' ? .77+gesture*.52 : activity === 'at-door' ? 1 : gesture * (activity === 'staff' ? .77 : 1.02);
      person.rig.armR.rotation.x -= reach * .62;
      person.rig.forearmR.rotation.x -= reach * .83;
      person.rig.head.rotation.x += reach * .24;
      person.rig.head.rotation.y += Math.sin(time * .63 + shop.phase) * .28;
    }
    person.group.updateMatrixWorld(true);
    if (z > .16 && sit < .1) {
      contact.add(pose(shop, x, floor + .025, z, .91, 1, .72, yaw), undefined, tone('#312921'));
    }
    if (isFoodShop(shop) && (activity === 'leave' || activity === 'depart')) {
      const hand = person.rig.forearmR;
      const position = hand.getWorldPosition(bagWorld);
      bagPose.position.set(position.x, position.y - .244, position.z + .038);
      bagPose.rotation.set(0, shop.yaw + yaw, .06);
      bagPose.scale.set(.18, .245, .105);
      bagPose.updateMatrix();
      bags.add(bagPose.matrix, shop, tone(shop.themeId === 1 ? '#e0cf9a' : '#e5d9bc'));
    }
  }
  const bagWorld = new THREE.Vector3();
  const bagPose = new THREE.Object3D();

  function animate(time, dt) {
    for(const pool of shopActors.values()){
      for(const {group} of pool.people)group.visible=false;
      pool.used=0;
    }
    moving.clear(); panes.clear(); glow.clear(); contact.clear(); bags.clear();shutters.clear();
    for (const shop of active) {
      const phase=servicePhase(shop.hours,clock.value);
      sampleLife(shop,time,dt,phase,clock.value);
      if(!shop.legacy){
        if(shop.shutter<.99)drawDoors(shop);
        drawShutter(shop);
      }
      const { stand } = shop.room;
      if(phase!==shift.closed||shop.shutter<.96){
        const working=phase===shift.setup||phase===shift.closed&&shop.shutter>.02;
        animatePerson(shop,working?-.36:stand.x,working?-.76:stand.z,
          working?0:.28+Math.sin(time*.46+shop.phase)*.53,time+shop.phase,0,0,0,shop.seed%4,working?'shutter':'staff');
      }
      for (const { value: p, style } of shop.visits) {
        if (!p.visible) continue;
        animatePerson(shop, p.x, p.z, p.yaw, time + shop.phase, p.stride, p.walk, p.sit, style, p.phase, p);
      }
      if (weather.value > .34 && phase!==shift.closed && shop.shutter<.12) {
        const [lx, lz] = shopPoint(shop, 0, .66);
        const pavement = ground(lx, lz) + .18;
        if (Math.abs(pavement - shop.floor) < .58) {
          glow.add(pose(shop, 0, pavement, .66, shop.portalWidth * 3.4, 1, 3.32),
            undefined, tone(shop.theme.category === 'pharmacy' ? '#afc8ad' : '#ffd09b'));
        }
      }
    }
    moving.flush(); panes.flush(); glow.flush(); contact.flush(); bags.flush();shutters.flush();updateSigns();
  }

  function select(x, z, time, overview, smooth) {
    const key = overview ? 'overview' : smooth ? 'smooth' : 'high';
    if (time - lastTime < .125 && key === lastMode && Math.hypot(x - lastX, z - lastZ) < 2.5 &&
        Math.hypot(eye.x - lastEyeX, eye.z - lastEyeZ) < 1.25) return;
    lastX = x; lastZ = z; lastEyeX = eye.x; lastEyeZ = eye.z; lastTime = time; lastMode = key;
    const nearby = [];
    for (const cell of cells) {
      const dx = cell.x - x, dz = cell.z - z;
      const distance = Math.hypot(dx, dz);
      cell.node.visible = !overview && distance < (smooth ? 160 : 228);
      if (overview || distance > CELL + 52) continue;
      for (const shop of cell.shops) {
        const vx = eye.x - shop.x, vz = eye.z - shop.z;
        const d2 = vx * vx + vz * vz;
        const front = vx * shop.sin + vz * shop.cos;
        if (front < .22 || d2 > (smooth ? 35 : 53) ** 2 || Math.abs(eye.y - shop.floor) > 8) continue;
        nearby.push({ shop, d2 });
      }
    }
    nearby.sort((a, b) => a.d2 - b.d2);
    detailedShops=new Set(nearby.slice(0,smooth?4:6).filter(({d2})=>d2<=17**2).map(({shop})=>shop));
    const filtered = nearby.slice(0, smooth ? 16 : LIMIT).map(item => item.shop).sort((a, b) => a.id - b.id);
    if (filtered.length === active.length && filtered.every((shop, i) => shop === active[i])) return;
    active = filtered;
    rebuildRooms();
  }

  return {
    register(...slot) { mapped.push(slot); },
    registerAdditional(...slot) { additional.push(slot); },
    consider(points, top, floor, family, market) {
      if (top > 3.47 && !buildings.has(points)) buildings.set(points, { points, top, floor, family, market });
    },
    finish(roads, places, features,refit=[]) {
      catalog = planStorefronts({ mapped, additional, buildings: [...buildings.values()], roads, features, ground, places });
      const marked=new Set(refit.map(([x,z])=>x+','+z));
      for(const shop of catalog){
        shop.hours=shopHours(shop);
        shop.refit=shop.type==='infill'&&shop.surveyedTheme==null&&!shop.district&&
          marked.has(Math.round(shop.x*100)+','+Math.round(shop.z*100));
      }
      media.shopfronts(catalog);
      buildings.clear();
      atlas = createSignAtlas(THREE);
      const streetMat=signSurface(THREE,atlas,weather,clock);
      const decalMat=signSurface(THREE,atlas,weather);
      const byCell = new Map();
      for (const shop of catalog) {
        const ix = Math.floor(shop.x / CELL), iz = Math.floor(shop.z / CELL);
        const key = ix + ',' + iz;
        if (!byCell.has(key)) byCell.set(key, { x: (ix + .5) * CELL, z: (iz + .5) * CELL, shops: [] });
        byCell.get(key).shops.push(shop);
      }
      cells = [...byCell.values()];
      for (const cell of cells) {
        cell.node = streetPanels(THREE,streetMat,atlas,cell.shops);
        cell.node.visible = false;
        scene.add(cell.node);
      }
      const unit = new THREE.BoxGeometry(1, 1, 1);
      const plane = new THREE.PlaneGeometry(1, 1);
      const floor = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
      const furnishing = portalMaterial(THREE, camera, weather);
      boxes = makeBatch(THREE, scene, unit, furnishing, '商铺内装与门框', LIMIT * 236, true, true);
      for (const kind of ['porcelain','glazedCeramic','quartz','wood','fabric','steel','laminate','warehouseResin',
        'rubberDeck','outdoorPavers','ribbedMetal']) {
        const skin = applyFinish(THREE, portalMaterial(THREE, camera, weather), kind);
        finishes[kind] = makeBatch(THREE, scene, unit, skin, '橱窗 · ' + kind, LIMIT * 9, true, true);
      }
      const sphere=new THREE.SphereGeometry(.5,9,6),cylinder=new THREE.CylinderGeometry(.5,.47,1,12);
      produce=makeBatch(THREE,scene,sphere,furnishing,'橱窗商品与鲜果',LIMIT*25,true,true);
      vessels=makeBatch(THREE,scene,cylinder,furnishing,'门店器皿与蒸笼',LIMIT*16,true,true);
      sphere.dispose();cylinder.dispose();
      const steel = new THREE.MeshStandardMaterial({ roughness: .52, metalness: .22 });
      moving = makeBatch(THREE, scene, unit, steel, '商铺活动门', LIMIT * 14, false, true);
      shutters=makeBatch(THREE,scene,unit,shutterSkin(THREE),'商铺沿街卷帘',LIMIT);
      panes = makeBatch(THREE, scene, plane, windowGlass(THREE, weather), '商铺橱窗玻璃', LIMIT * 4);
      panes.mesh.renderOrder = 6;
      bags = makeBatch(THREE, scene, unit, furnishing, '外带纸袋', LIMIT * 2, true, true);
      const spread = new THREE.MeshBasicMaterial({
        map: glowTexture, transparent: true, opacity: .39, depthWrite: false,
        blending: THREE.AdditiveBlending, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2,
      });
      glow = makeBatch(THREE, scene, floor, spread, '门口暖光', LIMIT, false, true);
      glow.mesh.renderOrder = 4;
      const shadow = new THREE.MeshBasicMaterial({
        map: glowTexture, transparent: true, opacity: .50, depthWrite: false,
        toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2,
      });
      contact = makeBatch(THREE, scene, floor, shadow, '店前路人脚影', LIMIT * 2, false, true);
      contact.mesh.renderOrder = 5;
      decals = new THREE.Mesh(new THREE.BufferGeometry(),decalMat);
      decals.name = '门窗营业贴与菜单';
      aprons = new THREE.Mesh(new THREE.BufferGeometry(), interiorFinish(THREE,'outdoorPavers','#a29b8d'));
      aprons.name = '沿街店面 · 石材过门坡';
      aprons.visible = false;
      aprons.receiveShadow = true;
      scene.add(aprons);
      decals.visible = false;
      scene.add(decals);
      openingSigns=new THREE.Mesh(new THREE.BufferGeometry(),decalMat);
      openingSigns.name='商铺营业状态牌';
      openingSigns.visible=false;scene.add(openingSigns);
      unit.dispose(); plane.dispose(); floor.dispose();
    },
    get shops() { return catalog; },
    get active() { return active; },
    setWeather(key) { weather.value = DARK[key] ?? 0; },
    update(x, z, time, dt, overview, smooth,minute) {
      clock.value=minute;
      select(x, z, time, overview, smooth);
      animate(time, dt);
    },
  };
}
