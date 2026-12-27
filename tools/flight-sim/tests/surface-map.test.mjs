import test from 'node:test'
import assert from 'node:assert/strict'
import {createFlight,step,stepSize,continueTaxi} from '../src/sim/flight.js'
import {command} from '../src/sim/systems.js'
import {sideOf,countLinks,linkAt,noseArm,nosePosition,routePoint,stands,apronX} from '../src/sim/taxiways.js'
import {drawSurface,surfaceFrame} from '../src/ui/surface-map.js'
import {knots} from '../src/sim/aero.js'
import {rad} from '../src/sim/regions.js'
import {heading,instruments} from '../src/ui/instruments.js'

function chart(a){
  const labels=[],paths=[]
  let current
  const c=new Proxy({
    beginPath(){current=[]},
    lineTo(x,y){current.push([x,-y])},
    stroke(){paths.push({color:this.strokeStyle,points:current})}
  },{get:(obj,key)=>obj[key]??(()=>{})})
  drawSurface(c,a,(name,x,y)=>labels.push({name,x,y}))
  return {labels,paths}
}
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' vs '+b)

for(const id of ['circuit','circuitJP']){
  test(id+' exit signs reverse across the runway on reciprocal headings',()=>{
    const a=createFlight(id),r=a.region
    a.x=0
    for(const sign of [-1,1])for(let i=0;i<countLinks(r);i++)for(const direction of [-1,1]){
      a.yaw=direction===1?0:Math.PI
      a.s=linkAt(r,i,sign)-direction*noseArm
      const name=(sideOf(r)===sign?'A':'B')+(i+1)
      const badge=chart(a).labels.find(l=>l.name===name)
      assert.ok(badge,name)
      close(badge.x,sign*direction*80*surfaceFrame(a).scale)
    }
  })

  test(id+' tug track starts at the nose throughout attachment and pushback',()=>{
    const a=createFlight(id)
    command(a,'journey')
    const phases=new Set()
    for(let i=0;i<180/stepSize&&!a.ground.pushed;i++){
      step(a)
      const t=a.ground.tug
      if(!t||i%24)continue
      phases.add(t.phase)
      const {point,y,scale}=surfaceFrame(a)
      const path=chart(a).paths.find(p=>p.color==='#79daf9')
      const [dx,dy]=point(...path.points[0])
      close(dx,0);close(dy,y)
      const [cx,cy]=point(a.x,a.s)
      close(cx,0);close(cy,y+scale*noseArm)
      assert.deepEqual(path.points.at(-1),[t.side*t.path[0][0],t.path[0][1]])
    }
    assert.deepEqual([...phases],['connect','tow','clear'])
  })
}

const activeLine=a=>chart(a).paths.find(p=>p.color==='#ff6cfa')
for(const id of ['final','inbound']){
  test(id+' reprojects the remaining route on P2 change and clears it on brake takeover',()=>{
    const a=createFlight(id,{auto:true})
    for(let i=0;i<120/stepSize&&!a.ended;i++)step(a)
    assert.equal(a.ended,'着陆完成')
    continueTaxi(a)
    assert.equal(command(a,'taxi'),'')
    const g=a.ground
    assert.equal(chart(a).labels.at(-1).name,'P1')
    command(a,'stand')
    assert.equal(chart(a).labels.at(-1).name,'P2')
    for(let i=0;i<180/stepSize&&Math.abs(a.x)<40;i++){
      step(a)
      if(i%60)continue
      const hit=routePoint(g.route,...nosePosition(a))
      const {points}=activeLine(a)
      assert.deepEqual(points[0],[hit.px,hit.ps])
      assert.deepEqual(points.at(-1),[sideOf(a.region)*(apronX+noseArm),stands[1].s])
    }
    assert.ok(Math.abs(a.x)>=40)
    step(a,{brake:true})
    assert.equal(activeLine(a),undefined)
    assert.equal(chart(a).labels.at(-1).name,'TAXI')
  })
}

test('a taxiway outside the runway has no runway distance or stale rejected route',()=>{
  const a=createFlight('start')
  command(a,'startup')
  for(let i=0;i<40/stepSize;i++)step(a)
  command(a,'taxi')
  assert.ok(activeLine(a))
  a.ground.rejected=true
  a.ground.taxi=false
  assert.equal(activeLine(a),undefined)
  assert.equal(chart(a).labels.at(-1).name,'TAXI')
})


test('rollout zoom is continuous and both exit badges clear the aircraft at high speed',()=>{
  for(const id of ['circuit','circuitJP']){
    const a=createFlight(id)
    a.s=77-noseArm;a.x=0;a.yaw=0
    let last=.345
    for(let speed=0;speed<=160;speed++){
      a.vs=speed/knots
      const {scale}=surfaceFrame(a)
      assert.ok(scale<=last&&last-scale<.012)
      last=scale
    }
    close(last,.205)
    for(const name of ['A1','B1']){
      const badge=chart(a).labels.find(l=>l.name===name)
      assert.ok(badge&&Math.abs(badge.x)>24)
    }
  }
})

test('ND rounds magnetic north and ground speed, clears on power loss and switches on touchdown',()=>{
  const a=createFlight('takeoff')
  const calls=[]
  const c=new Proxy({fillText:str=>calls.push(str),clearRect:()=>calls.push('clear')},{get:(obj,key)=>obj[key]??(()=>{})})
  const render=instruments({getContext:()=>c})
  for(const angle of [-720.1,-.1,359.9,720.1]){
    a.yaw=(angle-a.region.magnetic)*rad
    assert.equal(heading(a),'000')
  }
  a.vs=28.4/knots;a.vx=12/knots
  a.grounded=false
  render(a)
  assert.ok(calls.includes('000°')&&calls.includes('31 KT')&&!calls.includes('100 M'))
  a.grounded=true
  render(a)
  assert.ok(calls.includes('100 M'))
  a.system.bus=false
  calls.length=0
  render(a)
  assert.deepEqual(calls,['clear'])
})
