import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {registerHooks} from 'node:module'
import {fleet,credits} from '../src/vehicles/fleet.js'
import {makeLayout,scenes} from '../src/scenes/garage/layout.js'
const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hook=registerHooks({resolve(name,ctx,next){return next(name==='three'?vendor:name,ctx)}})
const T=await import('three')
const {baySensors,coversDetector,buildGarage}=await import('../src/scenes/garage/garage.js')
const {makeMeasureCamera}=await import('../src/training/measure-camera.js')
const {makeCar,registrationIndex}=await import('../src/vehicles/cars.js')
const {registerMesh}=await import('../src/vehicles/mod-mesh.js')
const {makeCabin}=await import('../src/cockpit/cabin3d.js')
hook.deregister()

// The test needs actual Three.js meshes, matrices and ray intersections but
// no rasterisation. Stub only the canvas context used to paint the textures.
function buildGeometry(layout){
  const noop=()=>{}
  const grad=()=>({addColorStop:noop})
  const c=new Proxy({createLinearGradient:grad,createRadialGradient:grad,
    createImageData:()=>({data:[]})},{get:(obj,key)=>obj[key]??noop})
  const old=globalThis.document
  globalThis.document={createElement:()=>({getContext:()=>c})}
  try{
    const garage=buildGarage(new T.Scene(),layout)
    garage.updateMatrixWorld(true)
    return garage
  }finally{
    if(old)globalThis.document=old
    else delete globalThis.document
  }
}
test('end wall recesses share one atlas and leave the driving envelope clear',()=>{
  const garage=buildGeometry(makeLayout(0))
  const walls=garage.children.filter(m=>['东墙','西墙'].includes(m.userData.sensorLabel))
  assert.equal(walls.length,2)
  const [a,b]=walls
  assert.equal(a.material,b.material)
  assert.equal(a.geometry,b.geometry)
  const g=a.geometry
  assert.ok(g instanceof T.PlaneGeometry)
  assert.equal(g.groups.length,0)
  assert.ok(g.index.count/3<320)
  const {position:p,normal:n,uv}=g.attributes
  for(let i=0;i<p.count;i++){
    assert.ok(p.getZ(i)<=0&&p.getZ(i)>-.08)
    assert.ok(Math.abs(uv.getX(i)-(.5+p.getX(i)/18.2))<1e-6)
    assert.ok(Math.abs(uv.getY(i)-(.5+p.getY(i)/3.6))<1e-6)
  }
  // The range shader uses the normal of the provoking vertex for each
  // triangle. Interpolation across a rolled edge would bias the reading.
  let area=0
  for(let i=0;i<g.index.count;i+=3){
    const ids=[0,1,2].map(j=>g.index.getX(i+j))
    const tri=new T.Triangle(...ids.map(j=>new T.Vector3().fromBufferAttribute(p,j)))
    const face=tri.getNormal(new T.Vector3())
    for(const j of ids)assert.ok(face.dot(new T.Vector3().fromBufferAttribute(n,j))>.99999)
    assert.ok(face.z>=0)
    area+=face.z*tri.getArea()
  }
  assert.ok(Math.abs(area-18.2*3.6)<1e-5)
  for(const wall of walls){
    const s=Math.sign(wall.position.x)
    function recess(x,belowTop){
      const ray=new T.Raycaster(new T.Vector3(s*20,3.6-belowTop,s*x),new T.Vector3(s,0,0))
      return ray.intersectObject(wall)[0].distance-3
    }
    assert.ok(Math.abs(recess(0,1.4))<1e-6)
    for(const k of [-1,1]){
      assert.ok(Math.abs(recess(k*3.92,2))<1e-6)
      assert.ok(Math.abs(recess(k*4.61,2)-.074)<1e-6)
      assert.ok(Math.abs(recess(k*6.21,2)-.039)<1e-6)
      for(let j=0;j<8;j++){
        const top=.45+j*.0636
        assert.ok(recess(k*4.33,top+.004)>recess(k*4.33,top+.018)+.015)
      }
    }
  }
})

test('left and right posts, guards and partitions block rays at the collision faces',()=>{
  for(const index of [4,7,8,9,10,11,12,13]){
    const layout=makeLayout(index)
    const garage=buildGeometry(layout)
    const posts=garage.children.filter(m=>m.userData.splitSensor)
    assert.equal(posts.reduce((n,m)=>n+m.count,0),layout.pillars.length)
    const ray=(objects,o,d,distance,label)=>{
      const hits=new T.Raycaster(new T.Vector3(...o),new T.Vector3(...d)).intersectObjects(objects,true)
      assert.ok(hits.length>0&&Math.abs(hits[0].distance-distance)<1e-5,'scene '+index+' '+label)
      assert.equal(hits[0].object.material.depthWrite,true)
      return hits[0].object
    }
    for(const p of layout.pillars){
      const s=Math.sign(p.z)
      const post=ray(posts,[p.x,1.1,0],[0,0,s],Math.abs(p.z)-p.l/2,'post')
      const intrusive=index>=12&&s===layout.side&&Math.abs(p.x)<2
      assert.equal(post.userData.sensorLabel==='突出立柱',intrusive)
      ray(posts,[p.x-1,1.23,p.z],[1,0,0],1-p.w/2,'post edge')
    }
    const wall=garage.getObjectByName('partition')
    assert.equal(!!wall,index===10||index===11)
    if(!wall)continue
    const {x,z,w,l,h,name}=layout.walls[0]
    assert.equal(wall.userData.sensorLabel,name)
    for(const sign of [-1,1])ray([wall],[x-sign,1.1,z],[sign,0,0],1-w/2,'wall face')
    ray([wall],[x,1.1,0],[0,0,layout.side],Math.abs(z)-l/2,'wall end')
    ray([wall],[x,5,z],[0,-1,0],5-h,'wall top')
    const survey=makeMeasureCamera(new T.Scene()),empty=new T.Group()
    garage.getObjectByName('ceiling').visible=false
    for(const [view,yaw] of [[1,0],[2,Math.PI/2],[2,-Math.PI/2],[2,layout.side===1?Math.PI:0]]){
      const measure={distance:4,center:{x,y:1.2,z},yaw,pitch:0}
      survey.begin({view,measure},1,{pose:layout.start},fleet[0],{...layout,parked:[]})
      survey.surfaces(garage,empty,empty,fleet[0])
      assert.equal(survey.pick(.5,.5).object,layout.walls[0])
    }
  }
})

test('static occupancy lights match vehicles and leave the target vacant in every layout',()=>{
  for(const i of scenes.keys())for(const car of fleet)for(const modsOnly of [true,false]){
    const layout=makeLayout(i,car,modsOnly)
    const sensors=baySensors(layout)
    assert.equal(sensors.filter(s=>s.static).length,layout.parked.length)
    for(const s of sensors){
      assert.equal(s.static,layout.parked.some(p=>p.x===s.bay.x && p.z===s.bay.z))
      assert.equal(coversDetector(s.bay,layout.start,car),!!layout.exit&&s.bay===layout.slot)
      assert.equal(coversDetector(s.bay,layout.target,car),s.bay.target)
    }
    // Parallel stalls reverse the axes. Gaining or losing the centre
    // detector depends on front/rear overhang, not a generic trigger radius.
    const slot=layout.slot||layout.target
    const {x,z,yaw}=slot
    const near={x:x+Math.sin(yaw)*(car.l/2-.001),z:z-Math.cos(yaw)*(car.l/2-.001),yaw}
    const far={x:x+Math.sin(yaw)*(car.l/2+.001),z:z-Math.cos(yaw)*(car.l/2+.001),yaw}
    assert.equal(coversDetector(slot,near,car),true)
    assert.equal(coversDetector(slot,far,car),false)
  }
})
test('synthetic registrations are distinct across parked and learner cars',()=>{
  for(const i of scenes.keys())for(const car of fleet)for(const modsOnly of [true,false]){
    const {parked}=makeLayout(i,car,modsOnly)
    const slots=[...parked,car].map(registrationIndex)
    assert.equal(new Set(slots).size,parked.length+1)
    for(const id of slots)assert.ok(id>=0&&id<64)
  }
})
test('paint, rear lights, four separate wheels and metric contact shadows match all eight cars',()=>{
  for(const car of fleet){
    if(credits[car.id])registerMesh(car.id,Uint8Array.from(readFileSync(new URL('../mods/'+car.id+'.bin',import.meta.url))).buffer)
    const group=makeCar(car),u=group.userData
    assert.equal(new Set([u.left,u.right,u.rearLeft,u.rearRight]).size,4)
    const body=group.children[0].material
    const hood=makeCabin(car).children.at(-1).material
    assert.equal(body.uniforms.paint.value.getHex(),car.color)
    assert.equal(hood.uniforms.paint.value.getHex(),car.color)
    const contact=group.getObjectByName('Wheel contact')
    u.left.rotation.y=.46
    u.right.rotation.y=.37
    contact.onBeforeRender()
    assert.deepEqual(contact.material.uniforms.steering.value.toArray(),[-.46,-.37])
    const [xf,zf,xr,zr]=contact.material.uniforms.axles.value.toArray()
    assert.deepEqual([xf,zf,xr,zr],[u.right.position.x,u.right.position.z,u.rearRight.position.x,u.rearRight.position.z])
    assert.equal(-xr,u.rearLeft.position.x)
    for(const reverse of [true,false])for(const brake of [true,false]){
      u.signal(reverse,brake)
      assert.deepEqual(body.uniforms.signalState.value.toArray(),[+reverse,+brake])
    }
  }
})
