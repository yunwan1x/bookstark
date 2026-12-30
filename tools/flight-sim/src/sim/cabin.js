import {stepCabinRain} from './cabin-rain.js'

// The three service zones correspond to the simulator's main deck.
// This is a shared panel model, not a specification of an airline's fit.
export const zones=['前舱','中舱','后舱']
export const lights=['关闭','夜间','柔和','明亮']
export const beltModes=['关','自动','开']
export const exitModes=['关','预位','开']
export const announcements=[
  '请系好安全带，收起小桌板，调直座椅靠背。',
  '前方有颠簸，请回到座位并系好安全带。',
  '飞机即将着陆，请确认随身物品已妥善放置。',
  '飞机已停稳，请带好随身物品。',
  '飞机正在复飞，请保持就座并系好安全带。',
  '为了您的安全，就座期间请保持安全带系好。',
  '飞机正在滑行，请保持就座并系好安全带。'
]
export const announcementNames=['起飞','颠簸','着陆','到达','复飞','飞行','滑行']
export function recommendedPA(a){
  if(a.grounded){
    if(a.ground.afterLanding||a.touch)return a.system.parking?3:6
    return a.ground.rejected?5:0
  }
  if(a.missed||a.ap.mode==='GA')return 4
  if(a.arrival&&(a.descent||a.ap.mode==='APP'))return 2
  return 5
}
export function cabinSystems(powered){
  return {belts:1,emergency:1,crewEmergency:false,external:false,hadPower:powered,
    backup:600,upperLight:3,levels:[3,3,3],calls:[false,false,false],message:-1,remaining:0,
    chime:0,wasLit:null}
}
export const servicePower=a=>a.system.bus||a.system.cabin.external
// Front, middle, rear and upper deck. Levels are selected detents,
// while output follows the dimmer on the simulation clock. The slew
// time is an illustrative cabin fit, independent of emergency lighting.
const brightness=[0,.185,.49,1]
const target=(c,i)=>brightness[i===3?c.upperLight:c.levels[i]]
export function dimming(c,i){
  return c.output!=null&&c.output[i]!==target(c,i)
}
export function cabinLight(a,i){
  if(!servicePower(a))return 0
  const c=a.system.cabin
  return c.output?.[i]??target(c,i)
}
function selectLight(c,i,n){
  if(!c.output)c.output=[0,1,2,3].map(j=>target(c,j))
  if(i===3)c.upperLight=n
  else c.levels[i]=n
}
function advanceLights(c,dt){
  if(!c.output)return
  let settled=true
  for(let i=0;i<4;i++){
    const goal=target(c,i),delta=goal-c.output[i]
    const maxStep=dt/1.5
    if(Math.abs(delta)<=maxStep+1e-10)c.output[i]=goal
    else{
      c.output[i]+=Math.sign(delta)*maxStep
      settled=false
    }
  }
  if(settled)c.output=null
}
export function seatBelts(a){
  const c=a.system.cabin
  return servicePower(a)&&(c.belts===2||c.belts===1&&!c.external&&
    (a.grounded?!a.system.parking:a.gear>.01||a.flaps>0||a.h<3000))
}
export function emergencyOn(a){
  const c=a.system.cabin,normal=servicePower(a)
  return (normal||c.backup>0)&&(c.crewEmergency||c.emergency===2||c.emergency===1&&c.hadPower&&!normal)
}
export function emergencyStatus(a){
  const c=a.system.cabin
  if(!servicePower(a)&&!c.backup)return '备用电源耗尽 · 灭'
  if(!emergencyOn(a))return exitModes[c.emergency]+' · 灭'
  const reason=c.crewEmergency?'乘务接通':c.emergency===1?'自动接通':'驾驶舱接通'
  return reason+(servicePower(a)?' · 亮':' · 备用 '+Math.ceil(c.backup)+' 秒')
}
// End ground service intentionally. A cold airframe that never started its
// own bus shouldn't drain its emergency pack when the pilot boards.
export function endCabinService(a){
  const c=a.system.cabin
  c.external=false
  c.hadPower=!!a.system.bus
  cabinStep(a,0)
}
export function cabinStep(a,dt){
  stepCabinRain(a,dt)
  const c=a.system.cabin
  if(servicePower(a)){
    advanceLights(c,dt)
    if(a.system.bus)c.hadPower=true
    c.backup=Math.min(600,c.backup+dt*.2)
  }else{
    if(!c.output)c.output=[0,0,0,0]
    else c.output.fill(0)
    if(emergencyOn(a))c.backup=Math.max(0,c.backup-dt)
    c.calls.fill(false)
    c.remaining=0
  }
  const lit=seatBelts(a)
  if(c.wasLit!=null&&lit!==c.wasLit&&servicePower(a))c.chime++
  c.wasLit=lit
  c.remaining=Math.max(0,c.remaining-dt)
  if(c.message===2&&(a.missed||a.ap.mode==='GA'))c.remaining=0
  if(!c.remaining)c.message=-1
}
export const cabinCommands=['belts','emergency','call','pa','ack','upperLight','lighting','crewEmergency']
export function cabinCommand(a,key,n){
  const c=a.system.cabin,zone=Number.isInteger(n)&&n>=0&&n<3
  if(!servicePower(a)&&!['emergency','crewEmergency','belts'].includes(key))return '客舱电源已断开'
  switch(key){
    case 'belts': c.belts=(c.belts+1)%3;break
    case 'emergency': c.emergency=(c.emergency+1)%3;break
    case 'crewEmergency': c.crewEmergency=!c.crewEmergency;break
    case 'call':
      if(!zone&&n!==3)return '请选择呼叫区域'
      if(n===3)c.calls.fill(true)
      else c.calls[n]=true
      c.chime++
      break
    case 'ack':
      if(!zone)return '请选择应答区域'
      if(!c.calls[n])return '本区没有待应答的呼叫'
      c.calls[n]=false
      break
    case 'upperLight':
      if(!Number.isInteger(n)||n<0||n>=4)return '照明档位无效'
      selectLight(c,3,n)
      break
    case 'lighting':
      if(!Number.isInteger(n)||n<0||n>=12)return '照明档位无效'
      selectLight(c,Math.floor(n/4),n%4)
      break
    case 'pa':
      if(n===undefined)n=recommendedPA(a)
      if(!Number.isInteger(n)||!announcements[n])return '广播内容无效'
      if(n===2&&(a.missed||a.ap.mode==='GA'))return '复飞期间不播放着陆广播'
      c.message=n
      c.remaining=12
      c.chime++
      break
  }
  cabinStep(a,0)
  return ''
}
