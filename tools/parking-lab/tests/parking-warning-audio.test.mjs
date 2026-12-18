import test from 'node:test'
import assert from 'node:assert/strict'
import {radarPeriod,parkingAlertSession,warningVoices} from '../src/controls/obstacle-audio.js'
import {sonarDistance} from '../src/physics/parking-sonar.js'
import {createState,shiftGear,step,nearest} from '../src/physics/motor.js'
import {createHighway} from '../src/scenes/highway/highway-sim.js'
import {driverCars,driverPreferences,restoreDriver} from '../src/controls/drivers.js'
import {makeLayout} from '../src/scenes/garage/layout.js'

const dm=driverCars.find(c=>c.id==='sealdmi')
const box={l:4,w:2}
function transformed(x,z,pose){
  return {x:pose.x+Math.cos(pose.yaw)*x-Math.sin(pose.yaw)*z,
    z:pose.z+Math.sin(pose.yaw)*x+Math.cos(pose.yaw)*z,yaw:pose.yaw}
}
test('车头、车尾的近障测距不把侧墙、反方向、装饰或非泊车挡当作返回',()=>{
  for(const yaw of [0,.83,2.74]){
    const pose={x:1.8,z:2.5,yaw},s={pose,v:0,gap:0}
    const solid=(x,z,w,l)=>({...transformed(x,z,pose),w,l})
    const front=solid(.52,-2.43,.02,.02),rear=solid(-.77,3.12,.07,.08),side=solid(1.07,0,.12,20)
    const l={obstacles:[front,rear,side],decor:[solid(0,-2.02,4,.04)]}
    s.gear='D';assert.ok(Math.abs(sonarDistance(s,l,box)-.42)<1e-7)
    s.gear='R';assert.ok(Math.abs(sonarDistance(s,l,box)-1.08)<1e-7)
    for(const gear of ['P','N']){s.gear=gear;assert.equal(sonarDistance(s,l,box),Infinity)}
    s.gear='D';s.v=16;assert.equal(sonarDistance(s,l,box),Infinity)
    s.v=0;assert.equal(sonarDistance(s,{...l,obstacles:[rear,side]},box),Infinity)
  }
})
test('雷达四档、离开范围、静音、无追赶补响；已碰实物按独立距离解锁后才重响',()=>{
  assert.deepEqual([2,1.15,.75,.31,.22].map(radarPeriod),[Infinity,850,490,280,150])
  let t=0,d=1.5,away=false
  const bands=[],hits=[],a=parkingAlertSession({now:()=>t,radar:(period)=>bands.push([t,period]),impact:(v,l)=>hits.push([v,l]),silence(){}})
  const s={gear:'R',v:0},wall={},other={}
  function tick(v=1){a.update(s,v,()=>d,()=>away)}
  tick();t=840;tick();t=851;tick();assert.deepEqual(bands,[[0,850],[840,850]])
  t=1100;d=.2;tick();assert.deepEqual(bands.at(-1),[1100,150])
  t=3000;tick();assert.equal(bands.length,4,'one fresh observation after low frame rate; no backlog')
  a.contact(wall,.8,.6)
  for(t=3200;t<7500;t+=70){a.contact(wall,.013,.6);tick()}
  assert.deepEqual(hits,[[.8,.6]]);assert.equal(bands.length,4)
  a.contact(other,1.7,.6);tick()
  assert.deepEqual(hits.at(-1),[1.7,.6])
  away=true;t+=400;tick(0);a.contact(wall,1.2,0);tick(0)
  assert.equal(hits.length,2,'do not replay an impact from mute')
  t+=400;a.contact(wall,1.02,.35);assert.deepEqual(hits.at(-1),[1.02,.35])
  s.gear='N';tick();assert.equal(bands.length,4)
})
test('真实车库求解器给出同一墙面的法向撞击速度；持续顶墙不连响、脱开后可再响，动力学不受回调影响',()=>{
  let t=0;const hits=[],a=parkingAlertSession({now:()=>t,radar(){},impact:(v,l)=>hits.push(v),silence(){}})
  const wall={x:0,z:-4,w:26,l:.1,h:2},l={start:{x:0,z:0,yaw:0},obstacles:[wall],walls:[wall],includeMirrors:true}
  const s=createState(l,dm),ref=createState(l,dm);s.gear=ref.gear='D'
  const inp={physicalContact:true,creep:false}
  function drive(sec,cmd){
    for(let i=0;i<Math.ceil(sec*30);i++){
      const controls={...inp,...cmd};step(ref,l,dm,controls,1/30)
      step(s,l,dm,{...controls,onImpact:(o,v)=>a.contact(o,v,1)},1/30)
      t+=1000/30;a.update(s,1,()=>Infinity,o=>nearest(s.pose,l,dm,null,s.wheel,[o])>.06)
    }
  }
  drive(3,{gas:true});assert.equal(hits.length,1);assert.ok(hits[0]>.5&&hits[0]<2)
  assert.deepEqual(s,ref);shiftGear(s,'R',false);shiftGear(ref,'R',false)
  drive(.7,{gas:true});drive(.7,{brake:true});assert.ok(s.gap>.1);assert.equal(s.v,0)
  shiftGear(s,'D',false);shiftGear(ref,'D',false);drive(2,{gas:true})
  assert.equal(hits.length,2);assert.deepEqual(s,ref)
})
test('实际弯道浅擦由接触法向而非总车速驱动音量',()=>{
  const l=makeLayout(21,dm);l.includeMirrors=true
  const s=createState(l,dm);s.wheel=180
  let first
  for(let i=0;i<240&&!first;i++){
    const speed=Math.abs(s.v)
    step(s,l,dm,{gas:true,physicalContact:true,target:180,held:true,onImpact:(o,normal)=>first??={normal,speed}},1/60)
  }
  assert.ok(first&&first.speed>1.8&&first.normal>0&&first.normal<first.speed*.7,JSON.stringify(first))
})
test('高速只提供首个主车受力事件；同一步 NPC 互撞不会发给主车，更不会覆盖它的声音',()=>{
  const sim=createHighway(dm),e=sim.ego,t=sim.traffic.find(o=>o.id===4),evt=[]
  sim.onPlayerContact=o=>evt.push(o)
  t.s=(e.l+t.l)/2+.35;t.v=13
  const [p,q]=sim.traffic.filter(o=>o!==t&&!o.opposite&&o.lane===1).slice(0,2)
  p.s=e.s+100;q.s=p.s+(p.l+q.l)/2+.95;p.v=30;q.v=8
  sim.tick(.20)
  assert.ok(sim.contactCount>=2);assert.equal(evt.length,1);assert.ok(evt[0].ids.includes(e.id))
  assert.ok(evt[0].closingMps>10);assert.ok(e.v>10)
})
test('音频时钟在无帧期间重复实际 875Hz 音样、不积压；静音、换档、到期与撞击即时撤销',()=>{
  const env=[],osc=[],bufs=[],sources=[],rate=24000
  const param=()=>({setValueAtTime(){},exponentialRampToValueAtTime(v){this.peak??=v}})
  const make=()=>({connect(){},disconnect(){this.detached=true},start(t){this.startTime=t},stop(t){this.stopTime=t}})
  const ac={state:'running',currentTime:4,sampleRate:rate,createGain:()=>{const g={...make(),gain:param()};env.push(g);return g},
    createOscillator:()=>{const o={...make(),frequency:param()};osc.push(o);return o},
    createBuffer:(n,len)=>{const w=new Float32Array(len);const b={getChannelData:()=>w};bufs.push(b);return b},
    createBufferSource:()=>{const n=make();sources.push(n);return n},createBiquadFilter:()=>({...make(),frequency:{},Q:{}})}
  const v=warningVoices(ac,{})
  v.radar(850,.65)
  const far=sources[0],wave=far.buffer.getChannelData(0)
  assert.ok(far.loop);assert.equal(wave.length,20400);assert.equal(far.stopTime,10)
  let crossings=0
  for(let i=1;i<rate*.024;i++)if(wave[i-1]<=0&&wave[i]>0)crossings++
  assert.ok(crossings===21||crossings===22);assert.ok(wave.slice(rate*.075).every(n=>n===0))
  ac.currentTime=7.93;v.radar(850,.65)
  assert.equal(sources.length,1,'4 s without JS must not start a late second oscillator')
  assert.equal(far.stopTime,13.93,'fresh real observation renews bounded audio-time lease')
  ac.currentTime=7.95;v.radar(150,.35)
  assert.ok(far.detached);assert.equal(sources[1].buffer.getChannelData(0).length,3600)
  assert.equal(sources[1].startTime,7.95,'no catch-up queue')
  v.silence('radar');assert.ok(sources[1].detached)
  v.radar(280,.65);ac.currentTime+=7;v.radar(280,.65)
  assert.ok(sources[2].detached&&sources[3].startTime===ac.currentTime,'only one current-band restart after timeout')
  v.impact(.45,.65);assert.ok(sources[3].detached);const light=env.at(-1).gain.peak
  v.impact(12,.65);assert.ok(env.at(-1).gain.peak>light*2)
  const n=osc.length;v.impact(1,0);v.radar(150,0);assert.equal(osc.length,n)
  v.silence();assert.ok(env.every(o=>o.detached))
})
test('独立音量保存静音值，历史未设置的配置仍使用运行时默认值',()=>{
  assert.equal(restoreDriver(driverPreferences(dm,{warningVolume:0},{})).settings.warningVolume,0)
  assert.equal(restoreDriver({warningVolume:215}).settings.warningVolume,100)
  assert.equal(restoreDriver({warningVolume:'broken'}).settings.warningVolume,undefined)
})
