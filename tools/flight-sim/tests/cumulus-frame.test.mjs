import {test} from 'node:test'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {build} from 'esbuild'
import {createFlight} from '../src/sim/flight.js'
import {direct,earthRadius,geoToLocal} from '../src/sim/globe.js'
import {regions,rad} from '../src/sim/regions.js'
import {flyRoute} from '../src/sim/route.js'

const bundle=await build({
  stdin:{contents:`
    export * as T from 'three'
    export {createWeatherFrame} from './src/render/weather-frame.js'
    export * from './src/render/cumulus.js'`,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node'
})
const {T,createWeatherFrame,cumulusVolume,cumulusLight,cumulusColumn,cumulusGLSL}=
  await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'))
const {hk,tokyo}=regions,up=new T.Vector3(0,1,0)
const wind={x:6,z:-4},still={x:0,y:0},time=7319.25
const near=(a,b,tol=1e-7)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b)
const same=(a,b)=>near(a.distanceTo(b),0)
const position=a=>new T.Vector3(a.x,a.h,-a.s)

function setup(t,sunset,world=false){
  const sun=sunset?new T.Vector3(-29,9.29,-124):new T.Vector3(74,112,-48)
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(54,1.7,.3,94000)
  scene.fog=new T.FogExp2(0x86a1bb,.00004)
  const layer=cumulusVolume(scene,.75,true,sun,sunset,world)
  t.after(()=>layer.dispose())
  let material,draws=0
  const device={
    getRenderTarget:()=>null,setRenderTarget(){},
    getDrawingBufferSize:v=>v.set(960,540),
    render(pass){material=pass.children[0].material;draws++}
  }
  function shot(plane,...args){
    scene.fog.color.setHex(0x86a1bb)
    scene.fog.density=.00004
    camera.far=94000
    const light=layer.prepare(camera,wind,time,plane,...args)
    camera.updateProjectionMatrix()
    layer.draw(device,camera)
    const u=material.uniforms
    return {light,draws,fog:scene.fog.density,far:camera.far,shader:material.fragmentShader,
      eye:u.eye.value.clone(),origin:u.weatherOrigin.value.clone(),sun:u.lightDirection.value.clone(),
      rotation:u.viewRotation.value.clone()}
  }
  return {layer,camera,shot,sun,map:layer.weather.image}
}

test('local snapshots with legacy wind, explicit drift or a weather frame agree without double advection',t=>{
  const {layer,camera,shot}=setup(t,false)
  const a={x:4100,s:4550,h:2140,region:hk},plane=position(a)
  const frame=createWeatherFrame().update(a,time,wind)
  camera.position.copy(plane).add(new T.Vector3(-52,14,76))
  const old=shot(plane),explicit=shot(plane,frame.offset),local=shot(plane,frame.offset,frame)
  assert.doesNotMatch(old.shader,/shellHits|chartRadius|stationLight/)
  assert.deepEqual(explicit.light,old.light)
  assert.equal(explicit.draws,old.draws)
  assert.deepEqual(local.light,old.light)
  near(local.fog,old.fog)
  near(local.far,old.far)
  same(local.eye.clone().add(new T.Vector3(local.origin.x,0,local.origin.y)),old.eye)
  same(local.sun,old.sun)
  // Change the wind late in flight. The integrated offset differs from
  // the current velocity multiplied by the time since takeoff.
  frame.update(a,time+2,{x:-19,z:11})
  const shifted=shot(plane,undefined,frame)
  same(layer.offset,frame.offset)
  assert.deepEqual(shifted.light,shot(plane,frame.offset).light)
})

for(const sunset of [false,true])test((sunset?'dusk':'day')+' cumulus light, depth rays and fog survive the actual HND handoff',t=>{
  const {camera,shot,sun,map}=setup(t,sunset,true)
  const a=createFlight('circuit',{route:true})
  const frame=createWeatherFrame(),turn=(tokyo.bearing-hk.bearing)*rad
  const delta=new T.Vector3(-36,18,79)
  const ray=new T.Vector3(.12,.34,-1).normalize()
  // Pick a point where using the unrotated arrival sun would produce a
  // measurable error, even if the cloud preset changes in the future.
  let expected
  for(let bearing=181;bearing<=275;bearing++){
    const fix=direct(tokyo.lat,tokyo.lon,bearing,119999)
    Object.assign(a,geoToLocal(hk,fix.lat,fix.lon),{time,h:1630,grounded:false,vs:178})
    Object.assign(a.route,fix)
    frame.reset().update(a,time,wind)
    const p=frame.point(position(a))
    const right=cumulusLight(map,still,p,frame.direction(sun),sunset)
    const wrong=cumulusLight(map,still,p,sun.clone().applyAxisAngle(up,turn),sunset)
    if(Math.abs(right.through-wrong.through)>.03){expected=right;break}
  }
  assert.ok(expected)
  camera.rotation.set(-.42,.68,-.11,'YXZ')
  camera.position.copy(position(a)).add(delta)
  const before=shot(position(a),frame.offset,frame)
  assert.deepEqual(before.light,expected)
  flyRoute(a,0)
  assert.equal(a.region,tokyo)
  sun.applyAxisAngle(up,turn)
  camera.rotateOnWorldAxis(up,turn)
  camera.position.copy(position(a)).add(delta.applyAxisAngle(up,turn))
  frame.update(a,time,wind)
  const after=shot(position(a),frame.offset,frame)
  near(after.light.contact,before.light.contact)
  near(after.light.through,before.light.through)
  near(after.fog,before.fog)
  same(after.eye,before.eye)
  same(after.origin,before.origin)
  same(after.sun,before.sun)
  same(ray.clone().applyMatrix3(before.rotation),ray.applyMatrix3(after.rotation))
})

test('a remote observer uses its own cloud bank while the aircraft retains its original direct light',t=>{
  const {camera,shot,map,sun}=setup(t,true,true)
  const a={region:tokyo,x:0,s:0,h:2090,route:tokyo},plane=position(a)
  const frame=createWeatherFrame().update(a,time,wind)
  camera.position.copy(plane)
  const local=shot(plane,frame.offset,frame)
  const airport=geoToLocal(tokyo,hk.lat,hk.lon)
  camera.position.set(airport.x,1820,-airport.s)
  const remote=frame.observer(camera.position)
  assert.notEqual(remote,frame)
  const view=shot(plane,frame.offset,remote,frame)
  assert.deepEqual(view.light,local.light)
  same(view.sun,remote.direction(sun).normalize())
  same(view.eye,remote.local(camera.position))
  same(view.origin,remote.origin)
  const p=remote.point(camera.position)
  const {contact}=cumulusLight(map,still,p,remote.direction(sun),true)
  const field=cumulusColumn(map,p.x,p.z,true)
  near(view.fog,Math.hypot(.00004,contact*(.0049+.009*field.strength)))
  camera.position.copy(plane)
  assert.deepEqual(shot(plane,frame.offset,frame).light,local.light)
})

// Mirror the highp shader in float32 and compare against constructions on
// the same double-precision sphere as earthGrid. Use the active program's
// layer bounds and clip range, including for a remote observation camera.
function sphericalRay(t){
  const {camera,shot}=setup(t,false,true)
  const a={region:tokyo,x:0,s:0,h:2090,route:tokyo}
  const frame=createWeatherFrame().update(a,time,wind)
  const airport=geoToLocal(tokyo,hk.lat,hk.lon)
  camera.position.set(airport.x,18100,-airport.s)
  const remote=frame.observer(camera.position)
  const {shader,eye}=shot(position(a),frame.offset,remote,frame)
  near(eye.y,18100+tokyo.elevation-hk.elevation)
  assert.match(shader,/station\(ray\*distanceToCloud\)/)
  assert.match(shader,/stationLight\(p\)/)
  assert.match(shader,/gap\*step\(gate,distanceToCloud\)/)
  assert.match(shader,/\(span-travel\)\*u\*u\*u/)
  const sea=Number(shader.match(/seaRadius=([\d.]+)/)[1])
  const datum=Number(shader.match(/chartRadius=seaRadius\+([\d.]+)/)[1])
  const floor=Number(shader.match(/inner=shellHits\(b,([\d.]+)/)[1])
  const top=Number(shader.match(/outer=shellHits\(b,([\d.]+)/)[1])
  const limit=Number(shader.match(/stop=min\(([\d.]+),outer.y/)[1])
  assert.equal(sea,earthRadius)
  assert.equal(datum,hk.elevation)
  const f=Math.fround,r=f(sea+datum)
  return (y,slope)=>{
    const b=f(f(r+y)*f(slope))
    function hits(level){
      const c=f(f(y-level)*f(f(2*r+y)+level))
      const disc=f(f(b*b)-c)
      if(disc<=0)return [0,0]
      const q=f(-b-(b<0?-1:1)*f(Math.sqrt(disc))),other=f(c/q)
      return [Math.min(q,other),Math.max(q,other)]
    }
    const outer=hits(top),inner=hits(floor)
    const start=Math.max(0,outer[0]),stop=Math.min(limit,outer[1])
    const gate=Math.max(start,inner[0]),gap=Math.max(0,Math.min(stop,inner[1])-gate)
    function point(distance){
      const dx=f(f(distance)*f(Math.sqrt(1-slope*slope)))
      const tangent=f(y+f(f(slope)*f(distance)))
      const vertical=f(r+tangent),across=f(dx*dx)
      const radial=f(Math.sqrt(f(f(vertical*vertical)+across)))
      return {altitude:f(tangent+f(across/f(radial+vertical))),foot:f(dx*f(sea/radial))}
    }
    return {start,stop,gate,gap,span:Math.max(0,stop-start-gap),point}
  }
}

const radius=earthRadius+hk.elevation
test('cruise rays intersect the far mesh altitude and sea-level foot throughout the overlap',t=>{
  const trace=sphericalRay(t)
  for(const y of [6000,10000,18100,20700])for(const arc of [43100,59500,72300]){
    const angle=arc/earthRadius,altitude=2460
    const dx=(radius+altitude)*Math.sin(angle)
    const dy=(radius+altitude)*Math.cos(angle)-(radius+y)
    const distance=Math.hypot(dx,dy),ray=trace(y,dy/distance)
    assert.ok(ray.start<distance&&distance<ray.stop)
    assert.ok(distance<ray.gate||distance>=ray.gate+ray.gap)
    const at=ray.point(distance)
    near(at.altitude,altitude,.012)
    near(at.foot,earthRadius*Math.sin(angle),.03)
    assert.ok(altitude-(y+dy)>140)
  }
})

test('level rays inside, below and above the layer preserve the horizon and skip both sides of a clear gap correctly',t=>{
  const trace=sphericalRay(t)
  const level=trace(2000,0)
  assert.equal(level.span,78000)
  near(level.point(60000).altitude,Math.hypot(radius+2000,60000)-radius,.001)
  assert.equal(trace(6000,0).span,0)
  const below=trace(920,0)
  assert.ok(below.gap>69000&&below.span>8000)
  near(below.point(below.gap).altitude,1300,.001)
  const dipping=trace(1400,-38000/(radius+1400))
  assert.ok(dipping.gate>0&&dipping.gap>22000&&dipping.gate+dipping.gap<dipping.stop)
  near(dipping.point(dipping.gate).altitude,1300,.001)
  near(dipping.point(dipping.gate+dipping.gap).altitude,1300,.001)
  assert.ok(dipping.point(dipping.gate+.5*dipping.gap).altitude<1300)
  near(dipping.span+dipping.gap,78000,.001)
  // A direct downward look must not lose precision subtracting radii.
  const down=trace(10000,-1)
  near(down.start,6150,.002)
  near(down.span,2550,.002)
})

test('the visible interval contracts continuously as a ray approaches the outer tangent',t=>{
  const trace=sphericalRay(t),y=3970
  const tangent=-Math.sqrt((y-3850)*(2*radius+y+3850))/(radius+y)
  let previous=Infinity
  for(const epsilon of [.0001,.00001,.000001,.0000001]){
    const hit=trace(y,tangent-epsilon)
    assert.ok(hit.span>0&&hit.span<previous)
    near(hit.point(hit.start).altitude,3850,.002)
    near(hit.point(hit.stop).altitude,3850,.002)
    assert.equal(trace(y,tangent+epsilon).span,0)
    previous=hit.span
  }
  // Float roundoff at the tangent can only leave a very short path
  // inside the zero-density tip of the upper fade.
  assert.ok(trace(y,tangent).span<50)
  assert.equal(trace(3850,0).span,0)
})

test('each 2-D and rotated 3-D phase retains centimetre movement at positive and negative origin changes',t=>{
  const {shot,camera}=setup(t,false)
  const frame=createWeatherFrame(),f=Math.fround
  const mod=(x,p)=>x-p*Math.floor(x/p)
  for(const axis of 'xyz')assert.ok(cumulusGLSL.includes(',periods.'+axis+')'))
  assert.equal(cumulusGLSL.match(/weatherUV\(/g)?.length,3)
  const compare=(uv,m,period)=>{
    const diff=uv-m/period
    near((diff-Math.round(diff))*period,0,.006)
  }
  for(const sign of [-1,1])for(const dx of [-.01,.01]){
    const x=sign*(6400*472+3200+dx)
    const a={region:hk,x,s:x+6400*86,h:1920.125}
    frame.update(a,0,{x:0,z:0})
    camera.position.copy(position(a))
    const {shader,origin,eye}=shot(position(a),frame.offset,frame)
    assert.ok(Math.abs(eye.x)<=3200&&Math.abs(eye.z)<=3200)
    assert.ok(shader.includes(cumulusGLSL))
    assert.match(shader,/rotatedShift\(domeAxes,5\.,eddies\.x\)/)
    assert.match(shader,/rotatedShift\(rimAxes,25\.,eddies\.y\)/)
    const low=eye.toArray().map(f),high=[origin.x,0,origin.y]
    const world=frame.point(camera.position).toArray()
    for(const p of [38900,11200,3200])for(const i of [0,2]){
      compare(f(f(low[i]+mod(high[i],p))/p),world[i],p)
    }
    // Evaluate the two column-major matrices in float precision. Compare
    // to rotating the full double-precision point before wrapping.
    for(const [name,q,p] of [['domeAxes',5,4170],['rimAxes',25,1130]]){
      const axes=shader.split(name+'=mat3(')[1].split(')')[0].split(',').map(Number)
      const span=q*p
      for(let i=0;i<3;i++){
        let nearPart=0,numerator=0,reference=0
        for(let j=0;j<3;j++){
          const k=axes[i+3*j]
          nearPart=f(nearPart+f(f(k)*low[j]))
          numerator+=Math.round(k*q)*mod(high[j],span)
          reference+=k*world[j]
        }
        const phase=f(mod(numerator,span)/q)
        compare(f(f(nearPart+phase)/p),reference,p)
      }
    }
  }
})
