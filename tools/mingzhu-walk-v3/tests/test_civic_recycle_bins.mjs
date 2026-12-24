// Real civic geometry/instancing, without loading the whole city or creating a WebGL context.
// Set MZ_CIVIC_BIN_BASE to compare against a checkout revision, including all neighbouring catalogue models.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {test} from 'node:test';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {civicArt} from '../src/landmarks/civic-art.js';
import {civicCatalog} from '../src/landmarks/civic-catalog.js';
import {createCivicLife} from '../src/landmarks/civic-life.js';
import {civicGeometry} from '../src/landmarks/civic-models.js';
import {civicSites,districtTypes} from '../src/landmarks/civic-sites.js';

const rev=process.env.MZ_CIVIC_BIN_BASE;
const native=process.env.MZ_CIVIC_CANVAS?createRequire(import.meta.url)(process.env.MZ_CIVIC_CANVAS):null;
const draw=new Proxy({},{get:()=>()=>{},set:()=>true});
globalThis.document={createElement(tag){assert.equal(tag,'canvas');return native?native.createCanvas(1,1):{getContext:()=>draw};}};
globalThis.Image=class extends EventTarget {}; // No network. The production atlas calculates the real UV table in its first paint.
const stage=new T.Scene(),registrations=[],grade=(x,z)=>x*.02-z*.013;
const world=createCivicLife(T,stage,grade,(...r)=>registrations.push(r),()=>{throw Error('unexpected actor in isolated test area');});
const art=civicArt(T),shapes={box:new T.BoxGeometry(),cyl:new T.CylinderGeometry(.5,.5,1,10),ball:new T.SphereGeometry(.5,8,6),panel:new T.PlaneGeometry()};
const kind=civicCatalog.findIndex(x=>x[0]==='recycle');
const hash=x=>createHash('sha256').update(x).digest('hex');
const bytes=a=>Buffer.from(a.array.buffer,a.array.byteOffset,a.array.byteLength);
const fingerprint=g=>g&&Object.fromEntries(Object.entries(g.attributes).map(([k,a])=>[k,hash(bytes(a))]));
const expected={position:'915a41321d9723d318dcc92ac201d23e8534ca6c1a4eee89b50b0e346431c5eb',
 normal:'9dac1d19b27e2b17f447befa3a75f392d4e1c2307cf97ba3582b2a485f9a1acf',
 uv:'1f03cce4e423c990ee64c288d34d14186914f3e0117b65c6aef021c009b82f75'};
const colors=['cde47455f4cc4f088f2de029048106a482c5e7bdc1961b964be0ff1217154024','af2155ad4b592d0a9f5321a0e8fb32f5edd01e8c6a4f5139e9e6fe7805e6387a'];
const model=(type,skin,fn=civicGeometry)=>fn(T,shapes,art,type,skin);
const near=(a,b)=>Math.abs(a-b)<1e-5;

test('both real station skins retain every vertex, normal, paint and atlas coordinate, including four distinct bins',()=>{
  for(const skin of [0,1]){
    const [g,glass]=model(kind,skin);assert.equal(glass,null);assert.equal(g.index,null);
    assert.deepEqual(fingerprint(g),{...expected,color:colors[skin]});assert.equal(g.attributes.position.count,726);
    for(const [j,paint] of ['#667772','#4b8797','#8b9168','#a26352'].entries()){
      const cx=(j-1.5)*.72;
      for(const [i,[y,z,w,h,d,col]] of [[.55,0,.61,1.01,.68,paint],[1.09,0,.68,.10,.76,paint],
        [.92,.347,.44,.11,.03,'#303c40'],[.59,.347,.23,.13,.022,'#e6d9bd']].entries()){
        const start=36*(3+4*j+i),rgb=new T.Color(col).toArray(),box=new T.Box3(),p=new T.Vector3();
        for(let n=start;n<start+36;n++){
          box.expandByPoint(p.fromBufferAttribute(g.attributes.position,n));
          assert.ok(p.fromBufferAttribute(g.attributes.color,n).toArray().every((c,k)=>near(c,rgb[k])));
        }
        assert.ok(box.getCenter(p).toArray().every((v,k)=>near(v,[cx,y,z][k])));
        assert.ok(box.getSize(p).toArray().every((v,k)=>near(v,[w,h,d][k])));
      }
    }
    g.dispose();
  }
});

test('mapped station ids, bearings, skins, original one-per-station collider and grade remain unchanged',()=>{
  const bins=world.sites.filter(p=>p.type===kind),raw=civicSites.map((r,id)=>[id,...r]).filter(([,x,z,yaw,type])=>type===kind);
  assert.deepEqual(bins.map(p=>[p.id,p.x,p.z,p.yaw,p.type,p.area]),raw.map(([id,x,z,yaw,type,area])=>[id,x,z,yaw,type,districtTypes[area]]));
  assert.deepEqual(bins.reduce((o,p)=>(o[p.area]=(o[p.area]||0)+1,o),{}),{home:32,market:6,bridge:11,works:17});
  assert.deepEqual([0,1].map(s=>bins.filter(p=>p.skin===s).length),[31,35]);
  for(const p of bins){
    const hit=registrations.filter(a=>a[0]===p.x&&a[1]===p.z);
    assert.deepEqual(hit,[[p.x,p.z,3.37*.88/2,1.32*.82/2,2.28,0,p.yaw]]);
    assert.equal(p.y,grade(p.x,p.z)+.073);
    const pose=new T.Object3D();pose.position.set(p.x,p.y,p.z);pose.rotation.y=p.yaw;pose.updateMatrix();
    assert.deepEqual(p.matrix.toArray(),pose.matrix.toArray());
  }
});

test('representative L destination, both pooled skins, map/return and original F negative/positive controls',()=>{
  const views=world.destinations(()=>true); // Unit fixture: no unavailable street-side walls. Full world uses its own clearance predicate.
  const {p,arrival}=views.get('civicSpot'+kind),other=world.sites[1];
  assert.equal(p.id,46);assert.equal(p.spec[1],'分类回收站');assert.equal(other.key,'recycle');assert.notEqual(other.skin,p.skin);
  const matrices=new T.Matrix4();
  function visit(site,x,z){
    world.update(x,z,false,true,1);const visible=stage.children.filter(m=>m.name==='城市生活 · 分类回收站'&&m.visible);
    assert.equal(visible.length,1);const [m]=visible;assert.ok(m.isInstancedMesh&&m.castShadow&&m.receiveShadow);
    assert.equal(m.count,1);m.getMatrixAt(0,matrices);
    assert.deepEqual(matrices.toArray(),Array.from(new Float32Array(site.matrix.toArray())));
    assert.deepEqual(fingerprint(m.geometry),{...expected,color:colors[site.skin]});
    assert.ok(m.material.isMeshStandardMaterial&&m.material.vertexColors&&m.material.map);
    return m;
  }
  const m=visit(p,arrival[0],arrival[1]);assert.notEqual(world.closest(arrival[0],arrival[1]),p);
  assert.equal(world.interact(p,1,()=>assert.fail('bin has no action')),false);
  const second=visit(other,other.x,other.z);assert.notEqual(second,m);assert.equal(second.material,m.material);assert.equal(m.visible,false);
  world.update(other.x,other.z,true,true,1);assert.equal(second.visible,false);assert.equal(second.count,0);
  assert.equal(visit(p,arrival[0],arrival[1]),m);
  const vending=views.get('civicSpot2'),messages=[];assert.equal(world.closest(...vending.arrival.slice(0,2)),vending.p);
  assert.equal(world.interact(vending.p,1,(...v)=>messages.push(v)),true);assert.equal(messages[0][0],'取到一瓶水');
  assert.equal(world.activity.actionCount,1);
});

if(rev)test('direct byte comparison with the accepted source for both skins of all 25 catalogue types',async()=>{
  const file='tools/mingzhu-walk-v3/src/landmarks/civic-models.js';
  const original=execFileSync('git',['show',rev+':'+file],{cwd:fileURLToPath(new URL('../',import.meta.url)),encoding:'utf8'});
  const absolute=original.replace(/from '([.][^']+)'/g,(_,s)=>'from '+JSON.stringify(new URL(s,new URL('../src/landmarks/civic-models.js',import.meta.url)).href));
  const {civicGeometry:old}=await import('data:text/javascript;base64,'+Buffer.from(absolute).toString('base64'));
  for(let type=0;type<civicCatalog.length;type++)for(const skin of [0,1]){
    const a=model(type,skin,old),b=model(type,skin);for(const [i,g] of a.entries()){
      if(!g){assert.equal(b[i],null);continue;}
      assert.deepEqual(Object.keys(b[i].attributes),Object.keys(g.attributes));
      for(const [name,attr] of Object.entries(g.attributes))assert.deepEqual(bytes(b[i].attributes[name]),bytes(attr),civicCatalog[type][0]+'/'+skin+'/'+name);
      assert.deepEqual(b[i].boundingSphere,g.boundingSphere);g.dispose();b[i].dispose();
    }
  }
});
