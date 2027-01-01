import {longestTrack} from './rain-supply.js'

// Existing simulator detents, stroke periods and dwell. These are shared
// between the pilot overlay, the cabin model and both exterior mechanisms.
export const park=.036,travel=1.41,samples=160
export const dryTime=2.4
const strokes=[0,.69,.73,.415]
// Saved commands stay 0=park, 1=intermittent, 2=slow, 3=fast. The
// Airbus selector skips INT. Preserve old intermittent flights until
// the pilot turns that particular knob, in either direction.
const boeing=['OFF','INT','LO','HI'],airbus=['OFF','SLOW','FAST']
export const wiperMarks=model=>model==='a380'?airbus:boeing
export const wiperIndex=(model,mode)=>model==='a380'?(mode===1?.5:Math.max(0,mode-1)):mode
export function turnWiper(model,mode,step){
  if(!step)return mode
  const position=wiperIndex(model,mode)
  const start=step>0?Math.floor(position):Math.ceil(position)
  const index=Math.max(0,Math.min(wiperMarks(model).length-1,start+step))
  return index&&model==='a380'?index+1:index
}

function motor(){
  // Finite timestamps and ordinary arrays survive both a structured
  // clone and a JSON round-trip. A negative date predates all retained water.
  const wiped=new Array(samples).fill(-dryTime-1)
  return {phase:0,cycles:0,wait:0,wiped,lastSweep:-dryTime-1,angle:park,mode:0}
}
const angleAt=t=>park+travel*(.5-.5*Math.cos(t*Math.PI))
// Inverse of angleAt at each sample boundary. Date the trailing edge
// of the blade even when a single frame spans an entire return stroke.
const crossing=Float64Array.from({length:samples+1},(_,i)=>Math.acos(1-2*i/samples)/Math.PI)
// A long replay step and many ordinary ticks can land a few ulps to
// either side of the same angular sample (especially at half stroke).
// Always assign a boundary to its upper sector before widening the lip.
const sector=angle=>Math.floor((angle-park)/travel*samples+1e-9)
function wipe(m,a,b,time,stroke,dose,rate){
  m.lastSweep=time
  m.lastDose=dose
  const deposited=m.doseAtWipe??=m.wiped.slice()
  const first=Math.max(0,sector(Math.min(a,b))-1)
  const last=Math.min(samples-1,sector(Math.max(a,b))+1)
  for(let i=first;i<=last;i++){
    const phase=b>=a?crossing[Math.min(i+2,samples)]:2-crossing[Math.max(i-1,0)]
    const elapsed=Math.max(0,m.phase-phase)*stroke
    m.wiped[i]=time-elapsed
    deposited[i]=dose-rate*elapsed
  }
}
// Each complete reversal overwrites the per-ray timestamp. Retain
// contiguous motion as four numbers regardless of stroke count, so
// a later pass cannot undo a hit on a bead which has left the fan.
function remember(m,start,end,phase,stroke){
  const spans=m.spans??=[]
  const n=spans.length
  if(n&&spans[n-1]===stroke&&Math.abs(start-spans[n-3])<1e-8){
    spans[n-3]=end
    return
  }
  // Bound pathological repeated detent changes and bus interruptions.
  let trim=n>=64?4:0
  while(trim<n&&spans[trim+1]<end-longestTrack)trim+=4
  if(trim){spans.copyWithin(0,trim);spans.length-=trim}
  spans.push(start,end,phase,stroke)
}

// Reconstruct the latest time the contact strip occupied this ray
// before the drop crossed its edge. Older snapshots have no spans.
export function sweepBefore(m,index,until){
  if(m.wiped[index]<=until)return m.wiped[index]
  const spans=m.spans
  if(!spans)return -Infinity
  const a=crossing[Math.max(0,index-1)],b=crossing[Math.min(samples,index+2)]
  for(let j=spans.length-4;j>=0;j-=4){
    const from=spans[j],to=Math.min(until,spans[j+1])
    if(to<from)continue
    const phase=spans[j+2],stroke=spans[j+3]
    const stop=phase+(to-from)/stroke
    const cycle=2*Math.floor(stop/2),p=stop-cycle
    const hit=cycle+(p>=2-b?Math.min(p,2-a):p>=a?Math.min(p,b):-a)
    if(hit>=phase-1e-9)return Math.min(to,from+(hit-phase)*stroke)
  }
  return -Infinity
}

function advance(m,mode,dt,time,dose,rate){
  if(mode!==1)m.wait=0
  if(!mode&&!m.phase){m.mode=0;return}
  const stroke=strokes[mode||m.mode]||strokes[2]
  // Keep the mechanical return cam engaged after switching off mid-stroke.
  // Long replay steps can skip full cycles outside the retained history.
  const period=2*stroke+(mode===1?3.45:0)
  if(mode&&dt>period+longestTrack){
    const skipped=Math.floor((dt-longestTrack)/period)
    dt-=skipped*period
    m.cycles=(m.cycles??0)+skipped
  }
  if(mode)m.mode=mode
  while(dt>0){
    if(m.wait){
      const idle=Math.min(m.wait,dt)
      m.wait-=idle;dt-=idle
      if(!dt)break
    }
    const end=m.phase<1?1:2
    const duration=Math.min((end-m.phase)*stroke,dt)
    remember(m,time-dt,time-dt+duration,m.phase,stroke)
    const before=m.angle
    m.phase=Math.min(end,m.phase+duration/stroke)
    if(end-m.phase<1e-9)m.phase=end
    m.angle=angleAt(m.phase)
    dt-=duration
    wipe(m,before,m.angle,time-dt,stroke,dose-rate*dt,rate)
    if(m.phase===2){
      // The glass has two fresh deposits per full out-and-back. Keep
      // this on the motor so replays, missed frames and power restoration
      // cannot create fresh water on an untouched part of the glass.
      m.cycles=(m.cycles??0)+1
      m.phase=0
      if(!mode){m.mode=0;break}
      if(mode===1)m.wait=3.45
    }
  }
}

export function wiperDrive(time=0){
  return {time,rainDose:0,motors:[motor(),motor()]}
}

// Effective seconds of the authored ground shower deposited per second.
// Preserve the existing airflow response in continuous full rain. Integrate
// only incoming water so a later pressure change cannot re-date past drops.
const collection=q=>1/(1-.27*q/(q+3600))

export function advanceWipers(drive,system,dt,exposure=1,pressure=0){
  if(!(dt>0))return
  const panel=system.instruments,flow=collection(pressure)
  if(drive.rainDose===undefined){
    // Older saves only have sweep times. Initialise once using the same
    // instantaneous pressure correction as their original rendering.
    drive.rainDose=0
    for(const m of drive.motors){
      m.doseAtWipe=m.wiped.map(t=>(t-drive.time)*flow)
      m.lastDose=(m.lastSweep-drive.time)*flow
    }
  }
  if(!exposure)drive.noRain??=drive.time
  else if(drive.noRain!==undefined)delete drive.noRain
  const rate=exposure*flow
  drive.rainDose+=rate*dt
  drive.time+=dt
  // Do not carry a ghost of a dry wipe into the next shower. The outside
  // film, including its heat and airflow losses, sets the visibility floor.
  if(!exposure&&panel?.rainFilm===0)drive.dryAt=drive.time
  // Water can collect or drain without power. Both shafts stay frozen.
  if(!system.bus)return
  advance(drive.motors[0],panel?.wiperL||0,dt,drive.time,drive.rainDose,rate)
  advance(drive.motors[1],panel?.wiperR||0,dt,drive.time,drive.rainDose,rate)
}

// Called once per physics tick, before the flight clock advances. A null
// drive means the panel has been stepped but neither motor has needed to
// run yet. Older flights may have no drive at all.
export function stepWipers(a,dt,exposure=1){
  if(!(dt>0))return
  const s=a.system
  if(!s.wiperDrive){
    if(!s.bus||!(s.instruments.wiperL||s.instruments.wiperR)){
      if(s.wiperDrive===undefined)s.wiperDrive=null
      return
    }
    s.wiperDrive=wiperDrive(a.time)
  }
  advanceWipers(s.wiperDrive,s,dt,exposure,Math.max(0,a.air?.q??0))
}

// A newly visible material may still need an old trail outside the shower.
export function hasWiperTrail(drive){
  const dose=drive.rainDose??drive.time
  for(const m of drive.motors){
    if(m.lastSweep>(drive.dryAt??-Infinity)&&dose-(m.lastDose??m.lastSweep)<dryTime)return true
  }
  return false
}

// Relative fraction of the remaining film visible at one blade sample.
// Keep the legacy timestamp argument for unstepped snapshots and callers.
export function recovery(m,index,drive,pressure=0,delay=0){
  let age,duration=dryTime
  if(drive.rainDose!==undefined){
    if(m.wiped[index]<=drive.dryAt)return 1
    age=drive.rainDose-(m.doseAtWipe?.[index]??m.wiped[index])
  }else{
    age=(drive.time??drive)-m.wiped[index]
    duration/=collection(pressure)
  }
  const t=Math.min(1,Math.max(0,(age-delay)/(duration-delay)))
  return t*t*(3-2*t)
}
