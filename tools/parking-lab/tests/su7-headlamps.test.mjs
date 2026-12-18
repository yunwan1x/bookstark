import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {fleet} from '../src/vehicles/fleet.js'
import {makeLayout,scenes} from '../src/scenes/garage/layout.js'
import {garageBeamBoxes,packGarageBeams,garageBeamVisible} from '../src/scenes/garage/beam-occluders.js'
import {supportsHeadlamps,headlampLevel,su7LampPoints,su7Beam,su7HeadlightMask,su7FrontIndicatorMask,su7OpticalGLSL} from '../src/vehicles/su7-headlamps.js'
const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hook=registerHooks({resolve(name,ctx,next){return next(name==='three'?vendor:name,ctx)}})
const T=await import('three')
const {exteriorBody,makeCar}=await import('../src/vehicles/cars.js')
const {buildGarage}=await import('../src/scenes/garage/garage.js')
hook.deregister()
const car=fleet[0]
const sample=(mode,pose,p,n)=>{
  const c=Math.cos(pose.yaw),s=Math.sin(pose.yaw)
  return su7LampPoints(pose).reduce((out,o)=>out+su7Beam(mode,o,[c,s],[s,-c],p,n),0)
}
test('front beam only supports this original SU7 Max in the underground garage',()=>{
  const layout=makeLayout(0,car)
  for(const model of fleet)assert.equal(supportsHeadlamps(model,layout),model===car)
  assert.equal(supportsHeadlamps({...car,custom:true},layout),false)
  assert.equal(supportsHeadlamps(car,layout,true),false)
  assert.equal(supportsHeadlamps(car,{...layout,outdoor:true}),false)
  assert.equal(supportsHeadlamps(car,{...layout,highway:true}),false)
  assert.equal(supportsHeadlamps(car,null),false)
  for(const [value,expected] of [[null,0],['off',0],['other',0],['low',1],['high',2]])
    assert.equal(headlampLevel(value),expected)
})
test('metric two-source beam applies a low cutoff, further high core, and directional diffuse incidence',t=>{
  const origin={x:0,y:0,z:0,yaw:0}
  const n=[0,0,1],g=[0,1,0],v=(m,p,n)=>sample(m,origin,p,n)
  const low=v(1,[0,.42,-8],n),cut=v(1,[0,1.03,-8],n)
  const high=v(2,[0,1.03,-8],n)
  assert.ok(low>1)
  assert.equal(cut,0);assert.ok(high>1)
  assert.ok(v(1,[0,0,-9],g)>.1)
  assert.ok(v(2,[0,0,-9],g)>=v(1,[0,0,-9],g))
  assert.equal(v(1,[0,.62,-31],n),0)
  assert.ok(v(2,[0,1.3,-31],n)>.1)
  for(const mode of [1,2]){
    assert.equal(v(mode,[0,.15,0],[0,0,-1]),0)
    assert.equal(v(mode,[20,.4,-12],n),0)
    assert.equal(v(mode,[0,.42,-8],[0,0,-1]),0)
    assert.equal(v(0,[0,.42,-8],n),0)
  }
  const rotation=Math.PI*.5,turned={x:3,y:.2,z:7,yaw:rotation},f=sample(1,turned,[11,.62,7],[-1,0,0])
  assert.ok(Math.abs(low-f)<1e-10)
  const [left,right]=su7LampPoints(turned)
  assert.equal(left[1],right[1]);assert.ok(Math.abs(left[2]-right[2]-1.414)<1e-10)
  t.diagnostic(JSON.stringify({nearWall:{belowCutoff:low,aboveCutoff:cut,high},rangeAt31m:{low:0,high:v(2,[0,1.3,-31],n)}}))
})
test('the two independently reproduced leaking rays hit the actual garage columns; near face still receives',()=>{
  const layout=makeLayout(0,car),world=garageBeamBoxes(layout),data=packGarageBeams(world)
  const cases=[
    [{x:-3,z:-2.4,yaw:3*Math.PI/2},[-23,1.55,-3.5],.67,0],
    [{x:-17,z:.9,yaw:11*Math.PI/8},[-23,.75,4.5],6,1],
  ]
  for(const [pose,wall,minimum,which] of cases){
    const source=su7LampPoints(pose)[which],a=pose.yaw
    assert.ok(su7Beam(2,source,[Math.cos(a),Math.sin(a)],[Math.sin(a),-Math.cos(a)],wall,[1,0,0])>minimum)
    assert.equal(garageBeamVisible(data,source,wall),false)
  }
  const near=su7LampPoints(cases[1][0])[1]
  assert.equal(garageBeamVisible(data,near,[-20.365,.71,3.58]),true)
  // The thin corner blocks at all heights occupied by the actual pillar.
  const column=world.find(b=>Math.abs((b.lo[0]+b.hi[0])/2+20.625)<1e-6&&b.lo[2]>0)
  assert.ok(column)
  const one=packGarageBeams([column])
  assert.equal(garageBeamVisible(one,[-20,2.4,3.63],[-21,2.4,3.63]),false)
  assert.equal(garageBeamVisible(one,[-20,3.7,3.63],[-21,3.7,3.63]),true)
  assert.equal(garageBeamVisible(one,[-20,2.4,2.63],[-21,2.4,2.63]),true)
  assert.equal(garageBeamVisible(one,[-20.625,2.2,3.63],[-21,2.4,3.63]),false)
})
test('packed static BVH agrees with independent Three.js box intersection across all indoor circuits',t=>{
  let seed=5381,cases=0,hits=0
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  for(const [i,scene] of scenes.entries()){
    if(scene.outdoor)continue
    const layout=makeLayout(i,car),bounds=garageBeamBoxes(layout)
    const data=packGarageBeams(bounds)
    for(const b of [...layout.parked,...layout.pillars,...layout.walls])assert.ok(Math.abs(Math.sin(2*b.yaw))<1e-5)
    const boxes=bounds.map(b=>new T.Box3(new T.Vector3(...b.lo),new T.Vector3(...b.hi)))
    assert.equal(data.length/8,2*boxes.length-1)
    for(let j=0;j<514;j++){
      const start=new T.Vector3(rand()*44-22,.624,rand()*17-8.5)
      const end=new T.Vector3(rand()*46-23,rand()*3.5,rand()*18.2-9.1)
      const d=end.clone().sub(start).normalize()
      const ray=new T.Ray(start.clone().addScaledVector(d,.004),d)
      const travel=start.distanceTo(end)-.008
      const hit=boxes.some(b=>{
        if(b.containsPoint(ray.origin))return true
        const p=ray.intersectBox(b,new T.Vector3())
        return p!==null&&p.distanceTo(ray.origin)<travel
      })
      assert.equal(!garageBeamVisible(data,start.toArray(),end.toArray()),hit)
      cases++;hits+=+hit
    }
  }
  assert.ok(hits>4000)
  t.diagnostic(cases+' rays, '+hits+' blocked')
})
test('all four optical fits overlap actual imported lenses, not paint or other optical tags',()=>{
  const body=exteriorBody(car).body,idx=body.index,{position:p,surface}=body.attributes
  const left=[0,0,0,0],right=[0,0,0,0],rear=[0,0]
  for(let i=0;i<idx.count;i+=3){
    const a=idx.getX(i),b=idx.getX(i+1),c=idx.getX(i+2),kind=surface.getX(a)
    if(kind!==surface.getX(b)||kind!==surface.getX(c))continue
    const q=[(p.getX(a)+p.getX(b)+p.getX(c))/3,(p.getY(a)+p.getY(b)+p.getY(c))/3,(p.getZ(a)+p.getZ(b)+p.getZ(c))/3]
    const l=su7HeadlightMask(q,kind,1),h=su7HeadlightMask(q,kind,2)
    assert.equal(su7HeadlightMask(q,kind,0),0)
    if(l>.10){
      assert.equal(kind,11);assert.ok(h>=l)
      const inner=+(Math.abs(q[0])>=.7025),bottom=+(q[1]-.29*(Math.abs(q[0])-.71)<.631)
      const quadrant=2*bottom+inner
      ;(q[0]>0?right:left)[quadrant]++
      if(bottom)assert.ok(h>l)
    }
    if(q[2]>2.09){
      assert.equal(l,0);assert.equal(h,0)
      if(kind===5)rear[+(q[0]>0)]++
    }
  }
  assert.ok([...left,...right].every(x=>x>=6),[left,right])
  assert.ok(rear.every(n=>n>40),rear)
  // A future rear implementation needs its own verification, not a clause
  // silently added to the manually controlled front-headlamp contribution.
  const front=su7OpticalGLSL.match(/vec3 su7FrontHeadlampEmission\(vec3 p,float surface\)\{([^}]+)\}/)?.[1]
  assert.ok(front)
  assert.match(front,/surface-11\.\)<\.12&&p\.z<-1\.91/)
  assert.doesNotMatch(front,/reverse|braking|surface-5|p\.z>/)
  assert.equal(front.match(/return /g).length,3)
})
test('SU7 front amber shares its existing lens cover but never replaces the four white light modules',t=>{
  const body=exteriorBody(car).body,idx=body.index,{position:p,surface}=body.attributes
  // Both covers, triangle interiors and facial heights, not just bounds of
  // a synthetic lens plane. The old amber strip ate ~93% of an outer eye.
  const lobes=Array.from({length:2},()=>[0,0,0,0]),yellow=[0,0]
  let measured=0
  for(let i=0;i<idx.count;i+=3){
    const a=idx.getX(i),b=idx.getX(i+1),c=idx.getX(i+2)
    if(![a,b,c].every(k=>surface.getX(k)===11&&p.getZ(k)<-1.91))continue
    for(let j=0;j<=6;j++)for(let k=0;k<=6-j;k++){
      const u=j/6,v=k/6,w=1-u-v
      const q=[u*p.getX(a)+v*p.getX(b)+w*p.getX(c),u*p.getY(a)+v*p.getY(b)+w*p.getY(c),u*p.getZ(a)+v*p.getZ(b)+w*p.getZ(c)]
      const stripe=su7FrontIndicatorMask(q,11),low=su7HeadlightMask(q,11,1),high=su7HeadlightMask(q,11,2)
      assert.equal(stripe*high,0)
      const side=+(q[0]>0)
      if(stripe>.25)yellow[side]++
      if(low>.17){
        const lower=+(q[1]-.29*(Math.abs(q[0])-.71)<.632),outer=+(Math.abs(q[0])>.7025)
        lobes[side][lower*2+outer]++
        for(const signals of [1,2,3]){
          const flashing=!!(signals&(1<<side))
          for(const white of [low,high])assert.equal(white*(1-.94*stripe*+flashing),white)
        }
      }
      for(const invalid of [1,3,4,5,7,10,12,13,15])assert.equal(su7FrontIndicatorMask(q,invalid),0)
      measured++
    }
  }
  assert.ok(yellow.every(n=>n>=400),yellow)
  assert.ok(lobes.flat().every(n=>n>=400),lobes)
  t.diagnostic(JSON.stringify({measured,yellow,lobes}))
})
test('the narrow SU7 turn guide follows shortened and lowered real meshes without enabling manual headlamps',t=>{
  const layouts=makeLayout(0,car)
  const meshCount=(vehicle,normalize)=>{
    const body=exteriorBody(vehicle).body,idx=body.index,{position:p,surface}=body.attributes
    const mask=[]
    const bounds=normalize?[vehicle.w,vehicle.h,vehicle.l]:undefined
    for(let i=0;i<idx.count;i+=3){
      const a=idx.getX(i),b=idx.getX(i+1),c=idx.getX(i+2)
      if(![a,b,c].every(k=>surface.getX(k)===11))continue
      for(let j=0;j<=5;j++)for(let k=0;k<=5-j;k++){
        const u=j/5,v=k/5,w=1-u-v
        const q=[u*p.getX(a)+v*p.getX(b)+w*p.getX(c),u*p.getY(a)+v*p.getY(b)+w*p.getY(c),u*p.getZ(a)+v*p.getZ(b)+w*p.getZ(c)]
        if(su7FrontIndicatorMask(q,11,bounds)>.25)mask.push(+(q[0]>0))
      }
    }
    return [mask.length-mask.reduce((a,v)=>a+v,0),mask.reduce((a,v)=>a+v,0)]
  }
  const stock=meshCount(car,true)
  const results=[]
  assert.ok(stock.every(n=>n>500))
  for(const [axis,scale] of [['h',.85],['l',.78]]){
    const custom={...car,[axis]:car[axis]*scale,custom:true}
    const old=meshCount(custom,false),actual=meshCount(custom,true)
    assert.deepEqual(old,[0,0])
    assert.ok(actual.every((v,i)=>Math.abs(v-stock[i])<=2),actual)
    assert.equal(supportsHeadlamps(custom,layouts),false)
    results.push({axis,scale,old,actual})
  }
  t.diagnostic(JSON.stringify({stock,results}))
})
function withCanvas(fn){
  const noop=()=>{},grad=()=>({addColorStop:noop}),canvas=new Proxy({createLinearGradient:grad,createRadialGradient:grad,createImageData:()=>({data:[]})},{get:(o,k)=>o[k]??noop})
  const old=globalThis.document
  globalThis.document={createElement:()=>({getContext:()=>canvas})}
  try{return fn()}finally{if(old)globalThis.document=old;else delete globalThis.document}
}
function compileProbe(material){
  const shader={uniforms:{},vertexShader:'#include <begin_vertex>\n#include <project_vertex>',fragmentShader:'#include <opaque_fragment>'}
  material.onBeforeCompile(shader)
  return shader
}
test('actual garage paint, white lines and walls share player lamp state; pause/restore suppresses stale cached reflections',()=>withCanvas(()=>{
  const scene=new T.Scene(),layout=makeLayout(0,car),garage=buildGarage(scene,layout)
  const deck=garage.userData.deck, floor=compileProbe(deck.material),paint=deck.getObjectByName('Bay paint').material
  const wall=compileProbe(garage.children.find(m=>m.userData.sensorLabel==='东墙'&&m.geometry instanceof T.PlaneGeometry).material)
  const column=compileProbe(garage.children.find(m=>m.userData.splitSensor).material)
  for(const shader of [floor,paint,wall,column]){
    assert.equal(shader.uniforms.su7BeamLevel,floor.uniforms.su7BeamLevel)
    assert.equal(shader.uniforms.su7Obstacles,floor.uniforms.su7Obstacles)
    assert.equal(shader.uniforms.su7ObstacleCount.value,2*garageBeamBoxes(layout).length-1)
    assert.match(shader.fragmentShader,/uniform highp sampler2D su7Obstacles;/)
    assert.ok(shader.fragmentShader.includes('texelFetch(su7Obstacles'))
    assert.ok(!shader.fragmentShader.includes('q.y<1.38'))
    assert.ok(shader.fragmentShader.includes('su7GarageLight('))
  }
  const off=floor.uniforms.su7BeamLevel
  assert.equal(off.value,0)
  garage.userData.headlamps(layout.start,2)
  assert.equal(off.value,2)
  assert.deepEqual(floor.uniforms.su7DriverLamp.value.toArray(),su7LampPoints(layout.start)[0])
  const restore=garage.userData.pauseHeadlamps();assert.equal(off.value,0);restore();assert.equal(off.value,2)
  garage.userData.headlamps(layout.start,0);assert.equal(off.value,0)
  assert.equal(garage.userData.pauseHeadlamps(),undefined)
  const own=makeCar(car),traffic=makeCar({...car,x:5,z:-3})
  const body=own.children[0].material,neighbour=traffic.children[0].material
  assert.notEqual(body.uniforms.su7LightMode,neighbour.uniforms.su7LightMode)
  assert.match(body.fragmentShader,/su7FrontIndicator\(pos,kind\)/)
  assert.equal(body.uniforms.su7LightMode.value,0)
  own.userData.headlampLevel(2);assert.equal(body.uniforms.su7LightMode.value,2)
  assert.equal(neighbour.uniforms.su7LightMode.value,0)
  assert.match(body.fragmentShader,/c\+=su7FrontHeadlampEmission\(local,kind\);/)
  for(const gear of ['D','R'])for(const braking of [false,true])for(const level of [0,1,2]){
    own.userData.signal(gear==='R',braking,3)
    own.userData.headlampLevel(level)
    assert.deepEqual(body.uniforms.signalState.value.toArray(),[+(gear==='R'),+braking])
    assert.deepEqual(body.uniforms.indicatorState.value.toArray(),[1,1])
    assert.equal(body.uniforms.su7LightMode.value,level)
  }
}))
