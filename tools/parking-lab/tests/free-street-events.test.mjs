import {test} from 'node:test'
import assert from 'node:assert/strict'
import {driverCars} from '../src/controls/drivers.js'
import {nearest} from '../src/physics/motor.js'
import {coachSpec} from '../src/scenes/free/bus-duty.js'
import {makeNetwork} from '../src/scenes/free/network.js'
import {configureStreets} from '../src/scenes/free/streets.js'
import {streetAdvisory,stopLine,curbHeight} from '../src/scenes/free/street-events.js'
import {registerHooks} from 'node:module'
import {walkAcross,inspection} from '../src/scenes/free/street-activity.js'
import {createTraffic,localCircuits} from '../src/scenes/free/traffic.js'
import {circuit} from '../src/scenes/free/traffic-path.js'
import {vehicle,flowStep,overlaps} from '../src/scenes/free/traffic-flow.js'
import {freeLayout} from '../src/scenes/free/journey.js'
import {itineraries,previewRoute} from '../src/scenes/free/navigation.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hooks=registerHooks({resolve(id,ctx,next){
  const r=next(id==='three'?vendor:id,ctx)
  if(id==='three'||ctx.parentURL===vendor)r.format='module'
  return r
}})
const {walkStreet}=await import('../src/scenes/free/street-walk.js')
hooks.deregister()
const net=configureStreets(makeNetwork(),24)
const car=driverCars.find(c=>c.id==='sealdmi')
const dt=.05
function driving(id,s,reverse=false,type='car',n=83){
  const route=circuit(net,localCircuits.find(r=>r[0]===id),reverse,[])
  const leg=route.legs.find(l=>l.road.id===id)
  return vehicle(n,route,leg.local(s),type,()=>.7)
}
function waiting(r){
  const walker=walkAcross(r,7311)
  for(let i=0;i<300&&!walker.o.yielding;i++)walker.update(i*dt,dt,[],0)
  assert.ok(walker.o.yielding&&!walker.o.crossing)
  return walker
}
test('两条路线均从 B2 连续前进，穿过养护区和两处无信号横道后返回车库',()=>{
  const base=net.get('garage'),info={road:base,s:23,offset:6.15,yaw:Math.PI/2}
  for(const [key,sites] of [['西郊养护',['outer']],['沿街礼让',['mall','quay']]]){
    const stops=itineraries.find(t=>t[0]===key)[1].split(' ').map(k=>net.places.find(p=>p.key===k))
    const {path}=previewRoute(net,info,0,stops)
    assert.equal(path.at(-1).road,base)
    for(const [i,leg] of path.entries())if(i&&path[i-1].road===leg.road)assert.equal(path[i-1].sign,leg.sign)
    for(const id of sites){
      const road=net.get(id),at=road.zebra?.s??road.works.start
      assert.ok(path.some(l=>l.road===road&&(l.a-at)*(l.b-at)<0))
    }
  }
})
test('锥桶、导向牌和围挡之间没有重叠，三辆自驾车与公交车的外后视镜均能通过',t=>{
  const r=net.get('outer'),z=r.works
  const objects=[...z.barriers,...z.cones,z.board,z.tools,z.cut]
  for(const [i,a] of objects.entries())for(const b of objects.slice(i+1)){
    assert.ok(!overlaps(a,b,0),a.name+' overlaps '+b.name)
  }
  const layout={freeDrive:true,includeMirrors:true,obstacles:[],parked:[]}
  for(const model of [...driverCars,coachSpec]){
    let gap=Infinity
    for(let s=z.start-26;s<z.end+26;s+=.1){
      const p=r.pose(s,1.54)
      layout.obstacles=net.nearby(p.x,p.z).filter(o=>!o.walkOnly)
      gap=Math.min(gap,nearest(p,layout,model))
    }
    assert.ok(gap>.05,model.id+' '+gap)
    t.diagnostic(model.id+' minimum '+gap.toFixed(3)+' m')
  }
  for(const o of objects)assert.ok(net.nearby(o.x,o.z).includes(o))
  const q=r.pose(z.start+3,3)
  assert.equal(nearest(q,layout,car,null,0,objects),0)
})
test('车辆提前减速、偏移通过作业区再回正，反向车辆保持车道，养护人员始终在锥桶内',()=>{
  const road=net.get('outer'),{start,end,cones,barriers,board}=road.works
  const worker=inspection(road,7931)
  for(const reverse of [false,true]){
    const v=driving(road.id,reverse?end+85:start-85,reverse)
    const dir=v.leg.dir,traffic=[v],other=[worker.o],original=v.offset
    let slowed=false,cleared=false
    for(let i=0;i<1000;i++){
      worker.update(i*dt,dt,traffic)
      flowStep(traffic,[],other,i*dt,dt,'rain')
      const loc=net.nearest(worker.o.x,worker.o.z)
      assert.ok(loc.s>start+2&&loc.s<start+11&&loc.offset>3.68)
      for(const o of [...cones,...barriers,board]){
        assert.ok(!overlaps(v,o,.12))
        assert.ok(!overlaps(worker.o,o,0))
      }
      assert.ok(!overlaps(worker.o,v,.17))
      if(v.local>start&&v.local<end){
        slowed=true
        assert.ok(v.v>2&&v.v<6.6)
        assert.equal(v.offset,reverse?original:1.54)
      }
      if(dir*(v.local-(reverse?start:end))>55){
        assert.equal(v.offset,original)
        assert.ok(v.v>7)
        cleared=true;break
      }
    }
    assert.ok(slowed&&cleared)
  }
})
test('旧存档停在新增锥桶里只横移到本车道；空闲位置保持不变',()=>{
  const r=net.get('outer')
  for(const side of [1.8,-1.9,3.28]){
    const pose=r.pose(r.works.start+3,side)
    const saved=JSON.stringify({survey:2,seed:31,pose,metres:338,weather:'rain',destination:'forecourt'})
    const l=freeLayout(car,false,[],{getItem:()=>saved})
    assert.equal(l.session.restored,true)
    const loc=l.net.nearest(l.start.x,l.start.z)
    assert.equal(loc.road.id,r.id)
    assert.ok(Math.abs(loc.s-r.works.start-3)<.001)
    assert.ok(Math.abs(loc.offset-(side>3?1.54:side))<.001)
    assert.equal(l.session.destination.key,'forecourt')
    assert.equal(l.session.metres,338)
    assert.ok(nearest(l.start,l,car)>0)
  }
})
test('三段路都有正常运行的对向交通，所有路段遵守单行限制',()=>{
  const {city}=createTraffic(net,24)
  for(const id of ['outer','mall','quay']){
    const cars=city.filter(v=>v.road.id===id)
    for(const dir of [-1,1])assert.ok(cars.some(v=>v.leg.dir===dir&&v.v>0),id+' '+dir)
    for(const v of cars)assert.ok(v.route.legs.every(leg=>!leg.road.oneWay||leg.dir>0))
  }
})
for(const id of ['mall','quay']){
  const road=net.get(id),{s,half}=road.zebra
  test(id+' 从远处接近时能看见行人走到横道，只有空隙足够长时才过街',()=>{
    for(const v of [4,8.3])for(const rain of [0,1]){
      const w=walkAcross(road,561)
      let approach
      for(let t=0;t*v<159;t+=dt){
        const gap=166-t*v
        const driver={...road.pose(s-gap,1.7),w:2,l:5,h:1.5,v,external:true}
        w.update(t,dt,[driver],rain,driver)
        if(w.o.yielding)approach??=gap
        if(gap>135)assert.equal(w.o.walk,0)
        if(v>8)assert.ok(!w.o.crossing)
        assert.ok(!overlaps(w.o,driver,.25))
      }
      assert.ok(approach>=33&&approach<=37,String(approach))
    }
  })
  test(id+' 横道两侧坡口衔接路面和人行道，指示牌不占用过街路径',()=>{
    for(const side of [-1,1]){
      let prev=0
      for(let i=0;i<=150;i++){
        const x=side*(half+i*.01)
        const y=walkStreet(net,{road,s,offset:x,y:0})
        assert.ok(y>=prev&&y-prev<.02)
        prev=y
        assert.equal(y,curbHeight(0,Math.abs(x)-half))
      }
      assert.equal(prev,.12)
      const p=road.pose(s,side*half)
      const poles=net.nearby(p.x,p.z).filter(o=>o.name==='横道标志杆')
      assert.equal(poles.length,2)
      for(const pole of poles)assert.ok(Math.abs(net.nearest(pole.x,pole.z).s-s)>2)
    }
  })
  test(id+' 两侧来车均在横道前停稳，行人通过并走上人行道后车流能重新起步',t=>{
    for(const weather of ['clear','rain']){
      const {o,update}=waiting(road),p=road.pose(s-25,1.6)
      const traffic=[driving(id,s-32),driving(id,s+29,true,'car',87),driving(id,s-49,false,'car',82)]
      const minima=[Infinity,Infinity],walkers=[o]
      let entered=false,off=false
      const q=net.nearest(p.x,p.z)
      assert.match(streetAdvisory(q,{pose:p}),/等候/)
      for(let i=0;i<460;i++){
        update(i*dt,dt,traffic,+(weather==='rain'))
        flowStep(traffic,[],walkers,i*dt,dt,weather)
        if(o.crossing)entered=true
        if(entered&&!o.crossing)off=true
        for(const [j,v] of traffic.entries()){
          assert.ok(!overlaps(o,v,.1))
          const gap=(s-v.local)*v.leg.dir-v.l/2
          if(j<2&&!off)minima[j]=Math.min(minima[j],gap)
        }
        assert.ok(!overlaps(traffic[0],traffic[2],.2))
      }
      assert.ok(entered&&off)
      assert.ok(minima.every(v=>v>=stopLine&&v<stopLine+.85),String(minima))
      assert.ok(traffic.every(v=>(v.local-s)*v.leg.dir>5))
      t.diagnostic(weather+' stopped at '+minima.map(v=>v.toFixed(2)).join('/')+' m')
    }
  })
  test(id+' 倒车、接近中的车辆与压线停车能阻止抢行，驶离后恢复，雨天不会跳步',()=>{
    const w=waiting(road)
    let t=0
    const advance=(b,n)=>{
      for(let i=0;i<n;i++){
        const x=w.o.x,z=w.o.z
        w.update(t+=dt,dt,b?[b]:[],1)
        assert.ok(Math.hypot(x-w.o.x,z-w.o.z)<.086)
      }
    }
    const moving={...road.pose(s-10,1.5),v:6,w:2,h:1.6,l:5,external:true}
    advance(moving,80);assert.ok(!w.o.crossing)
    const reverse={...moving,...road.pose(s+8,1.5),v:-3}
    advance(reverse,80);assert.ok(!w.o.crossing)
    const blocked={...moving,...road.pose(s,1.5),v:0}
    advance(blocked,80);assert.ok(!w.o.crossing)
    advance({...reverse,v:3},15);assert.ok(w.o.crossing)
    const hold={...moving,...road.pose(s,0),v:0}
    advance(hold,120);assert.ok(w.o.crossing&&!w.o.walk&&!overlaps(w.o,hold))
    advance(null,145);assert.equal(w.o.yielding,false)
  })
}
