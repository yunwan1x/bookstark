import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {makeLayout} from '../src/scenes/garage/layout.js'
import {makeNetwork} from '../src/scenes/free/network.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hooks=registerHooks({resolve(id,ctx,next){
  const out=next(id==='three'?vendor:id,ctx)
  if(id==='three'||ctx.parentURL===vendor)out.format='module'
  return out
}})
const T=await import('three')
const {rampEquipment,retainingWall}=await import('../src/scenes/free/ramp.js')
const {buildGarage}=await import('../src/scenes/garage/garage.js')
const {buildOutdoor}=await import('../src/scenes/outdoor/outdoor-world.js')
hooks.deregister()

// Use real geometry, materials and raycasts, replacing only canvas drawing.
function world(layout){
  const doc=globalThis.document,path=globalThis.Path2D,noop=()=>{}
  const gradient=()=>({addColorStop:noop})
  const paint=new Proxy({createRadialGradient:gradient,createLinearGradient:gradient,
    createImageData:()=>({data:[]})},{get:(o,key)=>o[key]??noop})
  globalThis.document={createElement:()=>({getContext:()=>paint})}
  globalThis.Path2D??=class {lineTo(){}}
  try{
    const root=(layout.outdoor?buildOutdoor:buildGarage)(new T.Scene(),layout,{})
    root.updateMatrixWorld(true)
    return root
  }finally{
    if(path===undefined)delete globalThis.Path2D;else globalThis.Path2D=path
    if(doc===undefined)delete globalThis.document;else globalThis.document=doc
  }
}

test('B2 clearance gauge is suspended over the actual free-drive portal only',()=>{
  const layout=makeLayout(0),closed=world(layout),open=world({...layout,portal:true})
  // Occupancy lamps use transparent optical halos larger than their housings.
  const solid=({object})=>object.material.depthWrite
  function exit(root,z,h){
    const ray=new T.Raycaster(new T.Vector3(16,h,z),new T.Vector3(1,0,0),0,7.2)
    return ray.intersectObject(root,true).find(solid)?.point.x
  }
  for(const z of [-3,-1.8,0,1.8,3]){
    assert.equal(exit(open,z,2.35),undefined)
    assert.ok(Math.abs(exit(open,z,2.486)-17.44)<.02)
    assert.equal(exit(closed,z,2.486),23)
  }
  // The gauge must not cross the lettering on the suspended ramp sign.
  for(const x of [10,13,15]){
    const eye=new T.Vector3(x,1.3,1.72)
    for(const y of [2.4,2.84,3.29]){
      const ray=new T.Raycaster(eye,new T.Vector3(26,y,0).sub(eye).normalize(),0,23-x)
      assert.equal(ray.intersectObject(open,true).find(solid),undefined)
    }
  }
})

test('ramp paint points with traffic on both grades and the grates are flush',()=>{
  const r=makeNetwork().get('ramp'),heads=[],drains=new Set()
  let sections=0
  const signs=[]
  const batch={cuboid(){},plane(id,pose,w,h){
    assert.equal(id,'signs')
    const s=pose.x-23
    assert.ok(pose.y-r.pose(s).y-h/2>2.35)
    assert.ok((s-42)*pose.yaw<0)
    signs.push(s)
  },quad(id,a,b,c,d,tint){
    const s=a[0]-23,t=c[0]-23
    for(const [x,y,z] of [a,b,c,d]){
      const h=y-r.pose(x-23).y
      assert.ok(Number.isFinite(x+y+z))
      if(id==='paint'||id==='grate'){
        assert.ok(h>.006&&h<.016&&Math.abs(z)<3.6)
      }else if(Math.abs(z)<3.59)assert.ok(h>2.35)
    }
    if(id==='paint'&&Math.abs(a[2]-b[2])>.8){
      assert.ok(Math.abs(c[2]-d[2])<.04)
      assert.equal(Math.sign(t-s),Math.sign(c[2]))
      heads.push(s)
    }
    if(id==='grate')drains.add(Math.floor(s))
    if(id==='metal'&&tint===0xb74132){
      assert.ok(Math.max(s,t)<42)
      sections++
    }
  }}
  rampEquipment(batch,r)
  assert.ok(!heads.length&&!drains.size,'hiding the canopy must leave all road references intact')
  for(const side of [-1,1])for(let i=1;i<r.points.length;i++){
    retainingWall(batch,r,r.points[i-1].s,r.points[i].s,side)
  }
  assert.deepEqual(heads,[14,33,55,14,33,55])
  assert.deepEqual([...drains],[6,43])
  assert.equal(signs.length,2)
  assert.ok(sections>100&&sections<300)
})

test('both diffuser strips stay under the same level housing on the steepest grade',()=>{
  const r=makeNetwork().get('ramp'),fixtures=[]
  rampEquipment({plane(){},cuboid(p,w,h,l,tint,id){
    if(id==='metal'&&w>1&&Math.abs(p.z)>1)fixtures.push({p,w,l,base:p.y-h/2,faces:0})
  },quad(id,a,b,c,d){
    if(id!=='lamps')return
    const f=fixtures.find(({p,w,l})=>Math.abs(p.x-a[0])<l/2&&Math.abs(p.z-a[2])<w/2)
    assert.ok(f)
    for(const [,y] of [a,b,c,d])assert.ok(y<f.base+1e-6&&y>f.base-.04)
    if(a[1]===c[1]){
      assert.ok(a[1]<f.base-.02)
      f.faces++
    }
  }},r)
  assert.equal(fixtures.length,14)
  assert.ok(fixtures.every(f=>f.faces===2))
})

test('near shops show the same cropped sign to both directions above the sidewalk',()=>{
  for(const i of [14,16,20]){
    const layout=makeLayout(i),root=world(layout)
    const faces=[]
    for(const m of root.getObjectsByProperty('name','Urban facade')){
      const {position,uv,normal}=m.geometry.attributes
      for(let j=0;j<position.count;j+=4){
        if(Math.abs(normal.getX(j))<.99||Math.abs(position.getX(j))>=23)continue
        const u=uv.getX(j),v=uv.getY(j)
        if(v<.17||v>.24||uv.getX(j+1)-u>.14)continue
        const x=position.getX(j),z=position.getZ(j+1)-position.getZ(j)
        assert.ok(position.getY(j)>2.35&&z*normal.getX(j)<0)
        faces.push({x,u,v,z})
      }
    }
    assert.equal(faces.length,layout.outdoorSpec.buildings.length*2)
    for(const a of faces)assert.ok(faces.some(b=>a.z===-b.z&&a.u===b.u&&a.v===b.v&&Math.abs(b.x-a.x)<.12))
  }
})

test('alley photographs and unique enamel numbers share batches and face the roadway',()=>{
  const layout=makeLayout(19),root=world(layout)
  const faces=root.children.filter(m=>m.name==='Courtyard panels')
  assert.equal(faces.length,3)
  const addresses=root.getObjectByName('Courtyard addresses')
  const {position,normal,uv}=addresses.geometry.attributes
  const tiles=new Set()
  for(let i=0;i<position.count;i+=4){
    const p=new T.Vector3().fromBufferAttribute(position,i)
    const n=new T.Vector3().fromBufferAttribute(normal,i)
    assert.ok(p.y>1.5&&p.y<1.8)
    assert.ok(p.dot(n)<0)
    assert.ok(uv.getX(i)<uv.getX(i+1)&&uv.getY(i)<uv.getY(i+2))
    tiles.add([uv.getX(i),uv.getY(i)].join(','))
    const ray=new T.Raycaster(p.clone().addScaledVector(n,.1),n.negate(),0,.14)
    const walls=root.children.filter(m=>m.name==='Courtyard boundary')
    assert.ok(Math.abs(ray.intersectObjects(walls)[0].distance-.116)<1e-5)
  }
  assert.ok(tiles.size>=5&&tiles.size===position.count/4)
})

test('parked scooter tyres touch the ground and all mirrors fit the original obstacle',()=>{
  for(const i of [17,18]){
    const layout=makeLayout(i),d=layout.decor.find(o=>o.kind==='scooter')
    const root=world(layout),meshes=[]
    root.traverse(m=>{if(m.name==='Parked scooters')meshes.push(m)})
    assert.ok(meshes.length<=2)
    assert.equal(meshes.reduce((s,m)=>s+m.count,0),i===17?1:3)
    const plates=new Set()
    for(const m of meshes){
      assert.equal(m.userData.sensorLabel,d.name)
      const {position,trafficState}=m.geometry.attributes
      for(let k=0;k<m.count;k++){
        plates.add(trafficState.getX(k))
        const matrix=new T.Matrix4(),p=new T.Vector3()
        m.getMatrixAt(k,matrix)
        const wheels=new Set()
        for(let j=0;j<position.count;j++){
          p.fromBufferAttribute(position,j).applyMatrix4(matrix)
          assert.ok(Math.abs(p.x)<d.w/2&&Math.abs(p.z)<d.l/2&&p.y<=d.h&&p.y>-.00001)
          if(p.y<.00001)wheels.add(Math.sign(p.z))
        }
        assert.equal(wheels.size,2)
      }
    }
    assert.equal(plates.size,i===17?1:3)
  }
})
