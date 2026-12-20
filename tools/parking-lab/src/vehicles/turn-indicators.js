// Positions are bits in the vehicle's own frame, never in the viewer's frame.
export const LEFT=1,RIGHT=2,BOTH=LEFT|RIGHT
export const HALF_FLASH_MS=390 // training cadence; the highway uses the same 780 ms cycle
export const automaticSignalBits=dir=>dir<0?LEFT:dir>0?RIGHT:0
// The highway pilot owns ego.signal (including trajectory planning). A
// driver's switch overrides the lamps, never that automatic steering input.
export const selectedSignals=s=>s.hazards?BOTH:s.indicatorLever||automaticSignalBits(s.highway?.ego?.signal)
export const litSignals=s=>s.highway?(s.blink?selectedSignals(s):0):s.indicatorBits||0

// Keep lever and hazard switch independent. A lever moved while hazards
// are on is remembered but does not reset the common left/right flasher.
export function operateSignal(s,command,now){
  const old=selectedSignals(s)
  if(command===BOTH)s.hazards=!s.hazards
  else if(command===LEFT||command===RIGHT)s.indicatorLever=s.indicatorLever===command?0:command
  else return false
  s.indicatorArmed=false
  const next=selectedSignals(s)
  if(next!==old){
    s.indicatorBits=next
    s.indicatorEdge=next?now+HALF_FLASH_MS:0
  }
  return true
}
// Training detent in steering-wheel degrees, independent of speed, gear
// and blink phase. A small correction must not cancel a deliberate signal.
export function cancelOnReturn(s,before){
  if(!s.indicatorLever||s.hazards||s.highway||s.wheel===before)return false
  const side=s.indicatorLever===LEFT?-1:1
  const from=side*before,to=side*s.wheel
  if(Math.max(from,to)>=90)s.indicatorArmed=true
  if(!s.indicatorArmed||from<=20||to>20)return false
  s.indicatorArmed=false
  s.indicatorLever=s.indicatorBits=s.indicatorEdge=0
  return true
}
export function advanceSignals(s,now){
  const selected=selectedSignals(s),edge=s.indicatorEdge
  if(!selected||!Number.isFinite(edge)||now<edge)return false
  // Drop missed *renders*, not elapsed time. No WebGL draw between edges.
  const count=1+Math.floor((now-edge)/HALF_FLASH_MS)
  s.indicatorEdge=edge+count*HALF_FLASH_MS
  if(!(count%2))return false
  s.indicatorBits=s.indicatorBits?0:selected
  return true
}
