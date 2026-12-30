import {test} from 'node:test'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {build} from 'esbuild'
import {createFlight} from '../src/sim/flight.js'
import {direct,inverse,geoToLocal} from '../src/sim/globe.js'
import {regions,rad} from '../src/sim/regions.js'
import {flyRoute} from '../src/sim/route.js'
import {cloudWind} from '../src/sim/wind.js'

const bundle=await build({
  stdin:{contents:`
    export * as T from 'three'
    export * from './src/render/weather-frame.js'
    export {rainVolume} from './src/render/rain-volume.js'
    export {weatherNoise} from './src/render/weather-layer.js'
    export {rainIllumination} from './src/render/rain-column.js'`,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node'
})
const {T,createWeatherFrame,weatherFrameShader,rainIllumination,rainVolume,weatherNoise}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'))
const {hk,tokyo}=regions,up=new T.Vector3(0,1,0)
const zero={x:0,y:0},still={x:0,z:0}
const near=(x,y,tol=1e-7)=>assert.ok(Math.abs(x-y)<tol,x+' vs '+y)
const same=(p,q,tol)=>near(p.distanceTo(q),0,tol)
const eyeOf=a=>new T.Vector3(a.x,a.h,-a.s)
const station=(fix,region=hk)=>({...geoToLocal(region,fix.lat,fix.lon),region,route:fix,time:0,h:2170})

test('local scenarios preserve the legacy snapshot, altitude and side of the runway on both fields',()=>{
  const frame=createWeatherFrame(),sun=new T.Vector3(-29,9.29,-124)
  for(const id of ['bay','final']){
    const a=createFlight(id,{wind:8,crosswind:-3})
    a.time=7341.875
    frame.reset()
    const p=eyeOf(a),flow=cloudWind(a)
    assert.equal(frame.update(a),frame)
    same(frame.point(p),new T.Vector3(a.x-flow.x*a.time,a.h,-a.s-flow.z*a.time))
    same(frame.direction(sun),sun)
    near(frame.drift.east,flow.east*a.time)
    near(frame.drift.north,flow.north*a.time)
    const save=frame.point(p),origin=frame.origin.clone(),wind={...frame.drift}
    for(let i=0;i<12;i++){
      frame.update(a)
      frame.local(new T.Vector3(i*74000,18000,-214000))
      frame.direction(new T.Vector3(4,i,-1))
    }
    same(frame.origin,origin)
    same(frame.point(p),save)
    assert.deepEqual(frame.drift,wind)
    assert.equal(frame.origin,frame.update(a).origin)
  }
})

test('a new wind only affects the elapsed interval, including on-foot seconds and paused redraws',()=>{
  const a=createFlight('takeoff'),frame=createWeatherFrame()
  frame.update(a,6000,{x:12,z:-6})
  frame.update(a,6001,{x:-14,z:6})
  near(frame.offset.x,71999)
  near(frame.offset.y,-36000)
  const air=frame.point(eyeOf(a))
  frame.update(a,6001,{x:17,z:3})
  same(frame.point(eyeOf(a)),air)
  frame.update(a,6003,{x:17,z:3})
  near(frame.offset.x,71999+34)
  near(frame.offset.y,-36000+6)
  assert.equal(a.time,0)
})

test('ground visits retain elapsed seconds on boarding without counting cameras, pauses or onboard walks twice',()=>{
  const a=createFlight('takeoff'),frame=createWeatherFrame(),walk={time:19,showerElapsed:6}
  a.time=11
  const step=walker=>frame.update(a,frame.clock(a,walker),{x:2,z:0}).offset.x
  for(const walker of [walk,walk,null,walk])near(step(walker),72)
  walk.showerElapsed+=9
  near(step(walk),90)
  near(step(null),90)
  a.time+=7
  near(step({time:7,onboard:true}),104)
  near(step({time:3}),110)
  near(frame.reset().clock(a),18)
})

test('successive backwards seeks rewind stored wind changes and a new branch starts at the restored offset',()=>{
  const a=createFlight('bay'),frame=createWeatherFrame()
  const set=(t,v)=>frame.update(a,t,{x:v,z:-v*2}).offset
  for(const [t,v] of [[0,1],[1,2],[2,-6],[3,0],[6,5]])set(t,v)
  for(const [t,v,expected] of [[2.8,-1.2,-3.38],[2,-6,-.5],[1.5,-2,1.5],[1,2,1.5]]){
    const offset=set(t,v)
    near(offset.x,expected)
    near(offset.y,-2*expected)
  }
  near(set(1.5,4).x,3)
  near(set(0,9).x,0)
  near(set(2,9).x,18)
})

test('long flights keep reversible drift for a wind ramp without retaining every video frame',()=>{
  const a=createFlight('bay'),frame=createWeatherFrame()
  const at=t=>frame.update(a,t,{x:.002*t,z:3-.001*t}).offset
  for(let i=0;i<=10000;i++)at(i)
  for(const time of [9999.75,7250,6001.31,3992.2,1500,710.2,85.5,0]){
    const offset=at(time)
    near(offset.x,.001*time*time,1e-6)
    near(offset.y,3*time-.0005*time*time,1e-6)
  }
})

test('route projection keeps the HKG threshold phase, true length and ray bearings along the great circle',()=>{
  const frame=createWeatherFrame(),line=inverse(hk.lat,hk.lon,tokyo.lat,tokyo.lon)
  const angle=(line.bearing-hk.bearing)*rad
  for(const f of [0,.001,.25,.72,.98,1]){
    const d=f*line.distance
    const fix=direct(hk.lat,hk.lon,line.bearing,d),region=f<.96?hk:tokyo
    const a=station(fix,region),p=eyeOf(a)
    frame.update(a,0,still)
    const hit=frame.point(p)
    near(hit.x,d*Math.sin(angle))
    near(hit.z,-hk.threshold-d*Math.cos(angle))
    const heading=136,theta=(heading-region.bearing)*rad
    const ray=new T.Vector3(12*Math.sin(theta),0,-12*Math.cos(theta))
    const direction=frame.direction(ray)
    same(direction,ray.clone().applyAxisAngle(up,frame.angle))
    same(frame.point(p.clone().add(ray)),hit.clone().add(direction))
    const next=station(direct(fix.lat,fix.lon,heading,12),region)
    same(frame.update(next,0,still).point(eyeOf(next)),hit.add(direction),.0001)
  }
})

test('actual 120 km HKG to HND handoff preserves the aircraft, camera, moon, cloud and geographic wind',()=>{
  const a=createFlight('circuit',{route:true,wet:true,wind:11,crosswind:-4})
  const fix=direct(tokyo.lat,tokyo.lon,221,119999)
  Object.assign(a,geoToLocal(hk,fix.lat,fix.lon),{time:10251,h:2915,grounded:false,vs:180})
  a.windLayer={head:11,cross:-4,delta:-3,crossDelta:6}
  const change=(tokyo.bearing-hk.bearing)*rad
  Object.assign(a.route,fix,{windAngle:change})
  const eye=new T.Vector3(-39,10,67),source=new T.Vector3(74,112,-48)
  const frame=createWeatherFrame().update(a),before=frame.point(eyeOf(a))
  const camera=frame.point(eyeOf(a).add(eye)),light=frame.direction(source)
  const geo={...frame.drift},flow=cloudWind(a)
  const weather={width:16,data:Uint8Array.from({length:16*16*4},(_,i)=>79+(i*31%127))}
  const erosion={width:8,data:Uint8Array.from({length:8**3*2},(_,i)=>i*13%255)}
  const dim=rainIllumination(weather,zero,before,light,erosion)
  // Zero dt isolates the actual navigation-origin change from aircraft
  // travel and advection. The rendered body and sun turn with the field.
  flyRoute(a,0)
  assert.equal(a.region,tokyo)
  eye.applyAxisAngle(up,change)
  source.applyAxisAngle(up,change)
  frame.update(a)
  const after=frame.point(eyeOf(a)),moon=frame.direction(source)
  same(before,after)
  same(camera,frame.point(eyeOf(a).add(eye)))
  same(light,moon)
  const next=rainIllumination(weather,zero,after,moon,erosion)
  for(const key of ['contact','through','density','high'])near(next[key],dim[key])
  assert.deepEqual(frame.drift,geo)
  frame.update(a,a.time+1)
  near(frame.drift.east-geo.east,flow.east)
  near(frame.drift.north-geo.north,flow.north)
})

test('remote inspection and a reflected eye share advection without changing the aircraft tangent',()=>{
  const a=station(tokyo),p=eyeOf(a)
  const frame=createWeatherFrame().update(a,10740,{x:-4,z:11})
  const anchor=frame.point(p),light=frame.direction(up),origin=frame.origin.clone()
  const drift={...frame.drift}
  const airport=new T.Vector3(0,342,-hk.threshold)
  const view=frame.observer(airport)
  assert.notEqual(view,frame)
  const hit=view.point(airport)
  near(hit.x,-frame.offset.x)
  near(hit.z,-hk.threshold-frame.offset.y)
  near(view.angle,0)
  const mirror=airport.clone().setY(-airport.y)
  same(view.point(mirror),hit.clone().setY(-hit.y))
  const short=view.local(airport)
  assert.ok(Math.abs(short.x)<=3200&&Math.abs(short.z)<=3200)
  assert.equal(frame.observer(p),frame)
  same(frame.point(p),anchor)
  same(frame.direction(up),light)
  same(frame.origin,origin)
  assert.deepEqual(frame.drift,drift)
  for(const distance of [2000,22000]){
    const samples=[-.01,.01].map(dx=>{
      const eye=p.clone().add(new T.Vector3(distance+dx,0,0))
      const pose=frame.observer(eye)
      return {position:pose.point(eye),angle:pose.angle}
    })
    assert.ok(samples[0].position.distanceTo(samples[1].position)<.03)
    near(samples[0].angle,samples[1].angle,1e-6)
  }
})

test('a fixed remote weather station follows the same geographic bearing across a change of runway',()=>{
  const fix=direct(tokyo.lat,tokyo.lon,221,119999),target=station(hk,tokyo)
  const frame=createWeatherFrame(),ray=new T.Vector3(74,112,-48)
  const old=frame.update(station(fix),0,still).observer(eyeOf(station(hk)))
  const first=old.point(eyeOf(station(hk))),sun=old.direction(ray)
  target.h+=hk.elevation-tokyo.elevation
  const next=frame.update(station(fix,tokyo),0,still).observer(eyeOf(target))
  same(first,next.point(eyeOf(target)))
  ray.applyAxisAngle(up,(tokyo.bearing-hk.bearing)*rad)
  same(sun,next.direction(ray))
})

test('sub-metre motion survives float uniforms and all wrapped weather periods on either side of a rebase',()=>{
  const frame=createWeatherFrame(),a=station(tokyo)
  const fract=x=>x-Math.floor(x)
  for(const state of [a,{...a,x:3199.99,s:-3199.99,route:null},{...a,x:3200.01,s:-3200.01,route:null}]){
    frame.update(state,0,still)
    const camera=eyeOf(state),p=frame.point(camera),local=frame.local(camera)
    const shifted=frame.local(camera.clone().add(new T.Vector3(0,0,.01)))
    near(Math.fround(shifted.z)-Math.fround(local.z),.01,.0005)
    for(const axis of ['x','z']){
      const high=axis==='x'?frame.origin.x:frame.origin.y
      assert.equal(high,Math.fround(high))
      near(local[axis]+high,p[axis])
      for(const period of [14600,4220,3850,875,423,185,1150]){
        const phase=high-period*Math.floor(high/period)
        const gpu=Math.fround(Math.fround(Math.fround(local[axis])+phase)/period)
        const error=fract(gpu)-fract(p[axis]/period)
        near(error-Math.round(error),0,.000005)
      }
    }
  }
  assert.match(weatherFrameShader,/mod\(weatherOrigin/)
})

test('the integrated storm pass uploads local metres, wrapped origin and a common sun and ray rotation',()=>{
  const a=station(direct(tokyo.lat,tokyo.lon,244,67500),tokyo)
  const sun=new T.Vector3(74,112,-48)
  const frame=createWeatherFrame().update(a,100,{x:2.5,z:-7})
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(54,1.7,.3,87000)
  scene.fog=new T.FogExp2(0x203041,.00015)
  const weather=weatherNoise(),layer=rainVolume(scene,weather,.75,true,sun)
  const calls=[]
  const device={
    getRenderTarget:()=>null,
    setRenderTarget(){},
    getDrawingBufferSize:size=>size.set(900,600),
    render(pass){calls.push(pass.children[0].material)}
  }
  camera.position.copy(eyeOf(a))
  camera.rotation.set(-.43,.18,-.12,'YXZ')
  const draw=()=>{
    scene.fog.density=.00015
    scene.fog.color.setHex(0x203041)
    camera.far=87000
    camera.far=layer.prepare(camera,null,frame)
    camera.updateProjectionMatrix()
    layer.draw(device,camera)
  }
  draw();draw()
  assert.equal(calls.length,1)
  const {uniforms,fragmentShader}=calls[0]
  assert.match(fragmentShader,/weatherUVW\(nearPoint,423\.\)/)
  assert.match(fragmentShader,/weatherUV\(p.xz,14600\.\)/)
  same(uniforms.eye.value,frame.local(camera.position))
  assert.deepEqual(uniforms.weatherOrigin.value.toArray(),frame.origin.toArray())
  same(uniforms.lightDirection.value,frame.direction(sun).normalize())
  const ray=new T.Vector3(.2,.7,-1).normalize()
  same(ray.clone().applyMatrix3(uniforms.viewRotation.value),frame.direction(ray.applyQuaternion(camera.quaternion)))
  // A pan by a whole origin interval has identical low coordinates. The
  // large-scale weather cache still has to invalidate in that case.

  const local={...a,route:null,x:12,s:258}
  camera.position.copy(eyeOf(local))
  frame.reset().update(local,0,still)
  draw()
  const old=uniforms.eye.value.clone()
  local.x+=6400
  camera.position.copy(eyeOf(local))
  frame.update(local,0,still)
  draw()
  assert.equal(calls.length,3)
  same(old,uniforms.eye.value)
  layer.dispose()
  weather.dispose()
})
