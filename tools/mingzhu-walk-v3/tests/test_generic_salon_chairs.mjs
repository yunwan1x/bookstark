import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {landmarkKit} from '../src/landmarks/landmark-kit.js';

const v=readFileSync(new URL('../src/landmarks/venues/venue-room.js',import.meta.url),'utf8');
const p=readFileSync(new URL('../src/landmarks/venues/venue-parts.js',import.meta.url),'utf8');
const a=p.indexOf('export function venueChairProfile('),b=p.indexOf('// Fixtures have a local origin.',a),pure=p.slice(a,b);
assert(a>=0&&b>a);
const venueChairProfile=new Function(pure.replace('export function','function')+'return venueChairProfile;')();
const x=v.indexOf('// Only the existing generated generic salon'),y=v.indexOf('const spines=[',x),shared=v.slice(x,y);assert(x>=0&&y>x);
const {genericSalonChairs,salonChairProfile}=new Function('venueChairProfile',shared+'return {genericSalonChairs,salonChairProfile};')(venueChairProfile);
const oldPart="   B(u,.27,z,.16,.52,.26,black);B(u,.51,z,.69,.14,.66,shade);\n   B(u,.87,z+.31,.68,.76,.14,shade,0,.1);\n   for(const d of [-1,1])B(u+d*.354,.67,z,.065,.14,.57,black);";
const oldSalon="  feature='服务项目';for(let j=-1;j<=1;j++){const z=j*2.8;b(-wide+.15,1.68,z,.08,1.21,1.77,'#9bb3ae');plinth(-wide+1.12,z,.82,.85,.52,accent);b(-wide+1.55,.81,z,.13,.55,.83,accent);}";
const newSalon=v.slice(v.indexOf("  feature='服务项目';const dress=genericSalonChairs(bay,kind);"),v.indexOf('\n  k.bench(wide-1.5,1.2,1.9);',v.indexOf("  feature='服务项目';const dress=genericSalonChairs(bay,kind);")));
const once=(s,a,b)=>{assert.equal(s.split(a).length,2,a);return s.replace(a,b);};
test('exact original sources after inverse, strict scope is only the 27 generated generic salon models',()=>{
 const parent=process.env.MZ_SALON_CHAIR_BASE;
 if(parent){
  const dir=fileURLToPath(new URL('../',import.meta.url)),git=f=>execFileSync('git',['show',parent+':tools/mingzhu-walk-v3/src/landmarks/venues/'+f],{cwd:dir,encoding:'utf8'});
  assert.equal(once(once(p,pure,''),'   venueChairProfile(B,u,z,shade,black);',oldPart),git('venue-parts.js'));
  assert.equal(once(once(once(v,shared,''),"import {venueChairProfile} from './venue-parts.js';\n",''),newSalon,oldSalon),git('venue-room.js'));
 }
 const bay={type:'infill',surveyedBay:true,themeId:25,theme:{category:'salon'}};
 assert(genericSalonChairs(bay,'salon')&&genericSalonChairs({...bay,themeId:26},'salon'));
 for(const [q,kind] of [[null,'salon'],[bay,'books'],[bay,'service'],[{...bay,type:'other'},'salon'],[{...bay,surveyedBay:1},'salon'],[{...bay,surveyedBay:false},'salon'],[{...bay,district:'test'},'salon'],[{...bay,surveyedTheme:0},'salon'],[{...bay,publicRoom:'test'},'salon'],[{...bay,theme:{category:'books'}},'salon'],[{...bay,themeId:30},'salon']])assert(!genericSalonChairs(q,kind));
 assert(newSalon.includes("b(-wide+.15,1.68,z,.08,1.21,1.77,'#9bb3ae')"));
 assert(newSalon.includes('solid(x,z,.82,.85);shadow(x,z,1.21*.82,1.38*.85)'));
});
function original(B,x,z,n,shade,black){
 for(let i=0;i<n;i++){
  const u=x+(i-(n-1)/2)*.82;
  B(u,.27,z,.16,.52,.26,black);B(u,.51,z,.69,.14,.66,shade);
  B(u,.87,z+.31,.68,.76,.14,shade,0,.1);
  for(const d of [-1,1])B(u+d*.354,.67,z,.065,.14,.57,black);
 }
}
const collect=f=>{const r=[];f((...a)=>r.push(a));return r;};
test('old host ordered F64 stock emitter unchanged, including original n=4 twenty parts',()=>{
 for(const [x,z,n,shade,black] of [[0,0,4,'#387e9e','#222c32'],[1.17,-3.11,1,'#c7b4a2','#222c32'],[-1.22,.61,4,'#6d557f','#222c32'],[2.33,1.23,7,'#a5604d','#222c32']]){
  const before=collect(B=>original(B,x,z,n,shade,black));
  const after=collect(B=>{for(let i=0;i<n;i++)venueChairProfile(B,x+(i-(n-1)/2)*.82,z,shade,black)});
  assert.deepEqual(after,before);assert.equal(after.length,5*n);
 }
});
test('real stock F32: three complete chairs inside original solids, exact actual floor and contact joints, no new geometry',()=>{
 const mats={unit:new T.BoxGeometry(1,1,1),shape:new T.MeshStandardMaterial()},floor=new T.MeshStandardMaterial(),root=new T.Group(),k=landmarkKit(T,mats,root,()=>0);
 k.finishBox(floor,0,-.12,0,4*2+.18,.22,5.7*2+.2,'#bdbbb0');
 for(let j=-1;j<=1;j++)salonChairProfile(k,-4+1.12,j*2.8,'#a5604d');
 k.finish();const chair=root.children.find(o=>o.material===mats.shape),slab=root.children.find(o=>o.material===floor);
 assert.equal(root.children.length,2);assert.equal(chair.count,15);assert.equal(slab.count,1);assert.equal(chair.geometry,mats.unit);assert.equal(slab.geometry,mats.unit);assert(chair.castShadow&&chair.receiveShadow&&!slab.castShadow&&slab.receiveShadow);
 assert.equal((chair.count-6)*mats.unit.index.count/3,108);
 assert.equal(chair.instanceMatrix.array.byteLength+chair.instanceColor.array.byteLength-6*76,684);
 const m=new T.Matrix4(),q=new T.Vector3(),box=(o,i)=>{o.getMatrixAt(i,m);const b=new T.Box3(),p=o.geometry.attributes.position;for(let j=0;j<p.count;j++)b.expandByPoint(q.fromBufferAttribute(p,j).applyMatrix4(m));return b;};
 const common=(a,b)=>[0,1,2].map(i=>Math.min(a.max.getComponent(i),b.max.getComponent(i))-Math.max(a.min.getComponent(i),b.min.getComponent(i)));
 const local=(i,p)=>{chair.getMatrixAt(i,m);return p.clone().applyMatrix4(m.clone().invert()).toArray();};
 const inside=a=>a.every(v=>Math.abs(v)<.5-1e-6),top=box(slab,0).max.y;
 for(let i=0;i<3;i++){
  const X=-4+1.12,z=(i-1)*2.8,off=i*5,parts=Array.from({length:5},(_,j)=>box(chair,off+j)),whole=new T.Box3();for(const b of parts)whole.union(b);
  assert(whole.min.x>X-.41&&whole.max.x<X+.41&&whole.min.z>z-.425&&whole.max.z<z+.425&&whole.max.y<1.085);
  assert(top-parts[0].min.y>0&&top-parts[0].min.y<.0002);
  assert(common(parts[0],parts[1]).every(x=>x>.003));for(const arm of parts.slice(3))assert(common(arm,parts[1]).every(x=>x>.003));
  assert(parts[1].max.y>.48&&parts[1].max.y<.50);
  const seatCenter=parts[1].getCenter(new T.Vector3()),backCenter=parts[2].getCenter(new T.Vector3());
  chair.getMatrixAt(off+1,m);const facing=new T.Vector3(0,0,-1).transformDirection(m);
  assert(backCenter.x>seatCenter.x+.25&&facing.x<-.999&&Math.abs(facing.z)<1e-6&&-4+.15<seatCenter.x);
  let found=false;
  for(let u=0;u<11&&!found;u++)for(let y=0;y<11&&!found;y++){
   const a=parts[1],b=parts[2],px=Math.max(a.min.x,b.min.x)+(Math.min(a.max.x,b.max.x)-Math.max(a.min.x,b.min.x))*(u+.5)/11,py=Math.max(a.min.y,b.min.y)+(Math.min(a.max.y,b.max.y)-Math.max(a.min.y,b.min.y))*(y+.5)/11,point=new T.Vector3(px,py,z);
   found=inside(local(off+1,point))&&inside(local(off+2,point));
  }
  assert(found,'actual oriented back and cushion share an interior joint');
 }
 for(const o of root.children)o.dispose();mats.unit.dispose();mats.shape.dispose();floor.dispose();
});
