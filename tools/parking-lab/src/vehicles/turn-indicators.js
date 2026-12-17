// Positions are bits in the vehicle's own frame, never in the viewer's frame.
export const LEFT=1,RIGHT=2,BOTH=LEFT|RIGHT
export const HALF_FLASH_MS=390 // training cadence; the highway uses the same 780 ms cycle
export const selectedSignals=s=>s.hazards?BOTH:s.indicatorLever||0
export const litSignals=s=>s.highway?(s.blink?(s.highway.ego.signal<0?LEFT:s.highway.ego.signal>0?RIGHT:0):0):s.indicatorBits||0

// Keep lever and hazard switch independent. A lever moved while hazards
// are on is remembered but does not reset the common left/right flasher.
export function operateSignal(s,command,now){
  const old=selectedSignals(s)
  if(command===BOTH)s.hazards=!s.hazards
  else if(command===LEFT||command===RIGHT)s.indicatorLever=s.indicatorLever===command?0:command
  else return false
  const next=selectedSignals(s)
  if(next!==old){
    s.indicatorBits=next
    s.indicatorEdge=next?now+HALF_FLASH_MS:0
  }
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
