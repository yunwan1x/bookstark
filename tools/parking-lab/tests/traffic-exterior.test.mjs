import {test,after} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {registerHooks} from 'node:module'
import {trafficModel} from '../src/scenes/highway/highway-sim.js'
import {credits} from '../src/vehicles/fleet.js'
import {tireWidth} from '../src/physics/footprint.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hooks=registerHooks({resolve(name,ctx,next){
  const result=next(name==='three'?vendor:name,ctx)
  if(name==='three'||ctx.parentURL===vendor)result.format='module'
  return result
}})
const {Vector3,Box3}=await import('three')
const {streetBody}=await import('../src/scenes/city/vehicle-lod.js')
const {wheelSpec}=await import('../src/vehicles/alloys.js')
const {makeCar}=await import('../src/vehicles/cars.js')
const {registerMesh}=await import('../src/vehicles/mod-mesh.js')
hooks.deregister()
for(const id of Object.keys(credits)){
  const bytes=readFileSync(new URL('../mods/'+id+'.bin',import.meta.url))
  registerMesh(id,Uint8Array.from(bytes).buffer)
}

const models=new Set(Array.from({length:28},(_,i)=>trafficModel(i)))
const samples=[]
for(const spec of models){
  const car=makeCar(spec,{stockTraffic:true})
  const levels=[spec.id==='m03'?1.06:1,spec.id==='su7'?1.14:1.236,spec.id==='et5'?.89:.61]
  for(const density of levels){
    const g=streetBody(car,spec,density)
    samples.push({spec,car,g,density,name:spec.id+' '+density})
    after(()=>g.dispose())
  }
  after(()=>car.children[0].material.dispose())
}
const close=(x,y,name)=>assert.ok(Math.abs(x-y)<.00004,name+' '+x+' vs '+y)

test('车身、牌照、轮胎与轮辋在三档简模中均无跨材质三角形和退化面',t=>{
  const a=new Vector3(),b=new Vector3(),c=new Vector3()
  const bytes=[0,0,0],triangles=[0,0,0]
  for(const {g,density,name} of samples){
    const {position:p,surface:k,normal:n}=g.attributes
    for(let i=0;i<g.index.count;i+=3){
      const x=g.index.getX(i),y=g.index.getX(i+1),z=g.index.getX(i+2)
      assert.equal(k.getX(x),k.getX(y),name)
      assert.equal(k.getX(x),k.getX(z),name)
      a.fromBufferAttribute(p,x)
      b.fromBufferAttribute(p,y).sub(a)
      c.fromBufferAttribute(p,z).sub(a)
      assert.ok(b.cross(c).lengthSq()>1e-16,name+' triangle '+i/3)
    }
    for(let i=0;i<n.count;i++)close(a.fromBufferAttribute(n,i).length(),1,name)
    const j=density<1?2:density>1.1?1:0
    triangles[j]+=g.index.count/3
    for(const attr of [g.index,...Object.values(g.attributes)])bytes[j]+=attr.array.byteLength
  }
  t.diagnostic(models.size+' 款车，城市、高速中景、高速远景的三角面数 '+triangles+'，几何缓存字节数 '+bytes)
  for(const [i,max] of [4800,5800,2700].entries())assert.ok(triangles[i]<=max*models.size)
})

test('四轮的宽度、胎壁与轮辋半径、轮辐分叉按实际车型匹配，远处复用轮毂图集',()=>{
  for(const {g,car,spec,density,name} of samples){
    const {position:p,surface:k,uv}=g.attributes
    const {left,right,rearLeft,rearRight}=car.userData
    const {style,r,lip}=wheelSpec(spec,spec.tireRadius)
    const wheels=[left,right,rearLeft,rearRight].map(w=>({centre:w.position,width:0,rim:0,radius:0,spokes:0}))
    for(let i=0;i<p.count;i++){
      const tag=k.getX(i)
      if(tag<16)continue
      const w=wheels[+(p.getX(i)>0)+2*+(p.getZ(i)>0)]
      close(p.getY(i),Math.max(0,w.centre.y+uv.getX(i)),name)
      close(p.getZ(i),w.centre.z+uv.getY(i),name)
      const radius=Math.hypot(uv.getX(i),uv.getY(i))
      if(tag===16){
        w.width=Math.max(w.width,2*Math.abs(p.getX(i)-w.centre.x))
        w.radius=Math.max(w.radius,radius)
      }
      if(tag===17)w.rim=Math.max(w.rim,radius)
      if(tag===19)w.spokes+=.25
    }
    for(const [j,w] of wheels.entries()){
      close(w.width,tireWidth(spec,j>=2),name)
      close(w.rim,lip*r,name)
      close(w.radius,r,name)
      assert.equal(w.spokes,density<1?0:[10,6,10,20][style],name)
    }
  }
})

function plateBounds(geometry,sign){
  const {position:p,surface:k}=geometry.attributes,box=new Box3(),v=new Vector3()
  for(let i=0;i<p.count;i++){
    if(k.getX(i)===8&&sign*p.getZ(i)>0)box.expandByPoint(v.fromBufferAttribute(p,i))
  }
  return box
}
test('简化内置和独立车牌时，前后牌照的边界与高精车完全相同',()=>{
  for(const {g,car,name} of samples)for(const side of [-1,1]){
    const original=car.userData.sprung.at(-1).geometry
    const ref=plateBounds(original,side)
    assert.ok(!ref.isEmpty(),name)
    assert.deepEqual(plateBounds(g,side),ref,name)
  }
})

// Sample a 2.5 m square at the car from a driver's eye 24 m away.
// At each pixel keep only the nearest face. Counting triangles alone
// would accept both a thick red boot lid and a buried light guide.
function lightMask(g,spec,side){
  const size=240,scale=size/2.5,eye=1.22
  const depth=new Float64Array(size*size),mask=new Uint8Array(size*size)
  const {position:p,surface:k}=g.attributes,index=g.index?.array
  const points=Array.from({length:p.count},(_,i)=>{
    const f=1/(1-side*p.getZ(i)/24)
    return [size/2+p.getX(i)*scale*f,(eye+(p.getY(i)-eye)*f)*scale,f]
  })
  const limit=1/(1-.30*spec.l/24)
  for(let i=0;i<(index?.length??p.count);i+=3){
    const first=index?.[i]??i,tag=k.getX(first)
    const [x,y,z]=points[first],[u,v,w]=points[index?.[i+1]??i+1],[X,Y,Z]=points[index?.[i+2]??i+2]
    if(Math.max(z,w,Z)<limit)continue
    const det=(u-x)*(Y-y)-(v-y)*(X-x)
    if(Math.abs(det)<1e-10)continue
    const l=Math.ceil(Math.min(x,u,X)),r=Math.floor(Math.max(x,u,X))
    const b=Math.ceil(Math.min(y,v,Y)),t=Math.floor(Math.max(y,v,Y))
    const light=side<0?tag===4||tag>=10&&tag<=12:tag===5
    for(let j=b;j<=t;j++)for(let h=l;h<=r;h++){
      const s=((h-x)*(Y-y)-(j-y)*(X-x))/det,q=((j-y)*(u-x)-(h-x)*(v-y))/det
      if(s<0||q<0||s+q>1)continue
      const at=j*size+h,f=z+s*(w-z)+q*(Z-z)
      if(f>depth[at]){depth[at]=f;mask[at]=tag===8?2:+light}
    }
  }
  return mask
}
test('迎面和跟车时，日行灯、灯罩和细尾灯保留轮廓，格栅和车身不能挡住车牌',()=>{
  for(const side of [-1,1]){
    const reference=new Map()
    for(const {name,car,g,spec} of samples){
      if(!reference.has(car))reference.set(car,lightMask(car.children[0].geometry,spec,side))
      const a=reference.get(car),b=lightMask(g,spec,side)
      let total=0,common=0,plate=0
      for(let i=0;i<a.length;i++){
        if(a[i]===1)total++
        if(b[i]===1){total++;if(a[i]===1)common++}
        if(b[i]===2)plate++
      }
      const dice=2*common/total
      assert.ok(dice>(side<0?.72:.75),name+' '+(side<0?'front ':'rear ')+dice)
      const bounds=plateBounds(g,side),size=bounds.getSize(new Vector3())
      const pixels=240/2.5/(1-Math.abs(bounds.max.z)/24)
      assert.ok(plate>.88*size.x*size.y*pixels**2,name+' plate '+side+' '+plate)
    }
  }
})
