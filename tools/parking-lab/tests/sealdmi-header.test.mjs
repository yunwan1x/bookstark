import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {fleet} from '../src/vehicles/fleet.js'
import {dmiGlassSection} from '../src/vehicles/sealdmi.js'
const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hook=registerHooks({resolve(name,context,next){
  const result=next(name==='three'?vendor:name,context)
  if(name==='three'||context.parentURL===vendor)result.format='module'
  return result
}})
const {PerspectiveCamera,Vector3,Matrix4}=await import('three')
const {cnBody}=await import('../src/vehicles/cn-shell.js')
const {showroomLens}=await import('../src/scenes/showroom/showroom-stage.js')
hook.deregister()
const car=fleet.find(c=>c.id==='sealdmi')
const {position:P,surface:K,uv:UV}=cnBody(car,car.tireRadius,true).attributes

test('the stamped header keeps the glass joins and the dark roof reveal at their original stations',()=>{
  const {l,h,w}=car
  // From the location and section of each original material join,
  // rather than estimating the whole glass length from a picture.
  const marks=[[-.019,[2,15]],[-.013,[1,15]],[.014,[1,6]],[.018,[6,15]],[.03825,[15]],[.047,[15]]].flatMap(([u,kinds])=>{
    const {crown,outer,width,bow}=dmiGlassSection(u)
    return [.4,.817,1].map(t=>{
      const a=1-t,b=1-a*a
      return {x:w/2*width*a,y:(outer+(crown-outer)*b)*h,z:l*(u+bow*b*(1+.467*a*a)),kinds,rolled:u===.014||u===.018,seen:new Map()}
    })
  })
  let tagged=0,height=0
  for(let i=0;i<P.count;i++){
    const x=Math.abs(P.getX(i)),y=P.getY(i),z=P.getZ(i),kind=K.getX(i)
    height=Math.max(height,y)
    if(y<1.39||Math.abs(z)>.29)continue
    for(const m of marks)if(Math.abs(x-m.x)<1e-5&&Math.abs(z-m.z)<1e-5&&Math.abs(y-m.y)<.009){
      if(!m.kinds.includes(kind))continue
      if(m.rolled)assert.ok(y-m.y>.0072&&y-m.y<.009,'local roll rejoins the original dark edge')
      else assert.ok(Math.abs(y-m.y)<1e-5,'an optical glass join cannot move')
      for(const adjacentY of m.seen.values())assert.ok(Math.abs(y-adjacentY)<1e-7,'unwelded seam')
      m.seen.set(kind,y)
      assert.deepEqual([UV.getX(i),UV.getY(i)],[0,0],'the paint mask must not run across the join')
    }
  }
  for(const m of marks)for(const kind of m.kinds)assert.ok(m.seen.has(kind),JSON.stringify({...m,seen:[...m.seen]}))
  for(let i=0;i<P.count;i++)if(K.getX(i)===1&&(UV.getX(i)>0||UV.getY(i)>0)){
    assert.equal(UV.getX(i),0,'paint must not use the lens or mirror U lane')
    assert.ok(UV.getY(i)>0,'the coat weight is in the paint V lane')
    assert.ok(Math.abs(P.getX(i))<.63&&P.getY(i)>1.39&&P.getZ(i)/l>-.014&&P.getZ(i)/l<.02,'coat mask leaked to another panel')
    tagged++
  }
  assert.ok(tagged>100,'active painted header geometry')
  assert.ok(Math.abs(height-h)<1e-6,'roof apex has not been raised')
})

test('the painted bow rises continuously, with only a shallow return below its dark bead',()=>{
  const crown=new Map()
  const zAt=u=>(u+dmiGlassSection(u).bow)*car.l
  for(let i=0;i<P.count;i++)if(Math.abs(P.getX(i))<1e-6&&P.getY(i)>1.4&&
    P.getZ(i)>zAt(-.013)-1e-6&&P.getZ(i)<zAt(.047)+1e-6){
    const z=P.getZ(i),y=P.getY(i)
    crown.set(z,Math.max(y,crown.get(z)??0))
  }
  const rows=[...crown].sort((a,b)=>a[0]-b[0])
  assert.ok(rows.length>=8)
  let up=-Infinity
  for(const [z,y] of rows){
    if(z<=zAt(.014)+1e-6)assert.ok(y>=up-1e-6,'dimple in the painted bow')
    // The visible gasket stands a little proud of its opaque return;
    // a repeated hump here would make the side view look like a spoiler.
    assert.ok(up-y<.0016,'the roll must return smoothly before the optical opening: '+JSON.stringify({z,y,up}))
    up=Math.max(up,y)
  }
})

const W=1091,H=900,pt=new Vector3()
const pts=i=>[P.getX(i),P.getY(i),P.getZ(i)]
const surfaces=[]
for(let i=0;i<P.count;i+=3){
  const a=[pts(i),pts(i+1),pts(i+2)],k=K.getX(i)
  if(Math.max(...a.map(p=>p[1]))<1.187||Math.min(...a.map(p=>p[2]))>.62||Math.max(...a.map(p=>p[2]))<-.79)continue
  const mid=[0,1,2].map(j=>(a[0][j]+a[1][j]+a[2][j])/3)
  if(Math.abs(mid[0])>.59)continue
  const type=k===1?1:k===2&&mid[2]<.045?2:(k===6||k===15)&&mid[2]>=.045?4:k===15&&mid[2]>-.44?3:5
  surfaces.push([type,a])
}
function visible(angle,natural,y0,y1){
  const c=new PerspectiveCamera(23,W/H,.15,50)
  showroomLens(c,car,angle,W/H,natural)
  const M=new Matrix4().multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse)
  if(natural)M.multiply(new Matrix4().makeRotationY(angle))
  const height=(y1-y0)*4
  const centre=angle===0?W/2:539.4
  const cuts=Array.from({length:61},(_,i)=>{
    const target=centre-60+i*2
    return {x:425+(Math.round((target-425)*4-.5)+.5)/4,z:new Float64Array(height).fill(Infinity),k:new Uint8Array(height)}
  })
  for(const [k,a] of surfaces){
    const t=a.map(p=>{pt.fromArray(p).applyMatrix4(M);return [(1+pt.x)*W/2,(1-pt.y)*H/2,pt.z]})
    for(const p of cuts){
      const intersections=[]
      for(let i=0;i<3;i++){
        const q=t[i],r=t[(i+1)%3],f=(p.x-q[0])/(r[0]-q[0])
        if(f>=0&&f<=1)intersections.push([q[1]+(r[1]-q[1])*f,q[2]+(r[2]-q[2])*f])
      }
      if(intersections.length<2)continue
      intersections.sort((a,b)=>a[0]-b[0])
      const [[y,z],[Y,Z]]=intersections
      if(Y===y)continue
      for(let j=Math.max(0,Math.ceil(4*(y-y0)-.5));j<=Math.min(height-1,Math.floor(4*(Y-y0)-.5));j++){
        const depth=z+(Z-z)*(y0+(j+.5)/4-y)/(Y-y)
        if(depth<p.z[j]){p.z[j]=depth;p.k[j]=k}
      }
    }
  }
  const runs=cuts.map(({k})=>{
    const out=[]
    for(const id of k)if(out.at(-1)?.[0]===id)out.at(-1)[1]+=.25;else out.push([id,.25])
    const end=out.findIndex(([id,n])=>id===2&&n>4)
    return [1,3,4].map(tag=>end<0?0:out.slice(0,end).findLast(([id])=>id===tag)?.[1]??0)
  })
  const summary=runs[0].map((_,i)=>runs.map(row=>row[i]).sort((a,b)=>a-b))
  return {paintP10:summary[0][6],paint:summary[0][30],frit:summary[1][30],seal:summary[2][30]}
}

test('the real showroom lenses resolve both the front-header paint and the dark roof seal',()=>{
  for(const [angle,natural,y0,y1,minimumP10,minimumPaint,minimumSeal,minimumFrit] of [
    [0,true,295,368,2.75,3.25,.25,.5],[-.524,true,295,365,2,3,.25,.5],
    [0,false,167,275,4.5,5,.5,.75],[-.524,false,240,341,3.5,4.5,.5,.75]
  ]){
    const {paintP10,paint,frit,seal}=visible(angle,natural,y0,y1)
    assert.ok(paintP10>=minimumP10&&paint>=minimumPaint&&seal>=minimumSeal&&frit>=minimumFrit,
      JSON.stringify({angle,natural,paintP10,paint,frit,seal}))
  }
})
