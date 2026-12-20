import test from 'node:test'
import assert from 'node:assert/strict'
import * as nodeModule from 'node:module'
import {driverCars,defaultEye} from '../src/controls/drivers.js'
import {makeLayout} from '../src/scenes/garage/layout.js'
import {createState,sweep} from '../src/physics/motor.js'
import {stationaryForecast,canReuseForecast} from '../src/training/stationary-forecast.js'
import {obstacleContour} from '../src/physics/vehicle-outline.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hook=nodeModule.registerHooks?.({resolve(s,c,next){const r=next(s==='three'?vendor:s,c)
  if(s==='three'||c.parentURL===vendor)r.format='module';return r}})
const {predict}=await import('../src/training/risk.js')
const T=await import('three')
// Fallback's eagerly constructed SVG mask is not used by the trajectory mesh.
const previous=globalThis.Path2D;globalThis.Path2D??=class {}
const {track}=await import('../src/rendering/render.js')
if(previous===undefined)delete globalThis.Path2D
hook?.deregister()

const eye={...defaultEye(),currentGaze:true,view:0,expand:-1,camera:true,displayAspect:1.6}
test('live warning skips distant visibility rays without shortening the guide or masking a nearby obstacle',()=>{
  const car=driverCars[0]
  for(const sign of [-1,1])for(const distance of [2.5,2.7,6]){
    const obstacle={x:0,z:-sign*(car.l/2+distance+.1),w:3,l:.2,h:2,yaw:0,name:'墙'}
    const layout={start:{x:0,z:0,yaw:0},obstacles:[obstacle],walls:[obstacle]}
    const s={...createState(layout,car),gear:sign>0?'D':'R'}
    const full=predict(s,layout,car,eye),near=distance<2.6
    assert.ok(Math.abs(full.report.distance-distance)<.05)
    const live=predict(s,layout,car,eye,{field:false,liveWarning:true})
    assert.deepEqual(live.path,full.path)
    assert.deepEqual(live.report,near?full.report:null)
    assert.equal(!!live.see,near)
    const field=predict(s,layout,car,eye,{field:true,liveWarning:true})
    assert.deepEqual(field.report,full.report)
  }
})

test('disabling painted guides does not remove the 8 m collision or classify using stale eyes',()=>{
  let reports=0,clear=0,paths=0
  for(const car of driverCars)for(const id of [0,1,2,5,6,14])for(const gear of ['D','R']){
    const layout=makeLayout(id,car);layout.includeMirrors=true
    const st={...createState(layout,car),gear}
    let count=0;const memo=stationaryForecast((...args)=>{count++;return sweep(...args)})
    for(const look of [0,1.45,-1.8]){
      const cfg={...eye,look}
      const expected=predict(st,layout,car,cfg)
      const missing=predict(st,layout,car,cfg,{field:false,path:false,cast:memo.cast})
      const painted=predict(st,layout,car,cfg,{field:false,path:true,cast:memo.cast})
      assert.deepEqual(missing.path,[]);assert.deepEqual(painted.path,expected.path)
      assert.deepEqual(missing.report,expected.report);assert.deepEqual(painted.report,expected.report)
      assert.equal(!!missing.see,!!missing.report)
      if(missing.report)reports++;else clear++
      paths+=expected.path.length
    }
    assert.equal(count,1)
    // Clear space still needs vision when the blind-zone field itself is open.
    const field=predict({...st,gear:'P'},layout,car,eye,{field:true,path:false})
    assert.equal(typeof field.see,'function');assert.equal(field.report,null)
  }
  assert.ok(reports&&clear&&paths>1000)
})

test('reuse is advisory-only, restricted to the stock stopped live garage cockpit',()=>{
  const car=driverCars[0],layout=makeLayout(1,car),s=createState(layout,car)
  const ctx={s,quietForecast:true,standard:layout,renderer:{flat:false}}
  assert.equal(canReuseForecast(s,layout,eye,ctx),true)
  for(const flags of [{film:{}},{quietForecast:false},{locked:true},{standard:{}},{renderer:{flat:true}},{panelType:'precision'}])
    assert.equal(canReuseForecast(s,layout,eye,{...ctx,...flags}),false)
  for(const flags of [{view:3},{expand:2},{quiz:true},{exam:true},{unassisted:true},{showroom:true},{measure:{}},{sensorCapture:true},{cockpitMedia:{}},{kerb:true}])
    assert.equal(canReuseForecast(s,layout,{...eye,...flags},ctx),false)
  for(const flags of [{gear:'P'},{gear:'N'},{v:.001},{hit:true},{hold:false},{prop:{}},{rigid:{}},{contact:{}},{returnMotion:{}},{targetReached:false},{gap:0},{wheel:NaN}]){
    const st={...s,...flags};assert.equal(canReuseForecast(st,layout,eye,{...ctx,s:st}),false)
  }
  for(const flags of [{outdoor:true},{highway:true},{props:[{}]}]){
    const changed={...layout,...flags};assert.equal(canReuseForecast(s,changed,eye,{...ctx,standard:changed}),false)
  }
})
test('in-place obstacle, polygon, membership and vehicle/pose changes invalidate; fresh reports keep names and roll',()=>{
  const car=structuredClone(driverCars[0]),p={x:0,z:0,yaw:0},o={x:0,z:-5,yaw:0,w:1,l:1,h:1,name:'a'}
  const layout={obstacles:[],pillars:[],parked:[],walls:[],decor:[],includeMirrors:true}
  let calls=0,wheel=0,ds=8
  const memo=stationaryForecast((...args)=>{calls++;return sweep(...args)})
  const read=()=>{const args=[p,layout,car,wheel,ds],a=memo.cast(...args),b=sweep(...args);assert.deepEqual(a,b);return a}
  assert.equal(read(),null);assert.equal(read(),null);assert.equal(calls,1)
  const change=fn=>{const prev=calls;fn();const hit=read();assert.equal(calls,prev+1);return hit}
  assert.equal(change(()=>layout.obstacles.push(o)).name,'a')
  o.name='renamed';assert.equal(read().name,'renamed');assert.equal(calls,2)
  for(const f of [()=>{o.z+=.1},()=>{o.w+=.01},()=>{o.h=.18;o.kind='curb'},()=>{o.yaw=.003},()=>{layout.walls.push(o)},
    ()=>{o.outline=[{x:-.5,z:-5.5},{x:.5,z:-5.5},{x:.5,z:-4.5},{x:-.5,z:-4.5}]},()=>{o.outline[1].x+=.01},
    ()=>{layout.obstacles[0]={...o}},()=>{wheel=12},()=>{p.x+=1e-9},()=>{ds=-8},()=>{car.rear+=.01},
    ()=>{layout.includeMirrors=false},()=>{layout.obstacles=[...layout.obstacles]}])change(f)
  memo.clear();change(()=>{})
  const parked={...driverCars.at(-1),x:0,z:5,yaw:0}
  change(()=>{layout.parked.push(parked);layout.obstacles.push(parked)})
  const shape=obstacleContour(layout,parked)
  assert.notEqual(shape,parked);change(()=>{shape.outline[2].x+=.013})
  change(()=>{layout.obstacles.reverse()});change(()=>{layout.parked.splice(0)})
  const st={pose:p,gear:'R',wheel,roll:[0,1,2,3]}
  const r1=predict(st,layout,car,eye,{cast:memo.cast}).report
  st.roll=[17,18,19,20]
  const r2=predict(st,layout,car,eye,{cast:memo.cast}).report
  assert.ok(r1&&r2);assert.notDeepEqual(r1.roll,r2.roll)
  assert.deepEqual(r2,predict(st,layout,car,eye).report)
})

test('r185 guide buffers queue only newly overwritten xyz prefixes through grow, shrink, empty and restore',()=>{
  const group=new T.Group(),write=track(group,0xffad30,.06),g=group.children[0].geometry
  const attrs=['position','centre','along'].map(k=>g.getAttribute(k))
  const gpu=attrs.map(a=>new Float32Array(a.array.length))
  const points=n=>Array.from({length:n},(_,i)=>({x:i/7,z:Math.sin(i/3)}))
  let last=0
  for(const [n,flush] of [[101,false],[13,true],[40,true],[76,false],[0,false],[38,true],[101,true],[0,true]]){
    if(!n&&last)assert.ok(attrs.every(a=>a.array.length===768))
    const pts=points(n);write(pts)
    assert.equal(g.drawRange.count,Math.max(0,n-1)*6)
    if(n)for(const attr of attrs)assert.deepEqual(attr.updateRanges,[{start:0,count:n*6}])
    if(flush)attrs.forEach((a,j)=>{
      for(const {start,count} of a.updateRanges)gpu[j].set(a.array.subarray(start,start+count),start)
      assert.deepEqual(gpu[j].subarray(0,n*6),a.array.subarray(0,n*6))
      a.clearUpdateRanges()
    })
    last=n
  }
  // A renderer restoring a lost context still gets the full allocation.
  assert.ok(attrs.every(a=>a.array.byteLength===3072))
})
