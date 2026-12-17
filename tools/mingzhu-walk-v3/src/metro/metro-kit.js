import {metroNetwork,metroColors} from './drive-metro.js';
import {metroLevels} from './metro-ride.js';
import {interiorFinish,interiorLight} from '../buildings/interior-finishes.js';
import {landmarkKit} from '../landmarks/landmark-kit.js';
import {seedOf} from '../core/city-simulation.js';

// Geometry, line identity and exit IDs come from the playable network.
// Profiles affect finishes, canopy fins, the concourse ceiling and the signs.
const lines={
 1:['ribbon','#b44850','#d4b898','steel'],
 2:['grid','#3879b3','#9bc6d0','acoustic'],
 3:['book','#247861','#d2ae76','wood'],
 4:['wave','#da763c','#75b9c5','steel'],
 7:['fan','#d6a436','#edce88','powderCoat']
};
// Lines without a researched theme reuse a neutral shell, not another
// line's architectural identity. Line-colour wayfinding remains separate.
const neutral=['grid','#667a78','#c6d3d0','acoustic'];
const special={
 '天鹅湖':['lake','#24568b','#8accdc','steel'],
 '明珠广场':['prism','#2c7589','#ffc684','powderCoat'],
 '图书馆':['book','#3a6154','#dca768','wood'],
 '工大翡翠湖校区':['book','#347666','#c8bc89','wood'],
 '合肥南站':['arch','#405a6f','#aac4ce','steel']
};
export function stationProfile(line,name){
 const seed=seedOf(line+'/'+name),[mode,base,accent,finish]=special[name]??lines[line]??neutral;
 return {seed,mode,base,accent,finish,line,name,color:metroColors[line]??'#53636a',pitch:2.1+seed%4*.18,slats:3+(seed>>>4)%3};
}
function exitName(title){
 const text=title.replace(/\s/g,'');
 return text.match(/([A-Z]\d*|\d+)号?口/)?.[1]??(text.split('·').pop().replace(/\d+号线|出入口|入口/g,'')||'地面');
}
function positionText(door,site){
 if(!site)return '';
 const dx=site.x-door.x,dz=site.z-door.z,along=dx*door.sin+dz*door.cos,side=dx*door.cos-dz*door.sin;
 const dir=Math.abs(side)>Math.abs(along)?side<0?'右侧':'左侧':along>0?'前方':'身后';
 return dir+'约 '+Math.round(Math.hypot(dx,dz))+' m';
}
// Use the offset from the centre of the exits to estimate the underground
// approach. Lengths are game metres. Never randomise a surveyed street pose.
function accessPlan(p,doors){
 const {sin,cos,station}=p,dx=station.coords[0]-p.x,dz=station.coords[1]-p.z;
 const seed=seedOf(p.name+'/'+p.key),cross=dx*cos-dz*sin,along=dx*sin+dz*cos;
 // This is a game-layout choice, not a real accessibility or exit claim.
 const lift=doors.length>2&&doors.at(-1)===p;
 const width=lift?6.14:station.lines.length>1||seed%3===0?5.8:4.24;
 const length=Math.min(9,Math.max(5.7,p.span-p.depth||6.1+seed%3));
 const bends=Math.abs(cross)>9?(along<0||along>37?2:1):along<-6?2:0;
 const first=cross>0?1:cross<0?-1:seed%2?1:-1;
 const clamp=(n,l,h)=>Math.max(l,Math.min(n,h));
 const runs=[Math.round(clamp(Math.abs(along)*.45+5+seed%6,6,28))],turns=[];
 if(bends){
  turns.push(first);runs.push(Math.round(clamp(Math.abs(cross)*.52,7,26)));
  if(bends===2){
   turns.push(along<0?first:-first);runs.push(7+(seed>>>3)%12);
   // A third change of direction in the longest approaches. Keep two
   // nonadjacent legs at least one full passage width apart.
   if(runs[1]>=18&&runs[0]>=13&&seed%3===0){
    const last=Math.floor(runs[1]*.43);
    runs[1]-=last;turns.push(-turns[1]);runs.push(last);
   }
  }
 }
 const drop=p.level==='B3'?15:p.level==='B2'?10:6;
 return {lift,shift:lift?-1.01:width>5?-.72:0,width,length,turns,runs,drop,walk:runs.reduce((a,b)=>a+b,0)};
}
function pavilion(T,m,kit,p,glass){
 const {profile:q,access:{width:w,length:l,lift}}=p;
 const metal=interiorFinish(T,'canopyMetal'),steel=interiorFinish(T,'steel'),lamp=interiorLight(T);
 const b=kit.finishBox,edge=w/2-.09,cap=q.seed%2?'#425867':'#304750';
 const granite=interiorFinish(T,'outdoorPavers');
 const trim=q.mode==='prism'?'#edbd75':q.color;
 b(granite,0,-.1,-l/2,w,.22,l,'#c8ced0');
 const bays=Math.ceil(l/2),arch=['wave','lake','arch','fan'].includes(q.mode);
 for(const side of [-1,1]){
  const x=side*edge;
  b(metal,x,.28,-l/2,.19,.52,l,'#77868a');
  b(glass,x,1.73,-l/2,.036,2.46,l,'#a0d5dc');
  b(steel,x,1.08,-l/2,.073,.047,l,'#bfd6dc');
  b(metal,x,1.17,-l/2,.051,.084,l,trim);
  for(let i=0;i<=bays;i++){
   const z=-.09-(l-.18)*i/bays;
   b(metal,x,1.58,z,.141,3.08,.147,cap);
   b(steel,x-side*.075,2.89,z,.13,.42,.14,'#aac3cb',0,0,side*.46);
  }
  b(lamp,x*.71,2.98,-l/2,.073,.037,l-.21,'#fff6d9');
 }
 const count=arch?8:2;
 for(let j=0;j<count;j++){
  const a=(j+.5)/count-.5,h=arch?.33*(1-4*a*a):.12*(1-2*Math.abs(a));
  const angle=arch?Math.atan(-2.64*a/w):Math.sign(-a)*.24/w;
  b(metal,a*w,3.17+h,-l/2,w/count+.056,.20,l+.29,cap,0,0,angle);
  b(steel,a*w,3.115+h,-l/2,w/count+.06,.078,l+.32,'#b3ced0',0,0,angle);
 }
 b(glass,0,1.51,-l+.052,w-.27,3,.075,'#7db3c0');
 {
  for(const u of [-1,0,1])b(steel,u*w*.242,1.5,-l+.05,.062,3,.11,'#a9bcc5');
  b(metal,0,.43,-l+.13,w-.16,.86,.13,cap);
  b(metal,0,1.15,-l+.102,w-.16,.085,.095,trim);
  b(metal,0,2.12,-l+.107,w-.27,.59,.125,cap);
  kit.face(lift?-1.09:0,2.12,-l+.178,lift?3.62:w-.31,.55,(g,W,H)=>{
   g.scale(W/810,H/124);g.fillStyle='#18313a';g.fillRect(0,0,810,124);
   g.fillStyle='#ffd071';g.textBaseline='middle';g.font='bold 70px sans-serif';g.fillText('↘',21,58);
   g.fillStyle='#f6f3e8';g.font='bold 47px sans-serif';g.fillText('乘车   '+p.level+'  站厅',106,61,330);
   g.textAlign='right';g.font='35px sans-serif';g.fillStyle='#c5e8df';g.fillText('通道  '+p.access.walk+' m',768,61);
  },0,true,512);
 }
 b(granite,0,-.125,.68,w,.09,1.42,'#b8c0bd',0,.135);
 b(metal,0,2.75,0,w+.035,.66,.23,'#182e39');
 b(metal,0,3.084,.106,w+.12,.054,.062,trim);
 b(lamp,0,2.402,-.12,w-.24,.033,.08,'#fff5dc');
 if(lift){
  const u=1.85;
  b(metal,u,1.45,-2.34,2.14,2.91,2.38,cap);
  for(const s of [-1,1]){
   b(steel,u+s*.403,1.15,-1.104,.792,2.28,.11,'#cfdbdd');
   b(metal,u+s*.403,1.04,-1.042,.792,.055,.013,q.color);
   b(lamp,u+s*.819,1.16,-1.11,.018,2.22,.065,'#fff3c8');
  }
  b(metal,u+.946,1.16,-1.139,.15,.43,.052,'#102533');
  b(lamp,u+.946,1.20,-1.094,.054,.065,.026,'#85f4b5');
  kit.face(u,2.51,-1.126,1.88,.35,(g,W,H)=>{
   g.fillStyle='#122b33';g.fillRect(0,0,W,H);
   g.fillStyle='#ffdc91';g.textAlign='center';g.textBaseline='middle';
   g.font='bold '+H*.53+'px sans-serif';g.fillText('↕ 无障碍直梯',W/2,H*.5,W*.93);
  },0,true,384);
 }
 {
  // Combs, rubber handrails and a landing that meets the street; the
  // moving descent below grade is drawn only for the active traveller.
  const shift=p.access.shift;
  for(const s of [-1,1]){
   const x=shift+s*.802;
   b(steel,x,.04,-1.55,1.36,.041,1.44,'#9ca6aa');
   for(let j=0;j<11;j++){
    const z=-2.42-j*.302;
    b(steel,x,.04-j*.05,z,1.32,.09,.297,'#636d74');
    b(metal,x,.093-j*.05,z+.138,1.285,.014,.024,'#ffd465');
   }
   b(lamp,x,.07,-1.98,1.22,.027,.053,'#f6cf62');
  }
  for(const x of [shift-1.58,shift,shift+1.58]){
   b(steel,x,.23,-2.94,.226,.39,3.95,'#a1adb3');
   b(glass,x,.68,-2.94,.1,.55,3.84,'#79adb2');
   b(metal,x,.979,-2.9,.137,.088,3.91,'#222930');
   b(metal,x,.735,-1.01,.143,.55,.12,'#222930',0,.23);
   b(lamp,x,.349,-.957,.078,.068,.038,x>shift?'#ff8c71':'#85f0af');
  }
  if(w>5&&!lift){
   for(let i=0;i<7;i++)b(granite,1.83,.041-i*.06,-1.47-i*.41,1.53,.116,.407,'#c9c4bc');
   kit.rod(2.55,.95,-1,2.55,.68,-4.4,.075,'#b9bdc0');
  }
 }
 for(let i=-5;i<=5;i++)b(metal,i*.185,.025,-.36,.117,.024,.33,'#eac161');
}

export function stationSystem(T,world,m,ground,routes,portals,select,cycles,buses,solid){
 const glass=new T.MeshStandardMaterial({color:0xffffff,transparent:true,opacity:.34,depthWrite:false,side:T.DoubleSide,roughness:.2});
 const network=metroNetwork(routes,portals),byKey=new Map(),halls=new Map(),active=new Map();
 const titles=new Map(Array.from(select.options,o=>[o.value,o.textContent]));
 for(const p of portals){
  const station=network.stations.get(p.name),profile=stationProfile(p.line,p.name);
  const label=exitName(titles.get(p.key)??p.name);
  const local=cycles.sites.find(s=>s.anchor===p.key);
  const gap=b=>Math.hypot(p.x-b.spawn[0],p.z-b.spawn[1]);
  const bus=buses.filter(b=>gap(b)<105).sort((a,b)=>gap(a)-gap(b))[0];
  const info={...p,station,profile,label,level:metroLevels(routes[p.line].stops[p.index],p.line)[0],
   local,bus,parking:positionText(p,local),distance:local?Math.round(Math.hypot(local.x-p.x,local.z-p.z)):null};
  byKey.set(p.key,info);
  if(!halls.has(p.name))halls.set(p.name,[]);
  halls.get(p.name).push(info);
 }
 for(const p of byKey.values()){
  p.access=accessPlan(p,halls.get(p.name));
  const {length:l,width:w}=p.access;
  const post=(x,z,halfW,halfD)=>solid(p.x+(p.depth+z)*p.sin-x*p.cos,p.z+(p.depth+z)*p.cos+x*p.sin,halfW,halfD,3.12,p.yaw);
  for(const s of [-1,1])post(s*(w/2-.09),l/2,.096,l/2);
  const front=1.06;
  post(0,(front+l)/2,w/2-.16,(l-front)/2);
 }
 function guide(name,defaults){
  const list=halls.get(name);if(!list)return defaults;
  return list.map(p=>{
   const original=defaults.find(d=>d.key===p.key||d.key==='metroD1'&&p.key==='metro'||d.label===p.label);
   const pickup=p.local?'共享骑行区约 '+p.distance+' 米':'';
   const bus=p.bus?'公交站约 '+Math.round(Math.hypot(p.bus.spawn[0]-p.x,p.bus.spawn[1]-p.z))+' 米':'';
   const connections=[pickup,bus].filter(Boolean).join(' · ');
   return {...original,label:p.label,key:p.key,destination:original?.destination??p.station.title+' · '+(p.label.length>3?p.label:p.label+'口'),
    hint:[(p.access.lift?'扶梯及直梯':'扶梯')+' · 通道 '+p.access.walk+' m',connections].filter(Boolean).join(' · '),
    detail:[original?.detail,connections,'回到站厅出口可从此口出站。'].filter(Boolean).join(' ')};
  });
 }
 // A separate, cullable entrance for each nearby exit, even across the
 // same intersection. Release unique canvases and instance buffers on exit.
 function street(p){
  const {profile:q,station}=p,group=new T.Group(),kit=landmarkKit(T,m,group,()=>0);
  group.name=(p.access.lift?'扶梯和直梯':'地面扶梯')+' · '+p.key;
  const d=p.depth,x=p.x+p.sin*d,z=p.z+p.cos*d;
  group.position.set(x,ground(x,z)+.198,z);group.rotation.y=p.yaw+Math.PI;
  pavilion(T,m,kit,p,glass);
  kit.face(0,2.75,.125,p.access.width-.07,.63,(g,w,h)=>{
   g.scale(w/840,h/160);g.fillStyle='#142832';g.fillRect(0,0,840,160);
   g.fillStyle=q.color;g.fillRect(0,0,840,8);
   g.textBaseline='middle';g.textAlign='center';
   let u=12;
   for(const id of station.lines){
    g.fillStyle=metroColors[id];g.fillRect(u,23,86,81);
    g.fillStyle='#fff';g.font='bold 64px sans-serif';g.fillText(id,u+43,64);u+=92;
   }
   g.textAlign='left';g.font='bold 64px sans-serif';g.fillStyle='#fff';g.fillText(station.title,u+12,65,647-u);
   g.fillStyle='#ffd174';g.font='bold 61px sans-serif';g.textAlign='right';g.fillText(p.label.replace(p.name,''),819,65,150);
   g.textAlign='left';g.font='30px sans-serif';g.fillStyle='#e2ede9';
   g.fillText((p.access.lift?'↘  扶梯  ↕  直梯    ':'↘  自动扶梯    ')+p.level+'  站厅',16,130,350);
   g.textAlign='right';g.fillStyle='#98dfcb';g.fillText(p.parking?'共享骑行  '+p.parking:'合肥轨道交通',819,130,427);
  },0,true,768);
  kit.finish();world.add(group);return group;
 }
 let lastX=Infinity,lastZ=Infinity,hidden;
 function update(x,z,overview){
  if(overview===hidden&&(hidden||Math.hypot(x-lastX,z-lastZ)<3))return;
  lastX=x;lastZ=z;hidden=overview;
  for(const [key,p] of byKey){
   const dist=Math.hypot(p.x-x,p.z-z);
   if(!overview&&dist<185&&!active.has(key))active.set(key,street(p));
   const g=active.get(key);
   if(!g)continue;
   g.visible=!overview&&dist<209;
   if(dist>245){
    world.remove(g);active.delete(key);
    for(const o of g.children)if(o.isInstancedMesh)o.dispose();
    else {o.material.map.dispose();o.material.dispose();}
   }
  }
 }
 return {network,byKey,guide,halls,active,update};
}
