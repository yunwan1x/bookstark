import { clamp } from './aero.js'
import { unavailable, armApproach, disconnect, goAround, wrap } from './guidance.js'

export function systems(a){
  const fuel=(a.mass-221000)/4
  return {battery:true,gen:true,bus:true,hydPump:true,hyd:1,landing:!!a.gear,beacon:true,nav:true,
    lamps:1,feed:[true,true,true,true],tank:[fuel,fuel,fuel,fuel],fuel,
    spoiler:0,spoilerArm:true,reverse:false,reversePower:0,autobrake:0,
    yokeX:0,yokeY:0,brake:0,manualBrake:false,levers:[0,0,0,0],linked:true}
}
export const detents=[0,10,20,30]
export const ranges={speed:[110,360,1],heading:[0,359,1],altitude:[0,43000,100],vs:[-3500,3500,100],vref:[135,165,1]}

export function setTarget(a,key,value){
  if(!Number.isFinite(value)||!Object.hasOwn(ranges,key))return
  const [low,high,tick]=ranges[key]
  a.ap[key]=key==='heading'?wrap(Math.round(value)):clamp(Math.round(value/tick)*tick,low,high)
  if(key==='vref'&&a.ap.mode==='APP')a.ap.speed=a.ap.vref
}
export function setThrottle(a,value,index){
  const s=a.system
  if(s.reverse)return '请先关闭反推'
  if(a.ap.mode==='APP'||a.ap.mode==='GA')disconnect(a,true)
  a.ap.at=false
  if(index==null||s.linked)s.levers.fill(clamp(value,0,1))
  else s.levers[index]=clamp(value,0,1)
  a.throttle=s.levers.reduce((t,n)=>t+n)/4
  return ''
}

export function command(a,key,value){
  if(a.ended)return ''
  const s=a.system,p=a.ap
  if(['cmd','at','app','fd','hdg','alt','vs','direct'].includes(key)&&!s.bus)return '航电电源已断开'
  if(['cmd','at','app','direct'].includes(key)&&a.grounded)return '请在升空后接通'
  if((key==='cmd'&&!p.cmd||key==='at'&&!p.at)&&unavailable(a))return unavailable(a)
  switch(key){
    case 'gear':
      if(a.grounded||a.h<=3)return '近地锁定，无法收放起落架'
      a.gearTarget=1-a.gearTarget
      if(!a.gearTarget&&p.mode==='APP')disconnect(a,true)
      break
    case 'flaps':
      a.flapTarget=detents.includes(value)?value:detents[(detents.indexOf(a.flapTarget)+3)%4]
      if(a.flapTarget!==30&&p.mode==='APP')disconnect(a,true)
      break
    case 'reverse':
      if(!s.reverse&&(!a.grounded||!a.touch||a.vs<4))return '接地滑跑时可用反推'
      s.reverse=!s.reverse
      a.throttle=0
      s.levers.fill(0)
      break
    case 'brake':
      if(!a.grounded)return '主轮接地后可刹车'
      s.manualBrake=!s.manualBrake
      s.autobrake=0
      break
    case 'autobrake':s.autobrake=(s.autobrake+1)%4;s.manualBrake=false;break
    case 'spoilers':s.spoilerArm=!s.spoilerArm;break
    case 'linked':s.linked=!s.linked;if(s.linked)s.levers.fill(a.throttle);break
    case 'brightness':s.lamps=clamp(value,.18,1.4);break
    case 'feed':s.feed[value]=!s.feed[value];break
    case 'battery':case 'gen':case 'hydPump':case 'landing':case 'nav':case 'beacon':s[key]=!s[key];break
    case 'cmd':
      if(p.cmd)disconnect(a,true)
      else {p.cmd=p.fd=true}
      break
    case 'hdg':case 'alt':case 'vs':case 'direct':
      if(p.mode==='APP'||p.mode==='GA'){p.mode='HDG';p.vertical='ALT'}
      if(key==='direct'){
        p.mode='DIR'
        const r=a.region.threshold
        p.directS=a.s>=r-3300&&a.s<r+100&&Math.abs(a.x)<320?r+300:r-3000
      }
      if(key==='hdg')p.mode='HDG'
      if(key==='alt'||key==='vs')p.vertical=key.toUpperCase()
      p.fd=true
      break
    case 'fd':p.fd=!p.fd;break
    case 'at':
      if(p.mode==='APP'||p.mode==='GA')disconnect(a,true)
      else {p.at=!p.at;p.integral=0}
      break
    case 'app':
      if(p.mode==='APP'){disconnect(a,true);return '已接管 · 手动飞行'}
      return armApproach(a)||'辅助着陆已接通 · 操纵驾驶盘即可接管'
    case 'ga':return goAround(a)||'复飞 · 已接通爬升引导'
    case 'manual':disconnect(a,true);break
    default:return ''
  }
  electrical(a)
  return ''
}

export function electrical(a){
  const s=a.system
  s.bus=s.battery||(s.gen&&s.feed.some((on,i)=>on&&s.tank[i]>0))
  if((a.ap.cmd||a.ap.at)&&unavailable(a))disconnect(a,true)
}
export function actuators(a,input,dt){
  const s=a.system
  s.hyd=clamp(s.hyd+dt*(s.hydPump&&s.bus?.52:-.2),0,1)
  const speed=Math.hypot(a.vs,a.vx)
  if(!a.grounded||speed<4||input.power>0)s.reverse=false
  s.reversePower+=clamp((s.reverse?1:0)-s.reversePower,-dt*1.55,dt*.64)
  const roll=!!(a.touch&&a.grounded)
  const dump=roll&&s.spoilerArm&&speed>14
  s.spoiler+=clamp((dump?1:0)-s.spoiler,-dt,dt*1.8)*s.hyd
  if(input.brake&&a.grounded)s.manualBrake=false
  const brake=a.grounded&&(input.brake||s.manualBrake)?1:roll&&s.bus?[0,.45,.71,1][s.autobrake]:0
  s.brake=brake*(.18+.82*s.hyd)
  a.brake=s.brake>0
  if(input.throttle!=null)setThrottle(a,input.throttle)
  if(a.ap.at)s.linked=true
  if(s.reverse)a.throttle=0
  else a.throttle=clamp(a.throttle+(input.power||0)*dt*.38,0,1)
  if(s.linked)s.levers.fill(a.throttle)
  else if(input.power){
    for(let i=0;i<4;i++)s.levers[i]=clamp(s.levers[i]+input.power*dt*.38,0,1)
    a.throttle=s.levers.reduce((sum,n)=>sum+n,0)/4
  }
  a.gear+=clamp(a.gearTarget-a.gear,-dt/6,dt/6)*s.hyd
  a.flaps+=clamp(a.flapTarget-a.flaps,-dt*3,dt*3)*s.hyd
  a.spool.forEach((n,i)=>{
    const on=s.feed[i]&&s.tank[i]>0
    const power=on&&input.cut!==i?(s.reverse?.75:s.levers[i]):0
    a.spool[i]=clamp(n+(power-n)*dt/(power>n?1.95:1.35),0,1)
    const used=on?Math.min(s.tank[i],dt*(.17+1.92*n**1.6)):0
    s.tank[i]-=used
    a.mass-=used
  })
  const active=a.h<600&&!!a.descent&&!a.missed&&!a.grounded&&!input.auto
  const turn=(input.turn||0)*(active?.24:1)
  const pull=(input.pull||0)*(active?.58:1)
  s.yokeX+=clamp((input.turn||0)-s.yokeX,-dt*4,dt*4)
  s.yokeY+=clamp((input.pull||0)-s.yokeY,-dt*4,dt*4)
  return {turn,pull}
}
