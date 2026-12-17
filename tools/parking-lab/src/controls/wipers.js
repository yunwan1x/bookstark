// 2023 China Seal DM-i, 1.5T 121 km 尊荣型: front rain-sensing wipers.
// No sensitivity/timing/arc values are claimed as factory calibration.
// Keep scalar state so a shallow snapshot replays the actual displayed pose.
const modes=['off','auto','low','high']
export const supportsWipers=(car,hasLocalMod=false)=>
  car?.id==='sealdmi'&&!car.custom&&!hasLocalMod
const period=(mode,rain)=>mode==='high'||(mode==='auto'&&rain>.75)?700:1200
const isDemanded=(mode,rain)=>mode==='low'||mode==='high'||(mode==='auto'&&rain>0)
const rainDelay=rain=>rain>.75?0:(1-rain)*3800

export function setWiperMode(s,action,nowMs){
  if(!Number.isFinite(nowMs))return false
  const current=s.wiperMode??'off'
  if(action==='cycle')action=modes[(modes.indexOf(current)+1)%modes.length]
  if(action!=='mist'&&!modes.includes(action))return false
  if(action==='mist'){
    // MIST is momentary. It never latches a continuous speed or resets a
    // blade in mid air. One pending tap may follow a returning stroke.
    if(s.wiperActive){
      if(current==='off'||current==='auto')s.wiperQueued=true
      return true
    }
    s.wiperMode=current;s.wiperActive=true;s.wiperPhase=0
    s.wiperStroke=0;s.wiperTick=nowMs;s.wiperPeriod=period('low',0)
    return true
  }
  if(action===current){
    if(action==='off'&&s.wiperQueued){s.wiperQueued=false;return true}
    return false
  }
  s.wiperMode=action;s.wiperQueued=false;s.wiperDry=false;s.wiperDue=nowMs
  // Continue the existing stroke back to park after OFF, using its last speed.
  if(!s.wiperActive){s.wiperTick=nowMs;s.wiperStroke=0;s.wiperPhase=0}
  return true
}

// Called ONCE per display tick, rather than once per physics substep or per
// mirror pass. At real-time frame rates the simulated motor runs in wall
// time. If frames are lost, show the missed excursion over subsequent frames
// rather than sampling an entire period as stationary blade after blade.
export function stepWiper(s,nowMs,rain01=0){
  if(!Number.isFinite(nowMs))return false
  const rain=Number.isFinite(rain01)?Math.min(1,Math.max(0,rain01)):0
  const mode=s.wiperMode??'off',demand=isDemanded(mode,rain)
  if(!s.wiperActive&&!demand&&!s.wiperQueued){
    if(mode==='auto'){s.wiperTick=nowMs;s.wiperDry=true}
    return false
  }
  const last=s.wiperTick??nowMs
  if(nowMs<last){s.wiperTick=nowMs;return false}
  if(nowMs===last&&s.wiperTick!=null)return false
  let elapsed=nowMs-last
  s.wiperTick=nowMs
  if(!s.wiperActive){
    if(nowMs<(s.wiperDue??0)&&!s.wiperQueued)return false
    // Do not consume dry waiting time as motor travel.
    if(s.wiperDue>last&&!s.wiperQueued)elapsed=nowMs-s.wiperDue
    // This sample proves rain exists now, not at some time in the dry gap.
    if(mode==='auto'&&s.wiperDry&&!s.wiperQueued)elapsed=0
    s.wiperDry=false;s.wiperPhase=0;s.wiperActive=true;s.wiperQueued=false
    s.wiperPeriod=period(mode,rain)
  }
  if(demand)s.wiperPeriod=period(mode,rain)
  const previous=s.wiperStroke??0,phase=s.wiperPhase??0
  const dt=Math.min(.25,elapsed/(s.wiperPeriod??1200))
  // Keep the reversal observable on a poor renderer; ordinary sampling
  // needn't drop elapsed time at both reversals on an uneven 30/60 Hz clock.
  const bound=dt>=.12&&phase<.5?.5:1
  const next=Math.min(bound,phase+dt)
  if(next>=1-1e-10){
    s.wiperPhase=0;s.wiperStroke=0;s.wiperActive=false
    s.wiperDue=nowMs+(mode==='auto'?rainDelay(rain):0)
  }else{
    s.wiperPhase=next;s.wiperStroke=.5-.5*Math.cos(2*Math.PI*next)
  }
  return s.wiperStroke!==previous
}
