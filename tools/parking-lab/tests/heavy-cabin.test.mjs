import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {makeNetwork} from '../src/scenes/free/network.js'
import {addExpress} from '../src/scenes/free/express.js'
import {configureStreets} from '../src/scenes/free/streets.js'
import {heavyStations} from '../src/scenes/free/heavy-stations.js'
import {settleRoad} from '../src/physics/road-contact.js'
import {gateHumps,hump} from '../src/scenes/free/road-features.js'
import {heavySpec} from '../src/vehicles/heavy-spec.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hooks=registerHooks({resolve(name,ctx,next){
  const result=next(name==='three'?vendor:name,ctx)
  if(name==='three'||ctx.parentURL===vendor)result.format='module'
  return result
}})
const T=await import('three')
const {makeHighwayTraffic}=await import('../src/scenes/highway/highway-traffic.js')
const {operatedHeavy}=await import('../src/vehicles/heavy-operated.js')
const {roadOrbit}=await import('../src/mirrors/optics.js')
hooks.deregister()

function perspective(eye,to,h,aspect,up){
  const cam=new T.PerspectiveCamera(2*Math.atan(Math.tan(h*Math.PI/360)/aspect)*180/Math.PI,aspect,.045,140)
  cam.position.copy(eye)
  cam.up.copy(up)
  cam.lookAt(to)
  return cam
}
test('all five platform orbits stay in front of the wall and frame the entry steps',()=>{
  const net=configureStreets(makeNetwork(addExpress),91)
  for(const id of ['coach','stake'])for(const p of heavyStations(net,id)){
    const info=net.nearest(p.x,p.z,p.y),body=heavySpec(id)
    const c=Math.cos(p.yaw),s=Math.sin(p.yaw)
    for(let n=0;n<72;n++){
      const {eye,aim,up,fov}=roadOrbit({...p,gradeAngle:0},n*Math.PI/36,body,[],info,16/9)
      const x=(eye.x-p.x)*c+(eye.z-p.z)*s
      assert.ok(x<5.1,p.label+' camera in station')
      if(x<4.5)continue
      assert.ok(eye.y<p.y+4.4)
      const camera=perspective(eye,aim,fov,16/9,up)
      camera.updateMatrixWorld()
      for(const z of [-5.2,-4.4,.79])for(const h of [.43,2.71]){
        const pos=new T.Vector3(p.x+1.28*c-z*s,p.y+h,p.z+1.28*s+z*c).project(camera)
        assert.ok(Math.abs(pos.x)<1&&Math.abs(pos.y)<1,p.label+' boarding door at '+n*5+'°: '+pos.toArray())
      }
    }
  }
})
function setup(t,id){
  const fleet=makeHighwayTraffic()
  // Only text rasterization is stubbed. Three builds the same wheel, shell,
  // glazing, switch, driver camera and render target geometry as in WebGL.
  const gradient=()=>({addColorStop(){}})
  const labels=[]
  const ctx=new Proxy({createRadialGradient:gradient,createLinearGradient:gradient,
    fillText:s=>labels.push(String(s))},{get:(o,k)=>o[k]??(()=>{})})
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  t.after(()=>{delete globalThis.document})
  const model=operatedHeavy(id,fleet.userData.cabParts(),{city_polymer:{}})
  t.after(()=>model.dispose())
  const s={pose:{x:17,y:.3,z:6,yaw:.32,gradeAngle:.06},roll:[-.2,-.4,-.6,-.7,-.8,-.9,-1,-1.2],
    indicatorBits:1,v:10,wheel:90,gear:'D',headlampMode:'low'}
  const d={heavy:id,model:{id:8102,steerCurve:.044},state:s,fuel:.81,engine:true,air:748,
    front:0,middle:0,rpm:1621,coolant:73,brakeTemp:44,retarder:2,metres:63200,transmission:4}
  const q={time:1,seconds:45000,rain:.7,dt:.03,footBrake:true}
  const update=()=>model.update(d,q,null,.88)
  update()
  return {d,q,s,model,update,labels}
}
for(const id of ['coach','stake']){
  const bus=id==='coach'
  test(id+' steering axles, lamp state, passenger or freight doors and unloading',t=>{
    const {model,d,update}=setup(t,id)
    const get=k=>model.group.getObjectByName(k)
    const wheels=get('独立轮组')
    assert.equal(wheels.count,bus?6:12)
    const matrix=i=>{const m=new T.Matrix4();wheels.getMatrixAt(i,m);return m.elements}
    assert.ok(matrix(1)[2]>.2)
    if(!bus)assert.ok(matrix(3)[2]>.1&&matrix(3)[2]<matrix(1)[2])
    assert.ok(Math.abs(matrix(wheels.count-1)[2])<1e-7)
    assert.deepEqual([...wheels.geometry.attributes.trafficState.array.slice(0,4)],[-1,1,8102%32,3])
    assert.equal(model.cab.rotor.rotation.z,-Math.PI/2)
    const front=get(bus?'客车前门':'左门'),other=get(bus?'客车中门':'右门')
    Object.assign(d,{middle:1,walkDoor:'front',walkOpening:.82,luggageOpen:true,baggage:16,
      cargo:'produce',load:12,tarp:true,strapped:true})
    update()
    if(bus){
      assert.ok(front.position.z>.6&&other.position.z>.8)
      assert.ok(get('行李舱门').rotation.z>1)
    }else assert.ok(front.rotation.y<-.8&&other.rotation.y>1)
    const load=bus?'行李':'货物'
    const payload=get(load)
    assert.ok(payload.geometry.attributes.position.array.every(Number.isFinite))
    d.baggage=d.load=0
    update()
    assert.equal(get(load),undefined)
  })
  test(id+' instanced hubs follow a speed hump once per axle, including both tyres of a twin pair',t=>{
    const {s,model,update}=setup(t,id)
    const car=heavySpec(id),wheels=model.group.getObjectByName('独立轮组')
    const road={id:'ramp',pose:(s,x=0)=>({x,z:-s,yaw:0})}
    const gate=gateHumps[0],matrix=new T.Matrix4()
    for(let row=0;row<=car.axles.length;row++){
      const at=gate.s+(car.axles[row]??12)
      s.pose=road.pose(at,gate.x)
      settleRoad(s,car,{s:at,road},0)
      update();update()
      let index=0
      for(let i=0;i<car.axles.length;i++)for(let n=0;n<(i<car.steering?2:4);n++){
        wheels.getMatrixAt(index++,matrix)
        const expected=car.tireRadius+(i===row?hump.height:0)
        assert.ok(Math.abs(matrix.elements[13]-expected)<1e-6)
      }
    }
  })
  test(id+' dashboard keys and steering match their projected meshes, mirrors and reverse update',t=>{
    const {model,d,q,s,update,labels}=setup(t,id)
    const feeds=[]
    let camera
    const paint=(cam,rt)=>{
      model.group.updateMatrixWorld(true)
      cam.updateMatrixWorld(true)
      if(rt)feeds.push(model.body.worldToLocal(cam.position.clone()))
      else camera=cam
    }
    const draw=config=>model.draw(s,d,q,config,16/9,paint,perspective,true)
    assert.equal(draw({view:0}),true)
    assert.equal(feeds.length,3)
    assert.ok(feeds[0].x<-1.3&&feeds[1].x>1.3&&feeds[2].z<-6)
    for(const text of ['36','748 kPa','A4','63.2 km'])assert.ok(labels.includes(text),text)
    d.belt=false
    draw({view:0})
    assert.ok(labels.includes('请系安全带'))
    d.belt=true
    const {cab,displays}=model
    const screen=point=>{
      const p=point.project(camera)
      assert.ok(Math.abs(p.x)<1&&Math.abs(p.y)<1)
      return [(1+p.x)/2,(1-p.y)/2]
    }
    for(const eyeHeight of [0,-.1,.1]){
      d.eyeHeight=eyeHeight
      draw({view:0,look:.06})
      assert.equal(cab.buttons.length,18)
      for(const {corners,id:key} of cab.buttons){
        const center=new T.Vector3().fromArray(corners[0]).lerp(new T.Vector3().fromArray(corners[2]),.5)
        const point=cab.frame.localToWorld(center)
        const ray=new T.Raycaster(camera.position,point.clone().sub(camera.position).normalize())
        const nearest=ray.intersectObject(cab.frame,true)[0]
        assert.ok(nearest.distance>=point.distanceTo(camera.position)-.009,key+' is obstructed')
        assert.equal(displays.sight.button(...screen(point)),key)
      }
      const hub=cab.column.localToWorld(new T.Vector3(0,.08,0))
      assert.ok(displays.sight.wheelHit(...screen(hub)))
    }
    s.gear='R'
    update()
    draw({view:0})
    assert.ok(feeds.at(-1).z>6)
    assert.equal(draw({view:0,walk:{}}),false)
    assert.equal(draw({view:2}),false)
  })
}
