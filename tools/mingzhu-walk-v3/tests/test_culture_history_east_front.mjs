import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import * as Three from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {landmarkKit} from '../src/landmarks/landmark-kit.js';

const file=new URL('../src/landmarks/culture-park.js',import.meta.url);
const candidate=readFileSync(process.env.MZ_SHUSHAN_TARGET||file,'utf8');
const baseline=process.env.MZ_SHUSHAN_A_SOURCE&&readFileSync(process.env.MZ_SHUSHAN_A_SOURCE,'utf8');
const data=JSON.parse(readFileSync(new URL('../src/assets/culture-park.json',import.meta.url)));
const [sideA,sideB]=data.buildings['318703618'];
const dx=sideB[0]-sideA[0],dz=sideB[1]-sideA[1],width=Math.hypot(dx,dz);
const near=(a,b,t=.0004)=>Math.abs(a-b)<t;
const ground=(x,z)=>6.75+.007*(x+684)+.003*(z+2576);
const base=ground(-684,-2576)+3.04,w=23.8,step=10.44;
const expected=[.23275862,.36422414,.73060345];
const weather='function waterSurface(';
const wallName='安徽博物院 · 青铜纹样与玻璃幕墙';
const T={...Three,triangulate:flat=>Three.ShapeUtils.triangulateShape(
 Array.from({length:flat.length/2},(_,i)=>new Three.Vector2(flat[2*i],flat[2*i+1])),[]).flat()};
const vector=(...v)=>new T.Vector3(...v);
const grab=(s,a,b)=>{
  const x=s.indexOf(a),y=s.indexOf(b,x+a.length);
  assert(x>=0&&y>x,[a,b].join(' .. '));return s.slice(x,y);
};
const mat=name=>new T.MeshStandardMaterial({name,side:T.DoubleSide});
const mats=Object.fromEntries(['stone','glass','strata','metal','bronze'].map(n=>[n,mat(n)]));
const info={unit:new T.BoxGeometry(1,1,1),round:new T.CylinderGeometry(.5,.5,1,12),shape:mat('structure')};
function construct(code){
  const root=new T.Group(),fixtures=new T.Group(),calls=[],solids=[];
  root.add(fixtures);
  const real=landmarkKit(T,info,fixtures,ground,(...v)=>solids.push(v));
  const kit=new Proxy(real,{get(obj,key){
    return (...args)=>{calls.push({key,args});return key==='face'?undefined:obj[key](...args);};
  }});
  const consts=grab(code,'const historyId','function texture(').replace('export const geologySouthProfile','const geologySouthProfile');
  const surfaces=grab(code,'function surfaces(','function pavementPaths(');
  const build=grab(code,'function geologySouthFront(','\nexport function culturePark');
  const produce=vm.runInNewContext(consts+surfaces+build+'\n(museumExteriors)',{printBoard:board=>board});
  produce({T},root,data,kit,ground,mats);real.finish();root.updateMatrixWorld(true);
  const wall=root.children.filter(m=>m.name===wallName);
  return {root,fixtures,calls,solids,wall};
}
const A=baseline?construct(baseline):null,B=construct(candidate);
const side=(v,offset=0)=>{
  const x=v.x-offset-sideA[0],z=v.z-sideA[1];
  return [((x*dx+z*dz)/width**2),Math.abs(x*dz-z*dx)/width];
};
function triangles(mesh){
  return mesh.flatMap(m=>{
    const p=m.geometry.attributes.position,uv=m.geometry.attributes.uv;
    const rows=[];
    for(let i=0;i<p.count;i+=3){
      rows.push({material:m.material.name,
        v:[0,1,2].map(j=>vector().fromBufferAttribute(p,i+j)),
        uv:[0,1,2].map(j=>[uv.getX(i+j),uv.getY(i+j)])});
    }
    return rows;
  });
}
const onEast=r=>r.v.every(p=>{const [u,deviation]=side(p);return deviation<.00049&&u>=-.00001&&u<=1.00001;});
const ray=(model,u,v)=>{
  const x=sideA[0]+u*dx,z=sideA[1]+u*dz;
  return new T.Raycaster(vector(x+.70,base+v*w,z),vector(-1,0,0),0,1.6).intersectObjects(model.wall,false);
};
const isFrame=c=>c.key==='rod'&&c.args[6]===.171&&c.args[7]==='#b19871';
const plain=x=>JSON.parse(JSON.stringify(x));
const meshSummary=m=>[m.name,m.material.name,
  [...m.geometry.attributes.position.array],[...m.geometry.attributes.uv.array]];

test('new stock east mesh is full-height on the left and expands right only below the existing second belt',()=>{
  assert.equal(B.wall.length,2);
  assert.deepEqual(B.wall.map(m=>[m.material.name,m.geometry.attributes.position.count/3]),[['bronze',26],['glass',14]]);
  for(const m of B.wall){
    assert.equal(m.material,mats[m.material.name]);
    assert(!m.material.transparent&&m.material.depthWrite&&m.receiveShadow&&!m.castShadow);
  }
  const values=[.135,.27,.337,.43,.524,.612,.68,.706,.77];
  const chars=(m,v)=>values.map(u=>ray(m,u,v)[0]?.object.material.name[0]).join('');
  assert.equal(chars(B,.31),'bgggggggb');
  assert.equal(chars(B,.49),'bggbbbbbb');
  assert.equal(chars(B,.88),'bggbbbbbb');
  // Near the step the particular right-hand slab must flip at the same height on the entire arm.
  for(const u of [.44,.515,.588,.690]){
    assert.equal(ray(B,u,(step-.038)/w)[0].object.material,mats.glass);
    assert.equal(ray(B,u,(step+.038)/w)[0].object.material,mats.bronze);
  }
  if(A){
    assert.equal(chars(A,.31),'bbggggbbb');
    assert.equal(chars(A,.88),'bbbbggbbb');
    assert.equal(ray(A,.27,.88)[0].object.material,mats.bronze,'old left upper column is solid');
    assert.equal(ray(A,.56,.88)[0].object.material,mats.glass,'old right upper column is glass');
  }
});
test('east sheet is one continuously mapped layer: no extra pane, crack, or per-strip UV reset',()=>{
  const east=triangles(B.wall).filter(onEast);
  assert.equal(east.length,10);
  let area=0;
  const uvAt=new Map(), joins=new Set();
  for(const row of east){
    area+=row.v[1].clone().sub(row.v[0]).cross(row.v[2].clone().sub(row.v[0])).length()/2;
    for(const [i,p] of row.v.entries()){
      const [u]=side(p),v=p.y-base,[U,V]=row.uv[i];
      assert(near(U,u*width/13,.00003)&&near(V,v/8,.000003),'continuous metric UV on real vertex');
      const key=p.toArray().join(',');
      if(uvAt.has(key)){
        joins.add(key);assert.deepEqual([U,V],uvAt.get(key),'same point has same UV across quads and materials');
      }
      uvAt.set(key,[U,V]);
    }
  }
  assert(joins.size>=8);
  assert(near(area,width*w,.018),'same original area, not a glass layer sitting over old copper');
  for(let i=0;i<41;i++)for(let j=0;j<21;j++)assert.equal(ray(B,(i+.391)/41,(j+.683)/21).length,1,[i,j].join('/'));
  console.log('SHUSHAN-A/B-EAST',JSON.stringify({triangles:east.length,sharedVertices:joins.size,eastArea:area,eastSamples:41*21,angle:expected,shoulder:step/w}));
});
test('only the five already-instanced edge trims travel with the glass; the old floor bands and doorway stay put',()=>{
  const frame=B.calls.filter(isFrame);
  assert.equal(frame.length,5);
  const [l,m,r]=expected;
  const target=[[l,0,l,w],[m,step,m,w],[m,step,r,step],[r,0,r,step],[l,.11,r,.11]];
  const observed=frame.map(({args:[x,y,z,X,Y,Z]})=>
    {
      const floor=ground((x+X)/2,(z+Z)/2);
      return [side(vector(x,0,z),.25)[0],y+floor-base,side(vector(X,0,Z),.25)[0],Y+floor-base];
    });
  for(let i=0;i<target.length;i++)for(let j=0;j<4;j++)assert(near(observed[i][j],target[i][j],.00015),[i,j]);
  const rods=B.fixtures.children.find(m=>m.geometry===info.round);
  assert.equal(rods.count,29);
  const matrix=new T.Matrix4();
  for(let i=0;i<frame.length;i++){
    rods.getMatrixAt(24+i,matrix);
    const [x,y,z,X,Y,Z]=frame[i].args;
    const ends=[vector(0,-.5,0).applyMatrix4(matrix),vector(0,.5,0).applyMatrix4(matrix)];
    const floor=ground((x+X)/2,(z+Z)/2);
    const start=vector(x,floor+y,z),end=vector(X,floor+Y,Z);
    const error=Math.min(ends[0].distanceTo(start)+ends[1].distanceTo(end),ends[1].distanceTo(start)+ends[0].distanceTo(end));
    assert(error<.00043,'actual rod matrix follows visible edge '+i+' '+error);
  }
  assert.equal(B.calls.filter(c=>c.key==='rod'&&c.args[6]===.125).length,24);
  assert.equal(B.calls.filter(c=>c.key==='box'&&near(c.args[0],-622.3)&&near(c.args[2],-2576.16)).length,1);
  assert.equal(B.calls.filter(c=>c.key==='face'&&c.args[5]?.title==='安徽博物院').length,1);
  assert.deepEqual(B.solids,[]);
  if(A){
    assert.deepEqual(plain(B.calls.filter(c=>!isFrame(c))),plain(A.calls.filter(c=>!isFrame(c))), 'all original non-east fixtures, sign and canopy');
    assert.deepEqual(B.solids,A.solids);
  }
});
test('every other historic façade, original roof, side entrance structures, and separate geology museum are untouched',()=>{
  assert.equal(triangles(B.wall).filter(r=>!onEast(r)).length,30);
  const originals=m=>m.root.children.filter(o=>o.isMesh&&o.name!==wallName).map(meshSummary);
  assert.equal(originals(B).length,7);
  if(A){
    assert.deepEqual(plain(triangles(B.wall).filter(r=>!onEast(r))),plain(triangles(A.wall).filter(r=>!onEast(r))));
    assert.deepEqual(originals(B),originals(A));
    assert.equal(grab(candidate,weather,'function bridge('),grab(baseline,weather,'function bridge('),'water material untouched');
    assert.equal(candidate.slice(candidate.indexOf('export function culturePark')),baseline.slice(baseline.indexOf('export function culturePark')),
      'normal places, bridge/solid/water registration, people and interaction wiring unchanged');
  }
});
