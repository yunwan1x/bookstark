import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {collisionPresentation,collisionSession,parkingSide,roadSide} from '../src/ui/collision-warning.js'
import {createState,step,shiftGear,nearest} from '../src/physics/motor.js'
import {createHighway} from '../src/scenes/highway/highway-sim.js'
import {driverCars} from '../src/controls/drivers.js'
import {makeLayout} from '../src/scenes/garage/layout.js'
const dm=driverCars.find(c=>c.id==='sealdmi')
const su=driverCars.find(c=>c.id==='su7')
const file=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8')

test('同一接触保持、跨帧不闪；强弱取法向速度，离开可再报，短撞有阅读时间',()=>{
  let t=10,w=collisionSession(()=>t)
  assert.equal(w.read(),null)
  const a={},b={}
  w.enter(a,.7,'右后视镜','立柱','right');assert.equal(w.generation,1)
  for(t=40;t<2400;t+=25){w.enter(a,.10,'右侧车身','立柱','right');assert.equal(w.generation,1)}
  assert.equal(w.read().part,'右后视镜');assert.equal(w.read().strong,false)
  w.enter(a,1.8,'右前角','立柱','front-right')
  assert.equal(w.read().strong,true);assert.equal(w.generation,1,'stronger same contact does not pulse again')
  w.enter(b,.2,'车头','墙面','front');assert.equal(w.read().key,a)
  w.leave(a);t+=2200;assert.equal(w.read().key,b,'other held surface survives')
  w.leave(b);t+=450;assert.equal(w.read(),null)
  w.enter(a,1.21,'车尾','墙面','rear');w.leave(a);assert.equal(w.generation,2)
  t+=1000;assert.equal(w.read().strong,true)
  t+=1200;assert.equal(w.read(),null)
  w.reset();assert.equal(w.generation,0);assert.equal(w.read(),null)
})
test('本帧直接高亮，慢软件帧至少看见亮边再到常亮；快速帧不拖长，减少动态始终不闪',()=>{
  const d=collisionPresentation(),a={key:'wall'}
  assert.equal(d.frame(a,1,0,false),a);assert.equal(d.phase,'impact')
  for(let i=0;i<8;i++)d.frame(a,1,0,false)
  assert.equal(d.phase,'impact','repeat draws are not new presented opportunities')
  assert.equal(d.frame(null,1,3700,false),a);assert.equal(d.phase,'impact')
  assert.equal(d.frame(null,1,5600,false),a);assert.equal(d.phase,'steady')
  assert.equal(d.frame(null,1,7300,false),null)
  d.frame(a,2,7500,false)
  for(let i=1;i<=11;i++)d.frame(a,2,7500+16*i,false)
  assert.equal(d.phase,'impact')
  d.frame(a,2,7692,false);assert.equal(d.phase,'steady')
  d.frame(a,3,8000,true);assert.equal(d.phase,'steady')
  d.frame(a,3,8032,false);assert.equal(d.phase,'steady','changing preference must not replay a held hit')
  d.reset();assert.equal(d.frame(null,0,8048,false),null)
})
test('同一 360ms 门限内 16 个不同物体/方位：文字立即更新，新边不继承亮相、无延迟补闪',()=>{
  let t=0
  const s=collisionSession(()=>t),d=collisionPresentation()
  const directions=['front-left','rear-right','front','left','rear-left','front-right','rear','right']
  for(let i=0;i<16;i++){
    t=i*20;const side=directions[i%8],label='障碍 '+i
    s.enter('surface'+i,1.5,'',label,side)
    const item=d.frame(s.read(),s.generation,t,false)
    assert.equal(item.side,side);assert.equal(item.name,label);assert.equal(s.generation,1)
    assert.equal(d.phase,i===0?'impact':'steady');assert.equal(d.snap,i>0)
    s.leave('surface'+i)
  }
  t=390;d.frame(s.read(),s.generation,t,false);assert.equal(d.phase,'steady')
  assert.equal(s.generation,1,'time alone cannot release a suppressed pulse')
  t=420;s.enter('new',1.8,'','新障碍','front')
  assert.equal(s.generation,2);d.frame(s.read(),s.generation,t,false);assert.equal(d.phase,'impact');assert.equal(d.snap,false)
})
test('八向取真实部件/本车坐标；后视镜不是后保险杠，资料不足不猜',()=>{
  assert.deepEqual(['车头','车尾','右后视镜','左后视镜','左后轮','右前角','未识别'].map(parkingSide),
    ['front','rear','right','left','rear-left','front-right','unknown'])
  assert.deepEqual([[1,.04],[-.95,.7],[.1,-1],[.9,-.95],[0,0],[undefined,undefined]].map(p=>roadSide(...p)),
    ['front','rear-right','left','front-left','unknown','unknown'])
})
test('车库实物、室外斜擦、驻车转胎触碰：仅物理裁决产生视觉事件；镜头、静音、预报未参与',()=>{
  const near={x:0,z:-(dm.l/2+.07),w:20,l:.05,h:2,name:'车库墙面'}
  const layout={obstacles:[near],includeMirrors:true,start:{x:0,z:0,yaw:0}}
  let t=0,events=[],w=collisionSession(()=>t)
  const st={...createState(layout,dm),gear:'D'}
  const drive=(seconds,cmd)=>{for(let i=0;i<seconds*60;i++){
    step(st,layout,dm,{physicalContact:true,creep:false,...cmd,onImpact(o,v,hit){
      events.push([v,hit.part,hit.name]);w.enter(o,v,hit.part,hit.name,parkingSide(hit.part))
    }},1/60)
    w.prune(o=>nearest(st.pose,layout,dm,null,st.wheel,[o])>.06);t+=1000/60
  }}
  drive(.2,{});assert.equal(w.read(),null,'proximity alone is not collision')
  drive(2,{gas:true});assert.ok(events.length>0)
  assert.equal(w.generation,1);assert.equal(w.read().side,'front');assert.equal(w.read().name,'车库墙面')
  assert.equal(st.gear,'D')
  shiftGear(st,'R',false);drive(.8,{gas:true});drive(.8,{brake:true})
  assert.ok(st.gap>.06);shiftGear(st,'D',false);drive(2,{gas:true});assert.equal(w.generation,2)
  const outside=makeLayout(21,dm);outside.includeMirrors=true
  const s=createState(outside,dm);s.wheel=180
  let first
  for(let i=0;i<240&&!first;i++)step(s,outside,dm,{physicalContact:true,target:180,held:true,gas:true,onImpact:(o,v,h)=>first??={v,h}},1/60)
  assert.ok(first.v>0&&first.v<1.2,JSON.stringify(first))
  assert.notEqual(parkingSide(first.h.part),'unknown');assert.ok(first.h.name)
  const ob={x:1.15,z:-1.82,w:.25,l:.25,h:.3,name:'矮桩'}
  const lot={start:{x:0,z:0,yaw:0},obstacles:[ob]},parked={...createState(lot,su),gear:'P'}
  let tyre
  for(let i=0;i<90&&!tyre;i++)step(parked,lot,su,{physicalContact:true,steering:1,onSteerTouch:(o,v,h)=>tyre={o,v,h}},1/60)
  assert.equal(tyre?.h.part,'右前轮');assert.equal(tyre.v,0);assert.equal(parked.v,0);assert.equal(parked.gear,'P')
})
test('高速接触点相对主车而非 NPC 顺序；首撞、脱离回调与真实车体一致',()=>{
  const sim=createHighway(dm),ego=sim.ego,lead=sim.traffic.find(o=>o.id===4)
  const enters=[],clears=[];sim.onPlayerContact=e=>enters.push(e);sim.onPlayerSeparate=k=>clears.push(k)
  lead.s=(ego.l+lead.l)/2+.35;lead.v=13
  const [p,q]=sim.traffic.filter(o=>o!==lead&&!o.opposite&&o.lane===1).slice(0,2)
  p.s=ego.s+100;q.s=p.s+(p.l+q.l)/2+.95;p.v=30;q.v=8
  sim.tick(.20);assert.ok(sim.contactCount>=2);assert.equal(enters.length,1)
  const e=enters[0];assert.equal(e.kind,'vehicle');assert.equal(roadSide(e.forward,e.right),'front')
  assert.ok(e.closingMps>10);assert.ok(ego.v>10)
  lead.s+=12;sim.tick(.04);assert.deepEqual(clears,[e.key])
})
test('同一个游戏层开放给高速，拥有独立的读屏节点；无全屏闪、焦点或指针拦截',()=>{
  const html=file('template.html'),css=file('styles/collision-warning.css')
  assert.equal((html.match(/id="collisionWarning"/g)||[]).length,1)
  assert.match(html,/class="cwLive" role="status" aria-live="polite"/)
  assert.match(css,/\[data-snap\] \.cwEdge::after\{transition:none\}/);assert.match(css,/prefers-reduced-motion:reduce/);assert.match(css,/pointer-events:none/)
  assert.match(file('styles/highway.css'),/#viewport>:not\([^)]*#collisionWarning/)
  assert.doesNotMatch(file('src/main.js')+file('src/scenes/highway/highway-sim.js'),/接触后车辆仍在移动|已接触障碍 ·|接触后回稳/)
  assert.doesNotMatch(file('src/training/coach-card.js'),/<em class="bad">接触/)
})
