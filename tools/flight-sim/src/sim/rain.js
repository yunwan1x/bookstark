import {clamp} from './aero.js'

// Single low-level shower for the offline wet-night scenario. Heights
// above the reference airfield are authored weather, not a freezing level.
export function rainExposure(a){
  if(!a?.wet)return 0
  const x=clamp((a.h-1200)/2400,0,1)
  return 1-x*x*(3-2*x)
}

// Residual liquid on the outside pane. Wiper coverage is local to each
// blade and applied separately by the renderer. No ice accretion model.
export function stepGlass(a,dt){
  const s=a.system,d=s.instruments,exposure=rainExposure(a)
  const current=d.rainFilm??exposure
  if(!exposure&&!current&&!d.mist){d.rainFilm=0;return}
  const q=Math.max(0,a.air?.q??0)
  const drain=.13+.54*q/(q+2200)+(s.bus&&d.windowHeat?.14:0)
  const rate=exposure>current?1.35:drain
  d.rainFilm=current+(exposure-current)*(-Math.expm1(-rate*dt))
  // Inside condensation responds to the humid layer and ventilation,
  // independently of individual wiper sweeps and exterior runoff.
  const fog=exposure*(s.bus?(d.defog?0:d.windowHeat?.16:1):1)
  d.mist+=(fog-d.mist)*(-Math.expm1(-.42*dt))
}
