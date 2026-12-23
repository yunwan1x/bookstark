// The photographed style is for one part of the model, not a reconstructed real shore survey.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {landmarkKit} from '../src/landmarks/landmark-kit.js';
import {qingyuanGeeseRail} from '../src/landmarks/parks/qingyuan-campus.js';
import {configureQingyuanGround,qingyuanGround,qingyuanWater} from '../src/landmarks/parks/qingyuan-terrain.js';
import {boxDepth,footprint,walkingBody} from '../src/roads/road-clearance.js';

const atlas=JSON.parse(readFileSync(new URL('../src/assets/qingyuan-map.json',import.meta.url),'utf8'));
const a=[-4212.2,1095],b=[-4203.7,1099.6],delta=b.map((p,i)=>p-a[i]),len=Math.hypot(...delta);
const normal=[delta[1]/len,-delta[0]/len],dry=()=>3.155606060606054;
const at=(t,v)=>a.map((p,i)=>p+delta[i]*t+normal[i]*v);
const ground=(x,z)=>qingyuanGround(x,z,dry());
const close=(a,b)=>{assert.ok(Math.abs(a-b)<1e-8,[a,b]);};
function receive(paths=atlas.paths,world=atlas,K=ground){
  configureQingyuanGround(world,dry);
  const draw=[],physical=[];
  const ok=qingyuanGeeseRail({box:(...p)=>draw.push(p),solid:(...p)=>physical.push(p)},paths,K);
  return {ok,draw,physical};
}

test('one dry 6.96m stretch, five square posts and two real horizontal beams, with no hidden wide collider',()=>{
  const {ok,draw,physical}=receive();
  assert.equal(ok,true);
  assert.equal(draw.length,13);
  assert.equal(physical.length,13);
  const [west,east]=[0,4].map(i=>[draw[i][0],draw[i][2]]);
  close(Math.hypot(...west.map((x,i)=>east[i]-x)),len*.72);
  for(const [i,[x,y,z,w,h,d,,yaw]] of draw.entries()){
    const [X,Z,W,D,H,B,Y]=physical[i];
    assert.deepEqual([X,Z,W,D,H,Y],[x,z,w*.5,d*.5,h,yaw],'same position, orientation and dimensions');
    close(B+h*.5,y);
    const f=i<5?.14+.18*i:.14+.18*(Math.floor((i-5)/2)+.5);
    const p=at(f,1.923);
    close(x,p[0]);close(z,p[1]);
    assert.equal(qingyuanWater(x,z),false);
    for(const u of [-1,1])for(const v of [-1,1]){
      const xx=x+Math.cos(yaw)*u*w*.5+Math.sin(yaw)*v*d*.5;
      const zz=z-Math.sin(yaw)*u*w*.5+Math.cos(yaw)*v*d*.5;
      assert.equal(qingyuanWater(xx,zz),false,'whole timber footprint is still dry');
    }
  }
  assert.ok(draw.slice(0,5).every(p=>p[3]===.20&&p[5]===.20));
  for(const n of [5,6]){
    const r=draw.filter((_,i)=>i>=5&&(i-n)%2===0),worldY=r.map(p=>p[1]+ground(p[0],p[2]));
    assert.equal(r.length,4);
    for(const y of worldY)close(y,worldY[0]);
    assert.ok(Math.max(...r.map(p=>p[1]+ground(p[0],p[2])+p[4]*.5))<
      Math.min(...draw.slice(0,5).map(p=>p[1]+ground(p[0],p[2])+p[4]*.5)));
  }
});
function depth(p,c){
  const [x,z,w,d,,,yaw]=c,C=Math.cos(yaw),S=Math.sin(yaw),dx=p[0]-x,dz=p[1]-z;
  return boxDepth(footprint(dx*C-dz*S,dx*S+dz*C,0,walkingBody),0,0,w,d);
}
test('the original paving and both open ends are not narrowed for the normal .42m player capsule',()=>{
  const {physical}=receive();
  let max=-Infinity,checked=0;
  function clear(p){
    assert.equal(qingyuanWater(...p),false);
    for(const c of physical)max=Math.max(max,depth(p,c));
    checked++;
  }
  for(let i=0;i<=180;i++)for(let j=0;j<=30;j++)clear(at(i/180,-1.323+2.646*j/30));
  for(const across of [.071,.95])for(let j=0;j<=25;j++)clear(at(across,1.41+.60*j/25));
  assert.ok(max<-.025,'old paved walking body and the two open ends stay clear: '+max);
  assert.ok(checked>5500);
  assert.ok(physical.some(c=>depth(at(.50,1.923),c)>0),'moving into the wood does not walk through it');
  for(const p of [[-4201.1,1104],[-4207.05,1109.95],[-4207.05,1115.55],[-4211,1114.92]]){
    assert.ok(physical.every(c=>depth(p,c)<0),'original viewpoint and seat approach');
  }
});

test('a removed, re-shaped, ambiguous or newly wet old strip fails closed before placing anything',()=>{
  const ref=['',2.7,[a,b]];
  for(const paths of [[],[['',2.4,[a,b]]],[ref,ref],[['',2.7,[a,[b[0],b[1]+.1]]]]]){
    const r=receive(paths);
    assert.deepEqual(r,{ok:false,draw:[],physical:[]});
  }
  const wet=structuredClone(atlas),[x,z]=at(.49,1.923);
  wet.ponds['486300630']=[[x-1,z-1],[x+1,z-1],[x+1,z+1],[x-1,z+1],[x-1,z-1]];
  assert.deepEqual(receive(atlas.paths,wet),{ok:false,draw:[],physical:[]});
  assert.deepEqual(receive(atlas.paths,atlas,()=>NaN),{ok:false,draw:[],physical:[]});
  assert.equal(receive([['',2.7,[b,a]]]).ok,true,'survey packing orientation has no effect');
});

test('the original shape batch is reused, with only 13 added box instances and no new random draws',()=>{
  receive();
  const m={unit:new T.BoxGeometry(),shape:new T.MeshStandardMaterial()};
  const random=Math.random;
  function make(add){
    let draws=0;
    Math.random=()=>{draws++;return random();};
    try{
      const root=new T.Group(),solids=[];
      const kit=landmarkKit(T,m,root,ground,(...p)=>solids.push(p));
      kit.bench(-4211,1114,2.40);
      if(add)assert.ok(qingyuanGeeseRail(kit,atlas.paths,ground));
      kit.finish();
      assert.equal(root.children.length,1);
      const [body]=root.children;
      assert.equal(body.geometry,m.unit);assert.equal(body.material,m.shape);
      assert.equal(body.castShadow,true);assert.equal(body.receiveShadow,true);
      return {draws,solids,count:body.count,matrices:body.instanceMatrix.array,colors:body.instanceColor.array};
    }finally{Math.random=random;}
  }
  const old=make(false),next=make(true);
  assert.deepEqual(next.solids[0],old.solids[0]);
  assert.equal(next.solids.length,old.solids.length+13);
  assert.equal(next.count,old.count+13);
  assert.equal(next.draws,old.draws);
  assert.deepEqual(next.matrices.slice(0,old.matrices.length),old.matrices);
  assert.deepEqual(next.colors.slice(0,old.colors.length),old.colors);
});
