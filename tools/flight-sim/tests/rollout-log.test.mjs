import test from 'node:test'
import assert from 'node:assert/strict'
import {createFlight,step,continueTaxi} from '../src/sim/flight.js'
import {readRollout,stages} from '../src/sim/rollout-log.js'
import {flightLogger,restoreHistory} from '../src/ui/preferences.js'

for(const model of ['b748','a380'])for(const crosswind of [3,-3]){
  test(model+' event order follows wind '+crosswind+' and survives taxi, storage and restart',()=>{
    const a=createFlight('final',{model,crosswind,auto:true,wet:crosswind<0})
    for(let i=0;i<18000&&!a.ended;i++)step(a)
    assert.equal(a.ended,'着陆完成')
    const rows=a.rolloutLog.rows,ids=rows.map(row=>row[0])
    assert.equal(ids[0],0)
    assert.equal(ids.at(-1),10)
    assert.equal(rows.at(-1)[3],0)
    assert.equal(ids.indexOf(2)<ids.indexOf(3),crosswind>0)
    assert.ok(ids.includes(2)&&ids.includes(3)&&ids.includes(4))
    assert.equal(rows.find(r=>r[0]===4)[1],Math.round((a.ground.noseTime-a.touch.time)*100))
    assert.equal(ids.includes(7),false)
    assert.deepEqual(readRollout(rows),rows)
    const logs=[],save=flightLogger(logs,()=>{})
    save(a)
    continueTaxi(a)
    for(let i=0;i<120;i++)step(a)
    save(a)
    assert.deepEqual(restoreHistory(JSON.parse(JSON.stringify(logs)))[0].rollout,rows)
    assert.ok(!createFlight('takeoff').rolloutLog)
  })
}

test('invalid event ids, order, repeated events or out of range data preserve legacy summaries',()=>{
  const start=[0,0,0,150]
  for(const rows of [null,[],[start,start],[start,[stages.length,1,30,70]],[start,[4,-1,0,100]],
    [start,[4,10,1,Infinity]],[start,[4,1,0,'0']],[start,[4,1,1,-1]],[[4,3,3,3]]]){
    const [log]=restoreHistory([{name:'巡航',details:'摘要',rollout:rows}])
    assert.equal(log.details,'摘要')
    assert.equal(log.rollout,undefined)
  }
})
