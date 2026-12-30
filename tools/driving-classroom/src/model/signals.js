// Requests are on the source clock in seconds. -1 is the driver's
// left, +1 the right. Scrubbing never advances a wall-clock timer.
export function turnSignal(t,requests){
  for(const [from,until,side] of requests){
    if(t>=from&&t<until)return {signal:side,flash:(t-from)%.686<.343?side:0}
  }
  return {signal:0,flash:0}
}
