import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {expandMap} from '../src/world/map-paths.js';
import {swanDeckFooting,swanShelterDetour,swanShelterSignInstaller,swanShelterSignSites,swanWaterGuard} from '../src/landmarks/swan/swan-shore-life.js';

const release=resolve(process.argv[2]??'release'),asset=n=>readFileSync(resolve(release,'assets',n));
const data=JSON.parse(asset('district.json'));
const {features,roadDetails:tags,swanMap}=expandMap(data,asset(data.pathFile));
const get=id=>features.find(f=>f[1]===id);
const distance=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
const routeLength=p=>p.slice(1).reduce((s,b,i)=>s+distance(p[i],b),0);
const ringContains=([x,z],ring)=>{
  let inside=false;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [a,b]=ring[i],[c,d]=ring[j];
    if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)inside=!inside;
  }
  return inside;
};
const wet=p=>ringContains(p,swanMap.outer)&&!swanMap.islands.some(r=>ringContains(p,r));

// The original generic 7% bridge ramp with the same 2.5m source sampling.
// These test profiles supplement the browser check; these two ways use the
// real generated Ml/Ol sampler in the product, not a second slope formula.
function bridgeProfile(row){
  const anchors=row[5],parts=[];let along=0;
  for(let i=1;i<anchors.length;i++){
    const a=anchors[i-1],b=anchors[i],l=distance(a,b),n=Math.ceil(l/2.5);
    for(let j=0;j<n;j++){
      const at=f=>({x:a[0]+(b[0]-a[0])*f,z:a[1]+(b[1]-a[1])*f,
        s:along+l*f});
      parts.push({a:at(j/n),b:at((j+1)/n),width:tags[row[1]].width});
    }
    along+=l;
  }
  for(const p of parts)for(const v of [p.a,p.b])v.rise=.07*Math.min(v.s,along-v.s);
  return parts;
}
const deckIds=['1539328526','497885468'];
for(const id of deckIds){
  assert.equal(get(id)[3],'footway');assert.equal(get(id)[4],1);
  assert.equal(tags[id]?.bridge,'yes');assert.equal(tags[id]?.width,2.7);
}
const known=deckIds.map(get),ground=()=>.18,waterY=.24;
const audit=swanDeckFooting(features,bridgeProfile,ground,waterY);
const test={};
for(const row of known){
  const id=row[1],parts=bridgeProfile(row),meta={centre:0,outside:0,legacyWaterStops:0,dryExit:0};
  for(const {a,b,width} of parts){
    const L=distance([a.x,a.z],[b.x,b.z]),n=Math.ceil(L/.10);
    const rx=(b.z-a.z)/L,rz=(a.x-b.x)/L;
    for(let j=0;j<n;j++){
      const t=(j+.5)/n,x=a.x+t*(b.x-a.x),z=a.z+t*(b.z-a.z),y=a.rise+t*(b.rise-a.rise);
      if(!wet([x,z])){meta.dryExit++;continue;}
      const on=audit(x,z,y);
      assert.equal(on,id,JSON.stringify({id,x,z,y}));
      assert.equal(swanWaterGuard(true,y,false,on),false,'walking supported on the wet span');
      assert.equal(swanWaterGuard(true,y,true,on),true,'vehicle remains off the pedestrian span');
      meta.centre++;
      if(y<.55){
        meta.legacyWaterStops++;
        for(const side of [-1,1]){
          const e=side*(width*.5+.24),p=[x+rx*e,z+rz*e];
          if(!wet(p)||audit(...p,y)!==null)continue; // A nearby bent span may own the point.
          assert.equal(swanWaterGuard(true,y,false,audit(...p,y)),true);
          meta.outside++;
        }
      }
      // A player outside the matching level is not put on the bridge.
      assert.equal(audit(x,z,y+.42),null);
    }
  }
  assert.ok(meta.centre>100&&meta.legacyWaterStops>=15&&meta.outside>=12&&meta.dryExit>8,JSON.stringify(meta));
  test[id]=meta;
}
assert.equal(swanWaterGuard(true,.25,false,null),true,'unrelated low water remains blocked');
assert.equal(swanWaterGuard(true,2.16,false,null),false,'unrelated higher deck keeps old rule');
assert.equal(swanWaterGuard(false,.25,true,'1539328526'),false,'dry unrelated ground stays unchanged');
const check=[-322,-3803.65,1.75];
const onlyNorth=known.slice(0,1);
assert.equal(swanDeckFooting(onlyNorth,()=>null,ground,waterY)(...check),null,'missing provider fails closed');
let called=false;
const movedId=[...onlyNorth[0].slice(0,5),onlyNorth[0][5].map(([x,z])=>[x+5,z])];
swanDeckFooting([movedId],()=>{called=true;return bridgeProfile(movedId);},ground,waterY);
assert.equal(called,false,'survey change beyond audited area does not whitelist a new crossing');
const exact=bridgeProfile(onlyNorth[0])[8],x=(exact.a.x+exact.b.x)*.5,z=(exact.a.z+exact.b.z)*.5,y=(exact.a.rise+exact.b.rise)*.5;
assert.equal(swanDeckFooting(onlyNorth,bridgeProfile,()=>waterY-y-.05,waterY)(x,z,y),null,'a submerged slab cannot bypass lake water');

const detour=swanShelterDetour(features,tags);
assert.ok(detour);
assert.deepEqual(detour.route[0],[-859.1,-3535.9]);assert.deepEqual(detour.route.at(-1),[-835.8,-3504.7]);
assert.ok(detour.route.some(p=>distance(p,[-830.1,-3550.9])<.001));
assert.ok(Math.abs(routeLength(detour.route)-98.4548884288)<.01);
assert.ok(!swanShelterDetour(features.filter(f=>f[1]!=='1461774152'),tags),'optional guide disappears when the mapped steps are missing');
assert.equal(swanShelterDetour(features,{...tags,1461774152:{access:'private'}}),null);
assert.deepEqual(Object.values(detour.poses).map(({label})=>label),
  ['天鹅湖南岸 · 绕行西端（游戏引导）','天鹅湖南岸 · 绕行东端（游戏引导）']);
assert.ok(detour.route.every(p=>!wet(p)));
const signs=swanShelterSignSites(detour,(x,z)=>!wet([x,z]));
assert.equal(signs.length,2,JSON.stringify(signs));
assert.ok(signs.every(({found})=>!wet(found)));
assert.deepEqual(swanShelterSignSites(detour,()=>false),[],'skip a sign that cannot be placed safely');
// Gate the actual packed entry: the prepare phase cannot access Rapier, and
// the only sign call must occur in the init run after live physics exists.
const entry=readFileSync(resolve(release,'game.js'),'utf8');
const prepare=entry.indexOf('await __mzPrepareDistrict(');
const physics=entry.indexOf('H9=O,B9=new _Ke',prepare);
const thenInit=entry.indexOf('__mzInitV3(),__mzTrackSun',physics);
assert.ok(prepare>=0&&physics>prepare&&thenInit>physics,'load installs the physics world before game init');
const init=entry.indexOf('function __mzInitV3() {');
assert.ok(init>=0);
const initCode=entry.slice(init,entry.indexOf('\n}\n',init));
assert.match(initCode,/__mzSwan\.installShelterSigns\(registerFixture,/);
assert.equal((entry.match(/__mzSwan\.installShelterSigns\(/g)??[]).length,1);
const register=initCode.match(/\n  function registerFixture\([^\n]+\)\{[\s\S]*?\n  \}/)?.[0];
assert.ok(register,'same named active-world adapter used in the release');

const modelNodes=[],visibleCopy=[];
class Model {
  position={set(){}}; rotation={set(){}}; scale={set(){}};
  matrix={clone(){}}; updateMatrix(){} setMatrixAt(){} setColorAt(){} computeBoundingSphere(){}
}
const T={Object3D:Model,CanvasTexture:Model,MeshBasicMaterial:Model,Mesh:Model,InstancedMesh:Model,Color:Model};
const context={T,materials:{unit:{id:1},shape:{id:2},panel:{id:3}}};
let drySamples=0,clearSamples=0;
const install=swanShelterSignInstaller(context,{add:n=>modelNodes.push(n)},ground,detour,(x,z)=>{
  drySamples++;
  return !wet([x,z]);
});
assert.equal(drySamples,0,'planning must not need clearance or physics');
assert.equal(modelNodes.length,0,'signs are not drawn before live init');
swanShelterSignInstaller(null,null,ground,detour,()=>false)(
  ()=>assert.fail('unsafe sign registers a body'),()=>assert.fail('never query physics for a wet site'));

const originalFetch=globalThis.fetch,originalDocument=globalThis.document;
const localResponse=file=>new Response(readFileSync(new URL(file)),{headers:{'content-type':'application/wasm'}});
try{
  globalThis.fetch=(file,options)=>String(file).startsWith('file:')?Promise.resolve(localResponse(file)):originalFetch(file,options);
  const {default:R}=await import(pathToFileURL(resolve(release,'engine.js')).href);
  await R.init();
  globalThis.document={createElement(name){
    assert.equal(name,'canvas');
    const g={save(){},scale(){},fillRect(){},fillText(line){visibleCopy.push(line);},restore(){}};
    return {getContext:()=>g};
  }};
  const world=new R.World({x:0,y:0,z:0});
  try{
    const posts=[];
    const solid=new Function('H9','B9',register+'\nreturn registerFixture;')(R,{createCollider(desc,bounds){
      posts.push({body:world.createCollider(desc),bounds});
    }});
    install(solid,()=>{clearSamples++;return true;});
    install(()=>assert.fail('duplicate collider'),()=>assert.fail('duplicate clearance'));
    assert.ok(clearSamples>0&&drySamples>=clearSamples);
    assert.equal(modelNodes.length,3,'two sign faces and one batch of frames/posts');
    assert.deepEqual(visibleCopy,[
      '天鹅湖南岸 · 西端','顺原步道绕行','游戏引导 · 沿现有铺装步道',
      '天鹅湖南岸 · 东端','顺原步道绕行','游戏引导 · 沿现有铺装步道',
    ]);
    assert.equal(posts.length,4,'two physical legs per visible sign');
    world.updateSceneQueries();
    const capsule=new R.Capsule(.34,.19),rotation={x:0,y:0,z:0,w:1};
    const hit=(x,z)=>world.intersectionWithShape({x,y:.57,z},rotation,capsule);
    for(const [i,{body,bounds}] of posts.entries()){
      const {found:[x,z],face}=signs[Math.floor(i/2)],u=i%2?.36:-.36;
      const X=x+Math.cos(face)*u,Z=z-Math.sin(face)*u;
      assert.ok(Math.hypot(body.translation().x-X,body.translation().z-Z)<.001);
      assert.ok(Math.abs(body.rotation().y-Math.sin(face*.5))<.0001);
      assert.equal(hit(X,Z)?.handle,body.handle,'the real Rapier capsule hits the placed leg');
      assert.ok(bounds[0]<X&&bounds[3]>X&&bounds[2]<Z&&bounds[5]>Z&&bounds[1]===0&&bounds[4]===.99);
    }
    for(let i=1;i<detour.route.length;i++){
      const a=detour.route[i-1],b=detour.route[i],n=Math.ceil(distance(a,b)/.15);
      for(let j=0;j<=n;j++)assert.equal(hit(a[0]+(b[0]-a[0])*j/n,a[1]+(b[1]-a[1])*j/n),null,
        'the capsule never hits a guide on the original walk');
    }
  }finally{world.free();}
}finally{
  globalThis.fetch=originalFetch;
  if(originalDocument===undefined)delete globalThis.document;else globalThis.document=originalDocument;
}
console.log(JSON.stringify({bridges:test,detour:detour.length,signs:signs.map(s=>s.found),
  startup:{physicsBeforeGuide:true,clearSamples,posts:4,registeredOnce:true}}));
