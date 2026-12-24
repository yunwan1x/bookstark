// Golden buffers from the accepted 1ead59ad scene. No downloads, display or GPU required.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {test} from 'node:test';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {landmarkKit} from '../src/landmarks/landmark-kit.js';
import {civicArt} from '../src/landmarks/civic-art.js';
import {civicCatalog} from '../src/landmarks/civic-catalog.js';
import {civicGeometry} from '../src/landmarks/civic-models.js';
import {createCivicLife} from '../src/landmarks/civic-life.js';

const ctx=new Proxy({},{get:()=>()=>{},set:()=>true});
globalThis.document={createElement:()=>({getContext:()=>ctx})};
globalThis.Image=class extends EventTarget {};
const grade=(x,z)=>x*.02-z*.013;
function hash(...attributes){
  const h=createHash('sha256');
  for(const {array:a} of attributes)h.update(Buffer.from(a.buffer,a.byteOffset,a.byteLength));
  return h.digest('hex');
}

test('park bench: 5+3 wooden slats, frame and armrests have identical poses, paints and one owner collider',()=>{
  for(const [x,z,w,yaw,elevation,golden] of [
    [0,0,2.2,0,0,'b63a9081ace9662025c79edd71e4a8600a2d234661b4942765eb575da8ec731d'],
    [17,-9,3.1,.63,.43,'2f0364d20c7d12e7a2d31e7d37e29f03696095052bdb6c6e001cedf7b5474df2'],
    [-80,20,1.8,-1.17,.07,'7f5ccacbc83d1660db47822b3d13d32e01a7cb08ff6c3f4d374f3282469a0c6a']
  ]){
    const root=new T.Group(),unit=new T.BoxGeometry(),shape=new T.MeshStandardMaterial(),colliders=[];
    const kit=landmarkKit(T,{unit,shape},root,grade,(...v)=>colliders.push(v));
    kit.bench(x,z,w,yaw,elevation);kit.finish();
    assert.equal(root.children.length,1);const [m]=root.children;
    assert.equal(m.geometry,unit);assert.equal(m.material,shape);assert.equal(m.count,16);
    assert.ok(m.isInstancedMesh&&m.castShadow&&m.receiveShadow);
    assert.equal(hash(m.instanceMatrix,m.instanceColor),golden);
    assert.deepEqual(colliders,[yaw?[x,z,w/2,.29,1.08,0,yaw]:[x,z,w/2,.29,1.08]]);
  }
});

const art=civicArt(T),shapes={box:new T.BoxGeometry(),cyl:new T.CylinderGeometry(.5,.5,1,10),ball:new T.SphereGeometry(.5,8,6),panel:new T.PlaneGeometry()};
const target=k=>civicCatalog.findIndex(t=>t[0]===k);
const fingerprint=g=>hash(...['position','normal','color','uv'].map(name=>g.attributes[name]));
const paneHash='95a3354f233a752845413d1064f68dda174855556423ed2106c69ce3cfc7a171';
for(const [key,count,golden] of [
  ['shelter',774,['72d051c786eddfd77c5a53b22017ad840d6fc100fa0d8a0f31ca6d71d7bc7d46','897b4edc3d10368bff1b8afc0859853ecc1c80f9fc837f4f68c275768bfecea5']],
  ['pergola',4128,['24710df6d91267033d3568f6221282160fd050225f6205dd23829c839a4c87a7','b91a120cb38653d99aeb8f285fcdaa76e3f417ea49f0143ddb06602abf5d9fb0']]
])test(key+': 4+3 slats and unchanged rest of both complete production skins',()=>{
  for(const skin of [0,1]){
    const [g,pane]=civicGeometry(T,shapes,art,target(key),skin);
    assert.equal(g.index,null);assert.equal(g.attributes.position.count,count);assert.equal(fingerprint(g),golden[skin]);
    if(key==='shelter'){assert.equal(pane.attributes.position.count,6);assert.equal(fingerprint(pane),paneHash);}
    else assert.equal(pane,null);
  }
});

const hits=[],world=createCivicLife(T,new T.Scene(),grade,(...v)=>hits.push(v),()=>{throw Error('unexpected actor');});
test('29 original city locations retain the rotated bench footprint on the original grade',()=>{
  const ids={shelter:[104,430,775,999],pergola:[42,90,133,160,161,308,419,458,467,471,484,529,532,690,819,820,856,931,935,1013,1143,1149,1205,1303,1312]};
  for(const key of Object.keys(ids)){
    const sites=world.sites.filter(p=>p.key===key);assert.deepEqual(sites.map(p=>p.id),ids[key]);
    for(const p of sites){
      const [u,v,w,d,h]=key==='shelter'?[-.75,-.25,2.45,.55,.89]:[0,-.65,2.7,.57,.90];
      const x=p.x+p.cos*u+p.sin*v,z=p.z-p.sin*u+p.cos*v;
      assert.equal(p.y,grade(p.x,p.z)+.073);
      assert.deepEqual(hits.filter(c=>c[0]===x&&c[1]===z),[[x,z,w/2,d/2,h,0,p.yaw]]);
    }
  }
});

test('original map destinations and F controls are preserved; street furniture gains no new action',()=>{
  const views=world.destinations(()=>true);
  for(const [key,id] of [['shelter',999],['pergola',1143]]){
    const {p,arrival}=views.get('civicSpot'+target(key));assert.equal(p.id,id);
    assert.notEqual(world.closest(...arrival.slice(0,2)),p);
    assert.equal(world.interact(p,0,()=>assert.fail('spurious action')),false);
  }
  const {p,arrival}=views.get('civicSpot'+target('vending'));assert.equal(world.closest(...arrival.slice(0,2)),p);
  const messages=[];assert.equal(world.interact(p,0,(s)=>messages.push(s)),true);assert.deepEqual(messages,['取到一瓶水']);
});
