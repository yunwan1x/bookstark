// Keep a turning seam unambiguous on a device that cannot present a
// whole second of real-time 3D. This only bounds automatic progression.
// Scrubbing, stepping and movie timestamps still address the exact sample.
export const steeringBudget=65
// A smaller per-sample change is below the readout's motion threshold.
export const wheelDelta=.04
export function nextUnambiguous(frames,from,to){
  if(to<=from+1)return to
  let travel=0
  for(let i=from+1;i<=to;i++){
    const a=Math.abs(frames[i-1].wheel),b=Math.abs(frames[i].wheel)
    travel+=Math.abs(frames[i].wheel-frames[i-1].wheel)
    // A full turn can look straight when there is no intervening frame.
    // Preserve the sample nearest every top crossing on a slow player.
    if(to-from>3){
      const whole=Math.ceil(Math.min(a,b)/360)*360
      if(whole>0&&whole<=Math.max(a,b)){
        const at=Math.abs(a-whole)<=Math.abs(b-whole)?i-1:i
        if(at>from&&at<to&&travel<=steeringBudget)return at
      }
    }
    if(travel>steeringBudget)return Math.max(from+1,i-1)
    // When graphics are slow the residual steering can be small enough
    // to jump straight into the next camera. Show the settled wheel first.
    if(to>i+2&&a>.0001&&b<.0001)return i
  }
  return to
}

// Choose a sample on a real-time audio clock measured in source frames.
// If a late refresh straddles two ticks, show the intermediate sample
// only while it is close enough to the actual clock. A blanket +1 cap
// accumulates lag on a 25 Hz renderer and later forces a +3 jump.
export function narratedStep(previous,clock,elapsed,rate,last){
  const sample=Math.min(last,Math.max(previous,Math.round(clock)))
  if(rate<=1&&elapsed<57&&sample===previous+2&&clock-previous<=1.66)return previous+1
  return sample
}
