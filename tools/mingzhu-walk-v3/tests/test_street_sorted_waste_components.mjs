// Direct old-source and production fixture comparison. Seed samples exercise
// the planner choices, not a count of placed objects on a real map.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {test} from 'node:test';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {fixture,signLibrary} from '../src/roads/street-detail-art.js';
import {binBodyAndLid,landmarkKit,reflectiveBollard} from '../src/landmarks/landmark-kit.js';
import {hefeiProp,sizes} from '../src/roads/street-detail-plan.js';
import {gardenBarriers,walkingBody} from '../src/roads/road-clearance.js';
import {climate,quarter,heldPlot,roll,precinct,installDistricts} from '../src/world/district-mods.js';
const file='src/roads/street-detail-art.js',read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8'),source=read(file),rev=process.env.MZ_SORTED_WASTE_BASE;
const legacy=rev?execFileSync('git',['show',rev+':tools/mingzhu-walk-v3/'+file],{cwd:fileURLToPath(new URL('../',import.meta.url)),encoding:'utf8'}):
 source.replace("binBodyAndLid(box,u,.01,sortedWasteProfile,col,'#2d3433');","box(u,.57,.01,.45,.85,.48,col);box(u,1.015,.01,.48,.09,.50,'#2d3433');");
const prior=new Function('climate','quarter','heldPlot','roll','precinct','binBodyAndLid','reflectiveBollard',
  legacy.replace(/^import[^\n]*\n/gm,'').replace(/^export /gm,'')+';return fixture;')(climate,quarter,heldPlot,roll,precinct,binBodyAndLid,reflectiveBollard);
const zones=['home','dense','hospital','industry','works','lake','park','mixed'],otherZones=['old','village','school','business'];
const grade=(x,z)=>.021*x-.013*z,flat=()=>3.28;
const shift=(p,u,v)=>[p.x+Math.cos(p.yaw)*u+Math.sin(p.yaw)*v,p.z-Math.sin(p.yaw)*u+Math.cos(p.yaw)*v];
const p0={x:226.5,z:165.9,yaw:1.446,zone:'home',seed:487,kind:'sortedWaste',width:sizes.sortedWaste[0],length:sizes.sortedWaste[1]};
function run(draw,p,floor,near){
 const calls=[],k=new Proxy({},{get:(_,n)=>(...a)=>calls.push([n,...a])}),samples=[];
 draw(k,p,(...pos)=>(samples.push(pos),floor(...pos)),'lamp',near,(...v)=>calls.push(['sign',...v.slice(1)]));
 return {calls,samples};
}
const colors=['#365a50','#40576a','#574f49'];
function expected(p,floor){
 const calls=[],at=(u,h,v,w,H,d,col)=>{
  const [x,z]=shift(p,u,v);calls.push(['box',x,floor(p.x,p.z)+h,z,w,H,d,col,p.yaw]);
 };
 at(0,.085,0,p.width+.15,.109,p.length+.13,'#999e97');
 for(const [i,c] of colors.entries()){
  const u=(i-1)*.51;
  at(u,.57,.01,.45,.85,.48,c);at(u,1.015,.01,.48,.09,.50,'#2d3433');
  at(u,.83,.254,.22,.065,.016,'#252d2f');at(u,.445,.254,.09,.07,.017,'#cecec0');
 }
 const [x,z]=shift(p,0,.234);calls.push(['sign','waste',0,[x,floor(p.x,p.z)+1.075,z],1.50,.13,p.yaw,'生活垃圾分类投放点']);
 return {calls,samples:[[p.x,p.z]]};
}
test('actual planner choice coverage of 8 configured districts, sample mode and everyday mode, three eligible categories',()=>{
 const counts={};for(const zone of [...zones,...otherZones]){
  counts[zone]=[false,true].map(sample=>['cabinet','bin','bollards'].reduce((n,base)=>n+
   Array.from({length:128},(_,seed)=>hefeiProp(zone,base,seed,sample)).filter(v=>v==='sortedWaste').length,0));
  assert.equal(counts[zone].every(n=>n>0),zones.includes(zone));
  for(const sample of [false,true])assert.equal(hefeiProp(zone,'bench',3,sample),'bench');
 }
 console.log('Planner seed-sample selections (not site counts), 384 seeds/categories per mode',JSON.stringify(counts));
 for(const zone of zones)assert.equal(counts[zone][0]<=counts[zone][1],true);
});
test('13 original boxes and label in order: old body/lid paints, slope, yaw, appearance at both detail levels',()=>{
 for(const zone of zones)for(const floor of [flat,grade])for(const near of [false,true])for(const yaw of [-.91,0,1.446]){
  const p={...p0,zone,yaw};assert.deepEqual(run(fixture,p,floor,near),expected(p,floor));
  assert.deepEqual(run(fixture,p,floor,near),run(prior,p,floor,near));
 }
});
test('other street objects unchanged under actual district palette/holds and both detail levels',()=>{
 installDistricts({tile:160,tiles:[],palette:[],context:{origin:[-500,-500],step:10,n:160,holds:[]}});
 assert.ok(!heldPlot(p0.x-2,p0.z-2,p0.x+2,p0.z+2));
 for(const kind of ['bin','utility','marketCrates','cycleMarker','bench','bollards','hydrant','cover'])for(const near of [true,false]){
   const [width,length]=sizes[kind]??[0,0];
   const p={...p0,kind,width,length};
   assert.deepEqual(run(fixture,p,grade,near),run(prior,p,grade,near));
 }
 assert.deepEqual(run(fixture,p0,grade,true),expected(p0,grade)); // the three-link bin paints are fixed, unlike ordinary bin lids
});
test('retain actual default visible-mesh contact registration: solid station, walker outside and no upper deck false hit',()=>{
 const source=read('src/roads/street-details.js');
 const s=source.indexOf('    if(p.kind===\'bollards\'){',source.indexOf('// Collision belongs'));
 const t=source.indexOf("    if(p.kind==='kiosk'){",s);assert(s>=0&&t>s);
 const add=new Function('p','barriers',source.slice(s,t));
 for(const yaw of [-.91,0,1.446]){const p={...p0,yaw};
  const barriers=gardenBarriers(),record=[];
  add(p,{add(v){record.push(v);barriers.add(v);}});
  assert.deepEqual(record,[{...p,heading:yaw}]);assert.deepEqual([p.width,p.length],[1.8,.66]);
  const walker=(u,v)=>{const [x,z]=shift(p,u,v);return {...walkingBody,x,z,heading:yaw};};
  assert.equal(barriers.blocks(walker(0,0),0),true);
  assert.equal(barriers.blocks(walker(0,1),0),false);
  assert.equal(barriers.blocks(walker(1.4,0),0),false);
  assert.equal(barriers.blocks(walker(0,0),1.2),false);
  assert.equal(barriers.blocks(walker(0,.5),0,walker(0,0)),false);
 }
});
test('actual Three two batches, native board and all matrices/colours remain identical',()=>{
 const native=process.env.MZ_WASTE_CANVAS?createRequire(import.meta.url)(process.env.MZ_WASTE_CANVAS):null;
 if(native)for(const w of ['Regular','Bold'])native.GlobalFonts.registerFromPath('/usr/share/fonts/opentype/noto/NotoSansCJK-'+w+'.ttc','Noto Sans CJK SC');
 globalThis.document={createElement(){if(native)return native.createCanvas(1,1);
 const ops=[],ctx=new Proxy({},{get:(_,k)=>(...a)=>ops.push([k,...a]),set:(_,k,v)=>(ops.push([k,v]),true)});return {getContext:()=>ctx,ops};}};
 const m={unit:new T.BoxGeometry(),shape:new T.MeshStandardMaterial(),panel:new T.PlaneGeometry()};
 const snap=draw=>{
  const root=new T.Group(),k=landmarkKit(T,m,root,()=>0),signs=signLibrary(T,m);
  draw(k,p0,grade,'lamp',true,signs);k.finish();assert.equal(root.children.length,2);
  return root.children.map(o=>{const c=o.material.map?.image,bytes=c&&(native?Buffer.from(c.getContext('2d').getImageData(0,0,c.width,c.height).data):Buffer.from(JSON.stringify(c.ops)));
    const h=a=>createHash('sha256').update(a).digest('hex');
    return {count:o.count,geometry:o.geometry.type,mat:o.material.type,matrices:h(Buffer.from(o.instanceMatrix.array.buffer)),colors:h(Buffer.from(o.instanceColor.array.buffer)),art:bytes&&[c.width,c.height,h(bytes)]};
  });
 };
 const a=snap(prior),b=snap(fixture);assert.deepEqual(b,a);assert.deepEqual(b.map(x=>x.count),[13,1]);console.log('Actual bins/label native batches',JSON.stringify(b));
});
