import {textureImage} from '../rendering/texture-image.js';
import {plazaTenant} from '../commerce/tenants.js';
import {toyShop} from '../gameplay/toy-models.js';
import {storeLiftMarker} from '../traffic/parking-garages.js';
import { indoorPrints } from './indoor-prints.js';
import {interiorFinish} from './interior-finishes.js';
import {characterReach} from '../characters/characters.js';
import {actor,model,seatActor,shoppingCart,visitAt,walk,warehouseDelivery} from '../gameplay/daily-life.js';
import {atriumExhibit,freezerAisle,memberEntrance,selfCheckout} from '../gameplay/indoor-activities.js';
import {freshMarketCounters} from '../commerce/fresh-market.js';
import {cinemaService} from '../landmarks/venues/cinema-service.js';

const TAU = Math.PI * 2;
const brass = '#b89559', oak = '#966647', ivory = '#e8dfc8', charcoal = '#303e40', jade = '#456b60';
const steel = '#87969c', navy = '#215575', orange = '#cb7837';
const bread = ['#ba783d', '#e3ad63', '#d59950', '#bf8241'];
const workshopFinishes=new Set(['wood','steel','stone','conveyorRubber','laminate','powderCoat','porcelain','glazedCeramic','fabric','mallMillwork','mallSatinTrim']);

function workshop(T, parent, name, y = 0) {
  const root = new T.Group();
  root.name = name; root.position.y = y; parent.add(root);
  const shapes = new Map(), vertices = [], uvs = [], shadows = [], matrix = new T.Object3D();
  const prints = indoorPrints(T);
  function put(kind, x, h, z, w, height, d, color, yaw = 0, pitch = 0, roll = 0) {
    if (!shapes.has(kind)) shapes.set(kind, []);
    matrix.position.set(x,h,z); matrix.scale.set(w,height,d);
    matrix.rotation.set(pitch,yaw,roll,'YXZ'); matrix.updateMatrix();
    shapes.get(kind).push([matrix.matrix.clone(),color]);
  }
  const box = (...args) => put('box', ...args);
  const round = (...args) => put('round', ...args);
  const bulb = (...args) => put('bulb', ...args);
  function print(x,y,z,w,h,yaw,...data) {
    const [left,bottom,right,top] = prints.uv(...data);
    const dx=Math.cos(yaw)*w*.5, dz=-Math.sin(yaw)*w*.5;
    for (const [a,b,u,v] of [[-1,-1,left,bottom],[1,-1,right,bottom],[1,1,right,top],
      [-1,-1,left,bottom],[1,1,right,top],[-1,1,left,top]]) {
      vertices.push(x+a*dx,y+b*h*.5,z+a*dz); uvs.push(u,v);
    }
  }
  function finish() {
    const mat = new T.MeshStandardMaterial({ roughness:.60, metalness:.08 });
    const color = new T.Color();
    for (const [kind, items] of shapes) {
      const cylindrical=kind==='round'||kind.endsWith('Round');
      const geometry = cylindrical ? new T.CylinderGeometry(.5,.5,1,kind==='stoneRound'?32:24) :
        kind === 'bulb' ? new T.SphereGeometry(.5,12,8) : new T.BoxGeometry(1,1,1);
      const finish = kind.endsWith('Round') ? kind.slice(0,-5) : kind;
      const material = finish==='lamp' ? new T.MeshBasicMaterial({toneMapped:false}) :
        finish==='glass' ? new T.MeshPhysicalMaterial({transparent:true,opacity:.23,depthWrite:false,roughness:.17,metalness:.08}) :
        workshopFinishes.has(finish) ? interiorFinish(T,finish) : mat;
      const mesh = new T.InstancedMesh(geometry,material,items.length);
      items.forEach(([m,c],i) => { mesh.setMatrixAt(i,m); mesh.setColorAt(i,color.set(c)); });
      root.add(mesh);
    }
    if (vertices.length) {
      const geom = new T.BufferGeometry();
      geom.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
      geom.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
      root.add(new T.Mesh(geom,prints.material));
    }
    if (shadows.length) {
      const points=[], colors=[], indices=[];
      for(const [x,z,w,depth] of shadows){
        const first=points.length/3;
        for(const [radius,alpha] of [[0,.42],[.54,.36],[.79,.15],[1,0]]) {
          for(let i=0;i<24;i++){
            const angle=TAU*i/24;
            points.push(x+Math.cos(angle)*w*.60*radius,.023,z+Math.sin(angle)*depth*.62*radius);
            colors.push(.026,.022,.017,alpha);
          }
        }
        for(let ring=0;ring<3;ring++)for(let i=0;i<24;i++){
          const a=first+ring*24+i,b=first+ring*24+(i+1)%24;
          indices.push(a,a+24,b,b,a+24,b+24);
        }
      }
      const geom=new T.BufferGeometry();geom.setIndex(indices);
      geom.setAttribute('position',new T.Float32BufferAttribute(points,3));
      geom.setAttribute('color',new T.Float32BufferAttribute(colors,4));
      root.add(new T.Mesh(geom,new T.MeshBasicMaterial({vertexColors:true,transparent:true,side:T.DoubleSide,depthWrite:false})));
    }
  }
  return { root, box, finishBox:put, round, bulb, print, finish, shadow:(...rect)=>shadows.push(rect) };
}

function planter(d,x,z,r=.53) {
  d.shadow(x,z,r*2.2,r*2.2);
  d.round(x,.33,z,r*1.6,.66,r*1.6,oak);
  d.round(x,.64,z,r*1.65,.07,r*1.65,brass);
  d.round(x,.685,z,r*1.49,.035,r*1.49,'#524337');
  for (let i=0;i<13;i++) {
    const a=i*2.399, spread=r*(.25+(i%4)*.13);
    d.bulb(x+Math.sin(a)*spread,.88+(i%3)*.13,z+Math.cos(a)*spread,
      .14,.72+(i%3)*.1,.28,i%2?'#53745c':'#789074',a,.65);
  }
}

const department = [
  ['中庭礼宾','GUEST SERVICES','咨询 · 寄存 · 失物招领'],['桥畔茶座','TEA ROOM','手冲咖啡 · 单品茶'],
  ['绘本角','LITTLE READERS','亲子阅读 · 图画书'],['街机俱乐部','GAME CLUB','节奏 · 竞速 · 双人游戏'],
  ['庐州菜馆','LOCAL KITCHEN','蒸点 · 家常菜'],['围炉餐厅','HOT POT','锅底 · 蘸料 · 时蔬'],
];
function atrium(d) {
  // Suspended above the ground floor, behind the glass bridge and clear of its deck.
  for (let i=0;i<29;i++) {
    const angle=i*2.399, r=1.2+Math.sqrt(i/28)*3.5;
    const x=-3.4+Math.cos(angle)*r,z=-33.4+Math.sin(angle)*r;
    const y=4.65+i*.64+Math.sin(i)*.7;
    d.round(x,(34.5+y)/2,z,.026,34.5-y,.026,brass);
    for (let j=0;j<5;j++) {
      const a=angle+j*TAU/5;
      d.bulb(x+.45*Math.sin(a),y+.18,z+.45*Math.cos(a),.49,.21,1.2,
        ['#d4ab67','#e2c889','#c0d6c1','#98b8a7','#ead9b3'][(i+j)%5],a,-.38);
    }
    d.bulb(x,y+.17,z,.38,.29,.38,'#f6d388');
  }
}

// Two existing 1F bays. The window dressings suggest the in-game categories,
// not surveyed leases. The original panes, door posts and signage stay in place.
function galleryWindows(d, block) {
  for(const side of [-1,1])for(const wing of [-1,1]){
    const sport=side<0, near=wing>0, z=-25.2+wing*4.01;
    const trim=sport?'#59666c':'#c5a779', light=sport?'#fff9ec':'#ffe7bd';
    // Depth from the glass and offset along it; head-on and shop-side views.
    const part=(kind,u,y,v,w,h,l,c,tilt=0)=>
      d.finishBox(kind,side*(24+u),y,z+v,w,h,l,c,0,tilt);
    block(0,side*24.485,z,.91,3.44);
    part('steel',.49,.124,0,.83,.108,3.34,trim);
    part('stone',.485,.215,0,.9,.075,3.43,'#ecdfc6');
    for(const edge of [-1,1])part('steel',.082,1.72,edge*1.686,.085,2.94,.056,trim);
    part('steel',.48,3.24,0,.88,.11,3.43,trim);
    part('lamp',.103,3.163,0,.067,.047,3.33,light);
    // A partial return, not an opaque backing across the whole store.
    const panel=near?.53:-.53;
    // Pale backdrop from the 2019 Hefei opening photos; placement is illustrative.
    const pale=!sport&&!near;
    part(sport||pale?'powderCoat':'wood',.895,1.72,panel,.069,2.94,2.12,sport?'#a6b0b5':pale?'#fff9ea':'#e6cdad');
    part('lamp',.846,1.72,panel*2.88,.03,2.81,.033,light);
    for(let i=0;i<5;i++)part('steel',.844,1.72,wing*(1.205+i*.062),.029,2.92,.021,trim);

    // Half-form on a metal stand, tailored shoulders, zip or lapels and cuffs.
    function form(v,tone,belt,top) {
      part('steel',.49,.278,v,.38,.051,.43,trim);
      part('steel',.49,.83,v,.043,1.07,.043,trim);
      part('bulb',.49,top-.19,v,.253,.43,.433,tone);
      part('fabric',.49,top-.41,v,.202,.44,.373,tone);
      part('bulb',.49,top,v,.147,.206,.149,ivory);
      part('fabric',.49,top-.077,v,.185,.077,.198,belt);
      part('fabric',.49,top-.627,v,.22,.051,.4,belt);
      for(const s of [-1,1]){
        part('fabric',.49,top-.35,v+s*.261,.166,.565,.14,tone,-s*.245);
        part('fabric',.49,top-.62,v+s*.33,.17,.066,.143,belt,-s*.245);
        if(!sport)part('fabric',.358,top-.236,v+s*.052,.034,.305,.071,belt,s*.34);
      }
      if(sport)part('steel',.359,top-.365,v,.019,.547,.018,'#edf3eb');
      else part('fabric',.49,top-.864,v,.217,.453,.441,tone);
    }
    form(panel,sport?(near?'#ca5229':'#204355'):(near?'#f1dec0':'#894334'),
      sport?'#253544':near?'#765339':'#ebcba1',near?1.94:1.78);
    if(!sport&&near)form(-.533,'#314d58','#cfac7c',1.81);
    else for(let i=0;i<3;i++){
      const v=-wing*(.18+i*.54), y=.60+(near?i:2-i)*.245;
      part('steel',.49,(y+.25)/2,v,.041,y-.25,.041,trim);
      part('stone',.49,y,v,.46,.049,.478,ivory);
      const hue=[jade,'#bb552f','#293744'][i];
      if(sport){
        part('bulb',.44,y+.052,v,.142,.063,.338,ivory);
        part('bulb',.44,y+.097,v,.132,.092,.315,hue);
        part('bulb',.44,y+.134,v+wing*.071,.138,.107,.181,hue);
        part('bulb',.44,y+.171,v+wing*.081,.082,.043,.109,charcoal);
      } else for(let j=0;j<3;j++)
        part('fabric',.48,y+.06+j*.07,v,.335,.067,.39-j*.011,j===1?ivory:hue);
    }
  }
}

// Jewellery vignette behind the existing 1F lifestyle shop pane.
// The curved trim references early Hefei mall photos, not a surveyed tenant.
function jewelWindow(d, block) {
  const z=-37.4+4.01, bronze='#b88055', gold='#e6bf77', dark='#303039', glow='#ffe5b8';
  const put=(k,x,y,v,...args)=>d.finishBox(k,24+x,y,z+v,...args);
  const trim=(...args)=>put('mallSatinTrim',...args);
  block(0,24.425,z,.77,3.36);
  put('powderCoat',.43,.139,0,.61,.138,3.14,dark);
  put('mallMillwork',.425,.505,0,.699,.594,3.29,'#e2c4a2');
  trim(.425,.814,0,.743,.024,3.34,bronze);
  put('stone',.425,.858,0,.751,.064,3.35,'#ede2d3');
  for(const s of [-1,1]){
    put('powderCoat',.26,2.07,s*1.608,.162,2.36,.084,dark);
    trim(.168,2.07,s*1.608,.023,2.36,.053,bronze);
  }
  // Shallow bowed fascia in plan; warm strip under the satin lip.
  for(let i=-2;i<=2;i++){
    const x=.117+i*i*.023, yaw=Math.atan2(.046*i,.648), span=.66/Math.cos(yaw);
    // Two satin edges like the curved fascia in the 2019 Hefei opening photo.
    trim(x,3.277,i*.648,.128,.018,span,gold,yaw);
    trim(x,3.167,i*.648,.109,.202,span,'#953147',yaw);
    trim(x,3.043,i*.648,.128,.046,span,'#d8ae76',yaw);
    put('lamp',x,3.01,i*.648,.042,.02,span,'#fff1d9',yaw);
  }
  // A single stack of lit cubbies leaves most of the sightline into the shop open.
  put('mallMillwork',.759,1.97,-1.105,.07,2.16,.81,'#dab697');
  for(const v of [-1.489,-.721])put('powderCoat',.584,1.97,v,.359,2.16,.042,ivory);
  for(let i=0;i<3;i++){
    const y=1.592+i*.72;
    put('powderCoat',.577,y,-1.105,.383,.036,.73,'#f7efe4');
    put('lamp',.429,y-.032,-1.105,.043,.028,.718,glow);
    for(const s of [-1,1]){
      const v=-1.105+s*.145;
      put('fabric',.568,y-.614,v,.214,.176,.223,s<0?'#754237':jade);
      trim(.568,y-.55,v,.22,.014,.228,gold);
    }
  }
  // Two different drops on raised velvet pads with a faceted, inset pendant.
  for(const [v,rise,tone,metal,gem] of [[-.201,.32,'#204345',gold,'#e3f3e9'],[.836,.1,'#efe0c7',bronze,'#1c6c63']]){
    const h=.89+rise;
    put('stone',.428,h-rise/2,v,.495,rise,.731,'#c8b7a6');
    trim(.428,h+.02,v,.342,.04,.559,metal);
    put('fabric',.428,h+.36,v,.119,.64,.473,tone);
    const slope=rise>.2?.372:.278;
    for(const s of [-1,1]){
      const points=[[0,0],[.084,.048],[.148,slope*.56],[.181,slope]];
      for(let i=1;i<points.length;i++){
        const [a,b]=points[i-1],[c,e]=points[i];
        trim(.358,h+.625-slope+(b+e)/2,v+s*(a+c)/2,.022,.019,Math.hypot(e-b,c-a)+.006,metal,0,-s*Math.atan2(e-b,c-a));
      }
    }
    trim(.35,h+.575-slope,v,.039,.093,.093,metal,0,Math.PI/4);
    trim(.326,h+.575-slope,v,.018,.064,.064,gem,0,Math.PI/4);
  }
}

// Back the existing +Z wayfinding face; keep the old ink and footprint.
// The hangers land on the gallery soffit, clear of the side lighting beam.
function hungGuide(d,x,y,z,w,ceiling){
  const h=w/8,top=y+h,drop=ceiling-top,metal='mallSatinTrim',trim='#c39d71';
  d.finishBox('powderCoat',x,y,z-.023,w-.26,2*h,.04,'#514643');
  for(const s of [-1,1]){
    const post=x+s*w/4;
    d.finishBox(metal,post,ceiling-.02,z-.023,.154,.04,.112,trim);
    d.finishBox(metal,post,top+.04,z-.023,.104,.08,.066,trim);
    d.finishBox(metal,post,top+drop/2+.02,z-.023,.041,drop-.12,.037,'#705a46');
    d.finishBox(metal,x+s*(w/2-.035),y,z+.01,.07,2*h-.12,.014,trim);
    d.finishBox(metal,x,y+s*(h-.03),z+.01,w,.06,.014,trim);
  }
  d.finishBox('lamp',x,y-h+.088,z+.01,w-.22,.034,.014,'#ffe6bc');
}

// Continuous warm cove over the first three shop bays on either side.
// Adapted to the game's clearances, not a survey of present-day leases.
function arcadeHeads(d){
  const trim='mallSatinTrim', stone='stone', edge='#b59b75';
  for(const side of [-1,1]){
    const band=(kind,x0,x1,y0,y1,z,span,tone)=>
      d.finishBox(kind,side*(x0+x1)/2,(y0+y1)/2,z,x1-x0,y1-y0,span,tone);
    // Public apron, recessed diffuser and a muted return under the lip.
    const run=(k,l,r,b,t,c)=>band(k,l,r,b,t,-25.2,36.45,c);
    run(stone,23.47,24.185,5.18,5.40,'#f3e9da');
    run(trim,23.815,24.185,4.88,5.18,'#906f53');
    run('lamp',23.748,23.815,5.03,5.18,'#ffe7ba');
    run('lamp',23.53,23.748,5.162,5.18,'#cda677');
    run(trim,23.775,23.815,4.88,4.965,edge);
    for(const joint of [-19.1,-31.3]){
      band(trim,23.72,23.815,3.30,4.88,joint,.39,'#826b54');
      band(stone,23.815,24,3.30,4.26,joint,.39,ivory);
      band(stone,23.815,24,4.26,4.88,joint,.15,ivory);
    }
    // Seal the second/third bay reveal behind the existing glass collision line.
    band(stone,23.991,24,0,3.30,-31.3,.63,'#e1d4bf');
    band(trim,23.975,23.991,0,3.30,-31.3,.39,'#826b54');
    for(const z of [-13,-25.2,-37.4]){
      // Return to the recessed shop ceiling without dropping the door head.
      band(stone,24.185,24.55,4.26,4.33,z,4.48,ivory);
      band(stone,24.55,24.62,4.165,4.33,z,4.48,ivory);
      for(const wing of [-1,1]){
        // Stem continues the glass jamb. No new geometry inside the panes.
        band(trim,23.83,24.16,3.30,4.26,z+wing*2.2,.08,edge);
        band(stone,23.865,24.16,3.36,4.26,z+wing*4.0725,3.665,'#e1d4bf');
        band(trim,23.815,24.16,3.30,3.36,z+wing*4.0725,3.665,edge);
        band(stone,24.16,24.55,4.035,4.165,z+wing*4.045,3.61,ivory);
      }
    }
  }
}

// Plane and contents remain behind the existing craft-shop glass.
// These are displays for the game's fictional tenants, not mapped leases.
function entryWindows(d,block){
  const side=-1,z=-8.99;
  const put=(kind,x,y,v,w,h,l,c,tilt=0,turn=0)=>d.finishBox(kind,side*(24+x),y,z+v,w,h,l,c,turn,tilt);
  const oak=(...a)=>put('mallMillwork',...a),rim=(...a)=>put('mallSatinTrim',...a);
  block(0,side*24.36,z,.62,3.28);
  oak(.36,.137,0,.56,.134,3.22,'#a87751');
  put('stone',.36,.249,0,.62,.09,3.28,ivory);
  for(const edge of [-1,1])rim(.36,1.71,edge*1.59,.14,2.832,.086,brass);
  rim(.36,3.175,0,.59,.098,3.28,brass);
  put('lamp',.15,3.102,0,.055,.048,3.16,'#ffedca');
  rim(.36,2.28,0,.05,.055,3.15,brass);
  for(const dir of [-1,1]){
    const v=dir*.74,linen=dir<0?'#e8d3ae':'#58867e',ink=dir<0?'#426461':'#f2daaf';
    const fold=dir<0?'#a5825d':'#2c5353',hem=dir<0?'#d3ae82':'#42726d';
    const cloth=(...a)=>put('fabric',...a);
    const y=1.55+dir*.036,h=dir<0?.66:.719,lip=y+h/2;
    cloth(.352,y,v,.139,h,.533,linen);
    for(const a of [-1,1]){
      // Draw in the side gusset, with a separate folded edge catching light.
      cloth(.342,y,v+a*.292,.163,h-.013,.111,fold,a*.085);
      cloth(.282,y,v+a*.236,.059,h-.03,.044,hem,a*.073);
      cloth(.247,lip-.087,v+a*.162,.024,.13,.065,hem);
    }
    cloth(.32,lip-.022,v,.164,.061,.686,hem);
    cloth(.309,lip+.011,v,.152,.012,.66,fold);
    for(const dy of [.006,.04])cloth(.233,lip-dy,v,.012,.009,.665,linen);
    cloth(.322,y-h/2+.024,v,.161,.048,.566,hem);
    // A curved strap drapes over a small projection on the existing rod.
    rim(.303,2.28,v,.188,.039,.052,brass);
    function stitch(p,q,c,w,u=.243){
      const dx=q[1]-p[1],dy=q[0]-p[0];
      cloth(u,(p[0]+q[0])/2,v+(p[1]+q[1])/2,.021,Math.hypot(dx,dy)+.009,w,c,Math.atan2(dx,dy));
    }
    let p=[lip-.136,-.162];
    for(let j=1;j<=10;j++){
      const a=j*TAU/20,q=[lip-.136+(2.453-lip)*Math.sin(a),-.162*Math.cos(a)];
      stitch(p,q,dir<0?'#b9885a':'#66948c',.041,.225);p=q;
    }
    // Small stitched landscape on each canvas front.
    const ridge=[[y-.081,-.20],[y+.045,-.072],[y-.018,.01],[y+.068,.102],[y-.049,.205]];
    for(let j=1;j<ridge.length;j++)stitch(ridge[j-1],ridge[j],ink,.024,.276);
    cloth(.277,y-.128,v,.017,.018,.405,ink);
    put('bulb',.274,y+.123,v-.055,.03,.078,.078,'#cf8349');
    oak(.36,.532,v,.44,.476,.91,ivory);
    for(let i=0;i<4;i++){
      const u=v+(i-1.5)*.193;
      oak(.36,.892,u,.13,.244,.154,[jade,'#a35b48',ivory,'#31526e'][i]);
      rim(.29,.918,u,.01,.053,.082,brass);
    }
  }
}


// Only three loose bunches from the existing flower-shop atlas bay. Their
// irregular crowns turn in depth; the counter, glass and shop stay separate.
function flowerWindow(T,d,block,materials){
  const z=-8.99, part=(k,x,y,v,w,h,l,c)=>d.finishBox(k,24+x,y,z+v,w,h,l,c);
  block(0,24.36,z,.62,3.28);
  part('mallMillwork',.36,.137,0,.56,.134,3.22,'#527567');
  part('stone',.36,.249,0,.62,.09,3.28,ivory);
  for(const a of [-1,1])part('mallSatinTrim',.36,1.71,a*1.59,.14,2.832,.086,brass);
  part('mallSatinTrim',.36,3.175,0,.59,.098,3.28,brass);
  part('lamp',.15,3.102,0,.055,.048,3.16,'#ffedca');
  part('fabric',.628,1.42,0,.04,2.252,3.09,'#32554b');

  const xyz=[],uv=[],tint=[],idx=[];
  // Repack only the three crowns into 176 x 144, not a second storefront atlas.
  const cells=[[920,178,102,72,0,0],[1188,112,70,54,104,0],[1190,205,120,68,18,76]];
  // UV coordinates are pixels on the 1344 x 896 original, not whole-shop art.
  function bunch(id,v,x,h,cu,cv,s,base,outline){
    const [left,top,,,dx,dy]=cells[id];
    const y=.294+h;
    part('mallMillwork',.335,.294+h/2,v,.51,h,.62,'#d7b994');
    d.round(24+x,y+.174,z+v,.331,.348,.331,'#adb3a9');
    d.round(24+x,y+.351,z+v,.354,.034,.354,'#d9d5c6');
    const n=outline.length/2, start=xyz.length/3;
    function point(u,w,r){
      xyz.push(24+x-.178+.269*r*r, y+.341+(base-w)*s, z+v+(u-cu)*s);
      uv.push((u-left+dx)/176,1-(w-top+dy)/144);
      const k=.91-r*r*.27+(cv-w)*s*.48;
      tint.push(k,k,k*.98);
    }
    point(cu,cv,0);
    for(const r of [.64,1])for(let i=0;i<n;i++){
      point(cu+(outline[i*2]-cu)*r,cv+(outline[i*2+1]-cv)*r,r);
    }
    for(let i=0;i<n;i++){
      const a=start+i+1,b=start+(i+1)%n+1;
      idx.push(start,b,a,a,b,b+n,a,b+n,a+n);
    }
  }
  bunch(0,-.873,.292,.561,970,215,.0089,245,
    [925,207,931,197,941,197,954,186,967,191,977,184,992,186,998,193,1008,192,1018,202,1012,217,1001,223,1002,235,986,236,978,245,967,242,957,246,948,236,935,238,940,221,927,217]);
  bunch(1,.148,.381,1.016,1221,139,.0128,158,
    [1193,145,1196,139,1204,138,1206,128,1214,124,1222,123,1229,118,1237,121,1235,129,1246,131,1251,142,1244,150,1234,148,1228,155,1216,159,1206,154,1196,153]);
  bunch(2,.997,.256,.779,1251,236,.00765,267,
    [1195,232,1202,225,1211,225,1218,216,1225,213,1231,217,1239,210,1251,213,1258,210,1265,214,1277,213,1282,218,1293,220,1297,228,1303,229,1301,238,1305,246,1300,253,1288,250,1285,260,1273,258,1264,267,1245,266,1230,258,1217,261,1211,248,1203,245]);

  // Borrow this world's street image. Don't take over its callbacks or wait
  // for other shops; a failed source gets at most one local retry on 1F.
  const url=new URL('./assets/shop-windows.webp',import.meta.url).href;
  let failed,retry;
  return ()=>{
    let photo=materials?.shopWindowPhoto;
    if(!photo?.complete||photo.src!==url||photo.currentSrc&&photo.currentSrc!==url)return false;
    if(!photo.naturalWidth){
      if(!retry){failed=photo;retry=textureImage();retry.src=url;}
      if(failed!==photo)return false;
      photo=retry;
      if(!photo.complete)return false;
    }
    if(photo.naturalWidth!==1344||photo.naturalHeight!==896)return false;
    const cell=document.createElement('canvas');cell.width=176;cell.height=144;
    const ctx=cell.getContext('2d');
    for(const [u,v,w,h,x,y] of cells)ctx.drawImage(photo,u,v,w,h,x,y,w,h);
    const map=new T.CanvasTexture(cell);map.colorSpace=T.SRGBColorSpace;
    const geo=new T.BufferGeometry();
    for(const [name,data] of [['position',xyz],['uv',uv],['color',tint]])
      geo.setAttribute(name,new T.Float32BufferAttribute(data,name==='uv'?2:3));
    geo.setIndex(idx);
    const bunches=new T.Mesh(geo,new T.MeshBasicMaterial({map,vertexColors:true,toneMapped:false}));
    bunches.name='清露花店 · 窗内花簇';d.root.add(bunches);
    return true;
  };
}

// The 2019 Hefei opening views show a champagne lining and slim illuminated
// reveals. Fit just the underside visible from the 1F atrium; no live lights.
function escalatorLining(d,x,from,to,rise){
  const pitch=Math.atan2(rise,from-to),run=Math.hypot(rise,from-to);
  // Stay within the 1.78 m deck, above the low run and shy of the 2F slab.
  const depth=.53*run,y=.685*rise,z=from+.685*(to-from);
  function strip(kind,u,width,offset,thick,length,color){
    d.finishBox(kind,x+u,y-offset*Math.cos(pitch),z-offset*Math.sin(pitch),
      width,thick,length,color,0,pitch);
  }
  strip('mallSatinTrim',0,1.752,.166,.018,depth,'#695a4b');
  for(const i of [-1,0,1])
    strip('mallSatinTrim',i*.586,.534,.181,.019,depth-.046,'#e6c28c');
  for(const i of [-1,1])
    strip('lamp',i*.293,.034,.1815,.016,depth-.095,'#ffe3a9');
}

function atriumStalls(d, block) {
  for (const side of [-1, 1]) {
    const x=side*11.3, z=-25.8, cafe=side<0, paint=cafe?'#54695b':'#946e6b';
    d.box(x,.53,z,4.4,1.04,1.68,paint);
    for(let i=0;i<30;i++)d.finishBox(cafe?'mallMillwork':'box',x-2.11+i*.146,.51,z+.844,.038,.95,.032,cafe?'#f1e4d2':'#b0857f');
    d.finishBox('stone',x,1.08,z,4.52,.13,1.77,ivory);
    d.box(x,.14,z+.87,4.39,.07,.04,brass);
    for(const dx of [-2.05,2.05])d.round(x+dx,1.95,z-.58,.091,3.88,.091,brass);
    d.box(x,3.56,z-.3,4.71,.45,1.34,paint);
    d.box(x,3.315,z+.33,4.5,.041,.048,'#f8d8a0');
    d.print(x,3.57,z+.38,3.35,.42,0,'marquee',cafe?'栈桥咖啡':'花木集',cafe?'BRIDGE COFFEE':'FLOWER STUDIO',
      cafe?'手冲  /  意式浓缩':'鲜切花  /  当日花束',paint);
    if(cafe){
      d.box(x-1.14,1.35,z,.92,.42,.58,'#606d69');
      d.finishBox('mallSatinTrim',x-1.14,1.62,z,.97,.17,.60,'#e4e2d9');
      for(const dx of [-1.36,-.96]){
        d.round(x+dx,1.30,z+.29,.17,.21,.17,ivory);
        d.box(x+dx,1.51,z+.29,.054,.12,.053,charcoal);
      }
      for(const dx of [.04,1.62])for(const dz of [-.34,.354])
        d.round(x+dx,1.43,z+dz,.032,.6,.032,brass);
      d.box(x+.83,1.73,z,1.72,.04,.78,brass);
      d.finishBox('glass',x+.83,1.452,z+.379,1.716,.516,.012,'#d6efed');
      d.finishBox('lamp',x+.83,1.70,z+.31,1.52,.02,.024,'#ffe8c3');
      d.finishBox('mallMillwork',x+.83,1.17,z,1.73,.048,.78,'#f1e4d2');
      for(let i=0;i<8;i++)loaf(d,x+.23+(i%4)*.40,1.27,z-.19+Math.floor(i/4)*.36,i,.90);
    }else{
      for(let b=0;b<7;b++){
        const bx=x-1.6+(b%4)*.93,bz=z-.32+Math.floor(b/4)*.66;
        d.round(bx,1.34,bz,.35,.40,.35,b%2?'#d5c0a1':'#8caaa1');
        for(let j=0;j<9;j++){
          const a=j*2.4,r=.11+(j%3)*.042,h=1.75+(j%4)*.08;
          const tx=bx+r*Math.sin(a),tz=bz+r*Math.cos(a);
          d.round(tx,(1.43+h)/2,tz,.019,h-1.43,.019,'#607b5c');
          d.bulb(tx,h,tz,.15,.12,.16,['#e0ab9d','#f5e4c6','#eac1c5','#b48eae'][(b+j%2)%4],a);
        }
      }
    }
    block(0,x,z,4.53,1.78);
    d.shadow(x,z,5.5,2.75);
  }
  for(const dx of [-1.65,1.65])d.round(dx,5.3475,-9.4,.042,.125,.042,brass);
  d.box(0,4.11,-9.40,4.57,2.35,.14,charcoal);
}

// Nine existing 1F passers-by, in roster order. Stagger companions' paths
// and pauses; these are fictional visits, not a measured crowd or tenant map.
const hallPair=b=>[
  [0,-29.6,-4.35-b],[13,-14.8,-4.76-b],[23,-3.76+b,-5.04-b],
  [27,-3.93+b,-8-b,b?-.68:2.46,'等同伴'],[29+b,-3.93+b,-8-b],
  [38,-13.3,-9.82-b],[46,-22.21-b*.61,-8.35-b,-Math.PI/2,'看帆布袋'],
  [48.66,-22.21-b*.61,-8.35-b,b ? .548:-2.594,'和同伴聊几句'],
  [51+b*.14,-22.21-b*.61,-8.35-b],[54.4,-22.43-b*.9,-5.13-b*.80],[60,-29.6,-4.35-b],
];
const windowPair=b=>[
  [0,21.32+b*.36,-13.38-b],[4,21.13+b*.06,-17.03-b],
  [8,22.84-b*.18,-20.71-b,Math.PI/2,'看橱窗'],[14-b*.21,22.84-b*.18,-20.71-b],
  [21,22.80+b*.1,-28.76-b,Math.PI/2,'看橱窗'],[26-b*.12,22.80+b*.1,-28.76-b],
  [32,21.96+b*1.02,-34.69-b*.38],[39,22.21+b*.28,-27.36-b],
  [48,21.41+b*.23,-17.56-b],[53,21.48+b*.12,-11.71-b],
  [56,21.94+b,-8.46-b*.58,Math.PI/2,'看橱窗'],
  [57.12,21.94+b,-8.46-b*.58,b?-1.045:2.096,'和同伴聊几句'],[58,21.94+b,-8.46-b*.58],[62,21.32+b*.36,-13.38-b],
];
const hallVisits=[
  [14,hallPair(0)],[14.19,hallPair(.94)],
  [22.6,windowPair(0)],[22.76,windowPair(.99)],
  [16,[
    [0,-21.63,-12.49],[5,-21.29,-17.82],[9,-22.83,-21.2,-Math.PI/2,'看橱窗'],[13,-22.83,-21.2],
    [17,-22.64,-25.04],[21,-26.68,-24.56,-1.14,'进店浏览'],[26,-26.68,-24.56],
    [30,-22.83,-25.32],[34,-22.9,-29.2,-Math.PI/2,'看橱窗'],[41,-22.9,-29.2],
    [52,-21.38,-17.66],[57,-21.63,-12.49],
  ]],
  [17,[
    [0,30.32,-4.27],[10,18.06,-4.44],[20,6.58,-6.45],[24,6.23,-10.26],
    [28,9.41,-12.44],[35,17.05,-11.97],[40,18.24,-6.2],[51,30.32,-4.27],
  ]],
  [6,[
    [0,.17,-7.89],[6,-3.96,-13.51],[11,-.55,-18.05],[24,-1.2,-32.21],[28,2.56,-35.42,Math.PI,'看滑梯'],
    [33,2.56,-35.42],[39,6.58,-30.78],[50,7.62,-18.83],[53,7.41,-15.92,-2.19,'看导览'],
    [57,7.41,-15.92],[63,4.87,-9.86],[68,.17,-7.89],
  ]],
  [11,[
    [0,-16,-36.84],[7,-22.52,-41.33,-Math.PI/2,'看橱窗'],[12,-22.52,-41.33],
    [28,-21.52,-59.47],[34,-16.66,-63.68],[40,-15.35,-57.17],
    [47,-17.96,-50.69],[53,-18.3,-43.85],[60,-16,-36.84],
  ]],
  [5,[
    [0,15.67,-32.08],[10,13.45,-43.47],[18,10.62,-52.23],[26,14.66,-60.55],
    [34,22.32,-57.35],[38,22.8,-53.52,Math.PI/2,'看橱窗'],[43,22.8,-53.52],
    [51,21.56,-45.15],[57,16.23,-42.05],[66,15.67,-32.08],
  ]],
];
function hallPose(slot,time){
  const [offset,route]=hallVisits[slot];
  return visitAt(route,(time+offset)%route.at(-1)[0]);
}

// The original west pair shares one clock and one lateral curve. Only predict
// on the open 1F aisle; never push the player or modify a shop/meeting stop.
function craftPassing(){
  const clamp=x=>Math.min(1,Math.max(0,x));
  const ease=n=>{const u=clamp(n);return u*u*(3-2*u);};
  const delay=t=>.26*ease(t/1.75)*(1-ease((t-2.3)/2.65));
  const shift=(t,hold)=>ease(t/1.55)*ease((hold+1.75-t)/1.75);
  // The second visitor reaches the canvas bags first. Finish every motion by then.
  const [phase,track]=hallVisits[1],stop=track[6][0],period=track.at(-1)[0];
  let prev=-1,px,pz,vx,vz,steady=0,next=0,start,side=0,hold,latest,follow;
  // Compare minimum swept distances of both visitors, not just the leader.
  function clearance(t,delta){
    let min=99,when=0;
    for(let i=0;i<2;i++){
      const p=hallPose(i,t);
      let x=p.x-px,z=p.z-pz;
      for(let j=1;j<=(delta?33:11);j++){
        const h=.2*j,q=hallPose(i,t+h-(delta?delay(h):0));
        if(delta){
          q.z+=delta*shift(h,hold);
          if(h<hold+1.75&&(q.x< -23||q.x> -5.5||q.z< -12.14||q.z> -6.1))return -1;
          // A moving player can stop before reaching the predicted intersection.
          if(h>1.5&&(vx>0&&h<hold+1.75||vx<0&&h<hold)){
            const cut=Math.max(0,Math.min(h,((q.x-px)*vx+(q.z-pz)*vz)/(vx*vx+vz*vz+1e-9)));
            if((q.x-px-vx*cut)**2+(q.z-pz-vz*cut)**2<.83**2)return -1;
          }
        }
        const dx=q.x-px-vx*h-x,dz=q.z-pz-vz*h-z;
        const u=clamp(-(dx*x+dz*z)/(dx*dx+dz*dz+1e-9)),d=(x+u*dx)**2+(z+u*dz)**2;
        if(d<min){min=d;when=h-.2+.2*u;if(delta&&d<.71**2)return -1;}
        x+=dx;z+=dz;
      }
    }
    return !delta&&when<1.15?-1:min;
  }
  return (floor,{x,y,z},t)=>{
    const ground=floor===0&&Math.abs(y-1.68)<.04;
    if(!ground||t<prev||t-prev>10){
      prev=-1;steady=next=side=0;
      if(!ground)return;
    }
    const dt=t-prev,sample=prev>=0&&dt>0&&dt<.11;
    const ux=sample?(x-px)/dt:0,uz=sample?(z-pz)/dt:0;
    steady=sample&&(ux-vx)**2+(uz-vz)**2<.05?steady+dt:0;
    prev=t;px=x;pz=z;vx=ux;vz=uz;
    const remaining=stop-(t+phase)%period;
    if(!side&&(remaining<5||remaining>15||t<next||steady<=.11||Math.abs(vz)>.12*Math.abs(vx)))return;
    const pair=[hallPose(0,t),hallPose(1,t)];
    const cx=(pair[0].x+pair[1].x)*.5,cz=(pair[0].z+pair[1].z)*.5;
    if(!side){
      if(cx>=-6.25||cx<=-17.6||cz>=-8.5||cz<=-10.6||(x-cx)**2+(z-cz)**2>=169)return;
      next=t+.045;
      const risk=clearance(t,0);
      if(risk<0||risk>=.58**2)return;
      latest=remaining-1.75;hold=Math.min(4.6,latest);
      const left=clearance(t,-1.32),right=clearance(t,1.32);
      if(Math.max(left,right)<=.71**2)return;
      side=right>left?1.32:-1.32;start=t;follow=vx<0;
    }
    const a=t-start;
    if(a>=hold+1.75){side=0;return;}
    if(follow&&sample&&a>=hold-.2&&a<hold&&cx>-19.7&&x-cx<.55&&x-cx>-3.4&&Math.abs(z-cz)<1.5&&Math.abs(vx)<1.33)
      hold=Math.min(latest,hold+dt);
    // Turn into the sidestep. advanceGait still measures the distance covered.
    const h=side*shift(a,hold),drift=side*(shift(a+.01,hold)-shift(a-.01,hold))/.02;
    for(let i=0;i<2;i++){
      const p=pair[i]=hallPose(i,t-delay(a));
      if(drift){
        const q=hallPose(i,t+.02-delay(a+.02)),speed=Math.hypot(q.x-p.x,q.z-p.z)/.02;
        p.yaw+=Math.atan2(-Math.sin(p.yaw)*drift,speed+Math.cos(p.yaw)*drift);
      }
      p.z+=h;
    }
    return pair;
  };
}

function mallGuest(slot,person,camera,time,phase,pair){
  const {x,z,yaw,moving,activity}=pair?.[slot]??hallPose(slot,time);
  person.name||='正大广场 · 逛街 '+(slot+1);
  person.position.set(x,.02,z);
  person.userData.face(camera,yaw,time+phase,moving);
  person.userData.activity=activity??'步行';
}

// One local fabric batch follows this guest's torso through steps and turns.
// Dimensions in the knit cardigan's hip frame, not a generic child's fit.
function canvasDaypack(ctx,person){
  const cloth=interiorFinish(ctx.T,'fabric'), canvas='#a78c66', web='#625341';
  return model(ctx,person.rig.torso,'逛街 · 帆布小包',k=>{
    const band=(...v)=>k.finishBox(cloth,...v);
    band(0,.232,-.153,.214,.254,.092,canvas);
    band(0,.233,-.154,.195,.278,.087,canvas);
    band(0,.249,-.207,.188,.211,.019,'#947958');
    band(0,.158,-.219,.165,.089,.031,'#b19b7c');
    band(0,.198,-.236,.166,.007,.005,web);
    band(.058,.186,-.239,.009,.027,.006,'#c59958');
    band(0,.291,-.218,.054,.026,.005,'#78543c');
    // Fold the webbing over the shoulders, then turn it in below the arms.
    const strap=[[.347,-.124],[.452,-.09],[.494,-.064],[.524,-.027],[.524,.028],
      [.492,.075],[.415,.110],[.368,.121],[.265,.111],[.166,.104]];
    const returnBand=[[.092,.104],[.134,.070],[.153,.018],[.15,-.045],[.095,-.129]];
    for(const side of [-1,1]){
      for(let i=1;i<strap.length;i++){
        const [y,z]=strap[i-1],[Y,Z]=strap[i];
        band(side*.092,(y+Y)/2,(z+Z)/2,.023,Math.hypot(Y-y,Z-z)+.003,.011,web,0,Math.atan2(Z-z,Y-y));
      }
      for(let i=1;i<returnBand.length;i++){
        const [x,z]=returnBand[i-1],[X,Z]=returnBand[i];
        band(side*(x+X)/2,.166,(z+Z)/2,.009,.019,Math.hypot(X-x,Z-z)+.003,web,Math.atan2(side*(X-x),Z-z));
      }
    }
  });
}

function mallService(d,ctx,block){
  const {root}=d, desk=actor(ctx,root,2), barista=actor(ctx,root,0), seatedGuest=actor(ctx,root,3);
  desk.group.name='正大广场 · 礼宾员';
  barista.group.name='正大广场 · 咖啡师';
  seatedGuest.group.name='正大广场 · 长椅休息';
  const guests=[
    {name:'正大广场 · 到服务台咨询',catalogue:24,daypack:true,offset:6,route:[
      [0,-8.1,-13.3],[6,-6.10,-18.73,Math.PI,'咨询'],[16,-6.10,-18.73],
      [21,-9.85,-18.6],[27,-9.85,-22.72],[33,-13.65,-22.1],[38,-14.7,-18.9],
      [45,-14.7,-13.3],[51,-8.1,-13.3],
    ]},
    {name:'正大广场 · 等候咖啡',catalogue:27,offset:10,route:[
      [0,-15.5,-19],[6,-13.4,-22.75],[9,-11.92,-24.28,Math.PI,'取餐'],
      [20,-11.92,-24.28],[24,-14.5,-23.0],[29,-15.5,-19,0],[40,-15.5,-19],
    ]},
  ].map(g=>{
    const person=actor(ctx,root,{catalogue:g.catalogue},false,'adult');person.group.name=g.name;
    if(g.daypack)canvasDaypack(ctx,person);
    return {...g,person};
  });

  d.finishBox('steel',-6.51,1.13,-19.99,.58,.025,.41,brass);
  for(let i=0;i<4;i++)d.box(-6.56+i*.036,1.149+i*.012,-19.98,.27,.018,.32,i%2?'#c6ac7a':'#e9e3ca',i*.10);
  d.box(-3.42,1.32,-19.79,.61,.36,.05,jade,-.14);
  d.print(-3.424,1.32,-19.759,.57,.32,-.14,'label','楼层指南','DIRECTORY','咨询  /  失物招领',jade);
  d.box(-5.67,1.14,-20.08,.23,.029,.235,charcoal);
  for(let i=0;i<8;i++)d.box(-5.75+.023*i,1.16,-20.04,.011,.009,.072,'#bdbfb0');
  for(const x of [-10.74,10.74]){
    d.finishBox('steel',x,.42,-32.57,.64,.82,.49,'#838e83');
    d.box(x,.72,-32.32,.44,.15,.018,charcoal);
    d.box(x,.52,-32.31,.44,.07,.019,jade);
    d.shadow(x,-32.57,.85,.73);
    block(0,x,-32.57,.64,.50);
  }
  // Cups beside the machine and a paper bag beside the waiting seat.
  for(let i=0;i<5;i++){
    const x=-10.93+i*.143;
    d.round(x,1.23,-25.24,.117,.183,.117,i%2?'#aa8561':ivory);
    d.round(x,1.325,-25.24,.122,.029,.122,'#e9dfc3');
  }
  d.box(8.90,.659,-32.58,.30,.265,.21,'#ae8860',-.10);
  for(const x of [8.83,8.96])d.box(x,.813,-32.56,.028,.096,.12,'#706047');

  return (camera,t,visible)=>{
    const near=(x,z,range=25)=>visible&&Math.hypot(camera.position.x-x,camera.position.z-z)<range;
    desk.group.visible=near(-4.7,-20);
    barista.group.visible=near(-11.3,-26);
    seatedGuest.group.visible=near(9.56,-32.5);
    for(const guest of guests){
      guest.person.group.visible=near(guest.route[1][1],guest.route[1][2]);
      if(!guest.person.group.visible)continue;
      const {x,z,yaw,moving,activity}=visitAt(guest.route,(t+guest.offset)%guest.route.at(-1)[0]);
      walk(guest.person,t,x,.02,z,yaw,moving?.78:0);
      guest.person.group.userData.activity=activity??'步行';
      if(activity){
        guest.person.rig.forearmR.rotation.x=-.68-.20*Math.sin(t*2.4);
        guest.person.rig.head.rotation.x=.05+.14*Math.sin(t*1.25);
      }
    }
    if(desk.group.visible){
      walk(desk,t,-5.56,.02,-21.58,.20);
      desk.rig.head.rotation.y=-.43+.15*Math.sin(t*.88);
      desk.rig.armR.rotation.x=-.42-.22*Math.sin(t*2.0);
      desk.rig.forearmR.rotation.x=-.62;
    }
    if(barista.group.visible){
      walk(barista,t,-11.77,.02,-27.08,.36);
      barista.rig.armR.rotation.x=-.53-.24*Math.sin(t*2.8);
      barista.rig.forearmR.rotation.x=-.76;
      barista.rig.head.rotation.x=.20;
    }
    if(seatedGuest.group.visible){
      seatActor(seatedGuest,t,9.58,-32.43,.09,-.311);
      seatedGuest.rig.forearmL.rotation.x=-.54-.18*Math.sin(t*1.1);
    }
  };
}

// Reuse this bay's existing 512x128 canvas and draw call. The Hefei 4017
// reference shows a navy fascia and two suspended displays. Placement and
// screen graphics are illustrative; they do not represent live race results.
export function kartFascia(T,sign,title,floor) {
  const map=sign.material.map,c=map.image.getContext('2d');
  const rect=(x,y,w,h,tint)=>{c.fillStyle=tint;c.fillRect(x,y,w,h);};
  rect(0,0,512,128,'#101926');
  const blue=c.createLinearGradient(0,0,0,56);
  blue.addColorStop(0,'#193e64');blue.addColorStop(1,'#102849');
  rect(0,0,512,56,blue);
  const trim=c.createLinearGradient(0,0,512,0);
  ['#8ed2dc','#59e5bd','#8baccf','#f2a8a2','#aa83e2','#73e1cc'].forEach((color,i)=>trim.addColorStop(i/5,color));
  for(const y of [1,53])rect(0,y,512,2,trim);
  c.save();c.textAlign='center';c.textBaseline='middle';
  c.shadowColor='#85baff';c.shadowBlur=4;c.fillStyle='#fcfeff';
  c.font='bold 32px sans-serif';
  Array.from(title).forEach((letter,i)=>c.fillText(letter,41+45*i,29));
  c.font='bold 20px sans-serif';c.fillText('‹‹‹   '+floor+'   ›››',414,29);
  c.restore();

  // A timing grid and a stylized bend, below the sign's UV crop.
  rect(9,70,94,4,'#ebc268');
  for(let i=0;i<5;i++){
    const y=80+i*8;
    rect(10,y,4,3,i?'#8eacc0':'#ffe18d');
    rect(22,y,29-i*3,2,'#658297');
    for(let j=0;j<3;j++)rect(60+j*15,y,9,2,'#a6bac6');
  }
  rect(121,69,94,49,'#23483f');
  for(const [w,color] of [[31,'#c46449'],[25,'#344557'],[1.5,'#ffe8b3']]){
    c.beginPath();c.moveTo(144,118);c.bezierCurveTo(143,82,191,107,191,69);
    c.lineWidth=w;c.strokeStyle=color;c.stroke();
  }
  for(let i=0;i<5;i++)for(let j=0;j<3;j++)
    rect(125+i*4,73+j*4,4,4,(i+j)%2?'#22313e':'#f4f2e4');
  map.needsUpdate=true;

  // Local +Z faces the arcade. Put both monitors behind the threshold;
  // the brackets meet the ceiling and the lower edge is 2.60 m above 4F.
  const unit=new T.BoxGeometry(),{position,normal,uv}=unit.attributes;
  const points=[],coords=[],index=[];
  function casework(x,y,z,w,h,d,left=0,top=0,width=0,height=0) {
    const start=points.length/3;
    for(let i=0;i<position.count;i++){
      points.push(x+w*position.getX(i),y+h*position.getY(i),z+d*position.getZ(i));
      if(width&&normal.getZ(i)>0)coords.push((left+width*uv.getX(i))/512,1-(top+height*(1-uv.getY(i)))/128);
      else coords.push(.75,.25);
    }
    for(const i of unit.index.array)index.push(start+i);
  }
  casework(0,0,-.01,9.42,1.02,.02,.5,.5,511,55);
  for(const side of [-1,1]){
    casework(side*.76,-1.25,-1.82,1.4,.78,.084,side<0?1:113,63,110,61);
    casework(side*.76,-.53,-1.82,.071,.66,.067);
  }
  const body=new T.BufferGeometry();
  body.setAttribute('position',new T.Float32BufferAttribute(points,3));
  body.setAttribute('uv',new T.Float32BufferAttribute(coords,2));
  body.setIndex(index);unit.dispose();sign.geometry.dispose();
  sign.geometry=body;sign.name='正大广场 · 4F 卡丁车双屏门头';
}

// Decorative karts in the two original 4F blocker rectangles. Only the
// header has a store photo reference; the shells and liveries are invented.
function parkedKarts(d){
  const black='#30353b',rubber='#282c30',rim='#b7bdc0',trim='#f1e7d0';
  for(const row of [-1,1]){
    const z=-21+row*2.8,paint=row<0?'#cd703e':'#477e98';
    const panel=(x,h,v,...part)=>d.box(30.5+x,h,z+v,...part);
    // The driving mat is .092 above the shop floor. Keep the tire tread on it.
    const disc=(kind,x,v,diameter,width,tint)=>
      d.finishBox(kind,30.5+x,.272,z+v,diameter,width,diameter,tint,0,0,Math.PI/2);
    panel(0,.219,0,.82,.098,1.91,black);
    for(const side of [-1,1]){
      for(const axle of [-.69,.68]){
        disc('conveyorRubberRound',side*.513,axle,.36,.232,rubber);
        disc('steelRound',side*.638,axle,.193,.026,rim);
        for(const tilt of [0,Math.PI/4])
          panel(side*.654,.272,axle,.017+tilt*.004,.072,.072,black,0,tilt);
      }
      // Side pods and their low rubbing strips leave the wheels visible.
      panel(side*.494,.309,0,.282,.15,.879,paint);
      panel(side*.538,.215,0,.259,.062,.959,black);
      panel(side*.639,.324,-.051,.014,.046,.57,trim);
      panel(side*.64,.320,.297,.016,.138,.066,trim,0,.37);
      panel(side*.231,.44,-.242,.073,.224,.393,'#48515a',0,-.19);
      for(const end of [-1,1])
        panel(side*.478,.232,end*.985,.322,.111,.111,black,side*end*.56);
    }
    for(const end of [-1,1]){
      panel(0,.23,end*1.067,.72,.11,.129,black);
      panel(0,.237,end*1.135,.654,.063,.02,paint);
    }
    // Seat pad, inclined back with contrasting rim, and the low nose.
    panel(0,.321,-.22,.464,.123,.524,'#41474b');
    panel(0,.568,-.465,.465,.493,.119,black,0,-.24);
    panel(0,.784,-.517,.483,.059,.141,paint,0,-.24);
    panel(0,.572,-.393,.357,.346,.054,'#535c61',0,-.24);
    panel(0,.388,.683,.498,.167,.762,paint,0,.228);
    panel(0,.47,.698,.132,.018,.68,trim,0,.228);
    panel(0,.478,.41,.055,.51,.054,rim,0,-.68);
    panel(0,.675,.251,.275,.029,.034,black,0,.84);
    for(let i=0;i<10;i++){
      const a=TAU*i/10;
      panel(.135*Math.cos(a),.675+.09*Math.sin(a),.251+.101*Math.sin(a),
        .029,.093,.029,black,0,.84,a);
    }
  }
}

export function mallInterior(T, scene, block, media,materials,seated) {
  const levels=[],kiosks=[];
  let services,exhibit,shop,flowers;
  for(let level=0;level<6;level++){
    const d=workshop(T,scene,'正大室内 · '+department[level][0],level*5.8);
    if(level===3)parkedKarts(d);
    levels.push(d.root);if(level===0){storeLiftMarker(T,materials,d.root,3.5,-5.9);block(0,3.5,-5.9,1,.17); }
    if(level>0)for(const side of [-1,1]){
      const x=side*23.75,z=level<2?-9.4:-17.4;
      d.box(x,2.01,z,.09,2.10,1.46,'#6a685e');
      media.indoor(d.root,x-side*.062,2.01,z,-side*Math.PI/2,1.35,1.99,[2,7,28,42,3,35][level],.78);
    }
    const dirX=6.1, dirZ=-16.9, id=(level+1)+'F';
    d.box(dirX,.09,dirZ,1.5,.18,.75,charcoal);
    d.box(dirX,1.29,dirZ,1.26,2.42,.26,brass);
    d.print(dirX,1.32,dirZ+.14,1.14,2.13,0,'directory',id,'','','#20383b');
    block(level,dirX,dirZ,1.5,.77);
    d.shadow(dirX,dirZ,1.90,1.14);
    // The reverse of the floor directory holds the floor number in profile and an emergency call point.
    for(const side of [-1,1]){
      d.box(dirX+side*.62,1.18,dirZ,.072,.63,.30,'#913f36');
      d.box(dirX+side*.663,1.26,dirZ,.014,.18,.19,'#e8dcc2');
    }
    d.box(dirX,1.78,dirZ-.14,1.16,.92,.035,'#33534f');
    d.print(dirX,1.78,dirZ-.164,1.07,.84,Math.PI,'label',id+'　'+department[level][0],department[level][1],'中庭　／　观光电梯','#33534f');
    // Decorate the existing benches and use the shop counters already in the floor plan.
    for(const side of [-1,1]){
      const z=level<2?-13:-21, x=23.76*side, face=-side*Math.PI/2;
      const shop=plazaTenant(level,side);
      kiosks.push({shop,level,x:x-side*1.23,z:z-4});
      d.print(x-side*.16,1.06,z-4,1.36,.68,face,'label',shop.name,'F   选购',shop.items[0].name+' · ¥'+shop.items[0].price,shop.tone);
      d.box(x,1.62,z-4,.15,2.34,1.52,brass);
      // Split the two 3F boards above their price strips. Keep a single shared, square atlas slot.
      if(level===2)d.print(x-side*.09,2.09,z-4,1.36,1.30,face,'pack','亲子零售','3F  /  FAMILY','书店 · 玩具','#57746c',2);
      else d.print(x-side*.09,1.62,z-4,1.38,2.19,face,'poster',department[level][0],department[level][1],
        department[level][2],['#39534c','#62483d','#57746c','#514862','#7b4830','#6c3830'][level],[2,0,2,3,0,1][level]);
      const tableX=29.55*side;
      if(level>=4 || level===1) {
        for(const center of (level===1?[-13,-25.2,-37.4,-49.6,-61.8]:[-21,-38.6,-56.2])){
          for(const off of (level===1?[-3.6,2.8]:[-3.62,.03,3.56])){
            const z=center+off, h=level===1?.82:.85;
            for(const end of [-1,1]){
              const tx=tableX+end*.42;
              d.round(tx,h,z,.37,.034,.37,ivory);
              d.round(tx,h+.057,z,.20,.085,.20,'#cba775');
              d.round(tx,h+.083,z+.37,.112,.155,.112,'#eee3c8');
              for(const a of [-.019,.019])d.box(tx+.23+a,h+.018,z,.012,.018,.33,oak);
            }
            if(level===5)d.bulb(tableX,h+.17,z,.37,.10,.37,'#b85536');
          }
        }
      } else if(level===2 || level===3) {
        for(let i=0;i<5;i++) {
          const bx=side*(27.9+i*.55);
          d.box(bx,2.72,z-5.83,.44,.70,.074,['#da985b','#64839d','#9fa764'][i%3]);
          d.box(bx,2.70,z-5.77,.25,.035,.032,ivory);
        }
      }
    }
    if(!level) {
      galleryWindows(d,block);
      escalatorLining(d,20,-29,-42,5.8);
      atriumStalls(d,block);shop=toyShop(T,materials,d.root,block);
      const x=-4.7,z=-20.4;
      d.round(x,.50,z,5.6,.96,1.64,'#5c4d3d');
      for(let i=0;i<50;i++){
        const a=TAU*i/50;
        d.round(x+2.76*Math.cos(a),.52,z+.80*Math.sin(a),.083,.82,.083,oak);
      }
      d.finishBox('stoneRound',x,1.052,z,5.8,.105,1.78,ivory);
      d.box(x,.64,z+.82,2.15,.56,.079,jade);
      d.print(x,.64,z+.865,2.04,.49,0,'label','中庭服务台','INFORMATION','会员服务  ·  楼层咨询','#34564f');
      for(const dx of [-1,.92]){
        d.box(x+dx,1.14,z,.29,.20,.19,charcoal);
        d.box(x+dx,1.42,z,.69,.42,.078,charcoal);
        d.box(x+dx,1.42,z+.044,.60,.33,.015,'#85a7a1');
      }
      block(level,x,z,5.82,1.80);
      d.shadow(x,z,7.0,2.76);
      planter(d,x-3.7,z,.57); block(level,x-3.7,z,1.05,1.05);
      for(const px of [-9,9]){
        planter(d,px,-31,.78);block(level,px,-31,1.40,1.40);
        d.box(px,.48,-32.55,2.65,.14,.81,oak);
        for(const dx of [-1,1])d.box(px+dx,.23,-32.55,.19,.45,.58,charcoal);
        block(level,px,-32.55,2.65,.81);
      }
      services=mallService(d,{T,materials,seated},block);
      exhibit=atriumExhibit(d,{T,materials,seated},block);
      jewelWindow(d,block);
      hungGuide(d,-19,3.25,-20.1,4.8,5.8-.39);
      arcadeHeads(d);
      entryWindows(d,block);
      flowers=flowerWindow(T,d,block,materials);
    }
    d.finish();
  }
  const install=workshop(T,scene,'玉兰花瓣吊饰');atrium(install);install.finish();
  const passing=craftPassing();
  let pair;
  return {
    guest(slot,person,camera,time,phase){mallGuest(slot,person,camera,time,phase,pair);},
    kiosk:(f,x,z)=>kiosks.find(k=>k.level===f&&Math.hypot(k.x-x,k.z-z)<2.18)?.shop,
    shop,inspectExhibit:exhibit.inspect,
    update(floor,camera,time){
      levels.forEach((level,i)=>{level.visible=floor>=0 && Math.abs(i-floor)<=1;});
      install.root.visible=floor>=0;
      pair=passing(floor,camera.position,time);
      if(floor===0&&flowers?.())flowers=null;
      services(camera,time,levels[0].visible);
      exhibit.update(camera,time,levels[0].visible);
    },
  };
}

export function freshMarket(T, root, materials, seated) {
  const d=workshop(T,root,'永辉 · 生鲜果陈');
  for(const [j,z] of [-50.2,-55.8,-61.4].entries()){
    for(let i=0;i<40;i++){
      const x=-11.52+(i%10)*.55, p=z-.85+Math.floor(i/10)*.54;
      d.bulb(x,1.06,p,.37,.28+(j%2)*.06,.35,['#e59b36','#a2af60','#c05a42'][j],i);
      if(i%4===0)d.bulb(x+.055,1.23,p,.13,.033,.09,'#6b8144',i*.7);
    }
    for(const end of [-1,1]){
      const xx=-9+end*2.72;
      for(let j=0;j<3;j++)d.box(xx,.65+j*.12,z,.065,.071,2.65,'#b78f65');
    }
    d.box(-9,1.02,z+1.5,1.15,.50,.07,charcoal);
    d.print(-9,1.02,z+1.54,1.08,.44,0,'label',['当季甜橙','清甜香梨','脆甜红苹果'][j],'FRESH MARKET','散称水果 · 今日到货','#406550');
  }
  const service=freshMarketCounters(d,{T,materials,seated},loaf);
  d.finish();return service;
}

export function cinemaLobby(T,parent,hall,media,materials,seated,block,levelAt) {
  const d=workshop(T,parent,'影城 · 灯箱与卖品柜');
  d.box(12.7,3.24,-22.24,3.23,1.13,.12,'#513d40');
  media.indoor(d.root,12.7,3.24,-22.16,0,3.15,1.05,15,.92,17);
  const films=[['翡翠湖畔','湖畔纪事',2],['芙蓉街巷','街头影像',3],['黄昏列车','城市漫游',-2],['明珠夜色','夜场放映',-3]];
  films.forEach(([name,sub,photo],i)=>{
    d.print(-23.58,2.82,[-9.2,-14.65,-20.1,-25.5][i],2.75,3.30,Math.PI/2,'poster',name,'HEFEI  /  CINEMA',sub,'#35363d',photo);
  });
  d.box(12.7,1.81,-22.18,1.16,.94,.76,'#c59a65');
  d.box(12.7,1.87,-21.78,.97,.68,.035,'#986f40');
  for(let i=0;i<48;i++){
    const x=12.27+(i%10)*.096,y=1.64+Math.floor(i/10)*.085;
    d.bulb(x,y,-21.746,.108,.098,.09,i%4?'#f3cc87':'#e2aa61',i);
  }
  d.box(12.7,2.33,-22.18,1.24,.16,.83,'#934837');
  for(let j=0;j<6;j++) {
    d.round(16.55+(j%3)*.24,1.35,-22.08+Math.floor(j/3)*.23,.20,.33,.20,'#a04738');
    d.round(16.55+(j%3)*.24,1.51,-22.08+Math.floor(j/3)*.23,.216,.037,.216,ivory);
  }
  d.print(15,2.07,-28.44,2.92,1.03,0,'label','焦糖爆米花','CINEMA BAR','现制小食  /  冷饮','#704b39');
  const service=cinemaService(d,hall,{T,materials,seated},block,levelAt);
  d.finish();return service;
}

const goods = [
  ['黄油可颂','6 个装','32.80',0],['鲜榨橙汁','1 L × 2','39.90',1],['原味腰果','净含量 1 kg','79.90',-1],
  ['全麦吐司','2 条装','24.80',0],['脐橙礼盒','整箱 3 kg','49.90',1],['燕麦脆片','家庭分享装','46.80',-1],
  ['棉柔纸巾','整件 24 包','69.90',-1],['苏打气泡水','330 mL × 12','39.80',1],
];
const shelfGoods = [
  ['小青柠果汁','1 L × 2','39.90'],['鲜牛乳','2 L 装','29.90'],['海盐薯片','家庭分享装','28.90'],
  ['每日坚果','30 袋装','79.90'],['瑞士卷','家庭分享装','48.80'],['深烘咖啡豆','整袋 1 kg','89.90'],
  ['青柠气泡水','整箱 12 罐','39.80'],['洗衣液','家庭装 4 L','59.90'],['棉柔纸巾','整件 24 包','69.90'],
  ['早餐谷物','家庭分享装','46.80'],['精选鲜果','整箱 3 kg','49.90'],['意大利面','500 g × 4','32.90'],
  ['冷藏牛排','家庭分享装','119.00'],['厨房小家电','单件','199.00'],['全价猫粮','整袋 5 kg','139.00'],
];
function shelfTicket(d,x,y,z,item,yaw=0,w=1.02) {
  d.print(x,y,z,w,w*.55,yaw,'price',item[0],item[1],item[2],'#1e5676');
}
function loaf(d,x,y,z,i,size=1) {
  for(let k=-3;k<=3;k++){
    const a=Math.abs(k)/3, px=x+k*.071*size, pz=z+a*a*.128*size;
    d.bulb(px,y-a*.048*size,pz,(.145-a*.038)*size,(.22-a*.13)*size,(.26-a*.15)*size,
      bread[(i+Math.abs(k)%2)%4],k*-.22);
    if(Math.abs(k)<3)d.bulb(px+.023*size,y+(.089-a*.08)*size,pz,.021*size,.025*size,(.17-a*.08)*size,'#e7b47b',k*-.22);
  }
}
function demoCounter(d,x,z) {
  d.shadow(x,z,3.3,1.99);
  d.box(x,.53,z,2.48,1.03,1.18,navy);
  d.finishBox('stone',x,1.09,z,2.65,.11,1.31,ivory);
  d.print(x,.64,z+.597,1.83,.68,0,'label','会员试吃','TASTING TABLE','今日供应  ·  黄油可颂','#194f6b');
  d.finishBox('wood',x-.37,1.17,z+.02,1.27,.06,.69,oak);
  for(let i=0;i<6;i++)loaf(d,x-.77+(i%3)*.4,1.27,z-.16+Math.floor(i/3)*.35,i,.83);
  for(let i=0;i<5;i++)d.round(x+.68,1.18+i*.032,z+.27,.29,.027,.29,ivory);
  d.box(x+.80,1.50,z-.15,.50,.69,.06,orange);
  d.print(x+.80,1.50,z-.113,.45,.61,0,'poster','黄油可颂','BAKERY','现烤  ·  到台试吃','#70503c',0);
}
function warehouseCheckout(d,ctx,lanes){
  const {T,materials}=ctx, root=new T.Group();
  root.name='山姆二楼 · 排队与扫码';
  d.root.add(root);
  const reach=characterReach(T), target=new T.Vector3();
  const clamp=n=>Math.max(0,Math.min(n,1)), cycle=55;
  const stations=lanes.map((x,lane)=>{
    const number=String(9+lane*2).padStart(2,'0');
    const cashier=actor(ctx,root,'checkout');
    cashier.group.name='山姆 · 收银员 '+number;
    const itemRack=workshop(T,root,'传送带上的商品 '+number);
    for(let i=0;i<3;i++){
      const px=x+i%2*.16-.16,z=-8.79+i*.31;
      const item=goods[[2,4,6][i]], color=['#456449','#365963','#776140'][i];
      itemRack.box(px,1.14+i%2*.045,z,.46,.22+i%2*.09,.26,'#b49b73');
      itemRack.print(px,1.14+i%2*.045,z+.133,.405,.19,0,'pack',item[0],'FRESH SELECTION',item[1],color,item[3]);
      itemRack.box(px,1.265+i%2*.084,z,.035,.013,.26,'#d3b488');
    }
    itemRack.finish();
    const route=[
      [0,x+2.14,-13.36],[4,x-1.40,-13.36],[6.6,x-1.40,-11.34,0,'排队'],
      [15,x-1.40,-11.34],[20,x-1.40,-8.12,0,'扫码'],
      [30,x-1.40,-8.12],[36.2,x-1.40,-3.70],
      [40.8,x+2.14,-3.70],[53,x+2.14,-13.36,-Math.PI/2],[cycle,x+2.14,-13.36],
    ];
    const shoppers=Array.from({length:2},(_,i)=>{
      const shopper=actor(ctx,root,(lane*2+i)%4);
      shopper.group.name='山姆 · 推车顾客 '+number+'-'+(i+1);
      const cart=model(ctx,root,'结账购物车 '+number+'-'+(i+1),k=>{
        shoppingCart(k);
        k.box(.067,.617,.153,.36,.27,.32,['#d2a661','#878e77','#ba935d'][lane]);
        k.box(.067,.748,.153,.042,.010,.32,'#d6c4a3');
        k.box(.067,.623,.316,.211,.135,.012,'#f2e4ca');
        for(let j=0;j<7;j++)k.box(.013+j*.016,.611,.324,.006,.037,.006,navy);
        k.cyl(-.18,.643,-.14,.13,.32,.13,i?'#b2923a':'#99b9a4');
        k.cyl(-.18,.815,-.14,.075,.034,.075,ivory);
        k.box(.063,.552,-.17,.23,.143,.25, i?'#e1d9b3':'#99704c');
      });
      return {shopper,cart,offset:12+lane*6.1+i*cycle*.5};
    });
    d.finishBox('conveyorRubber',x,1.027,-8.14,1.10,.025,1.84,'#454c50');
    d.finishBox('steel',x,.90,-9.195,1.35,.057,.078,'#a5acb0');
    d.finishBox('steel',x+.53,1.152,-7.63,.075,.174,.095,'#606b6c');
    d.box(x+.572,1.17,-7.63,.009,.021,.049,'#98c484');
    d.box(x+.29,1.089,-6.13,.34,.014,.18,ivory);
    d.box(x-1.40,.019,-10.30,1.09,.019,.044,'#dbb83f');
    for(const side of [-1,1])d.box(x-1.40+side*.55,.019,-11.77,.045,.018,2.98,'#dbb83f');
    d.box(x-1.40,.022,-12.87,.069,.023,.40,'#e7e2d3');
    for(const side of [-1,1])d.box(x-1.40+side*.105,.022,-12.716,.056,.018,.28,'#e7e2d3',side*.75);
    return {x,cashier,itemRack,shoppers,route};
  });
  return {update(camera,t){
    for(const {x,cashier,itemRack,shoppers,route} of stations){
      const near=Math.hypot(camera.position.x-x,camera.position.z+8.1)<30;
      cashier.group.visible=near;
      let belt=-1;
      for(const {shopper,cart,offset} of shoppers){
        shopper.group.visible=cart.visible=near;
        if(!near)continue;
        const {x:px,z,yaw,moving,activity,progress}=visitAt(route,(t+offset)%cycle);
        walk(shopper,t,px,.015,z,yaw,moving?.65:0);
        shopper.group.userData.activity=activity??'推车';
        cart.position.set(px+.87*Math.sin(yaw),.012,z+.87*Math.cos(yaw));
        cart.rotation.y=yaw;
        for(const [side,handX] of [['L',-.20],['R',.20]]){
          cart.localToWorld(target.set(handX,1.01,-.482));
          reach(shopper.rig,side,target);
        }
        if(activity==='扫码'){
          belt=clamp(progress*1.13);
          shopper.rig.head.rotation.y=.48;
        }
      }
      itemRack.root.visible=belt>=0;
      if(belt>=0)itemRack.root.position.z=.56*belt;
      if(!near)continue;
      walk(cashier,t,x+1.03,.02,-7.12,-Math.PI/2);
      if(belt>=0){
        cashier.rig.head.rotation.x=.27;
        cashier.rig.armL.rotation.x=-.77-.27*Math.sin(t*4.4);
        cashier.rig.forearmL.rotation.x=-.57+.15*Math.sin(t*4.4);
        cashier.rig.armR.rotation.x=-.45;
      }
    }
  }};
}

export function warehouseFloor(T, root, level, block, makePerson,media,materials,seated,lanes,entry) {
  if(level===0){storeLiftMarker(T,materials,root,-24,-5.9);block(-24,-5.9,1,.17);}
  const d=workshop(T,root,level?'山姆 · 生鲜与餐吧':'山姆 · 会员试吃与量贩陈列');
  for(const [i,x] of [-23.5,7.3,23.7].entries()){
    d.box(x,3.55,-25.9,3.34,1.28,.13,navy);
    for(const side of [-1,1])d.round(x+side*1.29,4.48,-25.9,.045,1.16,.045,steel);
    media.indoor(d.root,x,3.55,-25.82,0,3.23,1.17,(level?[10,34,4]:[9,6,36])[i],.62);
  }
  const xs=[-29,-23.25,-17.5,-8,-2.25,3.5,13,18.75,24.5,30.25];
  for(const [i,x] of xs.entries()){
    const item=goods[(i+(level?0:3))%goods.length], z=-46+(x>=22?-4.05:0)+10.05;
    d.box(x,2.62,z+.11,2.17,2.68,.11,navy);
    d.print(x,2.77,z+.17,2.02,2.17,0,'pack',item[0],level?'FRESH SELECTION':'CLUB SELECTION',item[1],['#365963','#776140','#456449','#79513c'][i%4],item[3]);
    // Rack-end uprights have impact guards and a high-contrast address visible down the aisle.
    for(const side of [-1,1]){
      d.finishBox('steel',x+side*.98,.30,z+.39,.11,.55,.79,'#c68d42');
      d.box(x+side*.98,.48,z+.39,.117,.070,.795,charcoal);
    }
    d.box(x,2.92,z,1.26,.38,.065,navy);
    d.print(x,2.92,z+.036,1.20,.33,0,'label',(level?'B':'A')+String(i+1).padStart(2,'0'),'AISLE',item[0],navy);
    shelfTicket(d,x,1.42,z+.179,item,0,1.30);
    d.finishBox('wood',x,.43,z+.32,2.05,.10,.82,'#a48261');
    for(let k=0;k<6;k++){
      const px=x-.80+(k%3)*.70,py=.66+Math.floor(k/3)*.39;
      if(item[3]===1 && (item===goods[1] || item===goods[7])){
        for(let b=0;b<2;b++){
          const bx=px+.24*b;
          d.round(bx,py+.02,z+.42,.18,.34,.18,item===goods[1]?'#e6a745':'#8ca99c');
          d.round(bx,py+.20,z+.42,.11,.045,.11,ivory);
          d.round(bx,py-.006,z+.42,.183,.10,.183,navy);
        }
      }else{
        d.box(px,py,z+.39,.61,.37,.54,['#ad834d','#9baf82','#c5ae86'][i%3]);
        d.print(px,py,z+.667,.52,.31,0,'pack',item[0],level?'FRESH SELECTION':'CLUB SELECTION',item[1],['#365963','#776140','#456449','#79513c'][i%4],item[3]);
      }
    }
    block(x,z+.39,2.06,.82);
    for(const [row,centerZ] of [-46,-75,-103].entries()){
      if(level && row===2 && (i===7||i===8))continue;
      for(const side of [-1,1]){
        for(let bay=0;bay<6;bay++){
          const cz=centerZ+(row===0 && x>=22?-4.05:0)+(bay-2.5)*3.35;
          shelfTicket(d,x+side*1.27,1.58,cz,shelfGoods[((i*3+row*2+level*4)%15+bay%3)%15],side*Math.PI/2,.70);
        }
      }
    }
  }
  const ctx={T,materials,seated};
  let attendant,portion,checkout,selfService,coldRoom,entrance,readyAt=0;
  if(!level){
    entrance=memberEntrance(d,ctx,block,entry);
    // Entry-bay trusses and red pipework inspired by Hefei opening photos; spacing fits the game beams.
    for(const z of [-14,-22,-30]){
      const steelwork=(x,y,w,h,roll=0)=>d.finishBox('powderCoat',x,y,z-.09,w,h,.09,'#d6dcd8',0,0,roll);
      steelwork(-22.5,7.64,22.4,.13);
      for(let j=0;j<16;j++)steelwork(-33+j*1.4,8.09,Math.hypot(1.4,.9),.088,(j%2?-1:1)*Math.atan2(.9,1.4));
      d.round(-22.5,7.735,z+.156,.102,22.38,.102,'#ad4a3a',0,0,Math.PI/2);
      for(let j=-2;j<=2;j++)d.box(-22.5+j*5.50,7.64,z+.08,.096,.10,.36,steel);
    }
    demoCounter(d,-26.0,-15.1);block(-26,-15.1,2.66,1.32);
    const tasting = workshop(T,root,'可领取的试吃份');
    loaf(tasting,-25.32,1.40,-14.83,2,.49); tasting.finish(); portion=tasting.root;
    attendant = makePerson(1); attendant.position.set(-26,0,-16.28); root.add(attendant);
    d.box(-34.42,2.28,-12.3,1.85,2.62,.10,navy);
    d.print(-34.42,2.28,-12.24,1.76,2.51,0,'poster','当季鲜橙','FRESH ARRIVALS','鲜果与家庭装饮品','#34583e',1);
    for (const [i,z] of [-18.7,-36.7].entries()){
      d.print(-35.72,3.5,z,5.15,5.75,Math.PI/2,'poster',i?'每日烘焙':'当季鲜橙',i?'BAKERY':'FRESH ARRIVALS',
        i?'黄油可颂 · 全麦吐司':'鲜果与家庭装饮品',i?'#71513b':'#34583e',i?0:1);
    }
    // Keep the cart bay against the entrance wall and the main aisle clear.
    for(let i=0;i<5;i++){
      const x=-34.55,z=-5.1-i*.53;
      for(const side of [-1,1]){
        for(let h=0;h<4;h++)d.box(x+side*.35,.44+h*.13,z,.023,.022,.85,steel);
        d.box(x+side*.35,.54,z-.36,.035,.75,.037,steel);
        d.box(x+side*.35,.54,z+.37,.035,.75,.037,steel);
        for(const end of [-.35,.35])d.bulb(x+side*.32,.10,z+end,.11,.17,.18,charcoal);
      }
      for(let h=0;h<4;h++)d.box(x,.44+h*.13,z-.40,.7,.023,.02,steel);
      d.box(x,.99,z+.44,.8,.073,.077,navy);
    }
    block(-34.55,-6.15,.89,3.21);
    d.print(-35.76,2.45,-7.6,2.63,1.20,Math.PI/2,'label','取车处','SHOPPING CARTS','购物完毕请归还','#215575');
    for(const [i,z] of [-14,-23,-29.5].entries()){
      // Mount the middle pallet ticket on the aisle-facing side of the existing column.
      const mounted=i===1,x=mounted?-34.2:-34.42,face=mounted?-21.61:z;
      if(!mounted)d.round(x,1.04,z,.07,2.08,.07,steel);
      d.box(x,2.12,face,mounted?1.40:1.91,.77,.11,navy);
      shelfTicket(d,x,2.12,face+.061,goods[(i+5)%8],0,1.33);
    }
  }else{
    checkout=warehouseCheckout(d,ctx,lanes.filter((_,i)=>i%2===0));
    // The east end of the staffed checkout bank shares its footprint with the café.
    selfService=selfCheckout(d,ctx,block,[-21.62,lanes[1],lanes[3]]);
    coldRoom=freezerAisle(d,ctx);
    for(const [j,x] of [-26,-15,7,28].entries()){
      const item=x<0?shelfGoods[12]:goods[j%2?3:0];
      d.box(x,1.58,-116.16,1.68,.81,.10,oak);
      shelfTicket(d,x,1.58,-116.10,item,0,1.41);
      if(x>0) for(let k=0;k<20;k++)loaf(d,x-2.6+(k%10)*.56,1.10,-117.3-Math.floor(k/10)*.54,k,1.2);
    }
    for(const [j,px] of [8.15,9.23].entries()){
      d.round(px,1.63,-9.55,.87,.038,.87,steel);
      d.round(px,1.67,-9.55,.80,.070,.80,'#bd8043');
      d.round(px,1.711,-9.55,.73,.028,.73,'#e5b263');
      for(let k=0;k<14;k++){
        const a=k*2.399, r=.17+.11*Math.sin(k);
        d.round(px+Math.cos(a)*r,1.735,-9.55+Math.sin(a)*r,.089,.024,.089,k%3===j?'#71835c':'#b75236');
      }
    }
    d.box(12.51,1.99,-9.67,.90,.73,.47,'#627579');
    d.box(12.51,2.29,-9.64,.99,.22,.56,navy);
    for(let i=0;i<3;i++){
      const x=12.23+i*.27;
      d.box(x,2.11,-9.41,.17,.19,.038,['#cb7647','#a8ac72','#a15b53'][i]);
      d.round(x,1.95,-9.39,.069,.12,.069,charcoal);
    }
    for(let i=0;i<9;i++){
      const x=13.13+(i%3)*.22,z=-9.39-Math.floor(i/3)*.21;
      d.round(x,1.79,z,.151,.32,.151,ivory);
      d.round(x,1.942,z,.161,.032,.161,'#cf9966');
    }
    for(let i=0;i<4;i++){
      const x=16.48+i*.46;
      d.box(x,1.66,-9.49,.42,.048,.61,ivory);
      for(const dx of [-.074,.074])d.bulb(x+dx,1.735,-9.5,.13,.14,.42,'#deae6e');
      d.bulb(x,1.78,-9.5,.087,.092,.46,'#aa5e41');
      for(let k=0;k<6;k++)d.bulb(x+.018*Math.cos(k),1.824,-9.65+k*.058,.048,.018,.064,'#dcb354',k*.91);
    }
    for(const [i,x] of [8.6,13,17.4].entries()) {
      d.box(x,3.02,-11.05,2.79,1.22,.10,navy);
      d.print(x,3.02,-10.98,2.69,1.13,0,'label',['热食出餐','冷饮甜点','取餐口'][i],'MEMBER CAFÉ',['披萨  /  热狗','冰淇淋  /  果汁','凭小票领取'][i],'#215575');
    }
    for(const [i,x] of lanes.filter((_,index)=>index%2===0).entries()){
      const item=goods[i];d.box(x,1.17,-8.12,.53,.32,.34,i%2?oak:jade);
      d.print(x,1.17,-7.943,.48,.28,0,'pack',item[0],'CLUB SELECTION',item[1],jade,item[3]);
      d.box(x-.28,1.031,-8.67,.51,.035,.17,orange);
    }
  }
  d.finish();
  if(level)return {update(camera,time){
    checkout.update(camera,time);
    selfService(camera,time);
    coldRoom(camera,time);
  }};
  const replenish=warehouseDelivery({...ctx,root});
  return {
    update(camera,time) {
      if(!root.visible) return;
      replenish();portion.visible=time>=readyAt;
      attendant.userData.face(camera,.16*Math.sin(time*.81),time,false);
      entrance(camera,time);
    },
    serve(time,toast) {
      if(time<readyAt){toast('试吃员正在分装下一份');return;}
      readyAt=time+8; portion.visible=false;
      toast('尝了一块黄油可颂','外层酥脆，内里带着黄油香。');
    },
    reset(){readyAt=0;portion.visible=true;},
  };
}
