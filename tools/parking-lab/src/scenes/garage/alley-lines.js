// The elevated parking camera and the street renderer use the same
// suspended spans. Coordinates are in metres, in the alley's world frame.
export const alleyLines=[-18.57,-4.14,9.71,22.5].flatMap(x=>[0,1].map(i=>({
  radius:i?.009:.015,
  points:Array.from({length:13},(_,k)=>{
    const t=k/12
    return [x+.084*i+Math.sin(x)*t*1.96,
      5.66+.41*Math.sin(x)-(.93+.46*i)*4*t*(1-t)-t*.19,t*13.2-6.6]
  })
})))
