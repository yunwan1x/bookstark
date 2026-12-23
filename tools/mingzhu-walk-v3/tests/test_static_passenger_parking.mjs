import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {parkingRow} from '../src/roads/junction-surface.js';
import {createStaticPassengerFleet,staticPassengerCenter} from '../src/vehicles/static-passenger-fleet.js';
import {staticPassengerMaterials,staticPassengerShapes} from '../src/vehicles/static-passenger-shapes.js';

const core=readFileSync(new URL('../src/core/game.js.in',import.meta.url),'utf8');
const sha=x=>createHash('sha256').update(x).digest('hex');
const between=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i+a.length);assert(i>=0&&j>i,a);return s.slice(i,j);};
const near=(a,b,e=1e-5)=>Math.abs(a-b)<e;

function lot(src,grade=()=>8.25){
  const bays=[],markings=[],other=[],paving=[],colliders=[],old=[],events=[],samples=[];
  function register(kind,rows){ // Capture the order of the real authored car/solid registrations.
    Object.defineProperty(rows,'push',{value(...values){
      for(const v of values)events.push([kind,v]);
      return Array.prototype.push.apply(rows,values);
    }});
    return rows;
  }
  const draw=(kind,rows)=>(...args)=>{events.push([kind,args]);rows?.push(args);};
  const {NQe}=vm.runInNewContext(
    between(src,'var ZC=115/570',',nw=tw')+';'+between(src,'var KK=-Math.atan2(.8,1)','var QK=')+';({NQe})',
    {parkingRow,__mzWanzhiParkingBays:register('car',bays),Xd:(_q,x,z,heading,w,l,color)=>old.push({x,z,heading,w,l,color})},
  );
  NQe(draw('paving',paving),draw('boxes',other),draw('stroke',markings),draw('text'),register('solid',colliders),
    (x,z)=>{samples.push([x,z]);return grade(x,z);});
  return structuredClone({bays,markings,paving,colliders,other,old,events,samples});
}
const officialPose=lot(core);
const oldShape=officialPose.bays.map(({pose:{x,z,heading},color})=>({x,z,heading,w:1.74,l:4.08,color}));
test('exact original 25 parked poses, six colors, 34 bays and all 44 solid registrations',()=>{
  const {bays,markings,paving,colliders,other}=officialPose;
  assert.equal(bays.length,25);
  assert.deepEqual([0,1,2].map(i=>bays.filter(b=>b.id.startsWith('wanzhi:'+i+':')).length),[11,8,6]);
  assert.equal(bays.filter(c=>c.model==='sedan').length,18);
  assert.equal(bays.filter(c=>c.model==='suv').length,7);
  assert.deepEqual([...new Set(bays.map(c=>c.color))].sort((a,b)=>a-b),
    [5528674,7438983,11039848,12899013,13158848,13946303]);
  assert.equal(new Set(bays.map(c=>c.id)).size,25);
  assert.equal(colliders.length,44);
  assert.equal(markings.filter(row=>row.at(-1)==='wanzhi-entry-parking-marks').length,37);
  assert.equal(sha(JSON.stringify([markings,paving,colliders,other,oldShape])),
    '8cbb08dd4f851a182d39c4d5210fc6fbf87f282bfb1bf61bde4083a51fa70414');
  for(const [i,bay] of bays.entries()){
    const {x,z,heading,y}=bay.pose;
    assert.deepEqual(colliders[i],[x,z,.87,2.04,1.43,0,heading]);
    assert.equal(y,8.358);
    assert.equal(bay.model,Math.abs(Math.round(x*3+z))%4===1?'suv':'sedan');
  }
  if(process.env.MZ_WANZHI_PARKING_BASE){
    const old=lot(readFileSync(process.env.MZ_WANZHI_PARKING_BASE,'utf8'));
    assert.deepEqual(old.old,oldShape);
    for(const key of ['markings','paving','colliders','other'])assert.deepEqual(officialPose[key],old[key]);
  }
});

// Golden emissions from the original NQe/tw (before sharing row layout). The return
// at an empty or terminal bay must not stop subsequent dividers or postpone a car.
const rowsBase=process.env.MZ_WANZHI_ROWS_BASE&&readFileSync(process.env.MZ_WANZHI_ROWS_BASE,'utf8');
const occupied=[[0,2,4,5,6,7,9,10,11,12,14],[0,2,4,5,6,7,9,10],[0,2,4,5,6,7]];
for(const [label,grade,rowHash] of [
  ['flat',()=>0,'666181cfce138222d176e904fba230449ce14da284d0959cca5b67e92570ac36'],
  ['slope',(x,z)=>.02*x-.013*z,'d19a47152f9cd564e8d344d8e2a28428e03dcd10e054cd195833a41997e19410'],
]){
  test('Wanzhi '+label+': every stripe, parked pose, solid and grade sample stays in order',()=>{
    const actual=lot(core,grade),{events,markings,colliders,samples}=actual;
    if(rowsBase)assert.deepEqual(actual,lot(rowsBase,grade));
    const isStripe=v=>v.at(-1)==='wanzhi-entry-parking-marks';
    const stripes=markings.filter(isStripe);
    assert.equal(stripes.length,37);
    assert.ok(stripes.every(v=>v[4]===.095&&v[5]===0&&v[6]===.144&&v[7]===13880247));
    assert.equal(sha(JSON.stringify(stripes)),'bf5d0c534c01276ad642e74bdfa583414762646015df12118ee350ceb4274a4c');
    const rowEvents=events.slice(0,events.findLastIndex(([k,v])=>k==='stroke'&&isStripe(v))+1)
      .flatMap(([k,v])=>k==='stroke'&&isStripe(v)?[['line',v]]:k==='car'||k==='solid'?[[k,v]]:[]);
    const expected=[];
    for(const [row,count] of [15,11,8].entries())for(let i=0;i<=count;i++){
      expected.push('line');
      if(occupied[row].includes(i))expected.push('wanzhi:'+row+':'+i,'solid');
    }
    assert.deepEqual(rowEvents.map(([k,v])=>k==='car'?v.id:k),expected);
    assert.equal(sha(JSON.stringify(rowEvents)),rowHash);
    assert.equal(colliders.length,44);assert.equal(samples.length,126);
    assert.equal(sha(JSON.stringify(colliders)),'3e0eae6fc4f3e22c4030e197201540a47eb201227dce10278eed78943c927c1d');
    assert.equal(sha(JSON.stringify(samples)),'e233881984beecdaca8b358ceaa0e906339b6c8d25894a4567ddc61daa0c01b0');
  });
}

const wheels=vm.runInNewContext(between(core,'var Id=class','var Vd=')+';Bd(false).wheelShapes',{
  P:T.Color,_r:T.BufferGeometry,F:T.Float32BufferAttribute,ws:g=>g.clone(),Ss:()=>null,
});
const wheelMaterial=new T.MeshStandardMaterial({vertexColors:true});
const shadow=new T.PlaneGeometry(2.15,4.5).rotateX(-Math.PI/2),shadeMaterial=new T.MeshBasicMaterial({transparent:true});
function build(bays=officialPose.bays){
  return createStaticPassengerFleet({T,bays,finishMaterial:m=>m,wheels,wheelMaterial,contactGeometry:shadow,contactMaterial:shadeMaterial});
}
function rows(root,role){
  root.updateMatrixWorld(true);
  const result=[];
  for(const mesh of root.children.filter(c=>c.userData.passengerPart===role)){
    for(let i=0;i<mesh.count;i++){
      const world=new T.Matrix4();
      mesh.getMatrixAt(i,world);
      world.premultiply(mesh.matrixWorld);
      result.push({mesh,i,world,center:new T.Vector3().setFromMatrixPosition(world)});
    }
  }
  return result;
}
function extent(record,pose){
  const tr=new T.Matrix4().makeRotationY(pose.heading).setPosition(pose.x,pose.y,pose.z).invert().multiply(record.world);
  const p=record.mesh.geometry.attributes.position,box=new T.Box3(),v=new T.Vector3();
  for(let i=0;i<p.count;i++)box.expandByPoint(v.fromBufferAttribute(p,i).applyMatrix4(tr));
  return box;
}
function fits(box){
  assert(box.min.x>=-.87001&&box.max.x<=.87001&&box.min.z>=-2.04001&&box.max.z<=2.04001,
    'original upright stall envelope: '+box.min.toArray()+' to '+box.max.toArray());
}

test('the actual stock source and shipping GLB bytes are untouched, the two compact templates are valid',()=>{
  const expected={
    sedan:['6b8169bd5ac1d42cc7094fb34ae5903dcea4ce95bd33f0c9c8824e55f4216a96','5e325efc650ff90321a84c4c31dd3d69523d2d3d804740e38faf416df17289ee'],
    suv:['9e0a16db062e09ff461b612d77512cd4d233afdc063ae0ac82e72c4b890754da','2d79b0e12dad44dcd40a83be6284536bbdd7f05932b38a51428978046d4f674e'],
  };
  for(const [model,[raw,packed]] of Object.entries(expected)){
    assert.equal(sha(readFileSync(new URL('../assets/models/car-'+model+'.glb',import.meta.url))),raw);
    assert.equal(sha(readFileSync(new URL('../prebuilt/assets/car-'+model+'.glb',import.meta.url))),packed);
    assert.equal(staticPassengerShapes[model].groups.glass[1],144);
  }
  const root=build(),mesh=root.children.find(c=>c.userData.passengerPart==='glass');
  assert.equal(mesh.material.opacity,staticPassengerMaterials.glass[0][3]);
  assert(mesh.material.opacity>.75&&mesh.material.opacity<.77);
  assert(mesh.material.isMeshPhysicalMaterial&&mesh.material.transparent&&!mesh.material.depthWrite);
  assert.equal(mesh.material.side,T.DoubleSide);
  for(const c of root.children.filter(c=>['sedan','suv'].includes(c.userData.passengerModel))){
    const attrs=c.geometry.attributes;
    assert.equal(attrs.position.count,attrs.normal.count);
    assert(c.geometry.index.count>0&&c.geometry.index.count%3===0);
    assert(Math.max(...c.geometry.index.array)<attrs.position.count);
    const n=new T.Vector3();
    for(let i=0;i<attrs.normal.count;i++){
      n.fromBufferAttribute(attrs.normal,i);
      assert(Math.abs(n.length()-1)<.012);
    }
  }
});

test('the whole lot uses 17 shared batches and zero requests even if both high-detail GLBs are unavailable',async()=>{
  const original=globalThis.fetch,attempts=[];
  globalThis.fetch=async url=>{attempts.push(String(url));return new Response('Unavailable',{status:503});};
  try{
    for(const model of ['sedan','suv'])assert.equal((await fetch('https://offline.invalid/car-'+model+'.glb')).status,503);
    const root=build(),again=build();
    assert.equal(attempts.length,2);
    assert.equal(root.children.length,17);
    assert.equal(root.children.reduce((n,c)=>n+c.count*(c.geometry.index?.count??c.geometry.attributes.position.count)/3,0),64127);
    assert.deepEqual(staticPassengerCenter(officialPose.bays),[root.position.x,root.position.z]);
    const m=new Map(officialPose.bays.map(b=>[b.id,b]));
    for(const role of Object.keys(staticPassengerMaterials)){
      const batches=rows(root,role);
      assert.equal(batches.length,25);
      for(const rec of batches){
        const bay=[...m.values()].find(({pose:p})=>Math.hypot(rec.center.x-p.x,rec.center.z-p.z)<.002);
        assert(bay);assert.equal(rec.mesh.userData.passengerModel,bay.model);
        if(role==='paint'){
          const paint=new T.Color();rec.mesh.getColorAt(rec.i,paint);
          assert.equal(paint.getHex(),bay.color);
        }
        fits(extent(rec,bay.pose));
      }
    }
    assert.equal(rows(root,'contact').length,25);
    assert.equal(rows(root,'tyre').length,100);
    assert(root.children.every((c,i)=>c.geometry===again.children[i].geometry&&
      c.material===again.children[i].material&&c.instanceMatrix!==again.children[i].instanceMatrix));
  }finally{globalThis.fetch=original;}
});

test('both preset types fit both old yaw rows on the measured grade; all four light tyres keep ground contact',()=>{
  const yaw=[-.6747409422235527,.8960553845713439];
  for(const model of ['sedan','suv'])for(const heading of yaw)
    for(const [pitch,bank] of [[-.0056,-.019],[-.0093,.0046],[.0093,-.0046]]){
      const pose={x:3,y:8.358,z:5,heading,pitch,bank};
      const root=build([{id:'fit',pose,model,color:0x545c62}]);
      for(const role of Object.keys(staticPassengerMaterials))for(const mesh of rows(root,role))fits(extent(mesh,pose));
      const planar=new T.Euler(-pitch,heading,bank,'YXZ');
      const normal=new T.Vector3(0,1,0).applyEuler(planar);
      const axles=staticPassengerShapes[model].wheels;
      for(const [i,tyre] of rows(root,'tyre').entries()){
        fits(extent(tyre,pose));
        const hub=new T.Vector3().fromArray(axles[(i%2)*2+Math.floor(i/2)]);
        hub.multiplyScalar(staticPassengerShapes[model].scale).applyEuler(planar).add(new T.Vector3(3,8.358,5));
        assert(tyre.center.distanceTo(hub)<1e-5);
        const g=tyre.mesh.geometry.attributes.position,point=new T.Vector3(),center=new T.Vector3(3,8.358,5);
        let min=Infinity;
        for(let j=0;j<g.count;j++)min=Math.min(min,point.fromBufferAttribute(g,j).applyMatrix4(tyre.world).sub(center).dot(normal));
        assert(near(min,0),'existing tire touches the sampled grade');
      }
    }
});
