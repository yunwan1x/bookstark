import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import * as Three from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {anhuiFameMuseum,buildAnhuiFameMuseum} from '../src/landmarks/anhui-fame-museum.js';
import {tiledRoof} from '../src/landmarks/heritage-architecture.js';
import {streetMaterials} from '../src/world/community-street.js';
import {installInfill} from '../src/world/infill.js';
import {footprint,wallDepth,walkingBody} from '../src/roads/road-clearance.js';

const read=name=>readFileSync(new URL(name,import.meta.url),'utf8');
const pick=(s,left,right)=>{
  const a=s.indexOf(left),b=s.indexOf(right,a+left.length);
  assert(a>=0&&b>a);
  return s.slice(a,b);
};
const T={...Three,triangulate:flat=>Three.ShapeUtils.triangulateShape(
  Array.from({length:flat.length/2},(_,i)=>new Three.Vector2(flat[2*i],flat[2*i+1])),[]).flat()};
const assetSources=[];
globalThis.Image=class{
  set src(url){assetSources.push(String(url));}
  decode(){return Promise.reject(Error('Only the render-independent geometry is tested here'));}
};
const glyphs=[];
globalThis.document={createElement(type){
  assert.equal(type,'canvas');const canvas={};
  canvas.getContext=()=>new Proxy({canvas,fillText(t,x,y){glyphs.push([t,x,y,this.fillStyle]);}},{get:
    (o,k)=>k in o?o[k]:()=>null});
  return canvas;
}};
const m=streetMaterials(T,null),entry=read('../src/core/game.js.in'),integration=read('../src/core/integration.js');
const w7=pick(entry,'function W7(','function Mbt(');
const cull=pick(integration,'let __mzFameMuseum;','// Keep the original low-detail car');
const {east,ring,wallTop,range}=anhuiFameMuseum,ground=()=>-13;
const context={__mzTHREE:T,__mzFill:{outer:{}},__mzNeighborhoods:{materials:m},K:ground,
  W:new Map(),U:new T.Scene(),e9:{old:[1,2,3]},buildAnhuiFameMuseum,anhuiFameMuseum,
  H(){throw Error('A static facade must not use the HUD, map, or input');},
  W7:undefined,yi:T.CanvasTexture,ma:T.PlaneGeometry,I:T.Mesh,Dr:T.MeshBasicMaterial,Ke:T.SRGBColorSpace,
  document:globalThis.document,N7:[],ybt:[],__mzExtraCull:[],x7:false,o9:0,s9:0,f9:false,__mzLowDetail:()=>false,
  __mzCullWanzhiParking(){},syncShangzeCaps(){}};
vm.runInNewContext(w7+'\n'+cull+'\n'+read('../src/rendering/cull-world.js')+
  '\nthis.update=__mzCullWorld;this.oldPlaque=W7;',context);
const x=9585.706253047761,z=7468.904692594034;
context.update(x,z,false);
const site=context.U.children[0];
site.updateMatrixWorld(true);

test('mounts one facade at the original public road camera, without adding a destination or recycling shared meshes',()=>{
  assert.equal(ring.length,17);assert.deepEqual(ring[0],ring.at(-1));assert.equal(new Set(ring.slice(0,-1).map(String)).size,16);
  assert.equal(site.name,'安徽名人馆 · 滨湖新馆外观（拟合）');
  assert.deepEqual(site.position.toArray(),[east[0],-13,east[1]]);
  assert.equal(site.visible,true);
  assert.equal(context.W.size,1);
  assert.deepEqual(Array.from(context.W.get(site)),[...east,range]);
  assert.deepEqual(Object.keys(context.e9),['old']);
  const meshes=site.children.slice(),position=m.unit.getAttribute('position');
  for(const [a,b] of [[0,0],[11240,8490],[-40,-200],[x,z],[0,0],[x,z]]){
    context.update(a,b,false);
    assert.equal(site.visible,a===x);
    assert.equal(context.U.children.length,1);
    assert.deepEqual(site.children,meshes);
    assert.equal(m.unit.getAttribute('position'),position);
  }
  context.__mzLowDetail=()=>true;context.update(x,z,false);assert.equal(site.visible,true);
  assert.equal(context.U.children[0],site);
  assert.equal(context.U.children.some(q=>q.isLight),false);
  const glyphsHere=glyphs.filter(([text])=>text.replaceAll('　','')==='安徽名人馆');
  assert.deepEqual(glyphsHere,[['安　徽　名　人　馆',384,89,'#282c2c']]);
  const name=meshes.find(m=>m.name==='安徽名人馆 · 五字馆名');
  assert(name.material.map.isCanvasTexture);
  assert.equal(name.material.transparent,false);assert.equal(name.material.alphaTest,.35);
  assert.equal(name.castShadow,false);
  const originalTitle=context.oldPlaque('原标准牌',0,3,0,4,1);
  assert.equal(originalTitle.parent,context.U);
  assert.equal(originalTitle.material.alphaTest,0,'legacy signs keep their original opaque background');
  context.U.remove(originalTitle);
  assert(assetSources.every(u=>u.endsWith('/venue-surfaces.webp')));
});

test('the full visible base lies on the actual polygon, with shared tile material and a bounded draw cost',()=>{
  const p=new T.Vector3(),inst=new T.Matrix4(),tol=.026;
  const stats={meshes:0,triangles:0,casters:0,minY:Infinity,maxY:-Infinity,vertices:0};
  for(const mesh of site.children){
    stats.meshes++;stats.casters+=Number(mesh.castShadow);
    const pos=mesh.geometry.attributes.position;
    const count=mesh.isInstancedMesh?mesh.count:1;
    stats.triangles+=mesh.geometry.index.count/3*count;
    for(let i=0;i<count;i++){
      if(mesh.isInstancedMesh)mesh.getMatrixAt(i,inst);
      else inst.identity();
      for(let j=0;j<pos.count;j++){
        p.fromBufferAttribute(pos,j).applyMatrix4(inst).applyMatrix4(mesh.matrixWorld);
        assert(p.toArray().every(Number.isFinite));
        assert(wallDepth(footprint(p.x,p.z,0,walkingBody),ring)>walkingBody.walkRadius-tol,
          'outside map footprint: '+p.toArray().join(',')+' / '+mesh.name);
        stats.minY=Math.min(stats.minY,p.y);stats.maxY=Math.max(stats.maxY,p.y);stats.vertices++;
      }
    }
  }
  assert(stats.meshes<=5&&stats.casters<=2,JSON.stringify(stats));
  assert(stats.triangles<2140,JSON.stringify(stats));
  assert.equal(stats.minY,-13.5);
  assert(stats.maxY>-13+26.8&&stats.maxY<-13+28,JSON.stringify(stats));
  const shell=site.children.find(v=>v.name.includes('石墙'));
  assert.equal(shell.material.userData.finish,'stone');
  assert.equal(shell.material.vertexColors,true);
  assert(shell.geometry.attributes.uv.count===shell.geometry.attributes.position.count);
  const roof=site.children.find(v=>v.material.userData.finish==='clayTile');
  assert.equal(roof.count,30);
  console.log('FAME-REAL-THREE',JSON.stringify(stats));
});

function lookLocal(u,y){
  const V=(...v)=>new T.Vector3(...v).applyMatrix4(site.matrixWorld);
  const ray=new T.Raycaster(V(u,y,12),V(u,y,0).sub(V(u,y,12)).normalize());
  const hit=ray.intersectObject(site,true)[0];
  return hit?{z:site.worldToLocal(hit.point.clone()).z,name:hit.object.name}:null;
}
test('the entrance is closed at human height; the five old-map facade cuts have real upper depth and no co-planar window overlay',()=>{
  const walking=[-27,-16,-8,1.4,8,16,27].map(u=>lookLocal(u,1.64));
  assert(walking.every(h=>h&&Math.abs(h.z)<.003),JSON.stringify(walking));
  const portal=[-16,-9.5,1.4,9.5,16].map(u=>lookLocal(u,4.86));
  assert(portal.every(h=>h&&h.z < -.202&&h.z > -1.35),JSON.stringify(portal));
  for(const u of [-28.32,-26.28,-24.24,-22.2,22.2,24.24,26.28,28.32]){
    assert(Math.abs(lookLocal(u,4.13).z+.195)<.002);
    assert(Math.abs(lookLocal(u+.62,4.13).z)<.003);
  }
  assert(Math.abs(lookLocal(1.4,10.22).z)<.003,'stone stays above the stepped fascia and below the non-solid title plane');
  assert(lookLocal(1.4,8.94).z>-.005,'physical upper centre fascia');
  assert(lookLocal(17,6.97).z>-.005,'physical lower side fascia');
});

test('old locked camera can see the new roof and flanks geometrically, not a promise about visibility through the old parked car or trees',()=>{
  const c=new T.PerspectiveCamera();
  c.matrixWorld.fromArray([-0.02364452485437618,-1.3877787807814457e-17,-0.9997204291422731,0,
    0.08229097822784062,0.996606445350994,-0.00194627520182665,0,
    0.9963278232322511,-0.08231399082085733,-0.023564285867132995,0,x,-11.87,z,1]);
  c.matrixWorldInverse.copy(c.matrixWorld).invert();
  c.projectionMatrix.fromArray([1.1275298470446398,0,0,0,0,1.8040477552714238,0,0,0,0,
    -1.0000581412250356,-1,0,0,-.500014535306259,0]);
  c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
  const regions={south:[140,345],central:[345,635],north:[635,850]};
  const rows=[];
  for(const [name,[l,r]] of Object.entries(regions)){
    let roof=0,upper=0,bright=0;
    for(let px=l;px<r;px+=18)for(let py=215;py<=315;py+=10){
      const ray=new T.Raycaster();
      ray.setFromCamera(new T.Vector2(2*px/1021-1,1-2*py/638),c);
      const h=ray.intersectObject(site,true)[0];
      if(!h)continue;
      if(h.object.material.userData.finish==='clayTile')roof++;
      if(h.point.y>-13+wallTop)upper++;
      if(h.object.material.userData.finish==='stone'&&h.point.y>-13+8)bright++;
    }
    rows.push({name,roof,upper,bright});
    assert(roof>0&&upper>0&&bright>0,JSON.stringify(rows));
  }
  console.log('FAME-OLD-CAMERA-RAYS',JSON.stringify(rows));
});

test('reuses the outlying footprint handler; stops at the actual walls but never blocks either existing road',()=>{
  assert.match(integration,/if\(outer\)__mzFill\.addOuter\(anhuiFameMuseum\.ring,anhuiFameMuseum\.wallTop\);/);
  const old=installInfill(T,new T.Scene(),{extensions:[],houses:[],water:[]},ground,()=>{},null);
  const next=installInfill(T,new T.Scene(),{extensions:[],houses:[],water:[]},ground,()=>{},null);
  next.addOuter(ring,wallTop);
  const roadBody={halfWidth:1.143513339054713,halfLength:2.3401552874039875};
  const testAt=(f,point,body=walkingBody,angle=Math.PI/2)=>f.blocked(...point,0,!body.walkRadius,body,angle);
  for(const p of [[9483.1,7480.5],[9404.8,7427.0],[9440,7480.0]])assert(!testAt(old,p)&&testAt(next,p));
  for(const p of [[9485.1,7480.5],[9402.8,7427.0],[9418.0,7480.0]])assert(!testAt(next,p),'old West concavity remains free');
  assert.equal(old.cameraLimit(9489,-11.87,7480.5,9469,-11.87,7480.5,.42,1),1);
  assert(next.cameraLimit(9489,-11.87,7480.5,9469,-11.87,7480.5,.42,1)<.30);
  const roads=JSON.parse(read('../infill/outer.json')),counts={};
  for(const key of ['rim-1518586363-7007','rim-328909956-828']){
    const path=roads.roads.find(r=>r[1]===key)[5],w=roads.tags[key].width;
    let tested=0;
    for(let i=1;i<path.length;i++){
      const [a,b]=path[i-1],[A,B]=path[i],dx=A-a,dz=B-b,len=Math.hypot(dx,dz),n=Math.ceil(len/.5);
      if(Math.max(a,A)<9360||Math.min(a,A)>9620||Math.max(b,B)<7380||Math.min(b,B)>7560)continue;
      for(let j=0;j<=n;j++)for(const off of [-w/2,-1,0,1,w/2])for(let k=0;k<16;k++){
        const p=[a+dx*j/n+off*dz/len,b+dz*j/n-off*dx/len],angle=k*Math.PI/8;
        assert.equal(testAt(next,p,roadBody,angle),testAt(old,p,roadBody,angle));
        tested++;
      }
    }
    assert(tested>30000);counts[key]=tested;
  }
  console.log('FAME-A-B-ORIGINAL-ROAD-OBB',JSON.stringify(counts));
});

test('optional large roof keeps every legacy roof call unchanged',()=>{
  const record=()=>{
    const calls=[];
    return {calls,kit:new Proxy({},{get(_,k){return (...values)=>calls.push([k,...values.map(x=>x?.isMaterial?x.name:x)]);}})};
  };
  const oldFile=process.env.MZ_FAME_OLD_HERITAGE;
  const tmp=record();
  tiledRoof(tmp.kit,T,0,-34.4,19.1,6.12,5.73);
  assert.equal(tmp.calls.filter(c=>c[0]==='rod').length,4);
  assert.equal(tmp.calls.filter(c=>c[0]==='cyl').length,134);
  if(oldFile){
    const code=readFileSync(oldFile,'utf8').replace(/^import.*;$/gm,'').replaceAll('export function ','function ');
    const old=vm.runInNewContext(code+'\ntiledRoof',{interiorFinish:()=>tmp.calls.find(c=>c[0]==='finishBox')[1]});
    const previous=record();old(previous.kit,T,0,-34.4,19.1,6.12,5.73);
    assert.deepEqual(tmp.calls,previous.calls);
  }
  const large=record();
  tiledRoof(large.kit,T,0,-24.68,69.6,29.5,22.45,'#50565a','#3c4549',{rise:4.96,eavePitch:7.6});
  assert.equal(large.calls.filter(c=>c[0]==='finishBox').length,10);
  assert.equal(large.calls.some(c=>c[0]==='cyl'||c[0]==='rod'),false);
  assert(large.calls.length<45,'large eave keeps many fewer repeated pieces');
});
