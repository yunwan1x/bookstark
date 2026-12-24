// Existing local cylinder pose, shared across landmarks, civic assets and two-wheel models.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {test} from 'node:test';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {landmarkKit,rodBetween} from '../src/landmarks/landmark-kit.js';
import {cycleModel,cycleStyles,createSharedCycles} from '../src/vehicles/shared-cycles.js';
import {cycleBays,connectionBays} from '../src/vehicles/cycle-bays.js';

const tool=fileURLToPath(new URL('../',import.meta.url));
const rev=process.env.MZ_ROD_COMPARE_REV;
const original=async path=>{
  const url=new URL('../'+path,import.meta.url);
  const raw=execFileSync('git',['show',rev+':tools/mingzhu-walk-v3/'+path],{cwd:tool,encoding:'utf8'});
  const text=raw.replace(/from '([.][^']+)'/g,(_,s)=>'from '+JSON.stringify(new URL(s,url).href));
  return import('data:text/javascript;base64,'+Buffer.from(text).toString('base64'));
};
const oldKit=rev&&(await original('src/landmarks/landmark-kit.js')).landmarkKit;
const old=rev&&await original('src/vehicles/shared-cycles.js');
const bytes=({array:a})=>Buffer.from(a.buffer,a.byteOffset,a.byteLength);
const hash=value=>createHash('sha256').update(value).digest('hex');
const attrs=g=>Object.entries(g.attributes).map(([k,a])=>[k,a.array.constructor.name,a.itemSize,a.normalized,hash(bytes(a))]);
const sphere=g=>g.boundingSphere&&[g.boundingSphere.center.toArray(),g.boundingSphere.radius];
const geometry=g=>[attrs(g),g.index&&[g.index.array.constructor.name,hash(bytes(g.index))],sphere(g),g.userData.panels&&hash(bytes({array:g.userData.panels}))];
const result=(m,moving)=>moving?Object.entries(m).map(([k,p])=>[k,p.center,geometry(p.geometry)]):geometry(m);
const segments=[
  [0,0,0,0,3,0,.027,'#535a55'],[4,2,-9,4,-1,-9,.05,'#759880'],
  [-1,.43,5,4,.43,5,.17,'#987963'],[.2,-.88,3,-4.65,2.28,1.2,.032,'#415271'],
  [-48,23,17,-47.56,23.08,19.3,.07,'#bfb37f']
];
function originalRod(cyl,x,y,z,X,Y,Z,width,color){
  const dx=X-x,dy=Y-y,dz=Z-z,len=Math.hypot(dx,dy,dz);
  cyl((x+X)/2,(y+Y)/2,(z+Z)/2,width,len,width,color,Math.atan2(dx,dz),Math.acos(dy/len));
}
const near=(a,b)=>a.distanceTo(b)<1e-8;
test('rod pose keeps endpoints, diameter, original numeric rotation order and no owner-side collision',()=>{
  for(const args of [...segments,...segments.map(([x,y,z,X,Y,Z,w,c])=>[X,Y,Z,x,y,z,w,c])]){
    const expected=[],out=[];
    originalRod((...v)=>expected.push(v),...args);rodBetween((...v)=>out.push(v),...args);
    assert.deepEqual(out,expected);assert.equal(out.length,1);
    const [[x,y,z,w,h,d,color,yaw,pitch]]=out,p=new T.Object3D();
    p.position.set(x,y,z);p.rotation.set(pitch,yaw,0,'YXZ');p.scale.set(w,h,d);p.updateMatrix();
    const a=new T.Vector3(0,-.5,0).applyMatrix4(p.matrix),b=new T.Vector3(0,.5,0).applyMatrix4(p.matrix);
    assert.ok(near(a,new T.Vector3(...args.slice(0,3))));assert.ok(near(b,new T.Vector3(...args.slice(3,6))));
  }
});

test('actual landmark cylinders preserve owner shape, matrices and colors on flat and graded ground',()=>{
  const materials={unit:new T.BoxGeometry(),round:new T.CylinderGeometry(.5,.5,1,12),shape:new T.MeshStandardMaterial()};
  for(const floor of [()=>0,(x,z)=>x*.02-z*.013]){
    function snap(factory,useRaw=false){
      const root=new T.Group(),solids=[],k=factory(T,materials,root,floor,(...v)=>solids.push(v));
      for(const v of segments)if(useRaw)originalRod(k.cyl,...v);else k.rod(...v);
      k.finish();
      assert.equal(root.children.length,1);const [m]=root.children;assert.equal(m.geometry,materials.round);
      assert.equal(m.material,materials.shape);assert.equal(m.count,segments.length);assert.equal(m.castShadow,true);
      assert.equal(m.receiveShadow,true);assert.deepEqual(solids,[]);return [hash(bytes(m.instanceMatrix)),hash(bytes(m.instanceColor)),[m.boundingSphere.center.toArray(),m.boundingSphere.radius]];
    }
    const current=snap(landmarkKit);assert.deepEqual(current,snap(landmarkKit,true));if(oldKit)assert.deepEqual(current,snap(oldKit));
  }
});

// One group uses a fresh Three namespace object so the per-namespace coat cache
// can be reclaimed between families; every geometry is still a real Three object.
const privateModels=cycleStyles.filter(s=>s.civil),legacy=cycleStyles.filter(s=>!s.civil);
const families=new Map();
for(const s of privateModels){if(!families.has(s.shape))families.set(s.shape,[]);families.get(s.shape).push(s);}
const groups=[...legacy.map(s=>[s]),...families.values()];
const reference=[
  'c4e07ef14ab915b38d78138a72940909659d185d9bbdb31b53627e76b439c7e2',
  '636f6473fb3c877b3563b60a8ef81130a2e22da2fea7cc24a6c0e44d5e6e93f1',
  'c640571203011f79e7d694dd38742481b8affd5e7f2567656604aee556c583b2',
  '11f6a4c4a7319742a11ac923f61dc5b7494e4b3b8664f0d26cff5055f62700c2'
];
for(const coarse of [false,true])for(const moving of [false,true])test('all 218 catalogue variants / '+(coarse?'coarse':'fine')+' / '+(moving?'moving parts':'stationary')+' retain geometry and trim sharing',()=>{
  assert.equal(privateModels.length,200);assert.equal(legacy.length,18);assert.equal(families.size,40);
  const digest=createHash('sha256');let variants=0;
  for(const group of groups){
    const ns={...T},base=group[0];
    const baseResult=cycleModel(ns,base.electric,base.paint,coarse,moving,base);
    for(const spec of group){
      const m=cycleModel(ns,spec.electric,spec.paint,coarse,moving,spec),fp=result(m,moving);
      assert.ok(moving?m.frame.geometry.isBufferGeometry:m.isBufferGeometry);
      if(old)assert.deepEqual(fp,result(old.cycleModel(ns,spec.electric,spec.paint,coarse,moving,spec),moving),[spec.id,coarse,moving].join('/'));
      if(spec.civil&&spec.id!==base.id){
        const geos=moving?Object.keys(m).map(k=>[m[k].geometry,baseResult[k].geometry]):[[m,baseResult]];
        for(const [g,b] of geos){for(const k of ['position','normal','uv'])assert.equal(g.attributes[k],b.attributes[k]);assert.equal(g.index,b.index);}
      }
      digest.update(JSON.stringify([spec.id,fp]));variants++;
    }
  }
  assert.equal(variants,218);assert.equal(digest.digest('hex'),reference[2*Number(coarse)+Number(moving)]);
});

const ctx=new Proxy({},{get:()=>()=>{},set:()=>true});globalThis.document={createElement:()=>({getContext:()=>ctx})};
function fixture(factory){
  const scene=new T.Scene(),hits=[],enabled=[];
  const materials={unit:new T.BoxGeometry(),shape:new T.MeshStandardMaterial(),flat:new T.PlaneGeometry().rotateX(-Math.PI/2),
    shadow:new T.MeshBasicMaterial({transparent:true})};
  const api=factory({T,scene,ground:(x,z)=>x*.002-z*.0013,materials,fleetSeed:0,
    register(...args){const enable=args.pop(),index=hits.length;hits.push(args);enable(value=>enabled.push([index,value]));}});
  return {api,scene,hits,enabled};
}
test('parking site owner retains all registered slots, yaw, clearance, near/far and return behavior',()=>{
  const f=fixture(createSharedCycles),{api,hits}=f;
  assert.equal(api.sites.length,cycleBays.length+connectionBays.length);
  assert.equal(api.sites.length,709);assert.equal(hits.length,5857);
  const slots=api.sites.flatMap(s=>s.cycles);
  assert.deepEqual(hits,slots.map(c=>[c.x,c.z,c.style.child?.245:c.style.civil?.32:.285,
    c.style.child?.584:c.style.civil?c.style.base+c.style.radius:.86,c.style.child?.77:1.16,0,c.heading]));
  function visit(f){
    const {api,scene,enabled}=f,s=api.sites[0],bike=s.cycles.find(c=>!c.away&&!c.style.private);
    assert.equal(api.closest(bike.x,bike.z,2),null);
    const frames=[];
    for(const [x,z,map] of [[s.x,s.z,false],[s.x+54,s.z,false],[s.x,s.z,true],[s.x,s.z,false]]){
      api.update(x,z,map,720);
      frames.push([scene.children.filter(o=>o.visible).map(r=>[r.name,r.position.toArray(),r.children.filter(m=>m.isInstancedMesh).map(m=>[m.count,hash(bytes(m.instanceMatrix)),geometry(m.geometry)])]),
        api.closest(bike.x,bike.z,bike.level)?.key]);
    }
    assert.equal(api.closest(bike.x,bike.z,bike.level)?.key,bike.key);
    bike.setAway(true);assert.equal(bike.away,true);assert.deepEqual(enabled.at(-1),[s.cycles.indexOf(bike),false]);
    assert.notEqual(api.closest(bike.x,bike.z,bike.level)?.key,bike.key);
    assert.equal(bike.returnAt(bike.returnSlot(bike.x,bike.z)),true);assert.equal(bike.away,false);
    assert.deepEqual(enabled.at(-1),[s.cycles.indexOf(bike),true]);
    return [frames,enabled.slice(),bike.identity];
  }
  const after=visit(f);if(old){const before=fixture(old.createSharedCycles);assert.deepEqual(hits,before.hits);assert.deepEqual(after,visit(before));}
});
