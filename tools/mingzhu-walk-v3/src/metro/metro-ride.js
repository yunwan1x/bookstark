import {landmarkKit} from '../landmarks/landmark-kit.js';
import {interiorFinish} from '../buildings/interior-finishes.js';
import {metroReference,metroColors,metroTerminals} from './drive-metro.js';
import {strapY,strapZ} from './platform-passengers.js';

// A continuous tunnel lining replaces the bright individual lamps at eye
// level. The pattern scrolls without moving geometry through the camera.
export function metroTunnel(T,root){
  const phase={value:0};
  const lining=new T.ShaderMaterial({
    uniforms:{phase},side:T.DoubleSide,
    vertexShader:`
      varying vec2 wall;
      void main(){
        wall=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 wall;
      uniform float phase;
      void main(){
        float light=.5+.5*cos(wall.x*.19634954+phase);
        float rail=1.-smoothstep(.015,.065,abs(wall.y+.52));
        float wash=exp(-2.0*abs(wall.y+.52));
        vec3 concrete=vec3(.011,.017,.024);
        vec3 strip=vec3(.024,.036,.047)*(rail+.32*wash);
        gl_FragColor=vec4(concrete+strip*(.74+.26*light),1.);
        #include <colorspace_fragment>
      }`
  });
  const panel=new T.PlaneGeometry(160,5.1);
  for(const side of [-1,1]){
    const mesh=new T.Mesh(panel,lining);
    mesh.position.set(0,-11.45,side*7.88);
    root.add(mesh);
  }
  return (seconds,direction)=>{phase.value=(seconds*22%32)*Math.PI/16*direction;};
}

export const line4Colors={sign:'#8a491d',display:'#eca267',paint:0xe96a24};
// One reusable fleet factory for every enabled service. Keep line colour
// separate from evidence about the actual vehicle and lazily allocate shells.
export function metroFleetRegistry(make, palette={}){
 const caches=new Map();
 function activate(line){
  const id=String(line);
  if(!caches.has(id)){
   const fallback=metroColors[id];
   const paint=Object.hasOwn(palette,id)?palette[id]:fallback?parseInt(fallback.slice(1),16):undefined;
   caches.set(id,make(paint));
  }
  for(const fleet of caches.values())for(const car of fleet)car.root.visible=false;
  return caches.get(id);
 }
 return {activate,get:line=>caches.get(String(line))??[]};
}
// Ordinary D1 arrival sets a fallback, not an explicit exit preference.
export function metroGroundExit(station, walked, entryDefault) {
  if(!walked) return null;
  const selected=station.exit;
  const walkedB=walked==='metroB'&&Number(station.line)===7&&station.name==='明珠广场'&&
    !station.aboard&&!station.viaLift&&entryDefault&&(selected==='metro'||selected==='metroD1');
  return walkedB?walked:selected??(walked==='metroD1'?'metro':walked);
}

const standardLevels=['B1','B2'],southLevels={1:['B2','B3'],4:['B2','B4'],5:['B2','B3']};
export const metroLevels=(stop,line)=>stop?.surface==='southRailMetro'?(southLevels[line]??standardLevels):standardLevels;

const pitch=17.6,inner=.91;
const benches=[[-8.38,-6.86],[-5.13,-2.87],[-1.13,1.13],[2.87,5.13],[6.86,8.38]];
const coachOf=x=>Math.floor((x+52.8)/pitch)*pitch-44;

export function metroSeat(x,z,train,reserved=[]){
  if(!train||Math.abs(z)<.36)return null;
  const side=Math.sign(z),coach=coachOf(x),local=x-coach;
  const occupied=train.children.filter(o=>o.visible&&o.userData.metroSeat);
  let best=null,range=.82;
  for(const [from,to] of benches){
    const places=Math.max(1,Math.floor((to-from)/.48));
    for(let i=0;i<places;i++){
      const candidate=coach+from+(to-from)*(i+.5)/places;
      const distance=Math.abs(local-(candidate-coach));
      if(distance>=range||Math.abs(candidate)>51.1)continue;
      if(occupied.some(o=>Math.abs(o.position.x-candidate)<.56&&o.position.z*side>.58)||
         reserved.some(p=>Math.abs(p.x-candidate)<.56&&p.z*side>.58))continue;
      range=distance;best={x:candidate,z:side*inner,yaw:side>0?Math.PI:0};
    }
  }
  return best;
}

const cabinAtlases=new WeakMap();
function cabinSigns(T){
  if(cabinAtlases.has(T))return cabinAtlases.get(T);
  const canvas=document.createElement('canvas');canvas.width=768;canvas.height=128;
  const g=canvas.getContext('2d');g.textAlign='center';
  const decals=[
    ['优先座','老幼病残孕','#365d59','#f0f2e9'],
    ['当心','夹手','#ead49a','#4b4035'],
    ['紧急对讲','按键呼叫','#93574d','#fbf5e9'],
  ];
  decals.forEach(([title,sub,color,ink],index)=>{
    const x=index*256;
    g.fillStyle=color;g.fillRect(x,0,256,128);
    g.strokeStyle=ink;g.lineWidth=4;g.strokeRect(x+9,9,238,110);
    g.fillStyle=ink;g.font='bold 44px sans-serif';g.fillText(title,x+128,61,218);
    g.font='28px sans-serif';g.fillText(sub,x+128,100,218);
  });
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
  const material=new T.MeshBasicMaterial({map:texture,toneMapped:false});
  const panels=decals.map((_,i)=>{
    const g=new T.PlaneGeometry(1,1),uv=g.attributes.uv;
    for(let j=0;j<uv.count;j++)uv.setX(j,(i*256+3+250*uv.getX(j))/768);
    return g;
  });
  const signs={panels,material};cabinAtlases.set(T,signs);return signs;
}

// CRRC Puzhen's Line 7 B2 interior and the onboard PIS supplier's photos:
// https://www.crrcgc.cc/pz/2026-07/06/article_2026070615294927968.html
// https://missiongroup.com.cn/detail.aspx?id=200
// The supplier specifies 8 wireless zones and 24 USB ports per car. The
// grouping, dimensions and side of each bench are approximations, fitted to
// the existing game door pitch. Keep all additions outside the sliding leaves.
function lineSevenFurniture({box,cyl},x,side){
  const yellow='#eeba40',silver='#b5bfc2',ink='#293335';
  for(const door of [-6,-2,2,6]){
    const seat=x+door-.764,z=side*.863;
    box(seat,1.036,side*1.047,.046,.454,.304,'#f4f2e5');
    box(seat,1.036,side*.889,.056,.464,.034,yellow);
    // Slightly raised charging shelf with a contrasting induction target.
    box(seat,.835,z,.162,.059,.256,ink);
    cyl(seat,.866,z,.104,.003,.104,yellow);
    cyl(seat,.868,z,.084,.003,.084,ink);
    for(const dx of [-.046,0,.046])box(seat+dx,.837,side*.733,.024,.011,.006,'#acdde6');
    for(const edge of [-1,1]){
      box(x+door+edge*.683,1.101,side*1.253,.037,2.023,.012,yellow);
    }
  }
  // Ribbed gangway surround, dark fascia and silver frame on both ends.
  const end=x+side*8.51;
  box(end,2.241,0,.091,.322,1.691,ink);
  box(end,2.078,0,.087,.013,1.67,silver);
  for(const edge of [-1,1]){
    box(end,1.124,edge*.795,.074,1.989,.107,'#eef0e7');
    for(let i=0;i<4;i++)box(end+side*(.069+.046*i),1.133,edge*.724,.026,2.083,.048,'#5b6368');
  }
}

// Line 4: six-car B2, orange/white exterior and interior photograph (CRRC).
// https://www.crrcgc.cc/pz/2024-06/12/article_2024061216501381819.html
// First delivery: 6 priority places per car; USB at the ends (China News).
// https://www.apdnews.com/post/bcdf3d7
// The exact seats, sockets and dimensions are fitted to the game's shorter
// shells, not a surveyed vehicle. One static batch for the whole formation.
function lineFourCabin(T,materials,root){
  const group=new T.Group();group.name='4号线 · 活力橙 · 爱心座与车端充电';root.add(group);
  const {box,finish}=landmarkKit(T,materials,group,()=>0);
  const orange='#ef732d',silver='#a8b3b9',white='#f3f4ee',doors=[-6,-2,2,6];
  for(let i=0;i<6;i++)for(const side of [-1,1]){
    const x=(i-2.5)*pitch;
    // Mirror the aisle-facing end seats across the centreline. Align each
    // coloured seat with an actual metroSeat() slot, not with a gangway.
    for(const [lo,hi] of benches.slice(1,-1)){
      const step=(hi-lo)/Math.floor((hi-lo)/.48);
      const seat=x+(side>0?lo+step/2:hi-step/2);
      box(seat,.577,side*.935,step-.028,.017,.38,orange);
      box(seat,.507,side*.746,step-.028,.147,.018,orange);
      box(seat,.785,side*1.083,step-.028,.406,.022,orange);
    }
    for(const door of doors)for(const edge of [-1,1]){
      const at=x+door+edge*.738;
      box(at,.739,side*.974,.058,.574,.466,orange);
      box(at,1.058,side*1.061,.052,.092,.292,white);
      box(at,1.326,side*.759,.035,1.135,.036,silver);
      box(at,1.874,side*1.012,.034,.042,.53,silver);
    }
    // Match the existing loop supports exactly, leaving their grip points free.
    for(let u=-7.5;u<8;u+=.63)if(doors.every(d=>Math.abs(u-d)>=.78)){
      box(x+u,(2.32+strapY+.095)/2,side*strapZ,.035,2.32-strapY-.116,.045,orange);
    }
    for(const mid of [-7.64,-4,0,4,7.64]){
      box(x+mid,.675,side*1.408,Math.abs(mid)>6?1.97:2.69,.034,.014,orange);
    }
    // Ports sit on the existing gangway wall, not across the central aisle.
    const end=x+side*(i===(side>0?5:0)?8.708:8.588);
    box(end,1.146,.964,.036,.196,.17,white);
    box(end-side*.021,1.146,.964,.016,.12,.117,'#303d42');
    for(const z of [.94,.988])box(end-side*.031,1.146,z,.008,.015,.032,silver);
  }
  finish();
  // Seat materials are cached across fleets. Replace the two references on
  // this train only, never recolour the shared material used on Lines 1–3.
  const seats=root.children.filter(o=>o.material?.userData?.finish==='seatWeave');
  const originals=seats.map(o=>o.material),shell=interiorFinish(T,'powderCoat',0xcdd3d1);
  return visible=>{
    group.visible=visible;
    seats.forEach((o,i)=>{o.material=visible?shell:originals[i];});
  };
}

function cabinFixtures(T,materials,root,lineSeven){
  const {panels,material}=cabinSigns(T),pose=new T.Object3D();
  const group=new T.Group();group.name='地铁车厢 · 车门与便民标识';root.add(group);
  const meshes=['车厢优先座标识','地铁车门防夹警示','车厢紧急对讲标识'].map((name,i)=>{
    const mesh=new T.InstancedMesh(panels[i],material,i===1?48:12);
    mesh.name=name;group.add(mesh);return mesh;
  });
  const counts=[0,0,0],kit=landmarkKit(T,materials,group,()=>0);
  const brushed=interiorFinish(T,'ribbedMetal'),plate=interiorFinish(T,'powderCoat');
  for(let coach=0;coach<6;coach++)for(const side of [-1,1]){
    const x=(coach-2.5)*pitch,yaw=side>0?Math.PI:0;
    if(lineSeven)lineSevenFurniture(kit,x,side);
    const face=(type,at,h,z,width,height)=>{
      pose.position.set(x+at,h,side*z);pose.rotation.set(0,yaw,0);pose.scale.set(width,height,1);
      pose.updateMatrix();meshes[type].setMatrixAt(counts[type]++,pose.matrix);
    };
    face(0,-.04,1.847,1.259,.76,.182);
    for(const door of [-6,-2,2,6]){
      face(1,door+.699,1.31,1.248,.105,.181);
      kit.finishBox(brushed,x+door,.094,side*1.236,1.18,.017,.149,'#a9b5ac');
    }
    const button=x+2.86;
    kit.finishBox(plate,button,1.15,side*1.239,.204,.266,.061,'#5b6966');
    kit.box(button,1.177,side*1.201,.123,.051,.023,'#87968b');
    kit.box(button,1.091,side*1.199,.063,.062,.025,'#b56853');
    face(2,2.86,1.339,1.228,.226,.109);
  }
  meshes.forEach(mesh=>mesh.computeBoundingSphere());kit.finish();
}

export function metroPassenger(notify,chime){
  let route=[],line=0,station=0,direction=1,active=false,arrived=false,speed=0,next=0;
  let target=null,noticed=-1;
  function reset(){
    active=false;target=null;noticed=-1;speed=0;
  }
  function update(ride){
    if(!ride){reset();return;}
    ({route,line,station,direction,arrived,next}=ride);
    speed=ride.moving?18*Math.sin(Math.PI*Math.max(0,Math.min(1,ride.progress)))**.55:0;
    active=true;
    if(arrived&&noticed!==station){
      noticed=station;chime();
      if(target===station){
        target=null;notify('到达 '+route[station].name,'站台侧车门已开。可以准备下车。');
      }
    }
    if(target!==null&&(target-station)*direction<0)target=null;
  }
  const reachable=id=>Number.isInteger(id)&&active&&id>=0&&id<route.length&&(id-station)*direction>0;
  return {update,reset,get active(){return active;},get name(){return line+' 号线地铁';},
    get stops(){return route.map((stop,id)=>({name:stop.name,id}));},
    get status(){return {stop:arrived?station:-1,next:arrived?Math.min(route.length-1,Math.max(0,station+direction)):next,requestedStop:target};},
    get sound(){return active?{kind:'metro',speed}:null;},
    canReserve:reachable,
    reserve(id){
      if(!reachable(id))return false;
      target=target===id?null:id;return true;
    }};
}

// One atlas for 24 side displays and both sets of six end monitors. The
// reference diagram must not advertise off-map transfers as playable stops.
function lineSevenScreens(T,root){
  const canvas=document.createElement('canvas');canvas.width=960;canvas.height=256;
  const g=canvas.getContext('2d'),texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
  const mat=new T.MeshBasicMaterial({map:texture,toneMapped:false});
  const pose=new T.Object3D();
  function screens(name,count,x,y,w,h){
    const geom=new T.PlaneGeometry(1,1),uv=geom.attributes.uv;
    for(let i=0;i<uv.count;i++)uv.setXY(i,(x+2+(w-4)*uv.getX(i))/960,1-(y+2+(h-4)*(1-uv.getY(i)))/256);
    const mesh=new T.InstancedMesh(geom,mat,count);
    mesh.name=name;root.add(mesh);return mesh;
  }
  const sidePanel=screens('车厢动态到站屏',24,0,0,960,168);
  const ends=[screens('车端辅助屏 · 负向',6,0,168,480,88),screens('车端辅助屏 · 正向',6,480,168,480,88)];
  let index=0;
  for(let i=0;i<6;i++)for(const side of [-1,1]){
    const x=(i-2.5)*pitch;
    for(const offset of [-4,4]){
      pose.position.set(x+offset,2.081,side*1.251);
      pose.rotation.set(0,side>0?Math.PI:0,0);pose.scale.set(2.262,.396,1);
      pose.updateMatrix();sidePanel.setMatrixAt(index++,pose.matrix);
    }
    pose.position.set(x+side*8.456,2.242,0);
    pose.rotation.set(0,-side*Math.PI/2,0);pose.scale.set(1.506,.264,1);
    pose.updateMatrix();ends[Number(side>0)].setMatrixAt(i,pose.matrix);
  }
  for(const mesh of [sidePanel,...ends])mesh.computeBoundingSphere();
  const route=metroReference[7],ink='#122d37',gold='#ecb72b';
  function text(label,x,y,size,width,color=ink){
    g.fillStyle=color;g.font='bold '+size+'px sans-serif';g.fillText(label,x,y,width);
  }
  g.textAlign='center';g.textBaseline='middle';
  let last='';
  return (line,stops,current,next,moving,open,direction=Math.sign(next-current)||1)=>{
    const key=[current,next,moving,open,direction].join('/');
    if(last===key)return;last=key;
    const closedEnd=!stops[next]||next===current;
    const name=stops[open||closedEnd?current:next].name;
    const status=open?'本站':closedEnd?'本段终点':'下一站';
    g.fillStyle=ink;g.fillRect(0,0,960,256);
    g.fillStyle='#f3f8f4';g.fillRect(7,7,946,154);
    g.fillStyle=gold;g.fillRect(7,7,110,51);
    text('7 号线',62,34,29,90);text(status,186,34,24,108);
    text(name,387,34,39,278);text('往 '+route.at(direction>0?-1:0)+' 方向',678,34,22,246);
    text('运营线网示意',877,34,17,133,'#476778');
    g.fillStyle=gold;g.fillRect(46,104,868,7);
    route.forEach((stop,i)=>{
      const x=46+i*868/(route.length-1),active=stop===name;
      const transfer=stop==='繁华大道'?3:stop==='紫庐'?1:0;
      const color=transfer?metroColors[transfer]:active?'#bc521c':'#987324';
      g.beginPath();g.arc(x,107,transfer?13:active?10:6,0,Math.PI*2);g.fillStyle=color;g.fill();
      if(transfer)text(transfer,x,108,18,20,'white');
      text(stop,x,i%2?140:77,active?24:20,Math.min(119,2*Math.min(x,960-x)-16),active?'#b34f15':ink);
    });
    // The game opens the platform doors on local -direction Z. The same
    // platform is on opposite sides when facing the two ends of the car.
    for(const side of [-1,1]){
      const x=side===1?480:0,left=side===direction;
      text(status,x+65,212,28,108,'#85d4ec');
      text(name,x+235,212,47,215,'#f9f6e7');
      text(open?(left?'← 开门':'开门 →'):moving?'行驶中':closedEnd?'终点':'即将发车',x+409,212,27,116,'#8be2ac');
    }
    texture.needsUpdate=true;
  };
}

export function metroDisplay(T,materials,root){
  // Only the Line 7 fleet is built with the overhead door diagrams in Hge.
  const lineSeven=!!root.getObjectByName('车门上方线路图屏');
  cabinFixtures(T,materials,root,lineSeven);
  if(lineSeven)return lineSevenScreens(T,root);
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=128;
  const ctx=canvas.getContext('2d'),texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;
  const mat=new T.MeshBasicMaterial({map:texture,toneMapped:false});
  const panel=new T.InstancedMesh(materials.panel,mat,24),pose=new T.Object3D();
  panel.name='车厢动态到站屏';root.add(panel);
  let index=0,last='';
  for(let i=0;i<6;i++)for(const side of [-1,1])for(const offset of [-3.15,3.15]){
    pose.position.set((i-2.5)*17.6+offset,2.17,side*1.231);
    pose.rotation.set(0,side===1?Math.PI:0,0);pose.scale.set(1.78,.352,1);
    pose.updateMatrix();panel.setMatrixAt(index++,pose.matrix);
  }
  panel.computeBoundingSphere();
  let showFour;
  return (line,stops,current,next,moving,open,direction=Math.sign(next-current)||1)=>{
    const key=[line,current,next,moving,open,direction].join(',');
    if(key===last)return;last=key;
    if(line===4&&!showFour)showFour=lineFourCabin(T,materials,root);
    showFour?.(line===4);
    const lineColor=metroColors[line]??'#4e7b63';
    ctx.fillStyle='#1b292e';ctx.fillRect(0,0,512,128);
    ctx.fillStyle=lineColor;ctx.fillRect(0,0,127,128);
    ctx.fillStyle='#f3eee0';ctx.font='bold 26px sans-serif';ctx.fillText(line+' 号线',14,line===4?55:70,107);
    if(line===4){
      const destination=metroTerminals(line,stops,[]).at(direction>0?-1:0);
      ctx.font='20px sans-serif';ctx.fillText(destination?'往 '+destination:'区间车',12,94,104);
    }
    const upcoming=next===current?current+direction:next;
    const station=open?stops[current]:stops[upcoming]??stops[current];
    ctx.fillStyle='#f6e4ad';ctx.font='bold 35px sans-serif';ctx.fillText(station.name,151,93,343);
    ctx.fillStyle='#b5ccbf';ctx.font='22px sans-serif';
    ctx.fillText(open?'已到站　站台侧开门':!stops[upcoming]?'本段终点':moving?'下一站':'即将发车　下一站',151,39,344);
    texture.needsUpdate=true;
  };
}
