import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Quaternion,Euler,Vector3} from '../../../static/vendor/three/0.185.1/three.module.min.js'
import {runwayLens,runwayOrbit,runwayViews,runwaySmear,sidelineOffset,pavementNear} from '../src/render/exterior-camera.js'
import {suspension,trucksFor} from '../src/sim/runway.js'
import {lane,sideOf} from '../src/sim/taxiways.js'
import {regions} from '../src/sim/regions.js'
import {createTraffic} from '../src/sim/taxi-traffic.js'

const screens=[[960,540],[844,390],[568,320],[690,320],[640,360],[390,844],[320,568],[320,690],[768,1024],[1024,768]]

function orbit(view,aspect,wide,pitch,h,legacy=false,region=regions.tokyo){
  const preset=runwayViews[view],side=view==='side'
  const {distance,fov}=legacy?{
    distance:preset.radius/Math.max(.39,Math.min(1,aspect/1.58)),fov:preset.fov
  }:runwayLens(view,aspect,preset.radius,wide)
  const camera=new PerspectiveCamera(fov,aspect,9,94000)
  const a={model:wide?'a380':'b748',h,pitch:pitch*Math.PI/180,bank:.008,yaw:.027,gear:1,ground:{compression:h?0:.16}}
  const root=new Vector3(.4,suspension(a).height,-475)
  const q=new Quaternion().setFromEuler(new Euler(a.pitch,-a.yaw,-a.bank,'YXZ'))
  const target=side?new Vector3(0,2.26,preset.z).applyQuaternion(q):new Vector3(0,wide?6.32:4.16,0)
  target.add(root)
  const yaw=(legacy?preset.orbit:runwayOrbit(view,region))-a.yaw
  camera.position.set(Math.sin(yaw)*Math.cos(preset.tilt),Math.sin(preset.tilt),Math.cos(yaw)*Math.cos(preset.tilt))
    .multiplyScalar(distance).add(target)
  camera.position.y=Math.max(side?2.3:1.35,camera.position.y)
  camera.lookAt(target)
  if(!legacy)camera.near=pavementNear(camera,camera.near)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  return {a,camera,q,root}
}
const corner=(camera,x,y)=>new Vector3(x,y,-1).unproject(camera)

test('runway streaks respond to actual transverse travel, focal length and range',()=>{
  const a={vx:0,vs:0,vh:0,wind:12,air:{airspeed:12}}
  const camera=new PerspectiveCamera(12,1.8,9,94000)
  camera.rotation.y=Math.PI/2
  assert.equal(runwaySmear(camera,a,222),0)
  a.vs=70
  const side=runwaySmear(camera,a,222)
  assert.ok(side>9&&side<10)
  assert.equal(runwaySmear(camera,a,444),side/2)
  camera.fov=25
  assert.ok(runwaySmear(camera,a,222)<side/2)
  camera.rotation.y=0
  assert.equal(runwaySmear(camera,a,222),0)
  a.vx=120
  assert.equal(runwaySmear(camera,a,12),22)
})

test('the original portrait orbit crossed the apron and sliced through the pavement',()=>{
  const aspect=390/844
  assert.ok(orbit('side',aspect,true,3,0,true).camera.position.x>320)
  assert.ok(corner(orbit('tail',aspect,true,3,0,true).camera,1,-1).y<0)
})

test('short landscape preserves side-view scale and gives the nose room below the controls',()=>{
  for(const [w,h] of screens)for(const wide of [false,true])for(const region of [regions.hk,regions.tokyo]){
    const {camera,q,root}=orbit('side',w/h,wide,0,0,false,region)
    const nose=new Vector3(0,1,wide?-31.4:-33.5).applyQuaternion(q).add(root)
    const before=nose.clone().project(camera),offset=sidelineOffset(w,h)
    if(h>=416||w<h)assert.equal(offset,0)
    camera.setViewOffset(w,h,0,-offset,w,h)
    const after=nose.project(camera)
    assert.ok(Math.abs(after.x-before.x)<1e-12)
    assert.ok(Math.abs((before.y-after.y)*h/2-offset)<1e-9)
    if(h<416)assert.ok((1-after.y)*h/2>145)
  }
})

test('both fields start the side view clear of the queue between runway and concourse',()=>{
  for(const region of [regions.hk,regions.tokyo]){
    const queue=createTraffic(region,[],[]).queue
    assert.equal(runwayOrbit('tail',region),runwayViews.tail.orbit)
    for(const [width,height] of screens)for(const wide of [false,true]){
      const {camera}=orbit('side',width/height,wide,0,0,false,region)
      const lateral=camera.position.x
      assert.ok(lateral*sideOf(region)>100&&Math.abs(lateral)<lane-20)
      for(const other of queue)assert.ok(lateral*other.x<0)
    }
  }
})

test('both airliners clear the parked traffic, frame edges and lower clipping plane through flare and rollout',()=>{
  for(const wide of [false,true])for(const [width,height] of screens)for(const view of ['side','tail']){
    for(const [pitch,h] of [[1.5,55],[3,8],[4,0],[2,0],[0,0]]){
      const {a,camera,q,root}=orbit(view,width/height,wide,pitch,h)
      const key=[a.model,width,height,view,pitch,h].join('/')
      if(view==='side')assert.ok(camera.position.x<lane-20,key)
      for(const x of [-1,1])for(const y of [-1,1])assert.ok(corner(camera,x,y).y>.125,key)
      const stations=wide?[[0,0,-36.4],[0,18.6,34.1],[0,3.2,36.4],[39.9,6,17.9],[15.2,4.8,35.8]]:
        [[0,0,-38.2],[0,13.9,36.2],[0,2.1,38.2],[34.3,5,16.6],[14,3.2,36]]
      for(const [x,z] of trucksFor(a))stations.push([x,-5.5,z])
      for(const [x,y,z] of stations)for(const sign of [-1,1]){
        const p=new Vector3(sign*x,y,z).applyQuaternion(q).add(root).project(camera)
        assert.ok(Math.abs(p.x)<.955&&p.y<.69&&p.y>-.88&&p.z<1,key+' '+[x,y,z]+' → '+p.toArray())
      }
    }
  }
})

test('wheel and pinch zoom remain monotonic through the side camera travel limit',()=>{
  for(const [w,h] of screens)for(const view of ['tail','side']){
    let previous=0
    for(const radius of [59,80,111,165,221.999,222,222.001,260,370]){
      const {distance,fov}=runwayLens(view,w/h,radius,true)
      const span=distance*Math.tan(fov*Math.PI/360)*w/h
      assert.ok(span>previous&&fov<110)
      if(view==='side')assert.ok(distance<=222)
      previous=span
    }
  }
})

test('low free orbits retain the pavement on both sides without pulling in the high camera near plane',()=>{
  const camera=new PerspectiveCamera(46,1.67,9,94000)
  for(const elevation of [-1.2,-.31,0,.15,.6])for(const bank of [-.09,0,.09]){
    camera.rotation.set(elevation,.82,bank,'YXZ')
    camera.position.y=1.35
    camera.near=pavementNear(camera,9)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    for(const x of [-1,1])for(const y of [-1,1])assert.ok(corner(camera,x,y).y>.125)
    camera.position.y=55
    assert.equal(pavementNear(camera,9),9)
  }
})
