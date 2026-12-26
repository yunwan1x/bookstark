import {makeLayout} from '../scenes/garage/layout.js'

// This optional exercise has its own floor plan. It must not leak an
// obstacle, a removed car or an altered bay into the standard manoeuvres.
export function pickupLayout(car,modsOnly=false,localIds=[]){
  const plan=makeLayout(1,car,modsOnly,localIds)
  const bays=plan.bays
  const source=bays.find(b=>b.id==='008')
  const empty=bays.filter(b=>['008','009','010','027'].includes(b.id))
  const keep=b=>!empty.some(q=>b.x===q.x&&b.z===q.z)
  plan.parked=plan.parked.filter(keep)
  plan.obstacles=plan.obstacles.filter(keep)
  plan.bays=bays.filter(b=>b.id!=='009'&&b.id!=='010')
  source.z=-5.347
  const start={x:source.x,z:source.z,yaw:Math.PI}
  const lift={x:3.706,z:-7.877,w:3.09,l:2.32,h:2.713,yaw:0,name:'电梯厅',kind:'wall'}
  plan.obstacles.push(lift)
  plan.target.yaw=Math.PI
  plan.start=start
  plan.route=[{wheel:0,ds:plan.target.z-source.z}]
  plan.pickup={lift,source}
  plan.includeMirrors=true
  return plan
}

// Project the four corners of the vehicle onto the bay axes. The bay
// in this exercise is aligned with the long axis of the garage.
export function parkedInBay(p,car,bay){
  const c=Math.abs(Math.cos(p.yaw)),s=Math.abs(Math.sin(p.yaw))
  return Math.abs(p.x-bay.x)+(car.w*c+car.l*s)/2<=bay.w/2+.005&&
    Math.abs(p.z-bay.z)+(car.l*c+car.w*s)/2<=bay.l/2+.005
}

// The guided mode owns the key, belt and parking brake. Drive and
// reverse are still requested through the normal service-brake interlock.
export function tripState(){
  let phase='',stowed=false,moved=false
  const start=()=>{phase='pickup';stowed=moved=false}
  const reset=()=>{phase='';moved=stowed=false}
  const transition={
    pickup:['board','belt'],belt:['buckle','adjust'],adjust:['ready','brake'],
    brake:['press','power'],power:['start','release'],release:['release','gear'],
    gear:['drive','road'],road:['park','handbrake'],handbrake:['apply','off'],
    off:['off','unbuckle'],unbuckle:['unbuckle','look'],look:['check','exit'],
    exit:['leave','outside'],outside:['finish','done']
  }
  function step(action){
    const row=transition[phase]
    if(!row||row[0]!==action)return false
    phase=row[1]
    return true
  }
  function canShift(to){
    if(!phase||to==='P')return true
    return phase==='road'||(['gear','handbrake'].includes(phase)&&['D','R'].includes(to))
  }
  function shift(to){
    if(to==='P'&&phase==='road'&&moved)step('park')
    if((phase==='handbrake'||phase==='gear')&&['D','R'].includes(to))phase='road'
  }
  return {start,reset,step,shift,canShift,
    reposition(){if(phase==='outside'||phase==='exit'){phase='belt';moved=false}},
    markMoving(){if(phase==='road')moved=true},
    park(){if(phase==='road'&&moved)step('park')},
    bag(loaded){stowed=loaded},
    get stowed(){return stowed},get moved(){return moved},get phase(){return phase}}
}
