// A track cannot carry water from an earlier point of attachment. Use
// incident shower seconds, independent of the slower loss of surface film.
// In full rain even the longest bead has finished growing after 4.4/4.6 s.
export const longestTrack=4.4
const growth=4.6
const hz=120,slots=Math.ceil(longestTrack*hz)+2

// Keep the old numeric cut-off when fully wet or simply draining. Only
// mixed supply needs an integral, sampled on the physics clock. The ring
// is bounded, JSON-safe and independent of camera activity and frame rate.
export function feedTracks(d,dt,rain,previousFilm){
  if(!(dt>0))return
  if(!rain&&!d.rainFilm){
    if(d.rainGap)d.rainGap=0
    return
  }
  let gap=d.rainGap||0
  if(typeof gap==='number'){
    if(!previousFilm)gap=longestTrack
    if(!rain){d.rainGap=gap+dt;return}
    if(rain===1&&!gap)return
    gap=d.rainGap={before:gap,tick:0,dose:0,full:0,dry:0,history:[0]}
  }
  gap.full=rain===1?gap.full+dt:0
  gap.dry=rain?0:gap.dry+dt
  if(gap.full>=longestTrack/growth){d.rainGap=0;return}
  if(gap.dry>=longestTrack){d.rainGap=gap.dry;return}
  const end=gap.tick+dt*hz
  // Large replay advances cannot require more than one ring of samples.
  const first=Math.max(Math.floor(gap.tick)+1,Math.floor(end)-slots+1)
  for(let i=first;i<=end;i++)gap.history[i%slots]=gap.dose+(i-gap.tick)*rain/hz
  gap.tick=end
  gap.dose+=rain*dt
}

export function beadGrowth(gap,age,period,drag){
  if(!gap)return age*growth
  const elapsed=age*period
  if(typeof gap==='number')return Math.max(0,elapsed-gap)*growth/period
  const born=gap.tick-elapsed*hz
  let water,initial
  if(born<0){
    // A saved numeric gap represents one preceding dry interval.
    const prior=Math.max(0,-born/hz-gap.before)
    water=gap.dose+prior
    initial=prior>0?1:0
  }else{
    const i=Math.floor(born),a=gap.history[i%slots]
    const b=i+1>gap.tick?gap.dose:gap.history[(i+1)%slots]
    const span=Math.min(1,gap.tick-i)
    const slope=span?(b-a)/span:0
    water=gap.dose-a-slope*(born-i)
    initial=Math.min(1,Math.max(0,slope*hz))
  }
  // A dry attachment site must collect a small bead before it can run.
  // This visual estimate varies with the same drag key as its trajectory.
  // A bead that was already running before the gap keeps its supply.
  const threshold=(1-initial)*(.022+.191*drag)
  return Math.max(0,water-threshold)/(period/growth-threshold)
}
