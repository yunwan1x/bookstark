import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {driverCars} from '../src/controls/drivers.js'
import {makeLayout} from '../src/scenes/garage/layout.js'
import {createState,nearest,step} from '../src/physics/motor.js'
import {newAttempt,evaluateTrial,observeTrial,resultText} from '../src/training/training.js'

const source=readFileSync(new URL('../src/main.js',import.meta.url),'utf8')
const part=(a,b)=>source.slice(source.indexOf('function '+a+'('),source.indexOf('function '+b+'('))
const car=driverCars.find(c=>c.id==='su7')
const input={physicalContact:true,gas:true,realistic:true,held:true,creep:true}
function session(layout){
  const noop=()=>{}
  const ui={car,layout,occupant:null,film:null,cfg:{exam:true},selectedSignals:()=>0,
    parkAlerts:{reset:noop},impactHUD:{reset:noop},halt:noop,refresh:noop,close:noop,
    record:reset=>assert.equal(reset,true),examScore:{count:0,right:0},trial:newAttempt('独立练习'),
    newAttempt,observeTrial,evaluateTrial,nearest,setObstacle:noop}
  runInNewContext(part('submitTrial','syncTrial')+part('beginSegment','takeover'),ui)
  return ui
}

test('a replay takeover after a glancing collision grades only the new segment',()=>{
  const layout={...makeLayout(2,car),includeMirrors:true}
  for(const [turn,dt,n] of [[-1,1/30,137],[.5,.28,7]]){
    const ui=session(layout),point={...createState(layout,car),gear:'D',wheel:turn*car.lock}
    for(let i=0;i<n;i++)step(point,layout,car,input,dt)
    assert.ok(point.hit&&point.gap>.001)
    observeTrial(ui.trial,point,n*dt,true)
    const previous=ui.trial
    ui.beginSegment(point)
    assert.equal(ui.s.hit,false)
    assert.equal(ui.s.contact,undefined)
    assert.equal(ui.trial.first,null)
    assert.ok(previous.first&&point.hit)
    assert.match(resultText(ui.trial,ui.s,car,layout.target),/本次无接触/)
    observeTrial(ui.trial,{hit:true,contact:{name:'墙',part:'车尾'}},1.5,true)
    assert.match(resultText(ui.trial,ui.s,car,layout.target),/1.50 秒 车尾碰到墙/)
  }
})

test('a restart still pressed against a wall starts with a real contact',()=>{
  const wall={x:0,z:-car.l/2-.35,w:10,l:.2,name:'墙'}
  const layout={start:{x:0,z:0,yaw:0},walls:[wall],obstacles:[wall]}
  const ui=session(layout),point={...createState(layout,car),gear:'D'}
  step(point,layout,car,input,2)
  assert.ok(point.hit&&point.rigid.still)
  ui.beginSegment(point)
  assert.equal(ui.s.hit,true)
  assert.equal(ui.trial.first.name,'墙')
  assert.equal(ui.trial.first.time,0)
})

test('submitting twice counts one attempt and neither assisted nor restarted segments affect exam scores',()=>{
  const layout=makeLayout(1,car),ui=session(layout)
  ui.s={...createState(layout,car),gear:'P',pose:layout.target}
  ui.s.gap=nearest(ui.s.pose,layout,car)
  for(const [hit,assisted,count,right] of [[true,false,1,0],[false,true,1,0],[false,false,2,1]]){
    ui.trial=newAttempt('独立练习')
    ui.trial.assisted=assisted
    observeTrial(ui.trial,{hit},.5,true)
    ui.submitTrial();ui.submitTrial()
    assert.deepEqual(ui.examScore,{count,right})
  }
  ui.beginSegment(ui.s)
  observeTrial(ui.trial,{hit:false},1,true)
  ui.submitTrial()
  assert.deepEqual(ui.examScore,{count:2,right:1})
})
