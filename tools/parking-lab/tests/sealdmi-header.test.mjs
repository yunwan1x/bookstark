import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {fleet} from '../src/vehicles/fleet.js'
import {windscreenDepth} from '../src/vehicles/front-shell.js'
import {dmiGlassSection,dmiRimY,dmiWindshieldRim,dmiWindshieldTop,dmiFritU,dmiFritV} from '../src/vehicles/sealdmi.js'
const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hook=registerHooks({resolve(name,context,next){
  const result=next(name==='three'?vendor:name,context)
  if(name==='three'||context.parentURL===vendor)result.format='module'
  return result
}})
const {PerspectiveCamera,Vector3,Matrix4}=await import('three')
const {cnBody}=await import('../src/vehicles/cn-shell.js')
const {makeCar}=await import('../src/vehicles/cars.js')
const {showroomLens}=await import('../src/scenes/showroom/showroom-stage.js')
const {sealWindshieldFrit}=await import('../src/vehicles/sealdmi-trim.js')
const {windscreen}=await import('../src/scenes/highway/highway-glass.js')
const {makeVision}=await import('../src/mirrors/visibility.js')
const {driver}=await import('../src/mirrors/optics.js')
hook.deregister()
const car=fleet.find(c=>c.id==='sealdmi')
const {position:P,surface:K,uv:UV,normal:N}=cnBody(car,car.tireRadius,true).attributes
const fritTag=i=>UV.array[2*i]===dmiFritU&&UV.array[2*i+1]===dmiFritV

test('the shortened sight opening meets its black border, the welded painted bow and the original roof reveal',()=>{
  const {l,h,w}=car
  // The cowl is unchanged and the new joins are cut on the original
  // curved panel. The panoramic reveal and centre roof peak stay put.
  const marks=[[-.221,[2,15]],[dmiWindshieldTop.clear,[2,15]],[dmiWindshieldTop.bond,[1,15]],
    [-.019,[1]],[-.013,[1]],[.014,[1,6]],[.018,[6,15]],[.03825,[15]],[.047,[15]]].flatMap(([u,kinds])=>{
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
    if(y<.95||y>car.h+1e-6||z<-1.4||z>.29)continue
    for(const m of marks)if(Math.abs(x-m.x)<1e-5&&Math.abs(z-m.z)<1e-5&&Math.abs(y-m.y)<.009){
      if(!m.kinds.includes(kind))continue
      if(m.rolled)assert.ok(y-m.y>.0072&&y-m.y<.009,'local roll rejoins the original dark edge')
      else assert.ok(Math.abs(y-m.y)<1e-5,'the join must stay on the original curved skin')
      for(const adjacentY of m.seen.values())assert.ok(Math.abs(y-adjacentY)<1e-7,'unwelded seam')
      m.seen.set(kind,y)
      if(kind===15&&fritTag(i))continue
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

test('the opaque upper ceramic shares the continuous glass normals without acquiring a signal or a clear pane',()=>{
  const loc=i=>[P.getX(i),P.getY(i),P.getZ(i)].join(',')
  const dot=(a,b)=>N.getX(a)*N.getX(b)+N.getY(a)*N.getY(b)+N.getZ(a)*N.getZ(b)
  const glass=new Map(),frit=[]
  for(let i=0;i<P.count;i++){
    if(K.getX(i)===2&&P.getY(i)>1.28&&P.getZ(i)<-.35)glass.set(loc(i),i)
    if(!fritTag(i))continue
    assert.equal(K.getX(i),15,'only opaque non-signal ceramics may carry the top coating tag')
    assert.ok(P.getY(i)>1.29&&P.getZ(i)>-.49&&P.getZ(i)<-.31,'the visible roof and windshield alone')
    frit.push(i)
  }
  assert.ok(frit.length>200&&frit.length<700,frit.length)
  const joins=frit.filter(i=>glass.has(loc(i)))
  assert.ok(joins.length>=80,joins.length)
  for(const i of joins)assert.ok(Math.abs(dot(i,glass.get(loc(i))))>.9999,'a facet breaks the reflection at the clear edge')
  const shader=makeCar(car).children[0].material.fragmentShader
  assert.match(shader,/abs\(kind-15\.\)<\.25&&abs\(lampUV\.x-fritU\)<\.0001&&lampUV\.y>\.9999/)
  assert.match(shader,/dmiTopFrit\?vec3\(0\.\):throughGlass/)
  assert.match(shader,/if\(cameraPosition.y>0\.&&!dmiTopFrit\)/)
  assert.match(shader,/else if\(kind<2\.5\|\|dmiTopFrit\)\{\s*float side=smoothstep/)
})

test('the wider studio reflection addresses the central bank and leaves the angled main reflection alone',()=>{
  const shader=makeCar(car).children[0].material.fragmentShader
  const lobe=/#if defined\(SEAL_LAMPS\) && defined\(SHOWROOM\)\s+if\(dmiTopFrit&&!outdoorStage&&R\.z>\.001\)\{([\s\S]+?)\}/
  const branch=shader.match(lobe)?.[1]
  assert.ok(branch,'stock ceramic and studio only')
  assert.match(branch,/wallX=p\.x\+R\.x\*\(8\.6-p\.z\)\/R\.z/)
  assert.match(branch,/env=mix\(env,probe\(R,\.16\),\.48\*bank\)/,'samples and mixes the room; no emission or transmission')
  for(const angle of [0,-.524,.524]){
    const cam=new PerspectiveCamera(23,1091/900,.15,50)
    showroomLens(cam,car,angle,1091/900,false)
    const samples=[]
    for(let i=0;i<P.count;i+=3){
      if(K.getX(i)!==15||!fritTag(i))continue
      const mean=attr=>new Vector3().fromBufferAttribute(attr,i)
        .add(new Vector3().fromBufferAttribute(attr,i+1))
        .add(new Vector3().fromBufferAttribute(attr,i+2)).multiplyScalar(1/3)
      const p=mean(P),x=(p.clone().project(cam).x+1)*1091/2
      const middle=angle<0?539.4:angle>0?551.6:545.5
      if(Math.abs(x-middle)>65)continue
      const view=cam.position.clone().sub(p).normalize(),n=mean(N).normalize()
      if(n.dot(view)<0)n.negate()
      const ray=view.negate().reflect(n)
      assert.ok(ray.z>0)
      const hit=Math.abs(p.x+ray.x*(8.6-p.z)/ray.z)
      samples.push(hit)
    }
    assert.ok(samples.length>=25,samples.length)
    if(angle===0)assert.ok(Math.max(...samples)<2.6,'front goes through the central bank')
    else assert.ok(Math.min(...samples)>3.6,'quarter views keep the original reflective lobe')
  }
})

test('the painted bow rises continuously, with only a shallow return below its dark bead',()=>{
  const crown=new Map()
  const zAt=u=>(u+dmiGlassSection(u).bow)*car.l
  for(let i=0;i<P.count;i++)if(Math.abs(P.getX(i))<1e-6&&P.getY(i)>1.4&&
    P.getZ(i)>zAt(dmiWindshieldTop.bond)-1e-6&&P.getZ(i)<zAt(.047)+1e-6){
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

test('the opaque inner trim closes the curved opening without changing the laminated pane or another car',()=>{
  const rim=dmiWindshieldRim(car)
  const {h}=car,facets=[]
  sealWindshieldFrit(car,(a,b,c,d)=>facets.push([a,b,c],[a,c,d]))
  assert.ok(facets.length>150&&facets.length<1200,facets.length)
  assert.ok(dmiRimY(rim,0)<.946*h&&dmiRimY(rim,.45)<dmiRimY(rim,0))
  const covered=(x,y)=>facets.some(([a,b,c])=>{
    const cross=(p,q)=>(q[0]-p[0])*(y-p[1])-(q[1]-p[1])*(x-p[0])
    const t=[cross(a,b),cross(b,c),cross(c,a)]
    return Math.abs(t[0]+t[1]+t[2])>1e-10&&(t.every(v=>v>=-1e-10)||t.every(v=>v<=1e-10))
  })
  for(const x of [-.51,-.38,-.2,0,.2,.38,.51]){
    const top=dmiRimY(rim,x)
    assert.ok(covered(x,top+.002),x+' missing opaque inner ceramic')
    assert.ok(!covered(x,top-.002),x+' opaque material over the clear pane')
  }
  const pane=windscreen(car,{value:0})
  const points=pane.geometry.attributes.position
  assert.ok(Math.abs(points.getY(0)-.61*h)<1e-6)
  assert.ok(Math.abs(points.getY(points.count-1)-.946*h)<1e-6)
  pane.geometry.dispose()
  pane.material.dispose()
  for(const other of fleet)if(other!==car){
    assert.equal(dmiWindshieldRim(other),null)
    sealWindshieldFrit(other,()=>assert.fail('another car received DM-i trim'))
  }
})

test('actual driver sight rays stop at the new ceramic border but still see the road and a front sign',()=>{
  const rim=dmiWindshieldRim(car),pose={x:0,z:0,yaw:0}
  for(const [height,seat] of [[-7,-10],[0,0],[10,10]]){
    const cfg={height,seat,side:0,look:0,fov:104,convex:true,radius:120,camera:true,
      mirror:[[0,0],[0,0],[0,0]],currentGaze:true,expand:-1,displayAspect:1536/900}
    const eye=driver(car,cfg),vision=makeVision({},car,pose,cfg)
    // The high/forward seat saw both above-edge rays before this change.
    // Extend rays through the actual lamination, keeping the A-post and
    // mirror clear. This exercises the opaque cabin ray tree, not a mask.
    for(const x of [-.44,-.38])for(const offset of [-.018,.013]){
      const y=dmiRimY(rim,x)+offset,z=windscreenDepth(car,x,y)
      const f=(-3-eye.z)/(z-eye.z)
      assert.equal(vision.direct(eye.x+f*(x-eye.x),-3,eye.y+f*(y-eye.y)),offset<0,
        JSON.stringify({height,seat,x,offset}))
    }
    assert.equal(vision.direct(0,-15,0),true,'road marking')
    assert.equal(vision.direct(0,-10,1.5),true,'front sign')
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
