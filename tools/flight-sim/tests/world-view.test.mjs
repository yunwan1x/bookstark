import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createFlight} from '../src/sim/flight.js'
import {projection,rad} from '../src/sim/regions.js'
import {walkState,worldPoint,interact} from '../src/sim/walk.js'
import {worldView,worldPin} from '../src/sim/world-view.js'

const geo=a=>({proj:projection(a.region),surface:()=>0})
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-6,x+' differs from '+y)
for(const [id,model] of [['circuit','b748'],['circuitJP','a380']]){
  test(id+' inspection keeps the actual aircraft and pedestrian in the same coordinate system',()=>{
    const a=createFlight(id,{model,stand:1}),w=walkState(a,'curb')
    interact(w,a)
    const saved=structuredClone({a,w})
    const cam=worldView(a,w,geo(a)),p=worldPoint(a,w.x,w.z)
    const {state}=cam
    near(state.person.x,p.x);near(state.person.s,-p.z)
    const pin=worldPin(cam.pose(),state.person,1.64)
    assert.ok(pin.u>.06&&pin.u<.94&&pin.v>.16&&pin.v<.9)
    const aircraft=worldPin(cam.pose(),state.plane,1.64)
    assert.ok(aircraft.u>.06&&aircraft.u<.94&&aircraft.v>.16&&aircraft.v<.9)
    cam.preset('plane')
    const jet=worldPin(cam.pose(),state.plane,1.64)
    near(jet.u,.5);near(jet.v,.5)
    cam.drag(120,-103,700,true)
    cam.drag(-62,257,700,false)
    cam.step(.14,{ahead:1,across:-1,turn:-1,tilt:.5,lift:1,run:true})
    cam.zoom(.7)
    assert.deepEqual({a,w},saved)
  })
  test(id+' overview includes the runway ends in portrait and landscape',()=>{
    const a=createFlight(id,{model}),cam=worldView(a,null,geo(a))
    for(const aspect of [.45,.68,1,1.2,1.6,2.4]){
      cam.preset('airport',aspect)
      for(const s of [0,a.region.length]){
        const p=worldPin(cam.pose(),{x:0,s,y:0},aspect)
        assert.ok(p.u>0&&p.u<1&&p.v>0&&p.v<1)
      }
      cam.north(aspect)
      for(const s of [0,a.region.length]){
        const p=worldPin(cam.pose(),{x:0,s,y:0},aspect)
        assert.ok(p.u>.14&&p.u<.86&&p.v>.14&&p.v<.86)
      }
    }
  })
  test(id+' vertical view is north up and pans consistently with satellite imagery',()=>{
    const a=createFlight(id,{model}),g=geo(a),cam=worldView(a,null,g)
    cam.north()
    near(cam.pose().heading%360,0)
    const sample=()=>g.proj.uv(cam.state.x,cam.state.s)
    const [u,v]=sample()
    cam.step(.1,{ahead:1,across:0})
    near(sample()[0],u);assert.ok(sample()[1]<v)
    cam.step(.1,{ahead:0,across:1})
    assert.ok(sample()[0]>u)
    cam.zoom(100)
    cam.rotate(20,900)
    near(cam.pose().dip,90*rad)
    cam.drag(-1e5,1e5,420,false)
    // Leaving the airport atlas now hands off to the Earth renderer.
    assert.ok(sample().some(n=>n<0||n>1))
    assert.equal(cam.pose().mix,1)
    assert.ok(Math.abs(cam.pose().fix.lat)<=90)
    cam.preset('airport')
    assert.ok(sample().every(n=>n>.059&&n<.941))
  })
}
test('camera does not clip into the local hillside or project a label behind it',()=>{
  const a=createFlight('city'),cam=worldView(a,null,{...geo(a),surface:()=>967})
  assert.ok(cam.pose().y>=973)
  const p=cam.pose()
  assert.equal(worldPin(p,{x:p.x,s:p.s,y:p.y+10},1.5),null)
  cam.locate(0,0)
  assert.ok(cam.state.y>=967)
})
