import {test} from 'node:test'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {build} from 'esbuild'
import {exits,upperDoor} from '../src/sim/walk.js'
import {upperDoors} from '../src/sim/a380-cabin.js'
import {cabinSunShader,daylightRows,windowLight,riderWindowLight} from '../src/render/cabin-sun.js'

const result=await build({
  stdin:{contents:`
    export * as T from 'three'
    export {passengerCabin} from './src/render/passenger.js'`,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node',loader:{'.bin':'empty','.webp':'empty','.svg':'empty'}
})
const {T,passengerCabin}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'))
const mid=(.243-.009)/.482,y=.72+mid*.862,z=-26.617+47*.666
const right={x:1,y:0,z:0},evening={x:-29,y:9.29,z:-124}
const near=(actual,expected,epsilon=1e-7)=>assert.ok(Math.abs(actual-expected)<epsilon,actual+' vs '+expected)

function cabin(t,model){
  const previous=globalThis.document
  t.after(()=>{if(previous)globalThis.document=previous;else delete globalThis.document})
  const gradient=()=>({addColorStop(){}})
  const context=()=>new Proxy({keyLayout:null,airbus:false,getImageData:()=>({data:[]}),
    createRadialGradient:gradient,createLinearGradient:gradient},{get:(o,k)=>k in o?o[k]:()=>{}})
  globalThis.document={createElement:()=>({getContext:context})}
  const finish=(_,options)=>new T.MeshStandardMaterial(options)
  return passengerCabin(new T.Group(),[new T.Texture(),new T.Texture(),null,finish],.7,model)
}

// Use the liner geometry as the reference instead of repeating the layout
// in a fixture. Cast towards both sides of each pane, including the nose.
for(const model of ['b748','a380'])test(model+' projected windows match both decks of the built cabin',t=>{
  const main=cabin(t,model),wide=model==='a380'
  for(const upper of [false,true]){
    const deck=upper?main.children.find(o=>o.userData.rows):main
    const glass=deck.children.find(o=>o.material?.isMeshBasicMaterial&&o.material.transparent&&
      o.material.map&&o.material.forceSinglePass&&!o.isInstancedMesh)
    const {position,uv}=glass.geometry.attributes
    const rows=daylightRows(wide,upper)
    const hasSpill=z=>rows.some(([a,b])=>z>a&&z<b)
    let open=0
    const point=i=>new T.Vector3().fromBufferAttribute(position,i)
    assert.equal(position.count/8,upper?(wide?61:22):(wide?71:86))
    for(let i=0;i<position.count;i+=4){
      const a=point(i),along=point(i+1).sub(a),up=point(i+3).sub(a)
      const u=(.25-uv.getX(i))/(uv.getX(i+1)-uv.getX(i))
      const v=(.243-uv.getY(i))/(uv.getY(i+3)-uv.getY(i))
      const centre=a.clone().addScaledVector(along,u).addScaledVector(up,v)
      const side=Math.sign(centre.x),beam={x:side,y:0,z:0}
      const hit=centre.clone().setX(side*1.2)
      const hidden=!upper&&!wide&&exits.some(exit=>Math.abs(exit-hit.z)<.507)
      assert.equal(hasSpill(hit.z),!hidden,'diffuse aperture at '+hit.z)
      if(!hidden)open++
      assert.equal(windowLight(hit,beam,wide,upper),hidden?0:1,'pane '+i/4+' at '+hit.z)
      assert.equal(windowLight(hit.clone().addScaledVector(along,.46),beam,wide,upper),0)
      if(!upper&&centre.z < -30.3){
        // Nose-on sun and a small yaw towards the opposite side still
        // reach this window as the forward fuselage narrows.
        for(const yaw of [0,-side*.017,side*.017]){
          const ray=new T.Vector3(yaw,.073,-1)
          const start=centre.clone().addScaledVector(ray,-.4)
          assert.equal(windowLight(start,ray,wide),1,'forward sun at '+centre.z)
          assert.equal(windowLight(start.addScaledVector(along,.41),ray,wide),0)
        }
      }
      // Aim an inclined ray at the physical edge. Errors in the upper
      // wall inclination or first-class taper move this off half light.
      if(exits.concat(upperDoors).some(exit=>Math.abs(exit-hit.z)<1.4))continue
      const sun=new T.Vector3(side,.33,-.53)
      const edge=centre.addScaledVector(along,.098*(.59+.396/.99)/.482)
      const sample=edge.addScaledVector(sun,-.44)
      near(windowLight(sample,sun,wide,upper),.5,.003)
    }
    // Count each real opening exactly once on each side. A continuous
    // repeated UV across the entry doors would add at least three panels.
    const total=rows.reduce((n,[a,b])=>n+(b-a)/(b<=-29.3?.68:.666),0)
    near(2*total,open)
    const blank=upper?(wide?upperDoors:[upperDoor]):[-27.7,...exits]
    for(const z of blank)assert.equal(hasSpill(z),false,'blank wall at '+z)
    assert.ok(!hasSpill(-36)&&!hasSpill(24.7))
  }
})

test('a real source moves the beam fore and aft and cannot illuminate the lockers',()=>{
  for(const dir of [evening,{x:74,y:112,z:-48}]){
    const point={x:Math.sign(dir.x)*2.975-.004*dir.x,y:y-.004*dir.y,z:z-.004*dir.z}
    assert.equal(windowLight(point,dir),1)
    assert.equal(windowLight({...point,z:point.z+.333},dir),0)
    assert.equal(windowLight({...point,x:-point.x},dir),0)
    assert.equal(windowLight(point,{x:dir.x*.3,y:dir.y*.3,z:dir.z*.3}),1)
  }
  for(const wide of [false,true])for(const upper of [false,true]){
    assert.equal(windowLight({x:1.75,y:1.67,z},{x:1,y:-.45,z:0},wide,upper),0)
    assert.equal(windowLight({x:0,y,z},{x:0,y:0,z:0},wide,upper),0)
    assert.equal(windowLight({x:0,y,z},{x:0,y:0,z:-1},wide,upper),0)
  }
})

test('rounded corners block the beam and the penumbra widens away from the pane',()=>{
  const exact=z+.666*.098*(.59+.396/.99)/.482
  const light=(x,dz)=>windowLight({x,y,z:exact+dz},right)
  near(light(2,0),.5)
  assert.ok(light(-1.5,.003)>light(2.75,.003))
  assert.ok(light(-1.5,-.003)<light(2.75,-.003))
  assert.equal(windowLight({x:2,y:y+.257,z:z+.124},right),0)
  assert.equal(windowLight({x:2,y:y+.257,z},right),1)
  assert.equal(windowLight({x:2,y,z:z+.124},right),1)
})

test('exit cases obstruct oblique rays and the aft and forward rows end at the liners',()=>{
  for(const wide of [false,true]){
    const open=-26.617+43*.666,drift=(open-exits[1])/(2.975-2.839)
    assert.equal(windowLight({x:2.75,y,z:open},right,wide),1)
    assert.equal(windowLight({x:2.75,y,z:open-.225*drift},{x:1,y:0,z:drift},wide),0)
    for(const exit of exits)assert.equal(windowLight({x:2,y,z:exit},right,wide),0)
    for(const exit of wide?upperDoors:[upperDoor])assert.equal(windowLight({x:1,y,z:exit},right,wide,true),0)
  }
  for(const station of [-29.231,-12.581])assert.equal(windowLight({x:1,y,z:station},right,false,true),0)
  for(const station of [-34.4,-26.617+75*.666]){
    assert.equal(windowLight({x:1,y,z:station},right,false,false),1)
    assert.equal(windowLight({x:1,y,z:station},right,true,false),0)
  }
})

test('riders sample their own deck across the face and shoulders without moving the seat',()=>{
  const seat=Object.freeze({x:2.245,z,scale:.90})
  assert.equal(riderWindowLight(seat,right),1)
  assert.equal(riderWindowLight({...seat,z:z+.174},right),.5)
  assert.equal(riderWindowLight({...seat,z:z+.333},right),0)
  const upstairs={x:1.5,z:-25.901,upper:true,scale:.90}
  assert.equal(riderWindowLight(upstairs,right,true),1)
  assert.equal(riderWindowLight({...upstairs,z:upperDoor},right,false),0)
})

test('each shader specialises to the deck without enumerating windows or adding textures',()=>{
  const variants=new Set()
  for(const wide of [false,true])for(const upper of [false,true]){
    const shader=cabinSunShader(wide,upper)
    assert.match(shader,/float windowLight\(vec3 roomPoint,vec3 localSun\)/)
    assert.match(shader,/vec2 windowSpill\(vec3 p,float shift\)/)
    assert.doesNotMatch(shader,/\b(?:for|while|uniform|texture|sampler2D|undefined|NaN|Infinity)\b/)
    assert.equal(shader.includes('bool fore'),!upper)
    variants.add(shader)
  }
  assert.equal(variants.size,4)
})
