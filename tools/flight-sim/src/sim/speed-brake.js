import {clamp,stallAngle} from './aero.js'
import {radioHeight} from './radio-height.js'

// Two airborne detents. Ground lift dump remains a separate full travel
// command. The values and interlocks are shared training approximations.
export function brakeLock(a){
  if(a.grounded||radioHeight(a)<150)return '近地锁定'
  if(a.flapTarget>=20||a.flaps>=20)return '检查襟翼构型'
  if(a.ap.vertical==='GA'||a.ap.vertical==='TO'||a.throttle>.92)return '大推力锁定'
  if(a.ap.protect||a.air.alpha>stallAngle(a.flaps)-.07)return '迎角保护'
  if(!a.system.hyd)return '液压不足'
  return ''
}
export function selectBrake(a,detent=(a.system.flightBrake+1)%3){
  const s=a.system
  if(![0,1,2].includes(detent))return '减速板档位无效'
  if(detent){
    const reason=brakeLock(a)
    if(reason)return '空中减速板 · '+reason
  }
  s.flightBrake=detent
  s.brakeReason=''
  return ['空中减速板收回','空中减速板 · 半档','空中减速板 · 全档'][detent]
}
export function moveSpoiler(a,dump,dt){
  const s=a.system
  if(s.flightBrake){
    const reason=brakeLock(a)
    if(reason){
      s.flightBrake=0
      s.brakeReason=reason
      s.brakeUntil=a.time+4
    }
  }
  const target=dump?1:s.flightBrake*(a.model==='a380'?.16:.18)
  const rate=dt*s.hyd*(a.grounded?1.8:.48)
  s.spoiler+=clamp(target-s.spoiler,-rate,rate)
}
