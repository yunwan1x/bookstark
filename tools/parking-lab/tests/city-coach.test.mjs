import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {fleet} from '../src/vehicles/fleet.js'
import {routeBook} from '../src/scenes/city/book.js'
import {createCity} from '../src/scenes/city/city-sim.js'
import {coachCard} from '../src/scenes/city/coach-card.js'
import {coachVoice} from '../src/scenes/city/coach-voice.js'
import {guideDriver,note,scoreTrip} from '../src/scenes/city/coach.js'
import {start,step,requestLane} from '../src/scenes/city/drive.js'
import {list} from '../src/scenes/city/route.js'

const car=fleet.find(c=>c.id==='sealdmi')
const recording=ext=>readFileSync(new URL('../assets/audio/city-coach.'+ext,import.meta.url))
const cues=JSON.parse(recording('json'))
const recap=q=>routeBook('recap',q,null,'drive')
function at(s,props={}){
  return Object.assign(start(),{s,t:60,v:8},props)
}

test('advance cues follow speed, current hazards and signal state, then expire after three simulated seconds',()=>{
  const q=at(463)
  guideDriver(q)
  assert.equal(q.feedback.voice,'aheadStop')
  assert.equal(q.feedback.distance,49)
  assert.match(coachCard(q.feedback),/data-sign="S0".*提前提醒/)
  q.t+=2.99
  guideDriver(q)
  assert.equal(q.feedback.level,'warn')
  q.t+=.02
  guideDriver(q)
  assert.equal(q.feedback,null)
  q.t+=2
  note(q,'stopSign',true,'支路停车','')
  assert.equal(q.feedback.level,'ok')
  assert.equal(q.feedback.voice,'okStop')
  assert.equal(q.notices,0)
  for(const [s,props,want] of [
    [463,{v:3},undefined],[775,{starts:{ped:59}},'walk'],
    [775,{crossing:false,starts:{ped:59}},undefined],
    [1024,{peak:false},undefined],[1024,{},'busTime'],
    [1595,{},'variable'],[1595,{leftOnly:false},undefined],
    [1795,{},'light'],[1795,{starts:{centre:16}},undefined],
    [1300,{starts:{queue:37}},'grid'],[1300,{starts:{queue:25}},'gridAhead']
  ]){
    const state=at(s,props)
    guideDriver(state)
    assert.equal(state.feedback?.voice,want,String(s))
  }
})

test('a brake intervention preempts the sign, with a bounded queue and no second charge for held controls',()=>{
  const q=at(124)
  requestLane(q,1)
  assert.equal(q.feedback.sign,'S4')
  assert.match(coachCard(q.feedback),/操作已阻止/)
  q.t+=.3
  note(q,'following',false,'跟车间距','','brake')
  assert.equal(q.feedback.voice,'follow')
  assert.equal(q.pending.voice,'noEntry')
  q.t+=3
  guideDriver(q)
  assert.equal(q.feedback.voice,'noEntry')
  assert.equal(q.pending,null)
  q.t+=5
  guideDriver(q)
  requestLane(q,1)
  requestLane(q,1)
  assert.equal(q.feedback.voice,'noEntry')
  assert.equal(q.notices,2)
  assert.deepEqual(scoreTrip(q),{losses:{brake:8,rule:5,skill:0},score:87,demo:false})
  assert.match(recap(q),/−5 分/)
})

test('blocked lane changes include the matching road icon, sign or line and spoken cue',()=>{
  for(const [s,to,side,sign] of [
    [110,0,1,'S4'],[243,0,0,'S3'],[350,0,1,'S48'],[971,1,1,'M12'],
    [1100,0,1,'S76'],[1510,1,0,'M10'],[1760,0,1,'M27'],[2028,0,0,'M7'],
    [3132,1,1,'S191'],[3956,1,0,'M4'],[4642,0,0,'M11'],[4720,0,0,'S29'],[5700,0,0,'M25']
  ]){
    const q=at(s,{to,from:to,lane:to})
    requestLane(q,side)
    assert.equal(q.feedback.sign,sign)
    assert.equal(q.events[0].sign,sign)
    assert.ok(cues[q.feedback.voice])
    assert.match(coachCard(q.feedback),sign[0]==='M'?/<svg /:/<canvas /)
    assert.equal(q.to,to)
  }
  const q=at(3140)
  requestLane(q,1)
  assert.equal(q.to,1,'a normal move right is permitted before the emergency lane')
  assert.equal(q.notices,0)
  note(q,'临近路口',false,'实线变道','','block')
  note(q,'solid',false,'实线变道','')
  assert.equal(q.notices,1,'the same line may be reached by different control modes')
})

test('the recorded speed limit stays with each event, even when looking back from the expressway',()=>{
  const q=at(38,{v:12})
  note(q,'speed',false,'超速','')
  assert.equal(q.feedback.speed,30)
  q.t+=20
  q.s=250
  guideDriver(q)
  note(q,'speed',false,'超速','')
  assert.equal(q.notices,1)
  q.t+=20
  q.s=2703
  q.v=25
  q.speedZone++
  guideDriver(q)
  note(q,'speed',false,'超速','')
  assert.deepEqual(q.events.map(e=>e.limit),[30,80])
  assert.match(recap(q),/coachLimit">30<.*coachLimit">80</)
  assert.match(q.feedback.text,/90.*80 km\/h/)
  assert.equal(scoreTrip(q).score,90)
})

test('the school, yellow box, speed floor, no-stopping and short-stay areas are conditional',()=>{
  const sim=createCity(car)
  sim.city.s=710
  sim.horn()
  assert.equal(sim.city.notices,0)
  sim.city.s=746
  sim.tick(.1)
  assert.equal(sim.city.notices,1,'holding the horn across the sign is also detected')
  sim.horn(false)
  sim.horn()
  assert.equal(sim.city.feedback.voice,'noHorn')
  assert.equal(sim.city.notices,1)
  sim.reset()
  sim.city.s=746
  sim.tick(.1)
  assert.equal(sim.city.notices,0,'a new drive does not inherit the held key')
  for(const [s,seconds,id,present] of [
    [2810,3,'minimum',false],[2810,6,'minimum',true],
    [1330,4,'gridStop',false],[1350,2,'gridStop',true],
    [5850,1,'kerb',false],[5850,2,'kerb',true],
    [6355,16,'longPark',false],[6355,21,'longPark',true]
  ]){
    const q=at(s,{v:0,brake:true})
    for(let i=0;i<60*seconds;i++)step(q)
    assert.equal(q.events.some(e=>e.id===id&&!e.ok),present,id+' after '+seconds+'s')
  }
})

test('an uninterrupted assessment scores actual interventions, suppresses coaching and unlocks practice on arrival',()=>{
  const sim=createCity(car)
  sim.begin(true)
  sim.setMode('auto')
  assert.equal(sim.mode,'assist')
  sim.setMode('manual')
  sim.setMode('assist')
  const q=sim.city
  sim.setInput({gas:true})
  sim.tick(9)
  assert.equal(sim.retry(),false)
  assert.equal(sim.city,q)
  assert.doesNotMatch(recap(q),/data-replay|cityScore/)
  assert.doesNotMatch(routeBook('guide',q,{},'drive'),/data-marker=/)
  assert.ok(q.notices>0)
  while(!q.finish&&q.t<900){
    sim.tick(.1)
    if(q.feedback){
      assert.equal(q.feedback.level,'bad')
      assert.ok(cues[q.feedback.voice],q.feedback.id)
      assert.doesNotMatch(coachCard(q.feedback),/undefined/)
    }
  }
  assert.ok(q.finish)
  assert.equal(q.visited,list.length)
  assert.equal(q.events.some(e=>e.id==='minimum'),false,'matching a moving leader must not trigger a low speed error')
  assert.equal(q.notices,q.events.filter(e=>!e.ok).length)
  const {score,losses,demo}=scoreTrip(q)
  assert.equal(demo,false)
  assert.equal(losses.brake,q.protect*8)
  assert.ok(losses.rule&&losses.skill)
  assert.equal(score,0,'penalties cannot take the score below zero')
  assert.match(recap(q),/考核成绩.*data-replay=/)
  assert.ok(sim.retry({t:q.events.find(e=>!e.ok).t}))
  assert.equal(sim.city.exam,false)
  assert.equal(sim.city.feedback,null)
  assert.equal(sim.city.pending,null)
  assert.equal(sim.city.notices,0)
  sim.setMode('auto')
  sim.tick(10)
  sim.setInput({brake:true})
  assert.equal(scoreTrip(sim.city).demo,true)
  assert.match(recap(sim.city),/不计个人总分/)
  sim.reset()
  assert.equal(scoreTrip(sim.city).demo,false)
})

test('the local MP3 cue sheet is ordered, fits its recording and covers the route',()=>{
  const audio=recording('mp3')
  let end=0
  for(const [offset,duration,text] of Object.values(cues)){
    assert.ok(offset>end&&duration>0&&duration<=3&&text.length)
    end=offset+duration
  }
  assert.ok(end<audio.length*8/40000,'the last cue fits the 40 kbps recording')
  const heard=new Set(['on','train','exam'])
  for(const seed of [0,31]){
    const q=start(seed)
    q.v=18
    for(q.s=2;q.s<=6400;q.s+=3){
      q.t+=1/6
      guideDriver(q)
      if(q.feedback){
        assert.ok(cues[q.feedback.voice],q.feedback.title)
        assert.doesNotMatch(coachCard(q.feedback),/undefined/)
        heard.add(q.feedback.voice)
      }
    }
  }
  assert.ok(heard.size>20)
})

test('voice playback cancels late decodes, mute and the active scene without overlapping speech',async t=>{
  const calls=[],doc=new EventTarget()
  globalThis.document=doc
  globalThis.AudioContext=class {
    state='running'
    createBufferSource(){
      return {connect(){},disconnect(){},start(time,s,d){calls.push([s,d])},stop(){calls.push('stop')}}
    }
    async close(){calls.push('closed')}
  }
  t.after(()=>{delete globalThis.document;delete globalThis.AudioContext})
  const loading=Promise.withResolvers()
  doc.getElementById=()=>null
  const voice=coachVoice({load:()=>loading.promise})
  voice.play('train')
  voice.stop()
  loading.resolve({buffer:{},cues})
  const settle=()=>new Promise(resolve=>setImmediate(resolve))
  await settle()
  assert.deepEqual(calls,[])
  voice.play('aheadStop')
  await settle()
  voice.play('speed')
  await settle()
  voice.toggle()
  voice.play('exam')
  await settle()
  assert.deepEqual(calls,[cues.aheadStop.slice(0,2),'stop',cues.speed.slice(0,2),'stop'])
  voice.toggle()
  await settle()
  doc.hidden=true
  doc.dispatchEvent(new Event('visibilitychange'))
  voice.dispose()
  assert.deepEqual(calls.slice(-3),[cues.on.slice(0,2),'stop','closed'])
})

test('a slow first download allows a greeting but never revives a stale driving cue',async t=>{
  let now=0
  t.mock.method(performance,'now',()=>now)
  const heard=[]
  globalThis.document=Object.assign(new EventTarget(),{getElementById(){}})
  globalThis.AudioContext=class {
    state='running'
    createBufferSource(){
      return {connect(){},disconnect(){},start(_,s){heard.push(s)},stop(){}}
    }
    async close(){}
  }
  t.after(()=>{delete globalThis.document;delete globalThis.AudioContext})
  for(const [id,delay] of [['train',2300],['exam',3100],['area',2300],['train',6000]]){
    const loading=Promise.withResolvers()
    const voice=coachVoice({load:()=>loading.promise})
    voice.play(id)
    now+=delay
    loading.resolve({cues,buffer:{}})
    await new Promise(resolve=>setImmediate(resolve))
    voice.dispose()
  }
  assert.deepEqual(heard,[cues.train[0],cues.exam[0]])
})
