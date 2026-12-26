import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {registerHooks} from 'node:module'
import {credits,trafficFleet,fleet} from '../src/vehicles/fleet.js'
import {trafficModel} from '../src/scenes/highway/highway-sim.js'
import {createCity} from '../src/scenes/city/city-sim.js'
import {actorState,start,step} from '../src/scenes/city/drive.js'
import {vehicleStream} from '../src/scenes/city/flow.js'
import {pose,list,signals,LEN,crossStop,refuge,edge,far} from '../src/scenes/city/route.js'
import {track,trackPoint,trackCentre,trackRun,footway,crossing,roadside} from '../src/scenes/city/cycleway.js'
import {cycleFlow,cycleAspect} from '../src/scenes/city/cycle-flow.js'
import {forecourts,lotMid} from '../src/scenes/city/lots.js'
import {lightTime,protectedLeft,clearance,throughTime,stagingTime,stagingLine} from '../src/scenes/city/platoon.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hooks=registerHooks({resolve(name,ctx,next){
  const result=next(name==='three'?vendor:name,ctx)
  if(name==='three'||ctx.parentURL===vendor)result.format='module'
  return result
}})
const T=await import('three')
const {makeHighwayTraffic}=await import('../src/scenes/highway/highway-traffic.js')
const {registerMesh,localCars}=await import('../src/vehicles/mod-mesh.js')
const {cityVisibility}=await import('../src/scenes/city/visibility.js')
const {city}=await import('../src/scenes/city/scenery.js')
const {skylinePlan,separate}=await import('../src/scenes/city/skyline.js')
const {plates}=await import('../src/scenes/city/signs.js')
const {aspects,turnLights,redSeconds}=await import('../src/scenes/city/signals.js')
const {walkers,passengers,pathWalkers}=await import('../src/scenes/city/traffic.js')
const {busWheels}=await import('../src/scenes/city/bus.js')
const {cycles}=await import('../src/scenes/city/cycles.js')
const {pedestrians}=await import('../src/scenes/city/pedestrians.js')
hooks.deregister()
for(const id of Object.keys(credits)){
  const bytes=readFileSync(new URL('../mods/'+id+'.bin',import.meta.url))
  registerMesh(id,Uint8Array.from(bytes).buffer)
}

test('a city car keeps its model, paint and plate through the distance transition',t=>{
  const flow=makeHighwayTraffic()
  t.after(()=>flow.userData.dispose())
  // A replacement loaded for a player's car need not have the stock
  // vertex layout used by the traffic material.
  const privateModel=new T.Group()
  localCars.set('su7',privateModel)
  t.after(()=>localCars.delete('su7'))
  const sim={city:{},ego:{x:0,z:0},time:0,traffic:[]}
  const byModel=new Map()
  const update=d=>{
    for(const v of sim.traffic){v.z=-d;v.s=d}
    flow.userData.update(sim)
  }
  for(let id=1;id<=trafficFleet.length;id++){
    const base=trafficModel(id)
    if(byModel.has(base.id))continue
    byModel.set(base.id,id)
    sim.traffic.push({id,x:0,type:'car',yaw:0,l:base.l,w:base.w,h:base.h,brake:true,signal:0})
  }
  assert.equal(byModel.size,5)
  sim.traffic.push({id:38,type:'truck',x:0,w:2.5,l:11.8,yaw:0},{id:481,type:'bus',x:0,yaw:0})
  update(26)
  const get=name=>flow.getObjectByName(name)
  for(const [model,id] of byModel){
    const hero=get('Highway car '+id),row=get('City '+model)
    assert.ok(hero?.visible&&row?.isInstancedMesh)
    assert.equal(row.count,1)
    const skin=hero.children[0],geom=row.geometry
    const state=geom.attributes.trafficState
    assert.equal(state.getY(0),1)
    assert.equal(state.getZ(0),skin.material.uniforms.id.value)
    assert.ok(Math.abs(state.getW(0)-.5)<1e-5)
    assert.ok(geom.attributes.position.count>500)
    assert.notEqual(geom,skin.geometry)
    const paint=skin.material.uniforms.paint.value.toArray()
    for(let i=0;i<3;i++)assert.ok(Math.abs(paint[i]-row.instanceColor.array[i])<1e-5)
  }
  assert.equal(get('Truck LOD 2').count,1)
  assert.equal(get('Highway car 481'),undefined)
  update(17)
  for(const [model,id] of byModel){
    assert.equal(get('City '+model).count,0)
    assert.ok(get('Highway car '+id).visible)
  }
  update(88)
  for(const [model,id] of byModel){
    assert.equal(get('City '+model).count,1)
    assert.equal(get('Highway car '+id),undefined)
  }
  assert.equal(flow.children.filter(o=>o.name.startsWith('Car LOD ')&&o.count).length,0)
})

test('signal faces, pedestrian clearance and opposing queues share a single clock',()=>{
  for(const seed of [0,1,8,9])for(const {key} of signals){
    const q=start(seed)
    q.starts[key]=1
    const green=1+lightTime(q,key)
    q.t=green-4
    assert.deepEqual(aspects(q,key).slice(0,2),[0,1])
    q.t=green-2
    assert.deepEqual(aspects(q,key).slice(0,3),[0,0,3])
    q.t=green+.01
    const wait=key==='centre'&&q.leftOnly
    assert.deepEqual(aspects(q,key).slice(0,3),[2,0,3])
    assert.equal(aspects(q,key)[4],wait?0:2)
    if(key==='queue'){
      assert.equal(aspects(q,key)[3],4)
      assert.equal(aspects(q,key)[5],3)
      q.t=green+8.01
      assert.equal(aspects(q,key)[5],4)
    }
    q.t+=protectedLeft(q)
    assert.equal(aspects(q,key)[4],2)
  }
})

test('protected left stages a single car and displays only the last thirty red seconds',()=>{
  const q=start(0,true),key='centre'
  while(q.s<1660&&q.t<300)step(q)
  const green=q.starts[key]+lightTime(q,key)
  const first=q.platoon.find(c=>c.branch==='left'&&c.order===0)
  const second=q.platoon.find(c=>c.branch==='left'&&c.order===1)
  const go=t=>{while(q.t<t)step(q)}
  assert.equal(redSeconds(q,key),null)
  go(green-29.98)
  assert.equal(redSeconds(q,key),30)
  go(green-.6)
  assert.equal(redSeconds(q,key),1)
  assert.deepEqual(turnLights(q),[0,0])
  go(green+.08)
  assert.equal(redSeconds(q,key),null)
  assert.deepEqual(turnLights(q),[0,2])
  go(green+stagingTime-.14)
  assert.ok(Math.abs(first.s-stagingLine)<.02&&first.v===0)
  assert.ok(second.s<1826.01)
  go(green+stagingTime+.22)
  assert.deepEqual(turnLights(q),[2,2])
  assert.ok(first.v>0)
  go(green+protectedLeft(q)-2.5)
  assert.deepEqual(turnLights(q),[1,0])
  assert.equal(aspects(q,key)[4],0)
  go(green+protectedLeft(q)+.1)
  assert.deepEqual(turnLights(q),[0,0])
  assert.equal(aspects(q,key)[4],2)
})

test('apartment buildings and glass towers leave separate footprints beyond the kerbs',()=>{
  const {sites}=skylinePlan()
  const route=sites.filter(a=>a.s>=0&&a.s<=LEN)
  assert.ok(route.filter(a=>a.business).length>=100)
  assert.ok(route.filter(a=>!a.business).length>=150)
  assert.ok(route.filter(a=>a.floors>=50).length>=8)
  for(const [i,a] of sites.entries()){
    for(let j=0;j<i;j++)assert.ok(separate(a,sites[j],5))
    const [u,v,d]=a.axes[0]
    for(let s=Math.max(a.s-185,0);s<=Math.min(a.s+185,LEN);s+=2){
      const p=pose(s,footway(s,a.side))
      const x=p.x-a.p.x,z=p.z-a.p.z
      assert.ok(Math.abs(u*x+v*z)>d+5||Math.abs(v*x-u*z)>a.d/2+5)
    }
  }
})

test('both planted cycleways run outside the ten lanes and turn off before the expressway',()=>{
  assert.equal(edge(1712),16.26)
  assert.ok(far(1712)<-21)
  for(const side of [-1,1]){
    const {begin,end,width,bed}=track
    for(let s=begin;s<=end;s+=.5){
      const x=trackCentre(s,side)
      assert.ok(side*(x-roadside(s,side))>=bed+width/2-.001)
      assert.ok(Math.abs(side*(footway(s,side)-x)-width/2)<.001)
      if(Math.abs(s-crossing.s)<=16)assert.ok(Math.abs(x-trackCentre(crossing.s,side))<.001)
    }
    assert.ok(crossStop(crossing,side)-7.46>side*footway(crossing.s,side))
    for(const dir of [-1,1]){
      let last
      for(let u=begin-trackRun;u<=end+trackRun;u+=.2){
        const cur=trackPoint(u,side,dir*1.19)
        assert.ok(cur.s>1366&&cur.s<2318&&side*(cur.x-roadside(cur.s,side))>3)
        if(last){
          const dist=Math.hypot(cur.s-last.s,cur.x-last.x)
          assert.ok(dist>.14&&dist<.26&&Math.abs(cur.yaw-last.yaw)<.035)
        }
        last=cur
      }
    }
    for(const [s,d] of forecourts)if(d===side&&s>=begin&&s<=end)
      assert.ok(side*(lotMid(s,side)-footway(s,side))>5.9)
  }
})

test('both paths carry opposing mixed traffic and occasional walkers, with deterministic replay',()=>{
  const q={...start(1),s:1660,t:204}
  const bikes=()=>{const rows=[];cycleFlow(q,r=>rows.push(r));return rows}
  const people=[]
  pathWalkers(q,{add(id,s,x){people.push({s,x})}})
  const sample=bikes()
  assert.ok(sample.length>=35&&people.length>1&&people.length<sample.length/3)
  for(const side of [-1,1]){
    assert.ok(people.some(p=>Math.sign(p.x)===side))
    for(const dir of [-1,1]){
      const lane=sample.filter(v=>v.side===side&&v.dir===dir)
      assert.ok(lane.length>=6&&lane.some(v=>!v.kind)&&lane.some(v=>v.kind))
      for(const r of lane){
        const offset=(r.x-trackCentre(r.s,side))*dir
        assert.ok(offset>.5&&offset<2&&Math.cos(r.yaw)*dir>.94)
      }
    }
  }
  for(const {s,x} of people)assert.ok(Math.abs(x-trackCentre(s,Math.sign(x)))<track.width/2)
  q.t+=8
  assert.notDeepEqual(bikes(),sample)
  q.t-=8
  assert.deepEqual(bikes(),sample)
  q.s=2510
  assert.deepEqual(bikes(),[])
})

test('streamed tiles carry all guide entries and switch their lights in place even after a seek',()=>{
  const scene=new T.Group()
  const mats=new Proxy({},{get(object,id){return object[id]??=new T.MeshBasicMaterial({name:id})}})
  const world=city(scene,mats)
  const q=start()
  const tiles=new Set()
  let lit=0
  for(let s=0;s<=LEN;s+=100){
    q.s=s
    world.update(q)
    for(let j=0;j<18;j++)world.update(q)
    assert.ok(world.cache.size<=11)
    assert.equal(scene.children.filter(o=>o.visible).length,7)
    const root=world.cache.get(s).root
    for(const m of root.children){
      const g=m.geometry
      if(m.name==='signs'){
        const uv=g.attributes.uv
        for(let i=0;i<uv.count;i+=4){
          const x=Math.floor(uv.getX(i)*8),y=Math.floor((1-uv.getY(i))*8)
          for(let k=1;k<4;k++){
            assert.equal(Math.floor(uv.getX(i+k)*8),x)
            assert.equal(Math.floor((1-uv.getY(i+k))*8),y)
          }
          tiles.add(y*8+x)
        }
      }
      if(m.name==='rail')assert.equal(g.attributes.level.count,g.attributes.position.count)
      if(!g.boundingSphere)g.computeBoundingSphere()
      assert.ok(Number.isFinite(g.boundingSphere.radius),m.name+' at '+s)
    }
    const signal=signals.find(j=>s<=j.s&&j.s<s+100)
    if(signal){
      const lamps=root.getObjectByName('lamps')
      const uv=lamps.geometry.attributes.uv
      const red=uv.array.slice()
      q.starts[signal.key]=q.t
      q.t+=lightTime(q,signal.key)+.1
      world.update(q)
      assert.notDeepEqual(uv.array,red)
      assert.equal(root.getObjectByName('lamps'),lamps)
      if(signal.key==='centre'){
        const pocket=root.getObjectByName('turnPaint')
        assert.ok(pocket.visible)
        world.update({...q,leftOnly:false})
        assert.ok(!pocket.visible)
      }
      lit++
    }
  }
  assert.equal(lit,signals.length)
  assert.deepEqual(tiles,new Set(Object.values(plates).map(({x,y})=>y*8+x)))
  assert.deepEqual([...world.seen].sort(),list.map(it=>it.key).sort())
  for(const s of [42,1837,3200,1300]){
    world.update({...start(),s})
    for(let i=0;i<4;i++)world.update({...start(),s})
    assert.equal(scene.children.filter(o=>o.visible).length,7)
  }
  world.dispose()
  assert.equal(scene.children.length,0)
  for(const m of Object.values(mats))m.dispose()
})

function overlap(a,b){
  const dx=b.x-a.x,dz=b.z-a.z
  if(Math.abs(dx)>13||Math.abs(dz)>13)return false
  const angle=a.yaw-b.yaw,s=Math.abs(Math.sin(angle)),c=Math.abs(Math.cos(angle))
  for(const [p,q] of [[a,b],[b,a]]){
    const width=Math.abs(dx*Math.cos(p.yaw)+dz*Math.sin(p.yaw))
    const length=Math.abs(dx*Math.sin(p.yaw)-dz*Math.cos(p.yaw))
    if(2*width>=p.w+q.w*c+q.l*s||2*length>=p.l+q.l*c+q.w*s)return false
  }
  return true
}

test('two-way riders stop, clear the turn and cross without jumps on a repeated green',()=>{
  for(const seed of [0,9]){
    const q=start(seed,true),passed=new Set(),waiting=new Set()
    while(q.s<1790&&q.t<410)step(q)
    q.auto=false;q.brake=true
    let prior=new Map(),peak=0
    for(let i=0;i<60*203;i++){
      step(q)
      if(i%6)continue
      const cars=vehicleStream(q).filter(v=>v.crossStreet||Math.abs(v.offset)>6)
      const people=[],now=new Map()
      const crowd={add(id,s,x){people.push({...pose(s,x),l:.52,w:.52})}}
      walkers(q,crowd)
      pathWalkers(q,crowd)
      cycleFlow(q,r=>{
        const p=pose(r.s,r.x),last=prior.get(r.id)
        const bike={...p,yaw:p.yaw+r.yaw,w:.635,l:1.79,s:r.s}
        // The front tyre reaches the line before the saddle. A lamp can
        // change during the 100 ms between samples.
        const dist=(r.s-crossing.s)*r.dir+track.stop+.77
        const lamp=cycleAspect(q,r.side),lane=r.side+'/'+r.dir
        if(r.v===0&&lamp===0&&dist<0)waiting.add(lane)
        if(last){
          assert.ok(Math.hypot(p.x-last.x,p.z-last.z)<.97)
          if(dist>=0&&last.dist<0){
            const time=q.t-.1*dist/(dist-last.dist)
            assert.ok(cycleAspect({...q,t:time},r.side)!==0)
            if(q.rounds.centre)passed.add(lane)
          }
        }else if(prior.size)assert.ok(r.s<q.s-80||r.s>q.s+136)
        for(const v of cars)assert.ok(!overlap(v,bike),'rider and vehicle '+v.id)
        for(const v of people)assert.ok(!overlap(v,bike),'rider and pedestrian')
        for(const v of now.values())assert.ok(!overlap(v,bike),'two riders')
        now.set(r.id,{...bike,dist})
      })
      peak=Math.max(peak,now.size)
      prior=now
    }
    assert.equal(waiting.size,4)
    assert.equal(passed.size,4)
    assert.ok(peak>=75)
  }
})

test('crowded cycle approaches and their articulated riders fit the instance buffers',()=>{
  const scene=new T.Group(),crowd=pedestrians(scene),update=cycles(scene,crowd)
  let peak=0
  for(const seed of [0,1,8,9]){
    const q=start(seed)
    q.s=crossing.s
    q.starts.centre=200
    for(q.t=218;q.t<310;q.t+=1.5){
      crowd.begin()
      update(q)
      walkers(q,crowd)
      pathWalkers(q,crowd)
      crowd.end()
      scene.traverse(o=>{
        if(!o.isInstancedMesh||!o.visible)return
        assert.ok(o.count<=o.instanceMatrix.count)
        if(o.name==='Cycle contact')peak=Math.max(peak,o.count)
        for(let i=0;i<o.count*16;i++)assert.ok(Number.isFinite(o.instanceMatrix.array[i]))
      })
    }
  }
  assert.ok(peak>=90)
})

test('crossing traffic, pedestrians, buses and lorries clear the same intersections',()=>{
  const routes=new Set()
  let lorries=0,waiting=0,peak=0,across=false,yielding=false
  for(const seed of [0,9,31]){
    const q=start(seed,true)
    for(let i=0;i<57000&&!q.finish;i++){
      step(q)
      if(i%12||!(q.s>=730&&q.s<=1100||signals.some(j=>Math.abs(q.s-j.s)<115)))continue
      const vehicles=vehicleStream(q)
      assert.equal(new Set(vehicles.map(v=>v.id)).size,vehicles.length)
      vehicles.push({...pose(q.s,q.off),l:5,w:1.97,id:0})
      peak=Math.max(peak,vehicles.length)
      for(let j=0;j<vehicles.length;j++){
        const v=vehicles[j]
        if(v.type==='bus')routes.add(v.route)
        if(v.type==='truck')lorries++
        if(v.opposite&&v.brake&&v.v<.1)waiting++
        for(let k=0;k<j;k++){
          if(overlap(v,vehicles[k]))assert.fail('vehicle conflict at '+q.s+' between '+v.id+' and '+vehicles[k].id)
        }
      }
      const inspect={add(id,s,x){
        const person={...pose(s,x),w:.52,l:.52}
        for(const v of vehicles){
          if(overlap(v,person))assert.fail('pedestrian '+id+' and '+v.id+' at '+s)
        }
      }}
      walkers(q,inspect)
      const {person}=actorState(q)
      if(person!==null){
        inspect.add(1,refuge.s,person)
        if(person<far(refuge.s)-1)across=true
        if(person< -3&&person> -8){
          const stopped=vehicles.filter(v=>v.opposite&&v.s>811&&v.s<823&&v.brake&&v.v<.1)
          if(stopped.length===2)yielding=true
          assert.ok(stopped.every(v=>v.s-v.l*.5>812))
        }
      }
    }
  }
  assert.ok(lorries&&waiting&&peak>50)
  assert.ok(across&&yielding,'walk to the far pavement with the opposing lanes yielding')
  assert.deepEqual([...routes].sort((a,b)=>a-b),[12,37,126])
})

test('both front bus wheels steer about their hubs and the two existing batches share the same rack',()=>{
  const {tyres,rims,spin}=busWheels(null)
  const inspect=mesh=>{
    const shader={uniforms:{},vertexShader:T.ShaderLib.lambert.vertexShader}
    mesh.material.onBeforeCompile(shader)
    assert.ok(shader.vertexShader.includes('steer*(position.xz-pivot)'))
    return shader.uniforms
  }
  const tire=inspect(tyres),face=inspect(rims)
  assert.equal(tire.frontRack,face.frontRack)
  assert.equal(tire.roll,face.roll)
  const rack=tire.frontRack.value
  for(const turn of [1,-1]){
    spin(32,turn/13.17,turn*Math.PI/2)
    const [a,b,c,d]=rack.toArray()
    assert.ok(Math.abs(a*a+b*b-1)<1e-8&&Math.abs(c*c+d*d-1)<1e-8)
    assert.ok(Math.abs(6.675*(a/b-c/d)-2*1.088)<1e-8)
    assert.ok((Math.abs(d)-Math.abs(b))*turn>0)
    assert.ok(Math.abs(tire.roll.value.y*.493-turn*Math.PI*.544)<1e-8)
  }
  spin(32,0,0)
  assert.deepEqual(rack.toArray(),[1,0,1,0])
})

test('passengers cross open doors, then ride the same bus through its turn',()=>{
  const q=start(0,true),coach=new T.Object3D()
  const used=new Set()
  let turned=false
  for(let frame=0;q.s<1395&&frame<16000;frame++){
    step(q)
    if(q.s<780||frame%3)continue
    for(const v of vehicleStream(q)){
      if(v.type!=='bus'||v.crossStreet||v.route===126)continue
      coach.position.set(v.x,v.y,v.z)
      coach.rotation.set(v.gradeAngle,-v.yaw,v.bankAngle,'YXZ')
      passengers(q,{add(id,s,x,h,yaw,time,walk,wave,glance,frame){
        const p=frame??pose(s,x,h)
        const local=coach.worldToLocal(new T.Vector3(p.x,p.y,p.z))
        if(local.x>.62&&local.x<1.53&&Math.abs(local.z)<5.3){
          assert.ok(v.door>.98,'no overlap with the swinging leaf')
          used.add(v.route+(local.z<0?' board':' alight'))
        }
        if(v.route===37&&v.offset>12&&id===1701){
          assert.ok(Math.abs(local.x-.366)<.001&&Math.abs(local.z+4.555)<.001)
          turned=true
        }
      }},v,coach)
    }
  }
  assert.ok(turned)
  assert.deepEqual(used,new Set(['12 board','12 alight','37 board','37 alight']))
})

test('a missed green releases the waiting cars again, with time to clear and no jumps',()=>{
  const q=start(1,true)
  for(const [key,at,line] of [['queue',1305,1330],['centre',1765,1826],['home',5961,6014]]){
    while(q.s<at&&q.t<1800)step(q)
    assert.ok(q.s>=at)
    q.auto=false;q.brake=true
    const junction=signals.find(j=>j.key===key)
    const poles=[-1,1].flatMap(dir=>[-1,1].map(side=>[
      junction.s+dir*(junction.walk+1.28),side*(crossStop(junction,side)-5.69)
    ]))
    let last=new Map(),amber=false,allRed=false,moving=false,ready=false
    // The longer ten-lane pedestrian clearance is part of every cycle.
    const budget=3*lightTime(q,key)+2*(throughTime(q,key)+clearance)+12
    for(let i=0;i<60*budget;i++){
      step(q)
      if(i%6)continue
      const phase=q.rounds[key]
      const [main,side]=aspects(q,key)
      if(main===1)amber=true
      if(amber&&main===0&&side===0)allRed=true
      const cars=vehicleStream(q)
      if(phase&&side===2&&cars.some(c=>c.crossStreet&&Math.abs(c.offset)<5&&c.v>1))moving=true
      for(const [j,v] of cars.entries()){
        const old=last.get(v.id)
        if(old)assert.ok(Math.hypot(v.x-old.x,v.z-old.z)<2.28,'jump at '+key+' #'+v.id)
        for(let k=0;k<j;k++)assert.ok(!overlap(v,cars[k]),'queue at '+key)
      }
      last=new Map(cars.map(v=>[v.id,v]))
      const people=[]
      walkers(q,{add(id,s,x){
        for(const [a,y] of poles)assert.ok(Math.hypot(a-s,y-x)>.29,'pedestrian signal clearance')
        for(const [a,y] of people)assert.ok(Math.hypot(a-s,y-x)>.44,'footpath clearance')
        people.push([s,x])
      }})
      if(phase?.n===2&&side===2&&q.t>phase.at+2){
        q.auto=true;q.brake=false;ready=true
      }
      if(ready&&main!==2)assert.ok(q.s<=line)
      if(ready&&main===2&&q.v>0)break
    }
    assert.ok(amber&&allRed&&moving&&ready&&q.v>0,key)
    assert.equal(q.rounds[key].n,2)
  }
})

test('the passing hatchback changes lanes after the grid and stays in the same queue',()=>{
  const q=start(0,true)
  let last,signal=false,passed=false
  for(let frame=0;q.s<1825&&frame<20000;frame++){
    step(q)
    if(q.s<1250||frame%6)continue
    const car=vehicleStream(q).find(v=>v.id===12)
    assert.ok(car)
    if(last)assert.ok(Math.hypot(car.x-last.x,car.z-last.z)<1.96)
    if(car.s<1368)assert.equal(car.offset,0)
    if(car.signal===1&&car.offset===0)signal=true
    if(car.s>q.s+5&&car.offset>3.54)passed=true
    last=car
  }
  assert.ok(signal&&passed&&q.merged)
})

test('opposing lanes stay on the viaduct and waiting bridge cars have working brakes',()=>{
  const q=start(16)
  q.s=3890
  const opposite=vehicleStream(q).filter(v=>v.s>=3930&&v.opposite)
  assert.deepEqual(new Set(opposite.map(v=>v.offset)),new Set([-8.41,-4.81]))
  for(const [at,id,key] of [[4748,17,'passing'],[4855,5,'narrow'],[5284,6,'priority']]){
    q.s=at
    const car=()=>vehicleStream(q).find(v=>v.id===id)
    assert.ok(car().brake&&car().v===0)
    q.starts[key]=q.t
    q.t+=2
    assert.ok(!car().brake&&car().v>6)
  }
})

test('manual steering cannot cut through a passing lorry or block the oncoming car in the pullout',()=>{
  for(const [seed,id] of [[0,'sealdmi'],[4,'su7'],[8,'golf']]){
    const sim=createCity(fleet.find(c=>c.id===id),seed)
    for(let i=0;!sim.city.finish&&i<9200;i++){
      if(i%52===0)sim.setMode('manual')
      const dir=((Math.floor(i/52)+seed)%3-1)
      sim.setInput({steer:i%52<12?dir:i%52<18?-dir:0,gas:true,brake:(i+15*seed)%113<8})
      sim.tick(.1)
      for(const v of sim.traffic)if(overlap(v,sim.ego))assert.fail('driver and '+v.id+' at '+sim.ego.s)
    }
    assert.ok(sim.city.finish)
  }
})

test('mirrors and forward cameras never overwrite the instance buffer used by the sun pass',()=>{
  const road=new T.Group(),camera=new T.PerspectiveCamera(65,1,.1,75)
  const geometry=new T.BoxGeometry(1,1,1)
  const states=new T.InstancedBufferAttribute(new Float32Array(3*4),4)
  geometry.setAttribute('trafficState',states)
  const batch=new T.InstancedMesh(geometry,new T.MeshBasicMaterial(),3)
  road.add(batch)
  road.position.x=-3010
  for(let i=0;i<3;i++){
    batch.setMatrixAt(i,new T.Matrix4().makeTranslation(3010,0,[16,-13,24][i]))
    batch.setColorAt(i,new T.Color([0xff0000,0x00ff00,0x0000ff][i]))
    states.setXYZW(i,0,1,17+i,0)
  }
  road.updateMatrixWorld()
  const view=cityVisibility(road,[])
  const all=batch.instanceMatrix.array.slice()
  const slots=[]
  for(let i=0;i<4;i++){
    camera.rotation.y=i%2?Math.PI:0
    view.begin(camera,i%2)
    const draw=road.children.find(o=>o.visible)
    assert.notEqual(draw,batch)
    if(i<2)slots.push(draw)
    assert.equal(draw,slots[i%2])
    if(i>0){
      assert.notEqual(slots[0].instanceMatrix,slots[1].instanceMatrix)
      assert.equal(slots[0].geometry.attributes.trafficState.getZ(0),18)
      assert.equal(slots[1].geometry.attributes.trafficState.getZ(0),17)
    }
    assert.equal(draw.count,i%2?2:1)
    assert.equal(draw.geometry.attributes.trafficState.getZ(0),i%2?17:18)
    assert.equal(draw.instanceColor.getY(0),i%2?0:1)
    assert.notEqual(draw.geometry.attributes.trafficState,states)
    assert.equal(draw.geometry.attributes.position,geometry.attributes.position)
    assert.deepEqual(batch.instanceMatrix.array,all)
    view.end()
    assert.ok(batch.visible&&!draw.visible)
    assert.equal(batch.count,3)
  }
  // With an extra projector, the first lens must keep all three casters.
  // Three reads them before onBeforeRender limits colour to the first slot.
  camera.rotation.y=0
  batch.castShadow=true
  const first=slots[0]
  view.begin(camera,0,true)
  assert.ok(!batch.visible&&first.visible&&first.castShadow)
  assert.equal(first.count,3)
  first.onBeforeRender()
  assert.equal(first.count,1)
  assert.equal(first.geometry.attributes.trafficState.getZ(0),18)
  view.end()
  assert.ok(batch.visible&&!first.visible)
  assert.deepEqual(batch.instanceMatrix.array,all)
  // This light sees only the caster at z=16 behind the camera. Keep it in
  // the depth buffer, but leave the one at z=24 out of both projections.
  const sun=new T.DirectionalLight()
  sun.position.set(0,12,16)
  sun.target.position.set(0,0,16)
  view.begin(camera,0,true,sun)
  assert.equal(first.count,2)
  assert.equal(first.geometry.attributes.trafficState.getZ(1),17)
  first.onBeforeRender()
  assert.equal(first.count,1)
  view.end()
  view.begin(camera,0)
  assert.ok(first.visible&&!first.castShadow)
  assert.equal(first.count,1)
  view.dispose()
  assert.equal(batch.count,3)
  assert.deepEqual(road.children,[batch])
  geometry.dispose();batch.material.dispose();batch.dispose()
})
