import {test} from 'node:test'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {build} from 'esbuild'
import {createFlight} from '../src/sim/flight.js'
import {direct,earthRadius,geoToLocal} from '../src/sim/globe.js'
import {regions,rad} from '../src/sim/regions.js'
import {flyRoute} from '../src/sim/route.js'
import {firstHall} from '../src/sim/walk.js'

// Only the image source and canvas are substitutes. Exercise the production
// globe grid, Three matrices, weather frame and both cloud representations.
const bundle=await build({
  stdin:{contents:`
    export * as T from 'three'
    export {earth} from './src/render/earth.js'
    export {sceneLight,nearSun} from './src/render/scene-light.js'
    export {cloudErosion} from './src/render/weather-layer.js'
    export {createWeatherFrame} from './src/render/weather-frame.js'
    export {cumulusVolume,cumulusGLSL} from './src/render/cumulus.js'
    export {groundShadow} from './src/render/earth-weather.js'`,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node',plugins:[{name:'offline-earth',setup(api){
    api.onLoad({filter:/geo-tiles\.js$/},()=>({contents:`
      export async function openTiles(){
        return {tiles:[],retired:0,revision:1,height:175,update(){},
          status(){return {revision:this.revision,demRevision:this.revision}},
          snapshot(){const height=this.height;return {revision:this.revision,sample:()=>height}},
          sample(){return this.height},dispose(){this.retired++}}
      }`}))
    api.onLoad({filter:/terrain\.js$/},()=>({contents:`
      export const canvas=(width,height)=>({width,height,getContext:()=>({fillRect(){}})})`}))
  }}]
})
const {T,earth,sceneLight,nearSun,cloudErosion,createWeatherFrame,cumulusVolume,cumulusGLSL,groundShadow}=
  await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'))
const {hk,tokyo}=regions,up=new T.Vector3(0,1,0),flow={east:11,north:-3}
const near=(a,b,tol=1e-7)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b)
const same=(a,b,tol)=>near(a.distanceTo(b),0,tol)
const position=a=>new T.Vector3(a.x,a.h,-a.s)
function move(a,fix){
  Object.assign(a.route,fix)
  Object.assign(a,geoToLocal(a.region,fix.lat,fix.lon))
}

async function setup(t,{night=false,sunset=false}={}){
  const a=createFlight('circuit',{route:true})
  Object.assign(a,{time:10800.25,h:10640,grounded:false,vs:185})
  move(a,direct(tokyo.lat,tokyo.lon,221,119999))
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(52,1.77,6,439000)
  scene.fog=new T.FogExp2(0x879ab3,.000011)
  const sun=sunset?new T.Vector3(-29,9.29,-124):new T.Vector3(74,112,-48)
  const volume=night?null:cumulusVolume(scene,.75,true,sun,sunset,true)
  const map=volume?.weather??new T.Texture(),frame=createWeatherFrame()
  const world=await earth(scene,a,night,sunset,true,{},sun,map)
  const ground=scene.getObjectByName('Spherical terrain'),clouds=scene.getObjectByName('Distant cumulus')
  const u=ground.material.uniforms
  let pass,closed=false
  const device={
    getRenderTarget:()=>null,setRenderTarget(){},
    getDrawingBufferSize:v=>v.set(960,540),
    render(scene){pass=scene.children[0].material}
  }
  function draw(observer=null,platform=false){
    frame.update(a,a.time,flow)
    const plane=position(a)
    if(observer)camera.position.set(observer.x,observer.y,-observer.s)
    else if(!platform)camera.position.copy(plane)
    const basis=observer||platform?frame.observer(camera.position):frame
    camera.far=439000
    scene.fog.density=.000011
    const light=volume?.prepare(camera,flow,a.time,plane,frame.offset,basis,frame)
    world.draw(camera,observer,platform,basis)
    camera.updateProjectionMatrix()
    volume?.draw(device,camera)
    return {basis,light,pass}
  }
  function close(){
    if(closed)return
    closed=true
    volume?.dispose()
    world.dispose()
    if(night)map.dispose()
  }
  t.after(close)
  return {a,scene,world,camera,frame,sun,map,ground,clouds,u,draw,close}
}

for(const sunset of [false,true])test((sunset?'dusk':'day')+' terrain, distant clouds and near rays agree across the HND runway change',async t=>{
  const {a,frame,sun,map,ground,clouds,u,draw}=await setup(t,{sunset})
  function observe(){
    const {pass}=draw()
    assert.ok(clouds.visible&&ground.visible)
    assert.equal(clouds.geometry,ground.geometry)
    assert.deepEqual(clouds.matrix.elements,ground.matrix.elements)
    for(const k of ['cloudChart','weatherOrigin','cloudSun','cloudEye','cloudAltitude','weather','dusk'])
      assert.equal(clouds.material.uniforms[k],u[k])
    same(u.cloudEye.value,pass.uniforms.eye.value)
    assert.equal(u.weather.value,map)
    assert.equal(pass.uniforms.weather.value,map)
    assert.equal(u.dusk.value,+sunset)
    same(u.cloudSun.value,pass.uniforms.lightDirection.value)
    same(u.weatherOrigin.value,pass.uniforms.weatherOrigin.value)
    near(u.cloudAltitude.value,pass.uniforms.eye.value.y)
    const pos=ground.geometry.attributes.position
    const center=new T.Vector3().fromBufferAttribute(pos,(pos.count-1)/2)
    const hit=center.applyMatrix4(u.cloudChart.value)
    const projected=frame.local(position(a).setY(175-a.region.elevation))
    same(hit,projected,1e-5)
    // Trace from the actual terrain elevation towards the cloud, using
    // the same height datum as the volume rather than sea level twice.
    for(const h of [1410,2320,3580]){
      const length=(h-hit.y)/u.cloudSun.value.y
      const cast=hit.clone().addScaledVector(u.cloudSun.value,length)
      const target=position(a).setY(h+hk.elevation-a.region.elevation)
      target.x+=(h-hit.y)*sun.x/sun.y
      target.z+=(h-hit.y)*sun.z/sun.y
      same(cast,frame.local(target),1e-5)
    }
    // Tile normals are east/up/south. Their light, transformed to chart
    // axes at the tile centre, must agree with the volume's shadow ray.
    same(u.daylight.value.clone().transformDirection(u.cloudChart.value),u.cloudSun.value)
    return {hit,origin:u.weatherOrigin.value.clone(),sun:u.cloudSun.value.clone()}
  }
  const before=observe()
  flyRoute(a,0)
  assert.equal(a.region,tokyo)
  sun.applyAxisAngle(up,(tokyo.bearing-hk.bearing)*rad)
  const after=observe()
  for(const key of ['hit','origin','sun'])same(after[key],before[key],1e-5)
})

test('recentring a streaming tile keeps sub-metre cloud phase over the same triangle',async t=>{
  const {a,ground,u,draw}=await setup(t)
  a.h=4760
  draw()
  const {geometry}=ground
  const center=geometry.attributes.position.count>>1
  const size=Math.sqrt(geometry.attributes.position.count)
  const version=geometry.attributes.position.version
  // First travel within the old tile. Crossing the altitude threshold
  // then changes both grid spacing and centre with the plane stationary.
  move(a,direct(a.route.lat,a.route.lon,98,5700))
  const {basis}=draw()
  assert.equal(geometry.attributes.position.version,version)
  const anchor=new T.Vector3().setFromMatrixPosition(ground.matrix)
  const vertices=[center,center+size,center+1].map(i=>new T.Vector3()
    .fromBufferAttribute(geometry.attributes.position,i).applyMatrix4(ground.matrix))
  const expected=basis.local(vertices.reduce((p,v)=>p.addScaledVector(v,1/3),new T.Vector3()))
  function centroid(){
    // Round both the chart matrix and the three input positions as in
    // a WebGL upload. The runway-relative coordinates are millions of m.
    const chart=new T.Matrix4().fromArray(u.cloudChart.value.elements.map(Math.fround))
    const inverse=ground.matrix.clone().invert()
    const result=new T.Vector3()
    for(const vertex of vertices){
      const p=vertex.clone().applyMatrix4(inverse)
      p.fromArray(p.toArray().map(Math.fround)).applyMatrix4(chart)
      result.addScaledVector(p,1/3)
    }
    return result
  }
  same(centroid(),expected,.005)
  a.h=4840
  draw()
  assert.equal(ground.geometry,geometry)
  assert.ok(geometry.attributes.position.version>version)
  assert.ok(anchor.distanceTo(new T.Vector3().setFromMatrixPosition(ground.matrix))>5500)
  same(centroid(),expected,.005)
})

test('a remote survey and an airport platform keep weather near their own camera and leave flight terrain intact',async t=>{
  const {a,scene,frame,camera,world,ground,clouds,u,draw}=await setup(t,{sunset:true})
  const flight=draw(),plane=frame.point(position(a))
  const outside=()=>-Infinity
  const saved=world.surface(a.x,a.s,outside)
  world.tiles.height=625
  world.tiles.revision++
  const observer={x:12500,s:37000,y:5320,heading:35}
  const remote=draw(observer)
  assert.notEqual(remote.basis,frame)
  same(u.weatherOrigin.value,remote.basis.origin)
  same(u.cloudSun.value,remote.pass.uniforms.lightDirection.value)
  same(remote.pass.uniforms.eye.value,remote.basis.local(camera.position))
  same(remote.pass.uniforms.eye.value,u.cloudEye.value)
  assert.deepEqual(remote.light,flight.light)
  near(world.surface(a.x,a.s,outside),saved)
  near(world.surface(observer.x,observer.s,outside,true),625-hk.elevation)
  // The actual terminal eye should submit neither a stale globe nor the
  // broken cloud layer. Lift that same eye to exercise the platform basis.
  camera.position.set(-37,11,-firstHall(a.region)-170)
  assert.deepEqual(draw(null,true).light,flight.light)
  for(const layer of [ground,clouds,scene.getObjectByName('Local cumulus')])assert.equal(layer.visible,false)
  near(world.surface(a.x,a.s,outside),saved)
  camera.position.y=760
  const platform=draw(null,true)
  assert.notEqual(platform.basis,frame)
  assert.equal(ground.visible,true)
  same(u.weatherOrigin.value,platform.basis.origin)
  same(platform.pass.uniforms.eye.value,platform.basis.local(camera.position))
  same(new T.Vector3().applyMatrix4(u.cloudChart.value),
    platform.basis.local(new T.Vector3().applyMatrix4(ground.matrix)))
  same(frame.point(position(a)),plane)
  assert.deepEqual(draw().light,flight.light)
})

test('distance and altitude crossfades share their limits and the shadow uses the same bank profile',async t=>{
  const {a,scene,ground,clouds,draw}=await setup(t)
  const {pass}=draw()
  const far=clouds.material.fragmentShader
  const volume=scene.getObjectByName('Local cumulus')
  for(const shader of [pass.fragmentShader,far,ground.material.fragmentShader])
    assert.ok(shader.includes(cumulusGLSL))
  // A whole cloud bank cannot change when a terrain vertex is replaced.
  // The vertices define the shell only, all cloud lookups are per pixel.
  assert.doesNotMatch(clouds.material.vertexShader,/texture|column\(/)
  assert.equal(clouds.material.side,T.FrontSide)
  for(const dusk of [false,true])for(const software of [false,true]){
    const shadow=groundShadow(dusk,software)
    assert.ok(shadow.includes(cumulusGLSL))
    assert.ok(shadow.split(cumulusGLSL).at(-1).includes('profile('))
    assert.match(shadow,/point\s*\+\s*cloudSun\.xz/)
  }
  const interval=(shader,name)=>[...shader.matchAll(/smoothstep\(\s*([\d.]+),\s*([\d.]+),\s*(\w+)\s*\)/g)]
    .find(m=>m[3]===name).slice(1,3).map(Number)
  const [start,end]=interval(far,'range')
  assert.match(far,/1\.-smoothstep\(277000\.,368000\.,range\)/)
  assert.deepEqual(interval(pass.fragmentShader,'range'),[start,end])
  assert.ok(start>0&&end>start&&end<=78000)
  const [low,high]=interval(far,'cloudAltitude')
  const [bottom,full]=far.match(/farMix\*=smoothstep\(([\d.]+),([\d.]+),cloudAltitude\)/).slice(1).map(Number)
  assert.ok(full-bottom>1000)
  a.h=bottom
  draw()
  assert.equal(clouds.visible,false)
  a.h=full
  draw()
  assert.equal(clouds.visible,true)
  for(const h of [low,(low+high)/2,high]){
    a.h=h
    draw()
    const weight=volume.material.uniforms.strength.value
    near(weight+T.MathUtils.smoothstep(h,low,high),1)
    assert.equal(clouds.visible,true)
    assert.equal(volume.visible,h<high)
  }
})

test('the far sheet and near volume project to the same sea-level point, also after a tilt',async t=>{
  const {clouds}=await setup(t)
  const shader=clouds.material.fragmentShader
  const level=Number(shader.match(/const float level=([\d.]+)/)[1])
  const radius=Number(shader.match(/const float reference=([\d.]+)/)[1])
  near(radius,earthRadius+hk.elevation)
  assert.ok(level>1590&&level<2650)
  assert.match(shader,/range=c\/max\(1\.,b\+hit\)/)
  const f=Math.fround
  for(const eye of [3200,4600,10820,15750,22600,84000]){
    for(const x of [45400,67800,104000,174000]){
      const z=radius+level,y=Math.sqrt(z*z-x*x)-(radius+eye)
      const expected=Math.hypot(x,y),b=f(f(radius+eye)*f(-y/expected))
      const c=f(f(eye-level)*f(2*radius+eye+level))
      const hit=f(Math.sqrt(Math.max(0,f(b*b)-c)))
      if(b-expected<.003*radius)continue // hidden side or tangency fade
      const distance=f(c/f(b+hit))
      near(distance,expected,.23)
      near(f(f(distance*f(x/expected))*f(earthRadius/z)),x*earthRadius/z,.24)
    }
  }
})

test('the path through a sunset shadow bends away from a flat-plane estimate',async t=>{
  const {ground,u,draw}=await setup(t,{sunset:true})
  draw()
  const shader=ground.material.fragmentShader,sun=u.cloudSun.value
  assert.match(shader,/c\/\(b\+slope\)/)
  assert.match(shader,/dot\(up,cloudSun\)/)
  assert.match(shader,/max\(106\.,footprint\),spread/)
  const start=earthRadius+15,level=earthRadius+3410
  for(const km of [-128,-25,0,52,148]){
    const x=sun.x*km*1000,z=sun.z*km*1000
    const p=new T.Vector3(x,Math.sqrt(start*start-x*x-z*z),z)
    const b=p.dot(sun),c=(level-start)*(level+start)
    const path=c/(b+Math.sqrt(b*b+c))
    near(p.clone().addScaledVector(sun,path).length(),level,.001)
    assert.ok(path<start*(level-start)/b-400)
  }
})

for(const mode of ['unopened','streaming','night'])test(mode+' globe releases owned buffers exactly once and borrows the weather texture',async t=>{
  const {scene,world,ground,clouds,u,map,draw,close}=await setup(t,{night:mode==='night'})
  const counts=new Map()
  for(const asset of [map,ground.geometry,ground.material,u.overview.value,u.detail.value,clouds?.geometry,clouds?.material]){
    if(!asset)continue
    counts.set(asset,0)
    asset.addEventListener('dispose',()=>counts.set(asset,counts.get(asset)+1))
  }
  if(mode!=='unopened'){
    draw()
    if(mode==='night'){
      assert.equal(clouds,undefined)
      assert.doesNotMatch(ground.material.fragmentShader,/shadowThrough/)
    }else assert.equal(ground.geometry,clouds.geometry)
  }
  close()
  assert.equal(world.tiles.retired,1)
  assert.equal(scene.children.length,0)
  for(const [asset,count] of counts)assert.equal(count,1,asset.type)
})

test('a distant airport is lit at its own elevation, without changing the paint sample on the aircraft',async t=>{
  const {a,frame,camera,sun,map,draw}=await setup(t)
  const erosion=cloudErosion(32)
  t.after(()=>erosion.dispose())
  const remote=draw({x:1140,y:22,s:2450})
  const level=sceneLight(),plane=position(a),target=camera.position
  const dark=Object.freeze({contact:.95,ramp:0,through:.019})
  assert.equal(level(plane,dark,plane,frame,sun,map.image,false),dark)
  const sky=level(plane,dark,target,remote.basis,sun,map.image,false)
  near(sky.through,1)
  near(sky.contact,0)
  const night=level(plane,dark,target,remote.basis,sun,map.image,false,erosion.image)
  near(night.ramp,1)
  near(night.contact,0)
  assert.ok(night.through<1)
  near(nearSun(375,.37),1)
  near(nearSun(1370,.37),.37)
  const bright=Object.freeze({contact:0,ramp:1,through:1})
  const pos=new T.Vector3(0,18,0)
  for(const d of [125,310,470,740,840,900]){
    const result=level(pos,dark,new T.Vector3(d,18,0),remote.basis,sun,map.image,false)
    const mix=T.MathUtils.smoothstep(d,125,840)
    for(const k of ['contact','through'])near(result[k],dark[k]*(1-mix)+bright[k]*mix)
  }
})
