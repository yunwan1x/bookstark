import {canStart,conditionAir,overheadPower} from './overhead.js'
import {endTaxiGuide,taxiPowered} from './runway.js'
import {cabinStep} from './cabin.js'
import {unavailable,disconnect,rolloutMode} from './guidance.js'

export function checkStarter(a,i){
  const s=a.system
  if(s.bus&&canStart(s,i)&&s.feed[i]&&s.tank[i]>0&&s.parking&&a.throttle<=.005)return
  a.ground.sequence=false
  s.start[i]=false
  s.idle[i]=0
}
export function electrical(a){
  const s=a.system
  s.bus=overheadPower(a)
  if(a.ground.rollout&&!rolloutMode(a))a.ground.rollout=a.ground.exitArmed=false
  if(a.ground.guide&&!taxiPowered(s))endTaxiGuide(a)
  const starting=s.start.indexOf(true)
  if(starting!==-1)checkStarter(a,starting)
  if((a.ap.cmd||a.ap.at)&&unavailable(a)||!s.bus&&a.ap.mode==='APP')disconnect(a,true)
  conditionAir(a,0)
  cabinStep(a,0)
}
