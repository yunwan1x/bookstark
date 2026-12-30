// Existing simulator detents, stroke periods and dwell. These are shared
// between the pilot overlay, the cabin model and both exterior mechanisms.
export const park=.036,travel=1.41,samples=160
export const dryTime=2.4
const strokes=[0,.69,.73,.415]
function motor(){
  // Finite timestamps and ordinary arrays survive both a structured
  // clone and a JSON round-trip. A negative date predates all retained water.
  const wiped=new Array(samples).fill(-dryTime-1)
  return {phase:0,wait:0,wiped,lastSweep:-dryTime-1,angle:park,mode:0}
}
const angleAt=t=>park+travel*(.5-.5*Math.cos(t*Math.PI))
// Inverse of angleAt at each sample boundary. Date the trailing edge
// of the blade even when a single frame spans an entire return stroke.
const crossing=Float64Array.from({length:samples+1},(_,i)=>Math.acos(1-2*i/samples)/Math.PI)
function wipe(m,a,b,time,stroke){
  m.lastSweep=time
  const first=Math.max(0,Math.floor((Math.min(a,b)-park)/travel*samples)-1)
  const last=Math.min(samples-1,Math.floor((Math.max(a,b)-park)/travel*samples)+1)
  for(let i=first;i<=last;i++){
    const phase=b>=a?crossing[Math.min(i+2,samples)]:2-crossing[Math.max(i-1,0)]
    m.wiped[i]=time-Math.max(0,m.phase-phase)*stroke
  }
}
function advance(m,mode,dt,time){
  if(mode!==1)m.wait=0
  if(!mode&&!m.phase){m.mode=0;return}
  const stroke=strokes[mode||m.mode]||strokes[2]
  // Keep the mechanical return cam engaged after switching off mid-stroke.
  // Long replay steps can skip full cycles outside the retained history.
  const period=2*stroke+(mode===1?3.45:0)
  if(mode&&dt>period+dryTime)dt-=Math.floor((dt-dryTime)/period)*period
  if(mode)m.mode=mode
  while(dt>0){
    if(m.wait){
      const idle=Math.min(m.wait,dt)
      m.wait-=idle;dt-=idle
      if(!dt)break
    }
    const end=m.phase<1?1:2
    const duration=Math.min((end-m.phase)*stroke,dt)
    const before=m.angle
    m.phase=Math.min(end,m.phase+duration/stroke)
    if(end-m.phase<1e-9)m.phase=end
    m.angle=angleAt(m.phase)
    dt-=duration
    wipe(m,before,m.angle,time-dt,stroke)
    if(m.phase===2){
      m.phase=0
      if(!mode){m.mode=0;break}
      if(mode===1)m.wait=3.45
    }
  }
}

export function wiperDrive(time=0){
  return {time,motors:[motor(),motor()]}
}

export function advanceWipers(drive,system,dt){
  // Water returns on a dead bus, but the two shafts hold their positions.
  drive.time+=dt
  if(!system.bus)return
  const panel=system.instruments
  advance(drive.motors[0],panel?.wiperL||0,dt,drive.time)
  advance(drive.motors[1],panel?.wiperR||0,dt,drive.time)
}

// Called once per physics tick, before the flight clock advances. A null
// drive means the panel has been stepped but neither motor has needed to
// run yet. Older flights may have no drive at all.
export function stepWipers(a,dt){
  if(!(dt>0))return
  const s=a.system
  if(!s.wiperDrive){
    if(!s.bus||!(s.instruments.wiperL||s.instruments.wiperR)){
      if(s.wiperDrive===undefined)s.wiperDrive=null
      return
    }
    s.wiperDrive=wiperDrive(a.time)
  }
  advanceWipers(s.wiperDrive,s,dt)
}

// After the blade passes, first a clear strip, then small deposits
// coalescing into visible beads. A faster airstream brings fresh rain.
export function recovery(m,index,time,pressure=0,delay=0){
  const age=time-m.wiped[index]
  const duration=dryTime*(1-.27*pressure/(pressure+3600))
  const t=Math.min(1,Math.max(0,(age-delay)/(duration-delay)))
  return t*t*(3-2*t)
}
