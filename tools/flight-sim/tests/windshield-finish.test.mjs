import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {resolve} from 'node:path'
import {createFlight} from '../src/sim/flight.js'
import {cabinStep} from '../src/sim/cabin.js'
import {stepGlass} from '../src/sim/rain.js'

const source=await build({
  stdin:{contents:`
    export * as T from 'three'
    export {exteriorWindshield} from './src/render/windshield-finish.js'
    export {sillSeat} from './src/render/exterior-wipers.js'
    export {wipers,rainSweepFilm} from './src/render/wipers.js'
    export {park,travel} from './src/render/wiper-drive.js'
    export {dispose} from './src/render/primitives.js'
    export {fuselage} from './src/render/fuselage.js'
    export {doubleDeck} from './src/render/a380-body.js'`,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node',loader:{'.webp':'empty','.glb':'empty'}
})
const {T,exteriorWindshield,sillSeat,fuselage,doubleDeck,wipers,rainSweepFilm,park,travel,dispose}=await import('data:text/javascript;base64,'+
  Buffer.from(source.outputFiles[0].contents).toString('base64'))

function prepare(mode){
  const sky=new T.Texture(),environment=new T.Texture(),glass=new T.MeshPhysicalMaterial()
  const skyControl={north:{value:0},solarVector:{value:new T.Vector3(-29,23,-124)},
    fogColor:{value:new T.Color(0xb0a3a3)},ceilingMap:{value:mode==='rain'?new T.Texture():null},
    shower:{value:new T.Vector3(1,2,.75)}}
  const sync=exteriorWindshield(glass,{sky,environment,skyControl,station:295,
    sunset:mode==='sunset',dusk:mode==='rain',hangar:mode==='bay'})
  const shader={...T.ShaderLib.physical,uniforms:{}}
  glass.onBeforeCompile(shader)
  assert.equal(glass.depthWrite,true)
  assert.equal(glass.transparent,false)
  assert.equal(shader.fragmentShader.match(/void main\s*\(/g)?.length,1)
  assert.equal(shader.fragmentShader.match(/#include <opaque_fragment>/g)?.length,1)
  assert.ok(shader.fragmentShader.includes('vec3 glassScene('))
  assert.ok(shader.fragmentShader.includes('refract(-look,normal'))
  assert.ok(!shader.fragmentShader.includes('undefined'))
  return {shader,glass,sky,environment,skyControl,sync,u:shader.uniforms}
}

test('laminate follows the live sky and runway frame, while the bay keeps its own parallax probe',()=>{
  const keys=new Set()
  for(const mode of ['sunset','day','rain','bay']){
    const {glass,shader,sky,environment,skyControl,u}=prepare(mode)
    keys.add(glass.customProgramCacheKey())
    assert.equal(u.glassSky.value,mode==='bay'?environment:sky)
    if(mode==='bay'){
      assert.equal(u.glassStation.value,295)
      assert.equal(u.glassNorth,undefined)
      assert.ok(!shader.fragmentShader.includes('skyCoords('))
    }else{
      assert.equal(u.glassNorth,skyControl.north)
      assert.equal(u.glassSun,skyControl.solarVector)
      assert.equal(u.glassHaze,skyControl.fogColor)
      assert.equal(shader.fragmentShader.includes('sunsetLight(ray,glassSun)'),mode==='sunset')
    }
    assert.equal(!!u.faceWater,mode==='rain')
    assert.equal(shader.fragmentShader.includes('localGlints=reflectedLight.directSpecular'),mode==='rain')
    assert.equal(shader.fragmentShader.includes('RECIPROCAL_PI*irradiance'),mode==='rain')
    if(mode==='rain'){
      const source=shader.fragmentShader
      assert.ok(source.includes('vec3 light=sun*.114+lamp+apronSpill;'))
      assert.ok(source.includes('behindPane(look,ct,pixel,apronSpill)'))
      assert.ok(source.indexOf('returned+=localGlints')<source.indexOf('outgoingLight=mix(seal,backing'))
      assert.ok(source.indexOf('outgoingLight=mix(seal,backing')<source.indexOf('float swept=forwardPane'))
      assert.ok(source.includes('clearcoatSpecularIndirect'))
    }
    assert.equal(shader.vertexShader.includes('attribute vec3 wiperPlane'),mode==='rain')
    assert.equal(!!u.wiperHistory,mode==='rain')
    glass.dispose()
  }
  assert.equal(keys.size,4)
})

test('front water, residual mist, side runoff and ceiling are sampled without advancing either wiper',()=>{
  const {sync,u,skyControl}=prepare('rain')
  const a=createFlight('takeoff',{wet:true,crosswind:9}),d=a.system.instruments
  d.wiperL=2
  d.wiperR=3
  d.mist=.6
  stepGlass(a,.3)
  cabinStep(a,.3)
  const before=structuredClone(d),film={...a.system.cabin.windowWater}
  sync(a)
  sync(a)
  assert.deepEqual(d,before)
  assert.deepEqual(a.system.cabin.windowWater,film)
  assert.equal(u.faceWater.value,d.rainFilm)
  assert.equal(Math.max(u.dewWater.value.x,u.dewWater.value.y),d.mist)
  assert.deepEqual(u.paneLoad.value.toArray(),[film.left,film.right,film.feedL/32,film.feedR/32])
  assert.deepEqual(u.paneFlow.value.toArray(),[film.z,film.y,film.vz,film.vy])
  assert.equal(u.ceilingMap,skyControl.ceilingMap)
  assert.equal(u.shower,skyControl.shower)
  sync(createFlight('takeoff'))
  assert.equal(u.faceWater.value,0)
  assert.deepEqual(u.dewWater.value.toArray(),[0,0,0,0])
  assert.deepEqual(u.paneLoad.value.toArray(),[0,0,0,0])
  assert.deepEqual(u.paneFlow.value.toArray(),[0,0,0,0])
})

test('only seated rubber clears water, and the dry laminate stays visible between beads',()=>{
  const {shader,glass}=prepare('rain')
  const code=shader.fragmentShader
  assert.ok(code.includes('smoothstep('+sillSeat+','+sillSeat+'+.011,paneUV.y)'))
  assert.match(code,/swept=forwardPane\*seated\*/)
  const wet=code.slice(code.indexOf('float forwardPane='),code.indexOf('#include <opaque_fragment>'))
  const writes=wet.match(/outgoingLight\s*=[^;]+/g)
  assert.equal(writes.length,1)
  assert.match(writes[0],/gasket\*drop\.x/)
  glass.dispose()
})

for(const [model,hull] of [['b748',fuselage],['a380',doubleDeck]]){
  test(model+' keeps six independent UV rectangles for the recessed laminate on one hull material',()=>{
    const {glass}=prepare('day')
    const mats=new Proxy({glass},{get:(o,k)=>o[k]??=new T.MeshBasicMaterial()})
    const root=hull(new T.Group(),mats)
    const pieces=root.children.filter(piece=>piece.material===glass)
    assert.equal(pieces.length,1)
    const {index,attributes:{uv}}=pieces[0].geometry
    let area=0
    for(let j=0;j<index.count;j+=3){
      const [a,b,c]=[0,1,2].map(k=>new T.Vector2().fromBufferAttribute(uv,index.getX(j+k)))
      const triangle=Math.abs(b.sub(a).cross(c.sub(a)))/2
      assert.ok(triangle>0)
      area+=triangle
    }
    assert.ok(Math.abs(area-6)<1.e-5)
    dispose(root)
  })
}

// Recover the shader coordinates from a real blade-to-glass ray hit.
// Using the triangles' barycentrics also catches a reordered weld or a
// mirrored left/right sweep that a simple angle comparison would miss.
function contact(gear,pane,k){
  const matrix=new T.Matrix4()
  gear.getMatrixAt(k,matrix)
  const origin=new T.Vector3().setFromMatrixPosition(matrix)
  const direction=new T.Vector3().setFromMatrixColumn(matrix,2).normalize().negate()
  const hit=new T.Raycaster(origin,direction).intersectObject(pane)[0]
  if(!hit)return
  assert.ok(hit.distance>0&&hit.distance<.024,'blade must follow the curved pane')
  if(hit.uv.y>sillSeat+.022)assert.ok(hit.distance<.009,'rubber raised over the clear area')
  if(hit.uv.y<.006)assert.ok(hit.distance>.01,'rubber lowered onto the seal')
  const ids=[hit.face.a,hit.face.b,hit.face.c]
  const {position,wiperPlane}=pane.geometry.attributes
  const triangle=new T.Triangle(...ids.map(i=>new T.Vector3().fromBufferAttribute(position,i)))
  const weights=triangle.getBarycoord(hit.point,new T.Vector3()).toArray()
  const point=new T.Vector3()
  ids.forEach((id,j)=>point.addScaledVector(new T.Vector3().fromBufferAttribute(wiperPlane,id),weights[j]))
  return point
}

for(const wide of [false,true]){
  const model=wide?'a380':'b748'
  function rig(t){
    const {glass,sync,u}=prepare('rain')
    const mats=new Proxy({glass},{get:(o,k)=>o[k]??=new T.MeshBasicMaterial()})
    const root=(wide?doubleDeck:fuselage)(new T.Group(),mats)
    const gear=root.getObjectByName('Exterior windshield wipers')
    const pane=root.children.find(o=>o.material===glass)
    const deck=new T.Group(),hardware=wipers(deck,wide)
    const inside=new T.MeshBasicMaterial()
    const paint=rainSweepFilm(inside)
    const shader={...T.ShaderLib.basic,uniforms:{}}
    inside.onBeforeCompile(shader)
    const a=createFlight('takeoff',{model,wet:true})
    a.system.bus=true
    const state=a.system.instruments
    state.wiperL=state.wiperR=0
    function frame(time){
      a.time=time
      root.userData.wipers(a)
      sync(a)
      hardware(a)
      paint(a,wide)
      assert.deepEqual(u.wiperHistory.value.image.data,shader.uniforms.sweepMask.value.image.data)
    }
    t.after(()=>{
      let released=0
      u.wiperHistory.value.addEventListener('dispose',()=>released++)
      gear.addEventListener('dispose',()=>released++)
      dispose(root)
      dispose(deck)
      shader.uniforms.sweepMask.value.dispose()
      inside.dispose()
      assert.equal(released,2)
    })
    frame(0)
    return {a,state,frame,gear,pane,deck,u}
  }
  test(model+' maps the left and right articulated blades to the swept part of the real glass',t=>{
    const {state,frame,gear,pane,deck,u}=rig(t)
    assert.equal(gear.isInstancedMesh,true)
    const {wiperPlane}=pane.geometry.attributes
    let fronts=0
    for(let j=0;j<wiperPlane.count;j++)if(wiperPlane.getZ(j)!==0)fronts++
    assert.equal(fronts*3,wiperPlane.count)
    const [inner,outer,crank,stop]=u.wiperArc.value.toArray()
    assert.ok(outer-inner>.5&&stop>.73&&stop<=travel)
    state.wiperL=2
    state.wiperR=3
    for(const time of [0,.08,.19,.29,.365,.415,.57,.73,.83,1.21,1.46]){
      frame(time)
      for(let side=0;side<2;side++){
        const drive=deck.children[side].children[0].rotation.z
        const phase=(drive-park)/travel
        let glassHits=0
        for(let k=0;k<gear.userData.stripCount;k++){
          const p=contact(gear,pane,side*gear.count/2+k)
          if(!p)continue
          glassHits++
          const {x,y,z}=p
          assert.ok(Math.abs(z-(side?1:-1))<.0001)
          const radius=Math.sqrt(x*x+y*y-crank*crank)
          assert.ok(radius>=inner-.004&&radius<=outer+.004)
          const swept=(Math.atan2(y,x)-Math.atan2(crank,radius))/stop
          assert.ok(Math.abs(swept-phase)<.04,'the motor and swept glass must agree')
        }
        if(phase<.08)assert.equal(glassHits,0)
        else if(phase>=.5)assert.equal(glassHits,gear.userData.stripCount)
        else if(phase>=.2)assert.ok(glassHits>0)
      }
    }
  })

  test(model+' parked, paused and unpowered arms stay still while wetness recovers independently',t=>{
    const {a,state,frame,gear,u}=rig(t)
    const initial=gear.instanceMatrix.array.slice(),trail=u.wiperHistory.value
    const half=initial.length/2
    state.wiperL=2
    frame(.365)
    const middle=gear.instanceMatrix.array.slice()
    assert.notDeepEqual(middle.slice(0,half),initial.slice(0,half))
    assert.deepEqual(middle.slice(half),initial.slice(half))
    assert.ok(trail.image.data[79]<5)
    assert.ok(trail.image.data.slice(90).every(n=>n===255))
    const before=[gear.instanceMatrix.version,trail.version]
    frame(.365)
    assert.deepEqual([gear.instanceMatrix.version,trail.version],before)
    a.system.bus=false
    frame(3)
    assert.ok(trail.image.data.every(n=>n===255))
    assert.deepEqual(gear.instanceMatrix.array,middle)
    a.system.bus=true
    state.wiperL=0
    frame(5)
    assert.deepEqual(gear.instanceMatrix.array,initial)
    frame(0)
    assert.ok(trail.image.data.every(n=>n===255))
  })
}

test('exterior transmission follows the actual flight deck lights, dimmers and bus',()=>{
  for(const mode of ['day','sunset','rain','bay']){
    const {sync,shader,u}=prepare(mode)
    assert.match(shader.vertexShader,/paneSight=.*cameraPosition/)
    assert.match(shader.fragmentShader,/behindPane\(look,ct,pixel,apronSpill\)/)
    assert.match(shader.fragmentShader,/vec3 light=sun\*\.114\+lamp\+apronSpill;/)
    assert.doesNotMatch(shader.fragmentShader,/seatShade=outgoingLight/)
    const a=createFlight('takeoff')
    const s=a.system
    s.bus=true
    Object.assign(s.instruments,{dome:.48,flood:.26,dimPfd:.25,dimNd:.5,dimSys:.75})
    sync(a)
    assert.deepEqual(u.glassCabin.value.toArray(),[.48,.26,.5])
    assert.match(shader.fragmentShader,/rear=light\*trim\*\.078\+spill\*trim/)
    assert.match(shader.fragmentShader,/engraving=vec3\(.+\)\*legendOutput\.x/)
    assert.deepEqual(u.legendOutput.value.toArray(),[1,1])
    Object.assign(s.instruments,{backlight:.5,overhead:.25})
    s.lamps=.75
    sync(a)
    assert.deepEqual(u.legendOutput.value.toArray(),[.375,.09375])
    assert.deepEqual(u.glassCabin.value.toArray(),[.48,.26,.5])
    s.bus=false
    sync(a)
    assert.deepEqual(u.legendOutput.value.toArray(),[0,0])
    assert.deepEqual(u.glassCabin.value.toArray(),[0,0,0])
    assert.equal(s.instruments.dome,.48)
  }
})
