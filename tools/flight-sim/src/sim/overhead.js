import {airColumn,atmosphere,pressureHeight,clamp,feet} from './aero.js'

// Training model. All electrical sources share one bus. The two pneumatic
// manifolds can be coupled. PACK capacity, leakage and thermal inertia are
// approximations, not manufacturer procedures or certified performance.
const schedule=a=>a.region.elevation+Math.min(2250,Math.max(0,a.h)*.22)
export function overheadState(a){
  const count=a.model==='a380'?2:3
  return {generators:Array(4).fill(true),online:Array(4).fill(false),hz:Array(4).fill(0),apuGen:true,external:false,
    apuBleed:true,bleeds:Array(4).fill(true),flow:Array(4).fill(false),crossfeed:true,
    left:false,right:false,packs:Array(count).fill(true),active:Array(count).fill(false),
    cockpitSet:21,cabinSet:22,cockpitTemp:21,cabinTemp:22,
    altitude:schedule(a),automatic:true,outflow:50,delta:0,rate:0}
}
export const apuReady=s=>s.apu&&s.apuSpeed===1
const groundPower=a=>a.grounded&&a.system.parking&&!a.ground.tug&&Math.hypot(a.vs,a.vx)<.5
export function overheadPower(a){
  const s=a.system,o=s.overhead
  if(o.external&&!groundPower(a))o.external=false
  for(let i=0;i<4;i++){
    o.online[i]=s.gen&&o.generators[i]&&s.feed[i]&&s.tank[i]>0&&s.idle[i]===1
    // No accessory-gearbox shaft model. Use fan spool as a bounded proxy
    // for the variable-frequency drive, quantized to a 10 Hz readout.
    o.hz[i]=!o.online[i]?0:a.model==='a380'?370+10*Math.round(40*clamp(a.spool[i],0,1)):400
  }
  return s.battery||o.external||apuReady(s)&&o.apuGen||o.online.includes(true)
}
export function canStart(s,i){
  return apuReady(s)&&s.overhead.apuBleed&&(i<2||s.overhead.crossfeed)
}
export function conditionAir(a,dt){
  const s=a.system,o=s.overhead
  for(let i=0;i<4;i++)o.flow[i]=s.bus&&o.bleeds[i]&&s.feed[i]&&s.tank[i]>0&&s.idle[i]===1
  const l=s.bus&&apuReady(s)&&o.apuBleed||o.flow[0]||o.flow[1],r=o.flow[2]||o.flow[3]
  o.left=l||o.crossfeed&&r
  o.right=r||o.crossfeed&&l
  const unloaded=s.start.includes(true)
  let active=0
  for(let i=0;i<o.packs.length;i++){
    const air=i===0?o.left:i===o.packs.length-1?o.right:o.left||o.right
    o.active[i]=o.packs[i]&&air&&!unloaded
    if(o.active[i])active++
  }
  const field=a.region.elevation,ambient=field+Math.max(0,a.h)
  const ambientPressure=airColumn(a,ambient).pressure
  const cabinReference=a.isaOffset?pressureHeight(ambientPressure,a.qnh):ambient
  if(dt){
    const capacity=active/o.packs.length
    const drift=clamp(27-a.h*.003+(a.isaOffset||0),-12,49)
    const exchange=capacity?capacity*dt/25:dt/220
    o.cockpitTemp+=((capacity?o.cockpitSet:drift)-o.cockpitTemp)*exchange
    o.cabinTemp+=((capacity?o.cabinSet:drift)-o.cabinTemp)*exchange*.55
    const previous=o.altitude
    const vent=a.grounded||!active
    const target=vent?cabinReference:o.automatic?schedule(a):field+(cabinReference-field)*o.outflow/100
    const limit=vent?18:3+capacity
    o.altitude=clamp(previous+clamp((target-previous)*.11,-limit,limit)*dt,field,Math.max(field,cabinReference))
    // Bound differential pressure with a passive relief valve, including
    // manual operation. Inverse ISA below the tropopause for cabin altitude.
    const maxPressure=ambientPressure+8.8*6894.76
    if(atmosphere(o.altitude,a.qnh).pressure>maxPressure)
      o.altitude=pressureHeight(maxPressure,a.qnh)
    o.rate=(o.altitude-previous)/dt*feet*60
  }
  o.delta=Math.max(0,(atmosphere(o.altitude,a.qnh).pressure-ambientPressure)/6894.76)
}

const selected=b=>b?'接通':'断开'
const switches={
  apuGen:['APU 发电机','APU 达到 100% 后可向主汇流条供电。'],
  external:['外接地面电源','地面停稳并驻车后可接通。松刹或牵引时自动脱开。'],
  apuBleed:['APU 引气','APU 就绪后向左侧供气。关闭会中止正在进行的气动启动。'],
  crossfeed:['引气交输阀','接通后左右管路互通，APU 可为右侧发动机启动供气。'],
  automatic:['自动增压','自动根据飞行高度调压，解除后可手动调整排气阀。']
}
export function overheadInfo(a,key){
  const s=a.system,o=s.overhead
  if(Object.hasOwn(switches,key)){
    let state=selected(o[key])
    if(o[key]&&(key==='apuGen'||key==='apuBleed')&&!apuReady(s))state+=' · 等待 APU'
    if(key==='automatic')state=(o.automatic?'自动':'手动')+' · 舱高 '+Math.round(o.altitude*feet)+' ft · 压差 '+o.delta.toFixed(1)+' psi'
    return [...switches[key],state]
  }
  const index=Number(key.slice(-1))-1
  if(/^gen[1-4]$/.test(key))return [(index+1)+' 号发电机',a.model==='a380'?'变频发电模拟，按发动机转速估算。需接通总发电。':'恒频发电模拟。需要发动机稳定运转并打开总发电开关。',o.online[index]?'正在供电 · '+o.hz[index]+' Hz':selected(o.generators[index])+' · 未供电']
  if(/^bleed[1-4]$/.test(key))return [(index+1)+' 号发动机引气','控制对应发动机向本侧空调管路供气。',o.flow[index]?'正在供气':selected(o.bleeds[index])+' · 无气流']
  if(/^pack[1-3]$/.test(key)&&index<o.packs.length)
    return ['空调组件 '+(index+1),'需电源和引气。启动发动机时暂时卸载，全部关闭会失去增压。',o.active[index]?'运行中':selected(o.packs[index])+' · 未运行']
  if(key==='outflow')return ['手动排气阀','先解除自动增压。开度越大，舱压越接近外界。',o.automatic?'自动控制':'开度 '+o.outflow+'%']
  if(key==='cockpitSet'||key==='cabinSet')return [key==='cockpitSet'?'驾驶舱温控':'客舱温控','滚轮或拖动设定 16–30°C，空调组件供气后生效。','设定 '+o[key]+'°C · 实际 '+(key==='cockpitSet'?o.cockpitTemp:o.cabinTemp).toFixed(1)+'°C']
}
export function moveOverhead(a,key,step){
  const o=a.system.overhead
  if(key==='external'&&!o.external&&!groundPower(a))return '请先在地面停稳、驻车并撤离牵引车'
  if(Object.hasOwn(switches,key))o[key]=!o[key]
  else if(key==='outflow'){
    if(o.automatic)return '先解除自动增压，再调整排气阀'
    o.outflow=clamp(o.outflow+step*5,0,100)
  }else if(key==='cockpitSet'||key==='cabinSet')o[key]=clamp(o[key]+step,16,30)
  else {
    const i=Number(key.slice(-1))-1
    const group=key.startsWith('gen')?o.generators:key.startsWith('bleed')?o.bleeds:o.packs
    group[i]=!group[i]
  }
}
