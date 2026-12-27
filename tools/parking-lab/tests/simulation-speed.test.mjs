import {test} from 'node:test'
import assert from 'node:assert/strict'
import {roadNetwork,makeNetwork} from '../src/scenes/free/network.js'
import {circuit,motorway,sample} from '../src/scenes/free/traffic-path.js'
import {vehicle,flowStep} from '../src/scenes/free/traffic-flow.js'
import {routeTo} from '../src/scenes/free/navigation.js'
import {addExpress} from '../src/scenes/free/express.js'
import {freeLayout} from '../src/scenes/free/journey.js'
import {createState} from '../src/physics/motor.js'
import {driverCars} from '../src/controls/drivers.js'

const car=(route,s,id=7)=>vehicle(id,route,s,'car',()=>.5)
function block(){
  const net=roadNetwork()
  const road=net.add('block','a','b',[[0,0],[0,-1500]])
  const light={road,lamp:0,stopBars:[{s:6,dir:1}]}
  const route=circuit(net,['block','-block'],false,[light])
  return {road,light,route}
}

test('cached neighbourhood follows live cars across a grid line and roster edits',()=>{
  const {route}=block()
  const run=extra=>{
    const row=[car(route,185),car(route,195,8)]
    for(let i=0;i<extra;i++)row.push(car(route,380+i*25,20+i))
    const ego=row[0],trace=[]
    for(let k=0;k<64;k++){
      if(k===14)row[1]=car(route,ego.s+8,72)
      if(k===21)row[1]=car(route,ego.s+7,73)
      if(k===28)row.splice(1,1)
      if(k===42)row.push(car(route,ego.s+10,74))
      if(k===48)row.reverse()
      flowStep(row,[],[],k/30,1/30)
      trace.push([ego.s,ego.v,ego.aim,ego.brake,ego.near.map(o=>o.id)])
    }
    return trace
  }
  const expected=run(0)
  assert.ok(expected[0][0]<192&&expected.at(-1)[0]>192)
  assert.deepEqual(expected[14].at(-1),[72])
  assert.deepEqual(expected[28].at(-1),[])
  assert.deepEqual(expected.at(-1).at(-1),[74])
  assert.deepEqual(run(36),expected)
})

test('freeway keeps the 185 m headway horizon with sparse and dense external traffic',()=>{
  const route=circuit(makeNetwork(addExpress),motorway,false,[])
  const run=count=>{
    const v=car(route,510)
    const stopped={...v.body,x:v.x+184*v.fx,z:v.z+184*v.fz,v:0,external:true}
    const others=[stopped]
    for(let i=1;i<count;i++)others.push({...stopped,z:stopped.z+500+i})
    flowStep([],[[v]],others,0,.03)
    return v.clear
  }
  const margin=run(1)
  assert.ok(margin>170&&margin<184)
  assert.equal(run(24),margin)
  assert.equal(run(25),margin)
})

test('freeway ordering is stable for ties and repaired after station zero',()=>{
  const route=circuit(makeNetwork(addExpress),motorway,false,[])
  const a=car(route,514,8),b=car(route,514,7),lap=car(route,route.length-.2,9)
  const row=[lap,a,b]
  flowStep([],[row],[],0,.05)
  assert.deepEqual(row.map(v=>v.id),[8,7,9])
  assert.ok(lap.s<3)
  flowStep([],[row],[],.05,.05)
  assert.deepEqual(row.map(v=>v.id),[9,8,7])
})

test('sampling across legs, reverse travel and a wrap does not leak a previous pose',()=>{
  const {road,route}=block()
  const v=car(route,220),q={},prior=sample(v,220)
  for(const s of [4,800,1499.9,1500,1500.1,1700,2999,3000,201,-5]){
    const actual=sample(v,s,q),expected=sample(v,s)
    assert.equal(actual,q)
    for(const key of Object.keys(expected))assert.equal(actual[key],expected[key])
    assert.equal(actual.bankAngle||0,expected.bankAngle||0)
    const station=(s+route.length)%route.length
    assert.equal(route.legAt(station,v.leg),route.legAt(station))
    v.leg=route.legAt(station)
  }
  assert.deepEqual(sample(v,220),prior)
  assert.notEqual(road.pose(42),road.pose(42))
})

test('signal horizon covers the next lap and reads live lamp changes',()=>{
  const {route,light}=block()
  const red=car(route,route.length-18)
  flowStep([red],[],[],0,1/30)
  assert.ok(red.clear>16&&red.clear<24)
  light.lamp=2
  const green=car(route,route.length-18)
  flowStep([green],[],[],1,1/30)
  assert.equal(green.clear,Infinity)
})

test('equal route costs keep the original fork preference and exact path distances',()=>{
  const net=roadNetwork()
  const add=(id,a,b,p)=>net.add(id,a,b,p,{oneWay:true,name:id})
  const road=add('entry','a','b',[[0,80],[0,0]])
  add('left','b','c',[[0,0],[-30,-40],[0,-80]])
  add('right','b','c',[[0,0],[30,-40],[0,-80]])
  add('exit','c','d',[[0,-80],[0,-140]])
  const target={roadId:'exit',s:30,key:'end',label:'target',offset:0}
  const result=routeTo(net,{road,s:30,yaw:0,offset:1},0,target)
  assert.deepEqual(result.path.map(p=>[p.road.id,p.length]),[['entry',50],['left',100],['exit',30]])
  assert.equal(result.total,180)
  assert.equal(result.turn,'左转')
})

test('driver and walker query current occupancy at their own positions and floor',()=>{
  const spec=driverCars[0]
  const layout=freeLayout(spec,false,[],{getItem:()=>'{"seed":24}'})
  const s=createState(layout,spec)
  const slot=layout.net.bays.find(b=>b.road.id==='shops'&&!b.fixed&&!b.reserved)
  const car=slot.car,at=(x,walking=false,y=car.y)=>layout.contacts({x,z:car.z,y},[],walking).includes(car)
  for(const busy of [true,false,true]){
    slot.busy=busy
    layout.advance(s,1/30)
    assert.equal(at(car.x),busy)
    assert.equal(at(car.x,true),busy)
    assert.equal(at(car.x+14+car.l-.001),busy)
    assert.equal(at(car.x+14+car.l+.001),false)
    assert.equal(at(car.x+14,true),false)
    assert.equal(at(car.x,true,car.y+4),false)
  }
})
