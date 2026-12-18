import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {fleet} from '../src/vehicles/fleet.js'
import {doorMirrorPose} from '../src/physics/footprint.js'
import {dmiPedestalRows} from '../src/vehicles/sealdmi-mirror-pedestal.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hook=registerHooks({resolve(s,c,next){
  const r=next(s==='three'?vendor:s,c)
  if(s==='three'||c.parentURL===vendor)r.format='module'
  return r
}})
const {cnBody}=await import('../src/vehicles/cn-shell.js')
const {makeMirrors}=await import('../src/mirrors/mirror-mesh.js')
const {mirrorGeometry}=await import('../src/mirrors/optics.js')
const {defaultEye}=await import('../src/controls/drivers.js')
const {sphereRay}=await import('../src/mirrors/convex.js')
const {BufferGeometry,Float32BufferAttribute,DoubleSide,Mesh,MeshBasicMaterial,Raycaster,Vector3}=await import('three')
hook.deregister()

test('DM-i 薄翼镜座从门窗角连续到外视与驾驶镜壳，座不进入可动镜片所在平面',()=>{
  const car=fleet.find(c=>c.id==='sealdmi'),pose=doorMirrorPose(car),ax=car.w/2,r=car.tireRadius
  const noHousing=cnBody({...car,noHousing:true},r),stock=cnBody(car,r),showroom=cnBody(car,r,true)
  const live=makeMirrors(car,[{},{},{}],true).group
  const fit=defaultEye()
  live.updateMatrixWorld(true)
  const p=(a,i)=>[a.getX(i),a.getY(i),a.getZ(i)]
  const key=v=>v.map(Math.fround).join(',')
  const material=new MeshBasicMaterial({side:DoubleSide}),ray=new Raycaster()
  const cast=(mesh,point,dir)=>{
    ray.set(new Vector3(...point),new Vector3(...dir))
    return ray.intersectObject(mesh,false)
  }
  const slice=(g,keep)=>{
    const a=g.attributes.position,vertices=[]
    for(let i=0;i<a.count;i+=3){
      const t=[p(a,i),p(a,i+1),p(a,i+2)]
      if(keep(t,i))vertices.push(...t.flat())
    }
    const sub=new BufferGeometry()
    sub.setAttribute('position',new Float32BufferAttribute(vertices,3))
    return new Mesh(sub,material)
  }
  for(const side of [-1,1]){
    const rows=dmiPedestalRows(ax,side,pose),support=new Set(rows.flat().map(key))
    const exposed=rows[3]
    assert.ok(Math.max(...exposed.map(v=>v[1]))-Math.min(...exposed.map(v=>v[1]))<.03)
    assert.ok(Math.min(...exposed.map(v=>v[2]))<pose.z-.18)
    const sideDoor=slice(noHousing,t=>t.every(v=>side*v[0]>.66)&&
      t.some(v=>Math.abs(v[2]-pose.z)<.3)&&t.some(v=>Math.abs(v[1]-pose.y)<.12))
    for(const [x,y,z] of rows[0]){
      const hit=cast(sideDoor,[side*2,y,z],[-side,0,0])[0]
      assert.ok(hit&&side*(hit.point.x-x)>.009,'the inner end is buried in the door/window seat')
    }
    for(const body of [stock,showroom]){
      const a=body.attributes.position,k=body.attributes.surface
      const pedestalVertices=Array.from({length:a.count},(_,i)=>i)
        .filter(i=>k.getX(i)===15&&support.has(key(p(a,i))))
      assert.equal(pedestalVertices.length,(rows.length-1)*24*6,'the frozen mesh includes this complete wing')
      const cap=slice(body,t=>t.every(v=>side*v[0]>.873&&v[1]>pose.y-.066&&Math.abs(v[2]-pose.z)<.147&&!support.has(key(v))))
      for(const [x,y,z] of rows.at(-1)){
        const limits=cast(cap,[side*2,y,z],[-side,0,0]).map(h=>side*h.point.x)
        assert.ok(Math.min(...limits)<side*x-.01&&Math.max(...limits)>side*x+.01,'the outer shoe nests inside the cap')
      }
      cap.geometry.dispose()
    }
    const stem=live.children.find(o=>o.name==='Door pedestal'&&side*o.geometry.attributes.position.getX(0)>0)
    const a=stem.geometry.attributes.position
    assert.deepEqual(Array.from(a.array),rows.flat(2).map(Math.fround),'the driver uses the same fixed wing')
    const housing=live.children.find(o=>side*o.position.x>.7).getObjectByName('Painted fixed housing')
    const face=mirrorGeometry({x:0,z:0,yaw:0},car,fit,side+1)
    for(const v of rows.at(-1)){
      assert.ok(cast(housing,v,[0,0,-1]).length>0,'the shoe passes the fixed housing’s front surface')
      assert.ok(new Vector3(...v).sub(face.center).dot(face.n)<-.02,'the shoe lies ahead of the live mirror plane')
    }
    sideDoor.geometry.dispose()
  }
  for(const g of [noHousing,stock,showroom])g.dispose()
  material.dispose()
})

test('DM-i 右镜双轴打到 −12° 时下内角仍可从驾驶位直接看见',()=>{
  const car=fleet.find(c=>c.id==='sealdmi')
  const neutral={...defaultEye(),neck:false,mirror:[[12,-12],[0,0],[-12,-12]]}
  const {group,update}=makeMirrors(car,[{},{},{}],true)
  for(const [u,v,convex,mirrorFit] of [
    [-.873,-.776,false,null],
    [-.776,-.679,true,[[5,-1.5,-6,1000],[20,-12,-15,0],[3,-1.5,-6,1000]]]
  ]){
    const cfg={...neutral,convex,mirrorFit}
    update(cfg)
    group.updateMatrixWorld(true)
    const g=mirrorGeometry({x:0,z:0,yaw:0},car,cfg,2)
    // The trial rib crossed these direct sightlines inside the physical
    // aperture, once at neutral trim and again near the fit stops.
    const point=g.radius?sphereRay(g,g.radius,(1+u)/2,(1-v)/2).origin:
      g.center.clone().addScaledVector(g.right,u*g.w/2).addScaledVector(g.up,v*g.h/2)
    const ray=new Raycaster(g.eye,point.clone().sub(g.eye).normalize())
    assert.equal(ray.intersectObject(group)[0]?.object.name,'Right mirror')
  }
})
