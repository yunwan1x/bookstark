import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';

const src=readFileSync(new URL('../src/core/game.js.in',import.meta.url),'utf8');
const start=src.indexOf('var IK=-Math.atan2(.1,1)'),end=src.indexOf('var VK=',start);
const owner=src.slice(start,end);
const newSection=/for\(let e=-55;e<-37;e\+=2\.5\)\{\n      f\(2\.35,e,1\.96,\.2,3\.45,2\.33,5008752\),f\(2\.19,e-1\.12,1\.92,\.075,3\.5,\.058,10856347\);\n      \/\/ The museum[\s\S]*?\n    }/;
assert.ok(newSection.test(owner));
const old=owner.replace(newSection,'for(let e=-55;e<-37;e+=2.5)f(2.35,e,1.96,.2,3.45,2.33,5008752),f(2.19,e-1.12,1.92,.075,3.5,.058,10856347);');
const qBegin=src.indexOf('function q(e,t,n,r,i,a,o,s=0,c=O7,l=0)'),qEnd=src.indexOf('function kbt()',qBegin);
const qSource=src.slice(qBegin,qEnd);
assert.ok(start>=0&&end>start&&qBegin>=0&&qEnd>qBegin);
const district=JSON.parse(readFileSync(new URL('../base/assets/district.json',import.meta.url),'utf8'));
const features=['623042132','623042133'].map(id=>district.features.find(x=>x[0]==='building'&&x[1]===id));
assert.ok(features.every(f=>f?.[5]?.length>10));
const plain=x=>JSON.parse(JSON.stringify(x));
const near=(a,b,e=1e-6)=>assert.ok(Math.abs(a-b)<e,`${a} vs ${b}`);
const iron=0x30393a;
function build(text,feature,ground){
 const K=ground,O7=new T.BoxGeometry(1,1,1),oufengCArch=new T.BufferGeometry(),M7=new Map(),j7=new T.Object3D();
 const ctx={Math,Gi:T.Shape,ga:T.ShapeGeometry,da:T.ExtrudeGeometry,P:T.Color,O7,oufengCArch,M7,j7,K};
 const {gQe,q,zK,BK,pQe}=vm.runInNewContext(text+'\n'+qSource+'\n({gQe,q,zK,BK,pQe})',ctx);
 const rows=[],pavement=[],signs=[],collision=[],shapes=new WeakMap();
 const shape=(g)=>{
  if(!shapes.has(g)){
   const hash=createHash('sha256');
   for(const [name,attr] of Object.entries(g.attributes).sort(([a],[b])=>a.localeCompare(b))){hash.update(name);hash.update(Buffer.from(attr.array.buffer,attr.array.byteOffset,attr.array.byteLength))}
   const idx=g.index?.array;if(idx)hash.update(Buffer.from(idx.buffer,idx.byteOffset,idx.byteLength));
   shapes.set(g,g.type+':'+hash.digest('hex'));
  }
  return shapes.get(g);
 };
 const box=(...v)=>{
  q(...v);const [x,y,z,w,h,d,color,yaw=0,g=O7,rx=0]=v;
  const detail=(g===O7||g===oufengCArch)&&y>5.5&&Math.min(w,h,d)<.28&&Math.max(w,h,d)<7.5;
  const size=detail?144:360,key=[Math.floor(x/size),Math.floor(z/size),g.uuid,+detail].join(':');
  const bucket=M7.get(key);assert.ok(bucket);const [m,c]=bucket.items.at(-1);
  rows.push({args:plain([x,y,z,w,h,d,color,yaw,shape(g),rx]),stock:g===O7,matrix:m.toArray(),color:c.toArray()});
 };
 gQe(feature[1],feature[5],(...v)=>pavement.push(plain(v)),box,(...v)=>signs.push(plain(v)),collision,ground);
 const d=ground(...zK(feature[1]==='623042132'?39:-58,27));
 return {rows,pavement,signs,collision:plain(collision),poses:plain(pQe),datum:d,BK,zK,groups:M7.size};
}
const grounds=[()=>0,(x,z)=>.013*(x-1650)+.008*(z+2240)];
for(const [g,ground] of grounds.entries()){
 const A=build(old,features[0],ground),B=build(owner,features[0],ground),added=B.rows.filter(r=>r.args[6]===iron);
 test(`actual source and Three geometry / terrain ${g}: only forty slim profiles in eight original east hall bays, all old entries/roof/glass/canopy/collision unchanged`,()=>{
  assert.equal(added.length,40);assert.equal(A.rows.filter(r=>r.args[6]===5008752&&r.args[3]===.2&&r.args[4]===3.45&&r.args[5]===2.33).length,8);assert.ok(A.rows.every(r=>r.args[6]!==iron));
  assert.deepEqual(B.rows.filter(r=>r.args[6]!==iron),A.rows,'byte-equivalent old geometry, matrices, material values');
  for(const key of ['pavement','signs','collision','poses'])assert.deepEqual(B[key],A[key]);
  assert.equal(B.collision.length,4,'original canopy pillars only');
  assert.ok(B.signs.some(r=>r[0]==='合肥家电故事馆'));
  // The independent west museum is not a host of this local adjustment.
  const C=build(old,features[1],ground),D=build(owner,features[1],ground);
  for(const key of ['rows','pavement','signs','collision','poses'])assert.deepEqual(D[key],C[key]);
  assert.equal(B.groups,A.groups,'original stock box material batch is reused');
 });
 test(`real q matrices / terrain ${g}: every inner profile fits the existing glass/front-frame envelope and stays behind the untouched name plane`,()=>{
  const glass=A.rows.filter(r=>r.args[6]===5008752&&r.args[3]===.2&&r.args[4]===3.45&&r.args[5]===2.33);const centers=glass.map(r=>B.BK([r.args[0],r.args[2]])[1]);
  const oldName=A.signs.find(r=>r[0]==='合肥家电故事馆'),nameLocal=B.BK([oldName[1],oldName[3]]);
  near(nameLocal[0],2.12);
  for(const p of added){
   assert.ok(p.stock);
   const a=p.args,[x,z]=B.BK([a[0],a[2]]);
   const center=centers.reduce((v,w)=>Math.abs(w-z)<Math.abs(v-z)?w:v,centers[0]);
   assert.ok(Math.abs(z-center)<.4);
   const m=new T.Matrix4().fromArray(p.matrix);let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity,minZ=Infinity,maxZ=-Infinity;
   for(const u of[-.5,.5])for(const v of[-.5,.5])for(const w of[-.5,.5]){
    const pos=new T.Vector3(u,v,w).applyMatrix4(m),[localX,localZ]=B.BK([pos.x,pos.z]),localY=pos.y-B.datum;
    minX=Math.min(minX,localX);maxX=Math.max(maxX,localX);minY=Math.min(minY,localY);maxY=Math.max(maxY,localY);minZ=Math.min(minZ,localZ);maxZ=Math.max(maxZ,localZ);
   }
   assert.ok(minX>2.1525&&minX>nameLocal[0]+.06,'behind the deep old edge and front of its glass');
   near(maxX,2.25);
   assert.ok(minY>.235&&maxY<3.685&&minZ>center-1.165&&maxZ<center+1.165);
   near(x,a[4]>1?2.2195:2.227);
   assert.ok(a[3]<.075&&Math.min(a[4],a[5])<=.052,'thinner than original edge profiles');
  }
  for(const center of centers){
   const members=added.filter(r=>Math.abs(B.BK([r.args[0],r.args[2]])[1]-center)<.4);
   assert.equal(members.length,5);assert.equal(members.filter(r=>r.args[4]>1).length,2);assert.equal(members.filter(r=>r.args[4]<1).length,3);
  }
  const walk=readFileSync(new URL('../src/landmarks/hechai-walk.js',import.meta.url),'utf8'),venues=readFileSync(new URL('../src/landmarks/venues/venue-room.js',import.meta.url),'utf8');
  assert.match(walk,/hechaiAppliances:\[1649\.1,-2207\.8,1\.466\]/);
  assert.match(walk,/freestandingName\(k,group,Q,\.69,R,yaw,'合肥家电故事馆'\)/);
  assert.match(venues,/\['hechaiAppliances','合肥家电故事馆'/);
 });
}


// High clerestory is a separate photographed exterior detail. Reuse the
// original main-glass colour without letting it alias the earlier eight
// large windows in the historical window-grid contract.
const guardNeedle=`}// The photographed upper band is fitted to the original surveyed front edge.
    // If that exact old edge is replaced, leave the previous exterior intact.
    const upperWall=s&&t.length===17&&t[13][0]===1645.2&&t[13][1]===-2134.7&&
      t[14][0]===1658.5&&t[14][1]===-2259.5?[BK(t[13]),BK(t[14])]:null;
    if(s){n([[-5.85,-59.8]`;
const detailNeedle=`    }
    // Two short rows leave the original high horizontal stone band intact.
    // Reuse the eight original window axes, stock box and glass colour.
    if(upperWall){
      const [A,B]=upperWall,windows=[];
      // Use the original q stock-box tier and cell identity. Do not create
      // an extra detail batch if the surveyed terrain height changes.
      const oldBucket=(x,z,y,w,h,depth)=>{
        const detail=y>5.5&&Math.min(w,h,depth)<.28&&Math.max(w,h,depth)<7.5;
        const size=detail?144:360;
        return detail?null:[Math.floor(x/size),Math.floor(z/size),O7.uuid,+detail].join(\`:\`);
      };
      let reuse=true;
      for(let z=-55;z<-37;z+=2.5){
        const x=A[0]+(B[0]-A[0])*(z-A[1])/(B[1]-A[1])-.02;
        const [wx,wz]=zK(x,z),[gx,gz]=zK(2.35,z);
        const main=oldBucket(gx,gz,1.96+d-o(gx,gz),.2,3.45,2.33);
        for(const y of[4.62,5.10]){
          const key=oldBucket(wx,wz,y+d-o(wx,wz),.08,.20,2.0),batch=M7.get(key);
          if(!main||key!==main||batch?.g!==O7||batch.detail!==false||!batch.items.length)reuse=false;
          windows.push([x,z,y]);
        }
      }
      if(reuse)for(const [x,z,y]of windows)f(x,z,y,.08,.20,2.0,5008752);
    }
    let[e,t]=zK(2.12,-44.7);`;
assert.equal(owner.split(guardNeedle).length,2);
assert.equal(owner.split(detailNeedle).length,2);
const upperParent=owner.replace(guardNeedle,'}if(s){n([[-5.85,-59.8]').replace(detailNeedle,'    }let[e,t]=zK(2.12,-44.7);');
const upperGlass=v=>v.stock&&v.args[3]===.08&&v.args[4]===.20&&v.args[5]===2&&v.args[6]===5008752;
for(const [g,ground] of grounds.entries()){
 test(`upper clerestory original stock geometry, protected rows and wall contact / terrain ${g}`,()=>{
  const A=build(upperParent,features[0],ground),B=build(owner,features[0],ground);
  const additions=B.rows.filter(upperGlass);
  assert.equal(A.rows.filter(upperGlass).length,0);
  const [a,b]=features[0][5].slice(13,15).map(B.BK);
  const wall=z=>a[0]+(b[0]-a[0])*(z-a[1])/(b[1]-a[1]);
  const expected=[];for(let z=-55;z<-37;z+=2.5)for(const y of [4.62,5.10])expected.push([z,y]);
  // Derive the real terrain tier from the original q rules, independently
  // of the new guard. The sloped legacy fixture crosses the detail cutoff.
  const bucket=(x,z,level,w,h,d)=>{
   const detail=level>5.5&&Math.min(w,h,d)<.28&&Math.max(w,h,d)<7.5;
   return detail?null:[Math.floor(x/360),Math.floor(z/360)].join(':');
  };
  const eligible=expected.every(([z,y])=>{
   const [wx,wz]=B.zK(wall(z)-.02,z),[gx,gz]=B.zK(2.35,z);
   const old=bucket(gx,gz,1.96+A.datum-ground(gx,gz),.2,3.45,2.33);
   return old!==null&&old===bucket(wx,wz,y+A.datum-ground(wx,wz),.08,.20,2.0);
  });
  assert.equal(eligible,g===0,'flat passes, synthetic grade must exercise real tier guard');
  assert.equal(additions.length,eligible?16:0);
  assert.equal(A.rows.length+(eligible?16:0),B.rows.length);
  assert.deepEqual(B.rows.filter(v=>!upperGlass(v)),A.rows,'all original q arguments, matrices, colors and call order');
  for(const key of ['pavement','signs','collision','poses'])assert.deepEqual(B[key],A[key]);
  for(const [i,row] of additions.entries()){
   const [z,y]=expected[i],m=new T.Matrix4().fromArray(row.matrix),rgb=new T.Color(5008752).toArray();
   assert.deepEqual(row.color,rgb);
   const center=new T.Vector3(0,0,0).applyMatrix4(m),[cx,cz]=B.BK([center.x,center.z]);
   near(cx,wall(z)-.02);near(cz,z);near(center.y-B.datum,y);
   const corners=[];for(const u of[-.5,.5])for(const v of[-.5,.5])for(const w of[-.5,.5]){
    const p=new T.Vector3(u,v,w).applyMatrix4(m),[x,Z]=B.BK([p.x,p.z]);
    corners.push({x,Z,y:p.y-B.datum});
   }
   const ymin=Math.min(...corners.map(c=>c.y)),ymax=Math.max(...corners.map(c=>c.y));
   near(ymin,y-.1);near(ymax,y+.1);
   assert(ymax<=4.72+1e-6||ymin>=5-1e-6,'original y4.77–4.97 strip remains clear');
   assert(ymin>4.075&&ymax<5.35,'above original canopy and below original roof');
   for(const c of corners)assert(Math.abs(c.x-wall(c.Z))<.068,'upper board contacts the existing front wall only');
   for(const Z of[z-1,z+1]){
    const front=Math.min(...corners.filter(c=>Math.abs(c.Z-Z)<1e-6).map(c=>c.x));
    const back=Math.max(...corners.filter(c=>Math.abs(c.Z-Z)<1e-6).map(c=>c.x));
    assert(front<wall(Z)&&back>wall(Z),'every z edge embeds the existing wall');
   }
  }
  // The original stock box grouping remains present; the current actual
  // production terrain also independently verifies the exact old bucket.
  assert.equal(A.groups,B.groups);
  const C=build(upperParent,features[1],ground),D=build(owner,features[1],ground);
  for(const key of ['rows','pavement','signs','collision','poses','groups'])assert.deepEqual(D[key],C[key]);
 });
}
test('changed original front edge leaves the earlier model alone',()=>{
 const changed=plain(features[0]);changed[5][13][0]+=.01;
 const A=build(upperParent,changed,grounds[0]),B=build(owner,changed,grounds[0]);
 for(const key of ['rows','pavement','signs','collision','poses','groups'])assert.deepEqual(B[key],A[key]);
});
