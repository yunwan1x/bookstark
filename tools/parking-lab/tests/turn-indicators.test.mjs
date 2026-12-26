import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {LEFT,RIGHT,BOTH,HALF_FLASH_MS as H,operateSignal,advanceSignals,litSignals,selectedSignals,cancelOnReturn} from '../src/vehicles/turn-indicators.js'
import {driverCars} from '../src/controls/drivers.js'
import {updateWheels} from '../src/vehicles/exterior.js'
import {dmiCluster} from '../src/vehicles/sealdmi-display.js'
const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const h=registerHooks({resolve(n,c,next){const r=next(n==='three'?vendor:n,c);if(n==='three'||c.parentURL===vendor)r.format='module';return r}})
const {makeCar}=await import('../src/vehicles/cars.js')
h.deregister()

test('parked flash clock uses monotonic elapsed time; both sides share phase; no per-frame redraw',()=>{
  const s={}
  assert.equal(advanceSignals(s,1000),false)
  assert.equal(operateSignal(s,BOTH,1000),true)
  assert.equal(litSignals(s),BOTH)
  assert.equal(advanceSignals(s,1000+H-1),false)
  assert.equal(advanceSignals(s,1000+H),true);assert.equal(litSignals(s),0)
  assert.equal(advanceSignals(s,1000+H+1),false)
  assert.equal(advanceSignals(s,1000+H*2),true);assert.equal(litSignals(s),BOTH)
  assert.equal(advanceSignals(s,1000+H*10),false)
  assert.equal(advanceSignals(s,1000+H*11),true);assert.equal(litSignals(s),0)
  assert.equal(operateSignal(s,BOTH,1000+H*11+5),true);assert.equal(litSignals(s),0)
  assert.equal(advanceSignals(s,1e8),false)
})
test('a remembered lever is exclusive, while hazards override without altering gear or pedals',()=>{
  const s={gear:'R',braking:true}
  operateSignal(s,LEFT,10);operateSignal(s,BOTH,15)
  const edge=s.indicatorEdge
  operateSignal(s,RIGHT,20);assert.equal(selectedSignals(s),BOTH);assert.equal(s.indicatorEdge,edge)
  operateSignal(s,BOTH,26);assert.equal(litSignals(s),RIGHT)
  operateSignal(s,RIGHT,30);assert.equal(litSignals(s),0)
  assert.equal(s.gear,'R');assert.equal(s.braking,true)
  assert.equal(operateSignal(s,-1,0),false)
  const trip={ego:{signal:-1}}
  assert.equal(litSignals({...s,indicatorBits:BOTH,highway:trip,blink:false}),0)
  assert.equal(litSignals({...s,indicatorBits:BOTH,highway:trip,blink:true}),LEFT)
})
test('a substantial turn cancels on return through the detent even in reverse, off phase or a long frame',()=>{
  for(const [bits,dir] of [[LEFT,-1],[RIGHT,1]])for(const gear of ['D','R']){
    const s={gear,wheel:0}
    operateSignal(s,bits,0)
    function steer(deg){
      const prev=s.wheel
      s.wheel=deg*dir
      return cancelOnReturn(s,prev)
    }
    for(const deg of [-200,0,75,10,90,450,21])assert.equal(steer(deg),false)
    assert.equal(selectedSignals(s),bits)
    advanceSignals(s,H)
    assert.equal(steer(20),true)
    assert.equal(selectedSignals(s),0)
    assert.equal(advanceSignals(s,2*H),false)
    steer(125);operateSignal(s,bits,3*H)
    assert.equal(steer(-30),true)
    assert.equal(litSignals(s),0)
  }
})
test('hazards, an opposite request and highway controls cannot inherit an armed return',()=>{
  const s={wheel:130}
  operateSignal(s,RIGHT,0);cancelOnReturn(s,0)
  operateSignal(s,BOTH,1);s.wheel=0
  assert.equal(cancelOnReturn(s,130),false)
  operateSignal(s,BOTH,2)
  assert.equal(litSignals(s),RIGHT)
  s.wheel=100;cancelOnReturn(s,0);operateSignal(s,LEFT,3)
  s.wheel=0
  assert.equal(cancelOnReturn(s,-45),false)
  s.highway={ego:{signal:1}}
  assert.equal(cancelOnReturn(s,-145),false)
  assert.equal(selectedSignals(s),LEFT)
})
test('all three built-in driver vehicles keep independent brake/reverse/left/right uniform values without new draws',()=>{
  for(const car of driverCars){
    const model=makeCar(car),u=model.children[0].material.uniforms,n=model.children.length
    for(const gear of ['P','R'])for(const braking of [true,false])for(const bits of [BOTH,RIGHT,LEFT,0]){
      updateWheels(model,{left:0,right:0},{gear,braking,indicatorBits:bits})
      assert.deepEqual(u.signalState.value.toArray(),[+(gear==='R'),+braking])
      assert.deepEqual(u.indicatorState.value.toArray(),[+(!!(bits&LEFT)),+(!!(bits&RIGHT))])
      assert.equal(model.children.length,n)
    }
    model.userData.signal(false,false);assert.deepEqual(u.indicatorState.value.toArray(),[0,0])
  }
})
test('Seal DM-i cluster draws each requested green arrow once and clears both in off-phase',()=>{
  for(const bits of [BOTH,LEFT,RIGHT,0]){
    const arrows=[],g={addColorStop(){}}
    const ctx=new Proxy({createLinearGradient:()=>g,createRadialGradient:()=>g,translate(x,y){if(y===36)arrows.push(x)}},{get:(o,k)=>o[k]??(()=>{})})
    dmiCluster(ctx,{v:0,gear:'P',braking:false,indicatorBits:bits},'0.0','驻停')
    assert.deepEqual(arrows,[...(bits&LEFT?[229]:[]),...(bits&RIGHT?[671]:[])])
  }
})

test('actual live tick records stationary brake-held flash edges, without double-recording a motion step',async()=>{
  // Exercise the production tick and record functions. Stub only unrelated
  // render/DOM and the optional creation of a motion frame by driveUntil.
  const {readFileSync}=await import('node:fs')
  const {runInNewContext}=await import('node:vm')
  const src=readFileSync(new URL('../src/main.js',import.meta.url),'utf8')
  const live=src.slice(src.indexOf('let then=0\nfunction tick('),src.indexOf('async function start()'))
  const rec=src.slice(src.indexOf('function record(reset='),src.indexOf('function reset(rebuild='))
  for(const gear of ['D','R'])for(const motion of [true,false]){
    const ctx={walk:null,occupant:null,settleViewAt:0,gear,motion,updateParkingCues(){},advanceSignals,selectedSignals,operateSignal,BOTH,supportsWipers:()=>false,car:{},localCars:new Map()}
    runInNewContext(`
      const layout={},s={gear,pose:{x:0,z:0,yaw:0},v:0},brakeTap=false;let history=[]
      const actions=new Set(['brake']),freeLook={tick(){}},document={hidden:false}
      const film=null,highway=null,paused=false,dirty=false,warnUntil=0
      const isLocked=()=>false,refresh=()=>{},requestAnimationFrame=()=>{},captureEyes=()=>({})
      const pedalFrame=(tap=false)=>({gas:actions.has('gas'),braking:actions.has('brake')||tap})
      const clamp=(x,l,h)=>Math.max(l,Math.min(h,x))
      let clock=0,lookTime=0
      function driveUntil(now){if(motion&&now===390){clock+=.016;record()}}
      ${rec}
      ${live}
      operateSignal(s,BOTH,0);record(true)
      for(let t=0;t<=1560;t+=10)tick(t)
      globalThis.result=history.map(f=>[f.indicatorBits,f.gear,f.braking,f.t])
    `,ctx)
    const result=JSON.parse(JSON.stringify(ctx.result))
    assert.deepEqual(result.map(f=>f.slice(0,3)),[3,0,3,0,3].map(bits=>[bits,gear,true]))
    assert.ok(Math.abs(result.at(-1)[3]-1.56)<.02,JSON.stringify(result))
  }
})

test('only the two existing DM-i housing strips are marked to repeat the matching turn lamp',()=>{
  const car=driverCars.find(c=>c.id==='sealdmi')
  for(const noHousing of [false,true]){
    const model=makeCar({...car,noHousing}),mesh=model.children[0]
    const {position:p,surface:k,uv}=mesh.geometry.attributes,side=[[],[]]
    const index=mesh.geometry.index
    for(let corner=0;corner<(index?.count??p.count);corner++){
      const i=index?index.getX(corner):corner
      if(uv.getX(i)>.9999&&uv.getY(i)<.0001){
        assert.equal(k.getX(i),3,'the designated guide is untextured metal when unlit')
        const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
        assert.ok(Math.abs(x)>car.w*.5 && Math.abs(z)<car.l*.32, 'marker must stay on housing')
        side[+(x>0)].push([Math.abs(x),y,z])
      }
    }
    if(noHousing){assert.deepEqual(side.map(s=>s.length),[0,0]);continue}
    // 7 strip segments × 2 triangles × 3 vertices, for each mirror.
    assert.deepEqual(side.map(s=>s.length),[42,42])
    assert.deepEqual(side[0],side[1])
    // Two triangles per travelling segment share a diagonal and each pair
    // meets the next one on a continuous strip (not seven duplicate quads).
    const strip=side[0],area=(a,b,c)=>Math.hypot(
      (b[1]-a[1])*(c[2]-a[2])-(b[2]-a[2])*(c[1]-a[1]),
      (b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2]),
      (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]))
    const ids=p=>p.join(',')
    const segments=[]
    for(let start=0;start<strip.length;start+=6){
      const [a,b,c,d,e,f]=strip.slice(start,start+6)
      assert.ok(area(a,b,c)>0&&area(d,e,f)>0)
      const points=new Set([a,b,c,d,e,f].map(ids));assert.equal(points.size,4)
      if(segments.length)assert.equal([...points].filter(p=>segments.at(-1).has(p)).length,2)
      segments.push(points)
    }
    assert.equal(new Set(segments.map(s=>[...s].sort().join(';'))).size,7)
    const axis=j=>Math.max(...side[0].map(p=>p[j]))-Math.min(...side[0].map(p=>p[j]))
    assert.ok(axis(0)>.05 && axis(1)<.013 && axis(2)>.11)
    const body=mesh.material
    assert.ok(body.defines.SEAL_LAMPS)
    assert.match(body.fragmentShader,/abs\(kind-3\.\)<\.25&&lampUV.x>\.9999&&lampUV.y<\.0001/)
    assert.match(body.fragmentShader,/kind<1\.5&&lampUV\.x==0\.&&lampUV\.y>0\.\)\{\s*float roll=lampUV\.y\*/,
      'the painted header samples only the distinct V lane, not the mirror tag')
    for(const [bits,want] of [[LEFT,[1,0]],[RIGHT,[0,1]],[BOTH,[1,1]],[0,[0,0]]]){
      model.userData.signal(false,false,bits)
      assert.deepEqual(body.uniforms.indicatorState.value.toArray(),want)
    }
  }
  for(const car of driverCars.filter(c=>c.id!=='sealdmi'))assert.equal(makeCar(car).children[0].material.defines.SEAL_LAMPS,undefined)
})
