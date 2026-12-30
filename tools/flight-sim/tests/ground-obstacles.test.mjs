import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {resolve} from 'node:path'
import {regions} from '../src/sim/regions.js'
import {createFlight} from '../src/sim/flight.js'
import {connectTug,towStep} from '../src/sim/pushback.js'
import {contactAt} from '../src/sim/ground-contact.js'
import {firstHall} from '../src/sim/walk.js'
import {a380} from '../src/sim/models.js'
import {lane,sideOf,stands,apronX} from '../src/sim/taxiways.js'
import {parkedObstacles} from '../src/render/ground-obstacles.js'

const bundle=await build({
  stdin:{contents:`
    export * as T from 'three'
    export {towTractor} from './src/render/tow-tractor.js'
    export {showStations} from './src/render/world-scenery.js'
    export {concourse} from './src/render/concourse.js'
  `,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node',loader:{'.webp':'empty','.bin':'empty'}
})
const {T,concourse,showStations,towTractor}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'))

// Build the actual scene data without WebGL, images or browser rendering.
for(const r of Object.values(regions))test(r.id+' airside footprints follow mirrored gates, service lots and the far threshold',t=>{
  const scene=new T.Group(),side=sideOf(r)
  const original=globalThis.document
  const ctx=new Proxy({},{get:(o,k)=>o[k]??(()=>ctx)})
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  t.after(()=>{if(original)globalThis.document=original;else delete globalThis.document})
  t.mock.method(T.TextureLoader.prototype,'load',()=>new T.Texture())
  const maps=new Proxy({},{get:(o,k)=>o[k]??=new T.Texture()})
  concourse(scene,r,side,true,[],maps)
  const {obstacles,barriers}=scene.userData
  const first=firstHall(r)
  const laneBlocks=barriers.filter(([x,z,w,d])=>Math.abs(x-side*553)<w+5.6&&-z+d>99&&-z-d<849)
  assert.equal(laneBlocks.length,6,JSON.stringify(laneBlocks).slice(0,320))
  assert.equal(scene.userData.standShells.length,stands.length)
  const at=(kind,x,s)=>obstacles.find(b=>b.kind===kind&&Math.abs(b.x-side*x)<.001&&Math.abs(b.z+s)<.001)
  for(const [i,{s}] of stands.entries()){
    const shell=scene.userData.standShells[i]
    showStations(scene.userData,i,false)
    assert.equal(shell.visible,false)
    showStations(scene.userData,i,true)
    assert.ok(shell.visible&&!scene.userData.stowed[i].visible)
    assert.equal(scene.userData.stowed.filter(link=>link.visible).length,stands.length-1)
    showStations(scene.userData,-1,false)
    assert.ok(shell.visible&&scene.userData.stowed[i].visible)
    assert.equal(shell.position.z,-s)
    assert.equal(shell.rotation.y,-side*Math.PI/2)
    assert.equal(at('terminal',apronX+73,s+side*10).hx,19)
    assert.ok(at('jetway',apronX+48.15,s+side*12).bottom>4)
    assert.equal(contactAt({region:r,model:'a380',x:side*(apronX+18),s:s+side*12,yaw:side*Math.PI/2},obstacles,0).kind,'jetway')
  }
  assert.equal(at('terminal',487,first+115).hx,156)
  assert.ok(at('tower',255,first+338))
  assert.ok(at('jetway',321,first+116-12.7*side).bottom>3)
  assert.ok(at('building',537,r.length-226))
  assert.ok(!at('building',537,226))
  const hangar=at('hangar',510,r.length-125)
  assert.ok(hangar.bottom>0)
  assert.ok(obstacles.some(b=>b.kind==='vehicle'&&Math.abs(b.angle)>1))
  assert.ok(obstacles.some(b=>b.kind==='aircraft'&&Math.abs(b.z)>r.length/2))
  assert.ok(obstacles.some(b=>b.kind==='mast'&&b.top>=24))
  assert.ok(barriers.every(b=>b.length===4))
  for(const b of obstacles){
    const dx=Math.abs(Math.cos(b.angle))*b.hx+Math.abs(Math.sin(b.angle))*b.hz
    assert.ok(Math.abs(b.x)-dx>lane+5+a380.span/2,JSON.stringify(b))
    const dz=Math.abs(Math.sin(b.angle))*b.hx+Math.abs(Math.cos(b.angle))*b.hz
    for(const {s} of stands)assert.ok(Math.abs(b.x)-dx>apronX+40||Math.abs(b.z+s)-dz>40,JSON.stringify(b))
    assert.ok(b.hx>0&&b.hz>0&&b.top>b.bottom&&Number.isFinite(b.x+b.z+b.angle))
  }

  for(const model of ['b748','a380']){
    const aircraft={model,region:r,x:side*apronX,yaw:side*Math.PI/2}
    for(const [stand,{s}] of stands.entries()){
      const departing=Object.assign(createFlight(side<0?'circuit':'circuitJP',{taxiStart:true,model,stand}),aircraft,{s})
      assert.equal(contactAt(departing,obstacles,0),null)
      assert.equal(connectTug(departing),'')
      // Sample the actual tow path every 0.3 m or less, including the
      // transition where the wingtip sweeps past the equipment island.
      for(let n=0;n<1200&&departing.ground.tug;n++){
        towStep(departing,{},.125)
        const hit=contactAt(departing,obstacles,0)
        assert.equal(hit,null,model+' P'+(stand+1)+' '+JSON.stringify(hit))
      }
      assert.ok(!departing.ground.tug)
      assert.ok(Math.abs(departing.x-side*lane)<.01)
    }
    const hit=contactAt({...aircraft,s:first+116,x:side*326},obstacles,0)
    assert.ok(hit?.gap<0)
    assert.equal(hit.kind,'terminal')
  }
  const count=obstacles.length,tractor=towTractor(scene)
  const a={x:side*lane,s:308,yaw:side*Math.PI,time:150,ground:{steer:0,tug:{phase:'clear',time:11.95,side}}}
  tractor(a)
  assert.equal(obstacles.length,count)
  a.ground.tug=null
  a.time+=.05
  tractor(a)
  const body=obstacles[count],truck=scene.children.at(-1).children[0].children[0]
  assert.equal(body.x,truck.matrixWorld.elements[12])
  assert.equal(body.z,truck.matrixWorld.elements[14])
  const start=body.x
  a.x=start+side*24
  a.s=-body.z
  a.time+=4
  tractor(a)
  assert.equal(body.x,start)
  a.x=0
  a.time+=45
  tractor(a)
  assert.ok(body.x*side>apronX+40&&body.x*side+body.hz<apronX+54)
  assert.equal(obstacles.length,count+2)
})

test('ramp jet dimensions use the local scale and yaw of each instance',()=>{
  const obstacles=[]
  parkedObstacles({userData:{obstacles}},[[318,-1080,Math.PI/2,.7,0,0],[-304,-1220,0,1,1,2]])
  const nose=obstacles.find(b=>b.bottom===0)
  assert.ok(Math.abs(nose.z+1080+8*.7*.93)<1e-6)
  assert.ok(Math.abs(nose.hz-.65*.7*.89)<1e-6)
  assert.ok(obstacles.some(b=>b.x===-304+30.95&&b.z===-1220+19.72&&b.bottom>2))
  assert.ok(obstacles.some(b=>b.x>318+19&&b.bottom>3))
})
