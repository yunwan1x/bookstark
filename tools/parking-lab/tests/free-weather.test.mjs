import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {setWiperMode,stepWiper} from '../src/controls/wipers.js'
import {fleet} from '../src/vehicles/fleet.js'
import {createState} from '../src/physics/motor.js'
import {freeLayout} from '../src/scenes/free/journey.js'
import {sheltered,weatherFor,roadCover} from '../src/scenes/free/weather.js'
import {tunnels,cabinExposure} from '../src/scenes/free/valley.js'
const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hooks=registerHooks({resolve(id,ctx,next){
  const r=next(id==='three'?vendor:id,ctx)
  if(id==='three'||ctx.parentURL===vendor)r.format='module'
  return r
}})
const {makeDmiWiperRig}=await import('../src/vehicles/active-wipers.js')
const {glassRain,swept}=await import('../src/scenes/free/glass-rain.js')
const {Vector3}=await import('three')
hooks.deregister()
const car=fleet.find(c=>c.id==='sealdmi')

test('old and unrecognised saves are dry, rain and clock persist independently of navigation',()=>{
  let saved={seed:24,weather:'invalid'}
  const storage={getItem:()=>JSON.stringify(saved),setItem:(_,s)=>{saved=JSON.parse(s)}}
  const layout=freeLayout(car,false,[],storage),s=createState(layout,car),q=layout.session
  assert.equal(q.weather,'clear')
  assert.equal(weatherFor(undefined).film,0)
  q.weather='rain';q.seconds=72000
  layout.advance(s,0)
  assert.equal(q.rain,0)
  layout.navigate(layout.net.places.find(a=>a.key==='school'))
  assert.ok(layout.persist())
  const restored=freeLayout(car,false,[],storage).session
  assert.equal(restored.weather,'rain')
  assert.equal(restored.seconds,72000)
  assert.equal(restored.destination.key,'school')
  assert.equal(freeLayout(car,false,[],storage,true).session.weather,'clear')
})

test('a roof stops the rain sensor without cancelling the current AUTO sweep',()=>{
  const l=freeLayout(car),s=createState(l,car),q=l.session
  q.weather='rain'
  function sample(id,at){
    s.pose=l.net.get(id).pose(at,1.74)
    l.advance(s,.04)
    assert.equal(q.info.road.id,id)
    return q.rain
  }
  setWiperMode(s,'auto',0)
  assert.equal(sample('ramp',35),0)
  assert.equal(stepWiper(s,1000,q.rain),false)
  assert.ok(sample('ramp',50)>0)
  stepWiper(s,1020,q.rain)
  for(let t=1050;t<1480;t+=30)stepWiper(s,t,q.rain)
  assert.ok(s.wiperStroke>.6)
  assert.equal(sample('ramp',38),0)
  stepWiper(s,1500,q.rain)
  assert.ok(s.wiperStroke>.6)
  for(let t=1530;t<4700;t+=30)stepWiper(s,t,q.rain)
  assert.equal(s.wiperStroke,0)
  for(const [id,a,b] of tunnels){
    assert.ok(sample(id,a-25)>0)
    assert.equal(sample(id,a+45),0)
    assert.ok(sample(id,b+25)>0)
    assert.equal(roadCover(id,a-6),0)
    assert.ok(roadCover(id,a+5)>0&&roadCover(id,a+5)<1)
    assert.equal(roadCover(id,a+45),1)
    assert.equal(roadCover(id,b+15),0)
  }
  q.weather='wet'
  assert.equal(sample('school',215),0)
  assert.ok(weatherFor('wet').film>0)
})

test('rain follows the station roofs and open approaches',()=>{
  const {net}=freeLayout(car)
  for(const site of [...net.express.sites,net.pumps]){
    if(site.refuge)continue
    const covered=(x,d)=>sheltered(net,site.world(x,d),{road:site.road})
    if(site.toll){
      assert.ok(covered(47.25,0))
      assert.ok(!covered(47.25,-15))
    }else{
      assert.ok(covered(57,92))
      assert.ok(!covered(57,69))
      if(!site.fuelOnly){
        assert.ok(covered(61,10))
        assert.ok(covered(42,-35))
        assert.ok(!covered(31,-35))
      }
    }
  }
})

test('rain softens direct sunlight without dimming the tunnel or B2 ceiling fill',()=>{
  const q={day:1}
  const exposure=(y,cloud)=>cabinExposure(new Vector3(),q,y,cloud)
  assert.ok(exposure(0,1).x<.2*exposure(0,0).x)
  assert.ok(exposure(0,1).y>.7)
  assert.deepEqual(exposure(-4.8,1),exposure(-4.8,0))
  q.info={road:{id:'G3'},s:765}
  assert.deepEqual(exposure(2,1),exposure(2,0))
})

test('each wiper clears only the portion of curved glass swept between frames',()=>{
  const a=[0,0],b=[1,0],c=[0,1],d=[.5,1]
  assert.ok(swept(.35,.57,a,b,c,d))
  assert.ok(!swept(.94,.79,a,b,c,d))
  assert.ok(!swept(.5,0,a,b,a,b))
  const rig=makeDmiWiperRig(car),glass=glassRain(car)
  const q={time:10,weather:'rain',rain:.51,day:1}
  const {cleared,position}=glass.mesh.geometry.attributes
  const changed=()=>cleared.array.reduce((n,v)=>n+(v>10),0)
  function tick(x){
    q.time+=1/30
    rig.pose(x);glass.update(q,rig.blades)
  }
  tick(0);tick(0)
  assert.equal(changed(),0)
  for(let i=1;i<=18;i++)tick(.5-.5*Math.cos(Math.PI*i/18))
  const fraction=changed()/position.count
  assert.ok(fraction>.32&&fraction<.94,String(fraction))
  const both=[false,false]
  for(let i=0;i<position.count;i++)if(cleared.getX(i)>10)both[Number(position.getX(i)>0)]=true
  assert.ok(both.every(Boolean))
  q.rain=0
  tick(.99)
  assert.ok(glass.mesh.visible)
  q.time+=4
  tick(0)
  assert.ok(!glass.mesh.visible)
  rig.geometry.dispose();glass.mesh.geometry.dispose();glass.mesh.material.dispose()
})
