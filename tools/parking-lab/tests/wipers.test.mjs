import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {registerHooks} from 'node:module'
import {supportsWipers,setWiperMode,stepWiper} from '../src/controls/wipers.js'
import {dmiGlass,dmiRimY,dmiWindshieldRim} from '../src/vehicles/sealdmi.js'
import {dmiWiperPivot} from '../src/vehicles/dmi-wiper-profile.js'
import {fleet} from '../src/vehicles/fleet.js'
import {windscreenGrid,windscreenPoint} from '../src/vehicles/front-shell.js'
const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hook=registerHooks({resolve(s,c,next){const r=next(s==='three'?vendor:s,c);if(s==='three'||c.parentURL===vendor)r.format='module';return r}})
const {makeDmiWiperRig,makeDmiWiperSurface}=await import('../src/vehicles/active-wipers.js')
const {exteriorBody}=await import('../src/vehicles/cars.js')
const {bonnetGeometry}=await import('../src/cockpit/bonnet.js')
const {Object3D}=await import('three')
hook.deregister()
const car=fleet.find(c=>c.id==='sealdmi')
const pos=g=>g.attributes.position
const vec=(p,i)=>[p.getX(i),p.getY(i),p.getZ(i)]
const dist=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]))
test('only stock 2023 Seal DM-i is enabled, dry AUTO is stationary; OFF finishes a real sweep',()=>{
  for(const c of fleet)assert.equal(supportsWipers(c),c===car)
  assert.equal(supportsWipers({...car,custom:true}),false)
  assert.equal(supportsWipers(car,true),false)
  const s={};assert.equal(setWiperMode(s,'cycle',0),true);assert.equal(s.wiperMode,'auto')
  for(let ms=0;ms<=3000;ms+=30)assert.equal(stepWiper(s,ms,0),false)
  assert.equal(s.wiperStroke,0)
  stepWiper(s,3100,.3);stepWiper(s,3300,.3);assert.ok(s.wiperStroke>0)
  const old=s.wiperStroke;setWiperMode(s,'off',3300)
  assert.equal(s.wiperStroke,old);assert.equal(stepWiper(s,3300),false)
  for(let ms=3350;ms<5500;ms+=50)stepWiper(s,ms,0)
  assert.equal(s.wiperStroke,0);assert.equal(s.wiperActive,false)
  assert.equal(setWiperMode(s,'invalid',5500),false)
})
test('MIST, continuous and AUTO do not alias to park or freeze for 0.9/1.2/2 s frames; replay does not resample wall time',()=>{
  for(const gap of [900,1200,2000])for(const mode of ['mist','low','high','auto']){
    const s={};setWiperMode(s,mode,0)
    const sample=[],snap=[]
    for(let i=1;i<=16;i++){
      stepWiper(s,gap*i,mode==='auto'?1:0);const old=s.wiperStroke
      assert.equal(stepWiper(s,gap*i),false);assert.equal(s.wiperStroke,old)
      sample.push(old);snap.push({...s})
    }
    assert.ok(sample[0]>.1);assert.ok(sample.includes(1))
    assert.deepEqual(snap.map(f=>f.wiperStroke),sample)
    assert.ok(sample.indexOf(1)<sample.indexOf(0))
    if(mode==='mist'){assert.equal(s.wiperMode,'off');assert.ok(sample.slice(4).every(x=>x===0))}
    else assert.ok(sample.filter(x=>x===1).length>=3)
  }
})
test('AUTO never spends dry time as motor travel on the first wet sample or after rain stops',()=>{
  const s={};setWiperMode(s,'auto',0)
  for(let t=0;t<=6000;t+=16)stepWiper(s,t,0)
  stepWiper(s,6016,.4);assert.equal(s.wiperStroke,0)
  stepWiper(s,6032,.4);assert.ok(s.wiperStroke>0&&s.wiperStroke<.01)
  for(let t=6048;t<=13000;t+=16)stepWiper(s,t,0)
  assert.equal(s.wiperActive,false);assert.equal(s.wiperStroke,0)
  stepWiper(s,18000,.9);assert.equal(s.wiperStroke,0)
  stepWiper(s,18016,.9);assert.ok(s.wiperStroke>0&&s.wiperStroke<.01)
})
test('nominal speed is frame-rate independent; repeated MIST returns to park, with one queued stroke',()=>{
  const laps=(mode,hz)=>{
    const s={};setWiperMode(s,mode,0)
    let count=0,prev=0
    for(let ms=1000/hz;ms<=12000+.001;ms+=1000/hz){
      stepWiper(s,ms)
      if(s.wiperStroke===0&&prev>0)count++
      prev=s.wiperStroke
    }
    return count
  }
  for(const hz of [30,60,120]){assert.equal(laps('low',hz),10);assert.equal(laps('high',hz),17)}
  const s={};setWiperMode(s,'mist',0);stepWiper(s,300);setWiperMode(s,'mist',300)
  let peaks=0
  for(let t=600;t<3900;t+=300){stepWiper(s,t);if(s.wiperStroke===1)peaks++}
  assert.equal(peaks,2);assert.equal(s.wiperStroke,0);assert.equal(s.wiperMode,'off')
})
test('each parked blade/connector/arm is byte-identical to ff8665c, near-zero is continuous, pivots do not translate',t=>{
  const r=makeDmiWiperRig(car),p=pos(r.geometry),rest=p.array.slice()
  assert.equal(p.count,1620)
  const digests=['1b342da429e18d1628adf31ecfc1cabe07c4487dde8184e62241cd85418ce699','6560384c11ea295ab38fe05b06d440df3bb75a1bc058f30d38a9692ff5105d99']
  for(const [k,arr] of [rest.subarray(0,rest.length/2),rest.subarray(rest.length/2)].entries()){
    const data=Buffer.from(arr.buffer,arr.byteOffset,arr.byteLength)
    assert.equal(createHash('sha256').update(data).digest('hex'),digests[k])
  }
  r.pose(1e-7)
  let near=0
  for(let i=0;i<p.count;i++)near=Math.max(near,dist(vec(p,i),rest.subarray(i*3,i*3+3)))
  assert.ok(near<.0000003,near)
  const chart=makeDmiWiperSurface(car),out=[]
  for(const s of [-1,1]){
    const fixed=chart.bind(s,...dmiWiperPivot(s))
    for(let k=0;k<=100;k++){
      const a=k*(s<0?81:76)/100*Math.PI/180;chart.place(fixed,Math.cos(a),Math.sin(a),out)
      assert.ok(dist(out,fixed.rest)<1e-12)
    }
  }
  r.pose(1);const peak=pos(r.geometry).array.slice()
  const add=()=>{const g=new Object3D();g.material={};return r.attach(g)}
  const [cabin,outer,mirror]=[add(),add(),add()]
  assert.equal(cabin.geometry,outer.geometry);assert.equal(cabin.geometry,mirror.geometry)
  assert.equal(r.pose(1),false)
  assert.ok(dist(vec(p,0),rest.subarray(0,3))>.4)
  r.pose(0);assert.deepEqual(p.array,rest)
  r.pose(1);assert.deepEqual(p.array,peak)
  t.diagnostic('max near-park vertex displacement: '+(1000*near).toFixed(4)+' mm')
})
test('separate active shell removes both moulded wipers from exterior and driver nose, not the parked traffic cache',()=>{
  const active={...car,separateFrontWipers:true},wipers=makeDmiWiperRig(car)
  const ext=c=>exteriorBody(c).body
  const staticBody=ext(car),activeBody=ext(active)
  assert.equal(ext(car),staticBody);assert.equal(ext(active),activeBody)
  const corners=g=>g.index?.count??pos(g).count
  assert.equal(corners(staticBody)-corners(activeBody),corners(wipers.geometry))
  const bonnet=c=>bonnetGeometry(c,.61*c.h,-.192*c.l)
  const staticBonnet=bonnet(car),activeBonnet=bonnet(active)
  assert.ok(staticBonnet.index.count>activeBonnet.index.count)
  // The original driver's sampler takes only visible front-facing ranges
  // of material at the cowl. All of those triangles must disappear.
  const count=staticBonnet.index.count-activeBonnet.index.count
  assert.ok(count>1400&&count<=pos(wipers.geometry).count,count)
})
// Independent triangle-plane intersection in (x,y) bins. No use of the rig's
// analytic evaluator or contact clamp to infer which side of a mesh we're on.
function grid(){
  const cells=new Map(),key=(x,y)=>Math.floor(x*16)+','+Math.floor(y*16)
  function add(a,b,c){
    const A=b[0]-a[0],B=b[1]-a[1],C=c[0]-a[0],D=c[1]-a[1],det=A*D-B*C
    if(Math.abs(det)<1e-12)return
    const tri=(x,y)=>{
      const X=x-a[0],Y=y-a[1],u=(X*D-C*Y)/det,v=(A*Y-X*B)/det
      return u>=-1e-8&&v>=-1e-8&&u+v<=1+1e-8?a[2]+u*(b[2]-a[2])+v*(c[2]-a[2]):Infinity
    }
    for(let i=Math.floor(Math.min(a[0],b[0],c[0])*16);i<=Math.floor(Math.max(a[0],b[0],c[0])*16);i++)
      for(let j=Math.floor(Math.min(a[1],b[1],c[1])*16);j<=Math.floor(Math.max(a[1],b[1],c[1])*16);j++){
        const k=i+','+j
        if(!cells.has(k))cells.set(k,[])
        cells.get(k).push(tri)
      }
  }
  return {add,z(x,y){let z=Infinity;for(const hit of cells.get(key(x,y))??[])z=Math.min(z,hit(x,y));return z}}
}
test('actual triangulated driver pane and exterior windscreen clear both blades throughout their arc',t=>{
  const inner=grid(),outer=grid(),{nx,ny}=windscreenGrid
  const sample=(i,j)=>windscreenPoint(car,2*i/nx-1,j/ny)
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
    const [a,b,c,d]=[sample(i,j),sample(i+1,j),sample(i,j+1),sample(i+1,j+1)]
    inner.add(a,b,c);inner.add(b,d,c)
  }
  for(const s of [-1,1])dmiGlass({...car,s,shoulder:()=>[.89,.75],deckY:()=>.8,strip(){},separateFrontWipers:true,quad(k,a,b,c,d){
    if(k===2&&[a,b,c,d].every(p=>p[2]<0)){outer.add(a,b,c);outer.add(a,c,d)}
  }})
  const r=makeDmiWiperRig(car),p=pos(r.geometry),min=[Infinity,Infinity],n=[0,0]
  const rim=dmiWindshieldRim(car)
  let gap=Infinity,rimClearance=Infinity
  for(let j=0;j<=40;j++){
    r.pose(j/40);let left=-3,right=3
    for(let i=0;i<p.count;i+=3){
      const v=[vec(p,i),vec(p,i+1),vec(p,i+2)]
      for(const [x,y,z] of [...v,v[0].map((_,k)=>(v[0][k]+v[1][k]+v[2][k])/3)]){
        for(const [j,surf] of [inner,outer].entries()){
          const d=surf.z(x,y)-z
          if(Number.isFinite(d)){n[j]++;min[j]=Math.min(min[j],d)}
        }
        rimClearance=Math.min(rimClearance,dmiRimY(rim,x)-y)
        if(i<p.count/2)left=Math.max(left,x);else right=Math.min(right,x)
      }
    }
    gap=Math.min(gap,right-left)
  }
  t.diagnostic(JSON.stringify({surfaceSamples:n,minimumZClearanceMm:min.map(v=>1000*v),pairClearanceMm:gap*1000,upperRimClearanceMm:rimClearance*1000}))
  for(let i=0;i<2;i++){assert.ok(n[i]>50000,n[i]);assert.ok(min[i]>.00008,min[i])}
  assert.ok(gap>.12)
  assert.ok(rimClearance>.09,rimClearance)
})
