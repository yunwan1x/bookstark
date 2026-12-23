import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import * as Three from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {buildWendiangeExterior,wendiangeWestJoin} from '../src/landmarks/parks/qingyuan-campus.js';
import {wendiangeWestSurvey} from '../src/world/infill.js';

const atlas=JSON.parse(readFileSync(new URL('../src/assets/qingyuan-map.json',import.meta.url),'utf8'));
const T={...Three,triangulate(flat,holes=[]){
  const points=Array.from({length:flat.length/2},(_,i)=>new Three.Vector2(flat[i*2],flat[i*2+1]));
  const edges=[0,...holes,points.length],rings=edges.slice(1).map((p,i)=>points.slice(edges[i],p));
  return Three.ShapeUtils.triangulateShape(rings[0],rings.slice(1)).flat();
}};
const root=new T.Group(),boxes=[],rods=[],leaves=[],signs=[];
const k={box:(...a)=>boxes.push(a),rod:(...a)=>rods.push(a),face:(...a)=>signs.push(a),leaves:(...a)=>leaves.push(a)};
const pose=buildWendiangeExterior({T},root,k,atlas.library,()=>0);
const bayColors=new Set(['#899da1','#8d9fa2','#86999d','#8a9c9e','#748b8e']);
const panes=boxes.filter(r=>r[1]===12.5&&bayColors.has(r[6]));
const innerContour=atlas.library.slice(23,72);
const westOctagon=[1,93,94,95,96,97,98,0,1].map(i=>atlas.library[i]);
const westBounds=westOctagon.slice(1).map(([x,z],i)=>{
  const a=westOctagon[i],dx=x-a[0],dz=z-a[1],d=Math.hypot(dx,dz);
  return ([X,Z])=>((Z-a[1])*dx-(X-a[0])*dz)/d;
});

function placementCorners([x,,z,w,,d,,yaw=0]){
  return [-1,1].flatMap(u=>[-1,1].map(v=>[
    x+u*w*.5*Math.cos(yaw)+v*d*.5*Math.sin(yaw),
    z-u*w*.5*Math.sin(yaw)+v*d*.5*Math.cos(yaw),
  ]));
}

test('east panes and narrow mullions follow the real concave map edge, not the old flat frontage',()=>{
  assert.equal(panes.length,innerContour.length-1);
  for(const [i,r] of panes.entries()){
    const [a,b]=innerContour.slice(i,i+2),dx=b[0]-a[0],dz=b[1]-a[1],d=Math.hypot(dx,dz);
    assert.ok(Math.abs(r[0]-(a[0]+b[0])*.5+dz/d*.231)<1e-9);
    assert.ok(Math.abs(r[2]-(a[1]+b[1])*.5-dx/d*.231)<1e-9);
    assert.ok(Math.abs(r[3]-d-.035)<1e-9);
    assert.ok(dz<0&&r[4]>16&&r[0]<-4143);
  }
  assert.ok(Math.max(...panes.map(r=>r[0]))-Math.min(...panes.map(r=>r[0]))>9);
  const mullions=boxes.filter(r=>r[6]==='#b6c0bc');
  assert.ok(mullions.length>=41&&mullions.length<=46);
  assert.ok(mullions.every(r=>r[3]<.10&&r[4]>16&&r[0]<-4143));
  assert.equal(boxes.filter(r=>r[6]==='#b7bcb7'&&r[4]===23.9).length,2,'two old end shoulders');
  assert.equal(rods.length,20,'reuse the same round batch');
  assert.ok(rods.every(r=>r[0]<-4152.3&&r[3]<-4152.3),'centre braces go onto the real bow');
  assert.ok(!boxes.some(r=>r[0]>-4135&&r[0]<-4134.25&&r[4]>12&&r[5]>8&&r[4]!==23.9),
    'no tall sheet just behind the front door');
});

test('eight-sided upper mass and tower crown stay inside the original blocked footprint',()=>{
  const topRows=boxes.filter(r=>r[1]+r[4]*.5>24);
  const cap=topRows.filter(r=>r[6]==='#aaa597'),slot=topRows.filter(r=>r[6]==='#5e6059');
  assert.equal(cap.length,8);assert.equal(slot.length,8);
  assert.ok(topRows.filter(r=>r[6]==='#b0ac9d'&&r[4]>10).length>=87);
  assert.ok(boxes.filter(r=>r[6]==='#b0ac9d'&&r[4]>19&&r[1]<14).length>=76);
  for(const box of topRows)for(const xy of placementCorners(box))
    assert.ok(westBounds.every(n=>n(xy)<=1e-7),`upper tower corner outside original map: ${xy}`);
  const roofs=root.children.map(m=>m.geometry.attributes.position);
  assert.equal(roofs.length,3);
  assert.ok(roofs[0].array.some((v,i)=>i%3===1&&Math.abs(v-21.35)<1e-5));
  for(const [i,h] of [[1,32],[2,32.75]]){
    const roof=roofs[i];
    assert.equal(roof.count,8);
    for(let j=0;j<roof.count;j++){
      assert.equal(roof.getY(j),h);
      const xy=[roof.getX(j),roof.getZ(j)];
      assert.ok(westBounds.every(n=>n(xy)<=1e-7));
    }
  }
});

test('old door, canopy, sign and visual batch budget remain stable',()=>{
  assert.deepEqual(pose,[-4128.1,1358.8,-Math.PI/2]);
  assert.equal(signs.length,1);
  const [x,y,z,w,h,draw,angle,lit,tex]=signs[0];
  assert.deepEqual([x,y,z,w,h,angle,lit,tex],[-4133.75,4.30,1358.8,14.4,1.65,Math.PI/2,true,768]);
  const written=[];draw({clearRect(){},fillRect(){},fillText(t){written.push(t);}},768,128);
  assert.deepEqual(written,['安徽大学图书馆 · 文典阁']);
  assert.ok(boxes.some(r=>r[0]===-4134.1+2.38&&r[1]===3.38&&r[2]===z&&r[3]===6.52&&r[4]===.28&&r[5]===17.8));
  assert.equal(boxes.filter(r=>r[1]===1.52&&r[6]==='#4b696a').length,9);
  assert.equal(leaves.length,2);
  assert.ok(boxes.length<4274,`original library used 4274 same 12-triangle instances; candidate ${boxes.length}`);
  assert.ok(root.children.every(m=>m.receiveShadow&&m.material.transparent===false));
});

const supplemental=JSON.parse(readFileSync(new URL('../infill/ground.json',import.meta.url),'utf8'));
const matched=wendiangeWestSurvey(supplemental.houses);

test('only the independently identified closed Wendiange survey outline selects seven west walls',()=>{
  assert.ok(matched);
  assert.deepEqual(matched.plainWalls,[0,1,2,3,4,5,54]);
  assert.deepEqual(matched.lower.corners.slice(3,6),[[-4223.2,1341.2],[-4233.4,1351.7],[-4233.4,1364.8]]);
  assert.equal(matched.lower.height,18.9);
  assert.equal(wendiangeWestSurvey([...supplemental.houses].reverse()).house,matched.house,'not a mutable array index');
  assert.equal(wendiangeWestSurvey([matched.house,structuredClone(matched.house)]),null,'ambiguous duplicate leaves stock');
  const wrong=structuredClone(matched.house);wrong[2][30][0]+=.1;
  assert.equal(wendiangeWestSurvey([wrong]),null,'similar neighbouring or changed ring is not suppressed');
  assert.equal(wendiangeWestSurvey(supplemental.houses.filter(row=>row!==matched.house)),null);
});

function oldWallMesh(shape,K=()=>0){
  const source=readFileSync(new URL('../src/core/game.js.in',import.meta.url),'utf8');
  const at=source.indexOf('    function surveyPolygon('),end=source.indexOf('}var X7=',at);
  assert(at>=0&&end>at);
  const q=new Map();
  const fn=new Function('M','ca','nearGrade','qae','_r','F','or','K','P','q7','Z','J7','Y7','Rs',
    source.slice(at,end+1)+'\nreturn surveyPolygon;')(
      T.Vector2,T.ShapeUtils,()=>false,()=>[],T.BufferGeometry,T.Float32BufferAttribute,T.Float32BufferAttribute,
      K,T.Color,q,[],new WeakMap(),new WeakMap(),()=>false);
  const ring=matched.house[2];
  fn(ring,matched.house[0],0,0xcfc7b5,'-12,3',[],0,false,false,1,6,undefined,undefined,undefined,1,false,shape);
  assert.equal(q.size,1);
  return [...q.values()][0][1][0];
}

test('original plane positions and side-wing window attributes are exactly unchanged',()=>{
  const old=oldWallMesh({bay:3.20,mode:1});
  const after=oldWallMesh({bay:3.20,mode:1,plainWalls:matched.plainWalls,plainWallColor:0x989589});
  for(const k of ['position','uv','normal','facadeMetres'])assert.deepEqual(after.attributes[k].array,old.attributes[k].array,k);
  const n=old.attributes.facadeFamily.array.length,head=n-6*(matched.house[2].length-1);
  const aa=old.attributes.facadeFamily.array,bb=after.attributes.facadeFamily.array;
  const stone=new T.Color(0x989589),tint=after.attributes.color;
  let changed=0;
  for(let j=0;j<n;j++){
    const edge=Math.floor((j-head)/6);
    if(edge>=0&&matched.plainWalls.includes(edge)){
      assert.equal(aa[j],1);assert.equal(bb[j],-1);changed++;
      assert.ok(Math.abs(tint.getX(j)-stone.r)<1e-7&&Math.abs(tint.getY(j)-stone.g)<1e-7&&Math.abs(tint.getZ(j)-stone.b)<1e-7);
    }else{
      assert.equal(aa[j],bb[j]);
      assert.deepEqual(after.attributes.color.array.slice(j*3,j*3+3),old.attributes.color.array.slice(j*3,j*3+3));
    }
  }
  assert.equal(changed,42);
  for(const edge of [7,27,31,49])assert.equal(bb[head+edge*6],1,'left wing, east bow and right wing keep stock windows');
});

test('visible lower ribs are aligned to the real old wall and every transition joins its original-octagon rib',()=>{
  const box=[],round=[],newRoot=new T.Group();
  const nk={box:(...a)=>box.push(a),rod:(...a)=>round.push(a),face(){},leaves(){}};
  const p=buildWendiangeExterior({T},newRoot,nk,atlas.library,()=>0,matched.lower);
  assert.deepEqual(p,pose);
  assert.equal(round.length,rods.length);
  assert.deepEqual(box.filter(r=>bayColors.has(r[6])),boxes.filter(r=>bayColors.has(r[6])),'no change to eastern glass');
  const lower=box.filter(r=>r[6]==='#b0ac9d'&&Math.abs(r[1]+r[4]*.5-18.9)<1e-8);
  const upper=box.filter(r=>r[6]==='#b0ac9d'&&Math.abs(r[1]-r[4]*.5-21.35)<1e-8);
  const links=box.filter(r=>r[6]==='#b0ac9d'&&r.length===10);
  assert.ok(lower.length>=76);assert.equal(links.length,lower.length);
  assert.ok(box.every(r=>r.length!==10||r[3]<.23),'only narrow ribs may use an inclined box');
  const it=matched.lower.corners;
  assert.ok(lower.some(r=>Math.abs(r[0]+4233.432)<1e-8&&r[2]>1351.7&&r[2]<1364.8));
  for(const [x,,z,w,,d,,yaw] of lower){
    const i=it.findIndex(([bx,bz],i)=>{
      if(i===0)return false;
      const [a,b]=it[i-1],dx=bx-a,dz=bz-b,len=Math.hypot(dx,dz);
      const along=((x-a)*dx+(z-b)*dz)/len;
      const offset=((z-b)*dx-(x-a)*dz)/len; // libraryEdge's outward (-dz,dx) normal.
      return along>0&&along<len&&Math.abs(offset-.032)<1e-6&&Math.abs(Math.sin(Math.atan2(-dx,-dz)+Math.PI/2-yaw))<1e-9;
    });
    assert.ok(i>0&&w<.24&&.032+d*.5<.081,'shallow ribs sit on the exact original wall');
  }
  for(const [x,y,z,,h,,c,yaw,pitch,roll] of links){
    const axis=new T.Vector3(0,1,0).applyEuler(new T.Euler(pitch,yaw,roll,'YXZ'));
    const mid=new T.Vector3(x,y,z),lo=mid.clone().addScaledVector(axis,-(h-.016)*.5),hi=mid.clone().addScaledVector(axis,(h-.016)*.5);
    assert.ok(Math.abs(lo.y-18.9)<1e-8&&Math.abs(hi.y-21.35)<1e-8);
    assert.ok(lower.some(r=>Math.hypot(r[0]-lo.x,r[2]-lo.z)<1e-8));
    assert.ok(upper.some(r=>Math.hypot(r[0]-hi.x,r[2]-hi.z)<1e-8));
  }
  assert.ok(box.length<4274,'all west connections still stay below the original box budget');
});


test('the original infill draw keeps its entire prefix and appends one continuous, horizontally bounded west joint',()=>{
  const floor=-7.993333333333332,K=()=>floor;
  const base={bay:3.20,mode:1,plainWalls:matched.plainWalls,plainWallColor:0x989589};
  const join=wendiangeWestJoin(atlas.library,K,matched.lower);
  assert.equal(wendiangeWestJoin(undefined,K,matched.lower),null,'no inferred join for a missing atlas');
  assert.equal(wendiangeWestJoin(atlas.library,K,undefined),null,'no join for unmatched infill');
  const before=oldWallMesh(base,K),after=oldWallMesh({...base,wendiangeJoin:join},K);
  for(const key of ['position','normal','uv','color','facadeFamily','facadeMetres']){
    const a=before.attributes[key],b=after.attributes[key];
    assert.equal(b.count-a.count,42,key);
    assert.deepEqual(b.array.slice(0,a.array.length),a.array,key+' old vertices');
  }
  const pos=after.attributes.position,norm=after.attributes.normal,start=before.attributes.position.count;
  const xyz=j=>[pos.getX(j),pos.getY(j),pos.getZ(j)];
  const ns=j=>[norm.getX(j),norm.getY(j),norm.getZ(j)];
  const near=(a,b,why)=>assert.ok(Math.abs(a-b)<.00027,why+': '+[a,b]);
  assert.equal(start%3,0);
  for(let i=1;i<8;i++){
    const face=start+6*(i-1),[a,b]=matched.lower.corners.slice(i,i+2);
    for(const [j,target] of [[0,a],[1,b],[3,b]]){
      near(pos.getX(face+j),target[0],'unchanged lower wall x');
      near(pos.getZ(face+j),target[1],'unchanged lower wall z');
    }
    for(let j=0;j<6;j++){
      assert.equal(pos.getY(face+j),Math.fround(floor+([0,1,3].includes(j)?18.9:21.35)),
        'every rendered vertex uses the exact floor or ceiling edge; never a rolled box');
      assert.equal(after.attributes.facadeFamily.getX(face+j),-1,'the new surface never inherits window graphics');
      assert.ok(Math.abs(Math.hypot(...ns(face+j))-1)<1e-6,'finite unit normal');
    }
    assert.deepEqual(ns(face+1),ns(face+3),'no diagonal shading discontinuity at repeated corners');
    assert.deepEqual(ns(face+2),ns(face+5));
    if(i<7){
      assert.deepEqual(xyz(face+1),xyz(face+6),'adjacent quads share the same lower corner');
      assert.deepEqual(xyz(face+4),xyz(face+8),'adjacent quads share the same upper corner');
    }
    for(const j of [2,4])for(const bound of westBounds){
      const v=xyz(face+j);
      assert.ok(bound([v[0],v[2]])<-.01,'upper edge stays inside the original octagon');
    }
  }
  const camera=new T.PerspectiveCamera();
  // Camera matrices from the accepted original Mingqing viewpoint. Geometry
  // rays, not a screenshot; the earlier projected spike positions must miss.
  camera.matrixWorld.fromArray([
    -.02159097572609814,0,.9997668877129283,0,-.08229277526383072,.9966066128193102,-.0017771955992853458,0,
    -.9963742915724852,-.0823119631938242,-.021517709185850498,0,-4319,-6.863333333333332,1357,1,
  ]);
  camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
  camera.projectionMatrix.fromArray([1.1275298470446398,0,0,0,0,1.8040477552714238,0,0,0,0,-1.0000581412250356,-1,0,0,-.500014535306259,0]);
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  const mesh=new T.Mesh(after,new T.MeshBasicMaterial());
  mesh.updateMatrixWorld(true);
  const ray=new T.Raycaster(),N=new T.Vector2();
  const pick=(x,y)=>{ray.setFromCamera(N.set(2*x/1021-1,1-2*y/638),camera);
    return ray.intersectObject(mesh).find(h=>h.faceIndex>=start/3);};
  for(const p of [[610.73,230.92],[606.24,282.17],[400.98,266]])assert.equal(pick(...p),undefined,'old side spike');
  for(const i of [3,4,5]){
    const face=start+6*(i-1);
    const [a,b,c]=[0,1,2].map(j=>new T.Vector3(...xyz(face+j)));
    const middle=a.add(b).add(c).multiplyScalar(1/3).project(camera);
    const hit=pick((middle.x+1)*1021/2,(1-middle.y)*638/2);
    assert.ok(hit,'three front-facing quads are still visible; no empty seam');
  }
});
