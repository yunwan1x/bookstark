// Fixed case geometry is shared; each original caller still owns its pose,
// luggage state and collision. Compare the old exact primitive order and the
// actual Three instancing buffers using the production stock geometries.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {test} from 'node:test';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {landmarkKit} from '../src/landmarks/landmark-kit.js';
import {rollingCase,model} from '../src/gameplay/daily-life.js';
import {suitcase,airportGates} from '../src/airport/airport-boarding.js';
import {pathLine} from '../src/landmarks/parks/feicui-lake.js';
import {claims,claimPose} from '../src/airport/terminal-fitout.js';
import {pivot} from '../src/landmarks/hub-kit.js';

const wd=fileURLToPath(new URL('../',import.meta.url));
const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
const rev=process.env.MZ_LUGGAGE_BASE;
const old=file=>rev?execFileSync('git',['show',rev+':tools/mingzhu-walk-v3/'+file],{cwd:wd,encoding:'utf8'}):read(file);
const cut=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i+a.length);assert(i>=0&&j>i,a);return s.slice(i,j);};
const daily='src/gameplay/daily-life.js',boarding='src/airport/airport-boarding.js',south='src/landmarks/south/south-concourse.js';
const materials={unit:new T.BoxGeometry(1,1,1),ball:new T.SphereGeometry(.5,10,6),
  round:new T.CylinderGeometry(.5,.5,1,12),shape:new T.MeshStandardMaterial()};
const steel=new T.MeshStandardMaterial({roughness:.38,metalness:.5});
const flat=()=>0,grade=(x,z)=>.61*Math.sin(x*.07)-.012*z;
const sha=a=>createHash('sha256').update(a).digest('hex');
const buf=a=>sha(Buffer.from(a.buffer,a.byteOffset,a.byteLength));
const snapshot=root=>{
 root.updateMatrixWorld(true);const nodes=[];
 root.traverse(n=>{
  const row={type:n.type,name:n.name,visible:n.visible,world:n.matrixWorld.toArray()};
  if(n.isInstancedMesh)Object.assign(row,{count:n.count,geometry:n.geometry.type,color:buf(n.instanceColor.array),
   matrix:buf(n.instanceMatrix.array),geometryPosition:buf(n.geometry.attributes.position.array),
   geometryIndex:buf(n.geometry.index.array),mat:n.material===steel?'steel':'shape',shadow:[n.castShadow,n.receiveShadow],
   bound:[...n.boundingSphere.center.toArray(),n.boundingSphere.radius],triangles:n.count*n.geometry.index.count/3});
  nodes.push(row);
 });
 return nodes;
};
function draw(fn,ground=flat){
 const root=new T.Group(),solids=[],raw=[],k=landmarkKit(T,materials,root,ground,(...a)=>solids.push(a));
 for(const name of ['box','ball','finishBox','cyl']){
  const call=k[name];k[name]=(...args)=>{raw.push([name,...args.map(a=>a===steel?'steel':a)]);return call(...args);};
 }
 fn(k);k.finish();return {raw,solids,nodes:snapshot(root)};
}

// Pinned original source recipes keep the test useful without Git history.
function originalStreet(k,color){
 k.box(0,.329,0,.376,.536,.266,color);k.box(0,.062,0,.335,.072,.235,'#454950');
 k.box(0,.606,0,.346,.057,.247,color);
 for(const side of [-1,1]){
  k.box(side*.13,.700,-.094,.022,.285,.025,'#aab2ab');
  for(const z of [-.085,.085])k.ball(side*.141,.048,z,.066,.095,.070,'#303b3f');
  for(const y of [.216,.394])k.box(side*.106,y,.136,.063,.32,.013,'#5a6265');
 }
 k.box(0,.854,-.094,.303,.050,.048,'#3b4548');
}
function originalAirport(k,x,y,z,color,carry=false){
 k.box(x,y+.276,z,.336,.47,.20,color);k.box(x,y+.276,z+.103,.292,.39,.016,color);
 for(const dx of [-.111,.111]){
  k.ball(x+dx,y+.04,z,.07,.076,.087,'#383a3c');
  k.box(x+dx*.63,y+(carry?.66:.53),z,.021,carry?.33:.09,.021,'#a0afb0');
 }
 k.box(x,y+(carry?.834:.57),z,.184,.035,.042,'#354550');
}
function originalSouth(ctx,root,index){
 return model(ctx,root,'旅客拉杆箱',k=>{
  const color=['#697b88','#a36760','#4a575e','#ae946a'][index%4];
  k.box(0,.32,0,.35,.60,.238,color);k.box(0,.62,0,.315,.062,.21,color);
  for(const s of [-1,1]){
   k.box(s*.103,.69,-.078,.027,.28,.027,'#969fa2');
   k.ball(s*.14,.062,.065,.063,.099,.059,'#43494c');
  }
  k.box(0,.83,-.073,.241,.058,.045,'#3c474a');
 });
}
const A=rev?{
 street:new Function(cut(old(daily),'export function rollingCase(','export function actor(').replace('export ','')+';return rollingCase;')(),
 airport:new Function('steel','graphite',cut(old(boarding),'export function suitcase(','export function trolleys(').replace('export ','')+';return suitcase;')('#a0afb0','#354550'),
 south:new Function('model',cut(old(south),'function baggage(','function stairsModel(')+';return baggage;')(model)
}:{street:originalStreet,airport:originalAirport,south:originalSouth};
const buildSouth=new Function('model','rollingCase',cut(read(south),'function baggage(','function stairsModel(')+';return baggage;')(model,rollingCase);

test('all three luggage variants and both airport handle states retain exact emissions and Three buffer identity',()=>{
 for(const color of ['#697b88','#a36760','#4a575e','#ae946a','#758991','#646a63','#566f83'])for(const ground of [flat,grade]){
  const a=draw(k=>A.street(k,color),ground),b=draw(k=>rollingCase(k,color),ground);
  assert.deepEqual(a,b);assert.equal(b.raw.length,14);assert.equal(b.solids.length,0);
  assert.equal(b.nodes.reduce((n,m)=>n+(m.triangles??0),0),520);
  for(const carry of [false,true])for(const [x,y,z] of [[0,0,0],[-.32,.51,-.54],[.39,.51,.17],[24,0,14.48],[-32,7.33,18],[-0,0,-0]]){
   const old=draw(k=>A.airport(k,x,y,z,color,carry),ground),next=draw(k=>suitcase(k,x,y,z,color,carry),ground);
   assert.deepEqual(next,old);assert.equal(next.raw.length,7);assert.equal(next.solids.length,0);
   assert.equal(next.nodes.reduce((n,m)=>n+(m.triangles??0),0),260);
   assert.deepEqual(next.raw.at(-1),['box',x,y+(carry?.834:.57),z,.184,.035,.042,'#354550']);
  }
 }
 for(let i=0;i<14;i++){
  const g=new T.Group(),h=new T.Group();A.south({T,materials},g,i);buildSouth({T,materials},h,i);
  assert.deepEqual(snapshot(h),snapshot(g));assert.equal(h.children[0].children.reduce((n,m)=>n+m.count,0),7);
  assert.equal(snapshot(h).reduce((n,m)=>n+(m.triangles??0),0),260);
 }
});

function callAt(src,needle){
 const start=src.indexOf(needle),open=src.indexOf('(',start);assert(start>=0&&open>=0,needle);
 let depth=0,quote='';
 for(let i=open;i<src.length;i++){
  const c=src[i];
  if(quote){if(c==='\\')i++;else if(c===quote)quote='';continue;}
  if(c==='"'||c==="'"||c==='`'){quote=c;continue;}
  if(c==='(')depth++;
  if(c===')'&&--depth===0)return src.slice(start,i+1);
 }
 throw Error(needle);
}
const streetHosts=[
 ['src/buildings/hotel-lobbies.js','rollingCase(kit',[{}]],
 ['src/landmarks/south/hefei-south.js','rollingCase(k,[',Array.from({length:5},(_,i)=>({i}))],
 ['src/landmarks/south/south-arrivals.js','rollingCase(k,colors',Array.from({length:4},(_,i)=>({i,colors:['#5f6e7e','#9a635c','#627e74','#9b8a68']}))],
 ['src/metro/station-lift.js','rollingCase(caseKit',[{}]],
 ['src/gameplay/dispatch-world.js','rollingCase(k,\'#776969',[{}]],
 ['src/transit/transit-frontage.js','rollingCase(k,colors',Array.from({length:4},(_,slot)=>({slot,colors:['#6c818a','#9d655f','#686877','#777f69']}))],
 ['src/transit/regional-fares.js','rollingCase(p4?',Array.from({length:4},(_,i)=>({p4:!!(i%2),tint:i<2?'#4e6374':'#977460'}))]
];
test('seven original street luggage call sites still work, including P4 metal finish adapter',()=>{
 assert.equal(streetHosts.length,7);
 for(const [file,needle,samples] of streetHosts){
  const src=read(file),expr=callAt(src,needle);if(rev)assert.equal(src,old(file));
  for(const sample of samples){
   const run=drawCase=>draw(k=>new Function('rollingCase','kit','k','caseKit','steel',...Object.keys(sample),expr)(drawCase,k,k,k,steel,...Object.values(sample)));
   const a=run(A.street),b=run(rollingCase);assert.deepEqual(b,a);assert.equal(b.raw.length,14);assert.equal(b.solids.length,0);
   if(sample.p4)assert.equal(b.raw.filter(r=>r[0]==='finishBox').length,10);
  }
 }
});
const actor=(_ctx,root)=>{const group=new T.Group();root.add(group);return {group};};
const no=()=>{};
function southFixture(src,baggage){
 const root=new T.Group(),v={root},crowd={T,materials},upper=4.72;
 const code=cut(src,'  const seated=[[-18.81','  const train=')+cut(src,'  const visitors=','  const railPeople=')+
 'return {seated,visitors};';
 const {seated,visitors}=new Function('v','crowd','actor','baggage','upper','pathLine',code)(v,crowd,actor,baggage,upper,pathLine);
 assert.equal(seated.length,3);assert.equal(visitors.length,11);
 const update=new Function('visitors','seated','surface','p','walk','seatActor','upper','t',
 cut(src,'      for(const {person,bag,path,height,offset,speed}','      railPeople.forEach('));
 const stages=[];
 for(const [mode,p,t] of [['entrance',{x:0,z:30,y:0},0],['entrance',{x:0,z:23,y:0},71],
   ['waiting',{x:0,z:-10,y:upper},111],['waiting',{x:100,z:-20,y:upper},63],['platform',{x:0,z:-54,y:1.22},101],
   ['waiting',{x:0,z:-10,y:upper},208]]){
  update(visitors,seated,mode,p,no,no,upper,t);
  stages.push({bags:[...seated,...visitors].map(({bag})=>snapshot(bag)),visible:[...seated,...visitors].filter(({bag})=>bag.visible).length});
 }
 return {stages,paths:visitors.map(({path,height,offset,speed})=>({length:path.length,height,offset,speed}))};
}
test('all 14 actual south hall/waiting cases retain route pose, point order, tilt, same-luggage visibility and native world buffers',()=>{
 const B=southFixture(read(south),buildSouth),before=southFixture(old(south),A.south);
 assert.deepEqual(B,before);assert.deepEqual(B.stages.map(s=>s.visible),[11,11,14,11,0,14]);
 assert.equal(B.stages[2].bags.length,14);
});

function venue(){
 const root=new T.Group(),kits=[];
 return {root,T,kit(g=root){const k=landmarkKit(T,materials,g,flat);kits.push(k);return k;},finish(){kits.forEach(k=>k.finish());}};
}
function airportBoarding(src,suitcase){
 const v=venue(),k=v.kit(),ctx={},PI=Math.PI;
 new Function('k','suitcase',cut(src,'  for(const [x,z,col] of','  const ctx={'))(k,suitcase);
 const active=new Function('airportGates','actor','v','ctx','suitcase','pathLine','choose',
 cut(src,'  const active=airportGates','  let lastPhase=')+'return active;')
 (airportGates,actor,v,ctx,suitcase,pathLine,(a,i)=>a[i%a.length]);
 assert.equal(active.length,6);v.finish();
 const update=new Function('active','walk','PI','time','t',cut(src,'    for(const {person,path,offset,bag} of active)','    }\n  }')+'    }');
 const positions=[];
 for(const t of [0,37,71,116,205]){
  update(active,no,PI,t,t);positions.push(snapshot(v.root));
 }
 return {positions};
}
function airportArrivals(src,suitcase){
 const v=venue(),root=v.root;
 const cases=new Function('T','root','v','suitcase',cut(src,'  const cases=[','  const put=')+'return cases;')(T,root,v,suitcase);v.finish();
 assert.equal(cases.length,6);
 const loop=new Function('pathLine',cut(src,'const center=','function beltSurfaces(')+'return carouselLoop();')(pathLine);
 const put=new Function('loop','deck',cut(src,'  const put=','  const ctx=')+'return put;')(loop,.79);
 const stages=[];
 for(const time of [0,21,113]){for(const [i,c] of cases.entries())put(c,(time*1.22+i*4.2)%loop.length);stages.push(snapshot(root));}
 return stages;
}
function airportClaim(src,suitcase){
 const v=venue(),belts=[];
 const start='  for(let j=0;j<9;j++){\n   const b=pivot(T,v.root,\'行李箱\')',stop='\n }\n for(const y of atriumLevels)';
 for(const x of claims)new Function('T','v','pivot','suitcase','belts','x',cut(src,start,stop))(T,v,pivot,suitcase,belts,x);
 v.finish();assert.equal(belts.length,36);
 const move=new Function('belts','claimPose','time','pi',
 cut(read('src/airport/terminal-two.js'),'    const poses=[];','\n   }\n   for(const row of apron)').trimEnd()
 );
 const stages=[];
 for(const time of [0,51,110]){move(belts,claimPose,time,Math.PI);stages.push(snapshot(v.root));}
 return stages;
}
function airportGround(src,suitcase){
 const {bagCart,loader}=new Function('landmarkKit','suitcase',
 cut(src,'const PI=','function tugBody(')+cut(src,'export function bagCart(','export function airportGroundService(').replace('export ','')+
 'return {bagCart,loader};')(landmarkKit,suitcase);
 const root=new T.Group();
 for(const [i,canopy] of [true,false].entries()){
  const group=new T.Group();root.add(group);group.position.set(-2.5+i*2,0,1.25);group.rotation.y=i*.73;
  bagCart(T,materials,group,canopy);
 }
 const k=landmarkKit(T,materials,root,grade),move=loader(T,materials,k,root);k.finish();
 const stages=[];
 for(const t of [0,1,3,5,7,9]){move(t);stages.push(snapshot(root));}
 return stages;
}
function airportHub(src,suitcase){
 const hallPeople=new Function('pivot','actor','suitcase','walk','seatActor',
 cut(src,'export function hallPeople(','export function timetable(').replace('export ','')+'return hallPeople;')
 (pivot,actor,suitcase,no,no);
 // Real airport and regional-passenger/freight caller pool sizes. The airport
 // lane input is controlled, and the regional station uses its actual paths.
 const lanes=[{level:3,count:5,pose:(t,i)=>({x:i*2.7+2,z:t*.1,h:i*.39,s:.6})}];
 const seats=[{x:0,z:0,angle:0},{x:3,z:2,angle:Math.PI}],pos=[];
 for(const [file,freight,max] of [['src/airport/terminal-two.js',false,35],
  ['src/transit/regional-rail.js',false,18],['src/transit/regional-rail.js',true,6]]){
  const v=venue(),h={seats};
  const update=new Function('hallPeople','v','makePerson','seated','Y','lanes','seats','h','pi','freight',
    'return '+callAt(read(file),'hallPeople('))(hallPeople,v,no,no,3,lanes,seats,h,Math.PI,freight);
  v.finish();assert.equal(v.root.children[0].children.filter(n=>n.name==='随身行李').length,max);
  for(const [p,t] of [[{x:0,z:0,y:3},0],[{x:2,z:4,y:0},22],[{x:0,z:0,y:3},35],[{x:500,z:500,y:3},70],[{x:0,z:0,y:3},80]]){
   pos.push([update(p,t),snapshot(v.root)]);
  }
 }
 return pos;
}

const airportHosts=[
 [boarding,airportBoarding],['src/airport/airport-arrivals.js',airportArrivals],
 ['src/airport/terminal-fitout.js',airportClaim],['src/airport/airport-ground.js',airportGround],
 ['src/landmarks/hub-interior.js',airportHub],
];
for(const [file,make] of airportHosts)test(file+' original luggage call sites, real geometry and local/world pose equality',()=>{
 const B=make(read(file),suitcase),before=make(old(file),A.airport);assert.deepEqual(B,before);
});
test('actual host source boundaries preserve all caller behavior, old F/collision and non-luggage systems',()=>{
 if(!rev)return; // Optional previous Git object; independent pinned geometry tests always run.
 const d=read(daily),a=read(boarding),s=read(south);
 assert.equal(d.replace(cut(d,'// Shared luggage frame:','export function actor('),
   cut(old(daily),'export function rollingCase(','export function actor(')),old(daily));
 assert.equal(a.replace(',rollingCase','').replace(cut(a,'export function suitcase(','export function trolleys('),
   cut(old(boarding),'export function suitcase(','export function trolleys(')),old(boarding));
 assert.equal(s.replace(',rollingCase','').replace(cut(s,'function baggage(','function stairsModel('),
   cut(old(south),'function baggage(','function stairsModel(')),old(south));
 for(const [file] of airportHosts)if(file!==boarding)assert.equal(read(file),old(file));
 for(const file of ['src/airport/terminal-two.js','src/transit/regional-rail.js'])assert.equal(read(file),old(file));
});
