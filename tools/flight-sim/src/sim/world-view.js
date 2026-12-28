import {clamp} from './aero.js'
import {rad} from './regions.js'
import {direct,earthRadius,geoToLocal,inverse,localToGeo} from './globe.js'
import {halfWidth,globeRange,maxRange,orbitPose,globePin,surfacePoint} from './orbit.js'
export {worldFov} from './orbit.js'
import {suspension} from './runway.js'
import {worldPoint,walkerPosition} from './walk.js'

// The inspection camera uses the same runway-relative metres as the simulator.
// Its heading increases to the right, with zero pointing down the runway.
const sideOf=r=>r.id==='hk'?-1:1
function walkerPin(a,walk,height){
  const {x,z}=walkerPosition(a,walk)
  if(!walk.onboard){
    const p=worldPoint(a,x,z)
    return {x:p.x,s:-p.z,y:walk.height+1.65}
  }
  // Match the cabin root (YXZ, including roll and pitch) before applying yaw.
  const y=walk.height+1.65-5.5
  const across=x*Math.cos(a.bank)+y*Math.sin(a.bank)
  const up=y*Math.cos(a.bank)-x*Math.sin(a.bank)
  const p=worldPoint(a,across,z*Math.cos(a.pitch)+up*Math.sin(a.pitch))
  return {x:p.x,s:-p.z,y:height+up*Math.cos(a.pitch)-z*Math.sin(a.pitch)}
}
export function worldView(a,walk,geo){
  const r=a.region,side=sideOf(r)
  const plane={x:a.x,s:a.s,y:suspension(a).height}
  const person=walk&&walkerPin(a,walk,plane.y)
  const state={plane,person,region:r,dirty:true}
  const nearby=(x,s)=>Math.hypot(x,s-r.threshold)<22000||
    Math.hypot(x-plane.x,s-plane.s)<22000
  const ground=(x,s)=>nearby(x,s)?Math.max(-r.elevation,(geo.cameraSurface||geo.surface)(x,s)):-r.elevation
  function focus(x,s,y,range,yaw,dip,id){
    Object.assign(state,{x,s,y,range,yaw,dip,id,fix:localToGeo(r,x,s),fit:true,dirty:true})
  }
  function preset(id,aspect=1.6){
    const portrait=clamp(aspect,.45,1)
    if(id==='earth'){
      state.range=globeRange(aspect)
      state.id='earth'
      state.fit=state.dirty=true
      north(aspect)
      state.fit=true
    }else if(id==='here'&&person){
      // A person inside a building is located by the pin above its roof.
      const inside=['gate','terminal','entrance'].includes(walk.zone)
      const scale=inside?Math.hypot(person.x-plane.x,person.s-plane.s):0
      const fraction=inside?.42:0
      focus(person.x+(a.x-person.x)*fraction,person.s+(a.s-person.s)*fraction,Math.max(2,person.y),
        Math.max(148,scale*1.75)/portrait,a.yaw+(inside?.88:.9),inside?.75:.62,id)
    }else if(id==='airport'){
      // Keep the long axis of the runway vertical on narrow screens.
      const wide=aspect>1.18
      focus((wide?209:231)*side,r.length*(wide?.48:.42),8,r.length*(wide?1.46/Math.min(aspect,1.95):1.55),
        side*(wide?1.39:.06),wide?.75:1.21,id)
    }else if(id==='region'){
      focus(r.id==='hk'?710:560,r.length*.53,0,r.id==='hk'?8200:6750,
        r.id==='hk'?-.79:-.05,1.15,id)
    }else{
      focus(plane.x,plane.s,plane.y,(walk?.jetway?146:124)/portrait,a.yaw+.94,.4,'plane')
    }
  }
  function moveTo(x,s,fix=localToGeo(r,x,s)){
    const offset=Math.max(0,state.y-ground(state.x,state.s))
    state.x=x;state.s=s
    state.fix=fix
    state.y=ground(x,s)+offset
    state.dirty=true
    state.fit=false
    state.id=''
  }
  function visit(lat,lon,range=26000){
    if(![lat,lon,range].every(Number.isFinite))return
    const fix={lat:clamp(lat,-90,90),lon:((lon+180)%360+360)%360-180}
    const q=geoToLocal(r,fix.lat,fix.lon)
    moveTo(q.x,q.s,fix)
    state.y=ground(q.x,q.s)
    state.range=clamp(range,45,maxRange)
    north()
  }
  function aim(u,v,aspect){
    const p=pose()
    if(!p.mix)return
    const hit=surfacePoint(p,u,v,aspect)
    if(!hit)return
    const q=geoToLocal(r,hit.lat,hit.lon)
    moveTo(q.x,q.s,hit)
    state.y=ground(q.x,q.s)
    zoom(.42)
  }
  function locate(x,s){
    state.y=ground(state.x,state.s)
    moveTo(x,s)
    state.range=clamp(state.range,640,3600)
    state.dip=Math.max(.67,state.dip)
  }
  function pan(right,forward){
    const {x,s,yaw}=state,c=Math.cos(yaw),sn=Math.sin(yaw)
    if(nearby(x,s)&&Math.hypot(right,forward)<6000&&state.range<25000){
      moveTo(x+c*right+sn*forward,s-sn*right+c*forward)
      return
    }
    // Follow great circles instead of dragging an unbounded runway plane.
    const {lat,lon}=state.fix,d=Math.min(earthRadius*1.48,Math.hypot(right,forward))
    const bearing=r.bearing+(yaw+Math.atan2(right,forward))/rad
    const fix=direct(lat,lon,bearing,d)
    if(d>.01){
      const back=inverse(fix.lat,fix.lon,lat,lon).bearing
      const turn=(back+180-bearing)*rad
      state.yaw+=Math.atan2(Math.sin(turn),Math.cos(turn))
    }
    const q=geoToLocal(r,fix.lat,fix.lon)
    moveTo(q.x,q.s,fix)
  }
  function rotate(dx,dy){
    state.fit=false
    state.yaw+=dx
    state.dip=clamp(state.dip+dy,.095,Math.PI/2)
    state.dirty=true
  }
  function north(aspect=1.6){
    state.yaw=-r.bearing*rad
    state.dip=Math.PI/2
    if(state.id==='airport'&&state.fit){
      // The 34L axis is almost vertical on a north-up chart. Fit both
      // thresholds again instead of cropping the one nearest the viewer.
      const c=Math.cos(state.yaw),sn=Math.sin(state.yaw)
      for(const s of [0,r.length]){
        const dx=-state.x,ds=s-state.s
        const span=Math.max(Math.abs(c*dx-sn*ds)/aspect,Math.abs(sn*dx+c*ds))
        state.range=Math.max(state.range,span/(halfWidth*.69))
      }
    }
    state.fit=false
    state.dirty=true
  }
  function zoom(factor){
    state.fit=false
    state.range=clamp(state.range*factor,45,maxRange)
    if(state.id==='earth')state.id=''
    state.dirty=true
  }
  function drag(dx,dy,height,orbit){
    if(orbit)return rotate(-dx*.0054,dy*.0054)
    const m=2*halfWidth*Math.min(state.range,earthRadius*2.65)/Math.max(1,height)
    pan(-dx*m,dy*m/Math.max(.24,Math.sin(orbitPose(state).angle)))
  }
  function step(dt,keys){
    const t=clamp(dt,0,.16),speed=t*(keys.run?2.2:.53),rate=Math.min(state.range,earthRadius*1.5)*speed
    if(keys.turn||keys.tilt)rotate(t*(keys.turn||0)*1.34,t*(keys.tilt||0)*.93)
    if(keys.ahead||keys.across)pan((keys.across||0)*rate,(keys.ahead||0)*rate)
    if(keys.lift&&state.range>30000){
      zoom(Math.exp(keys.lift*speed))
    }else if(keys.lift){
      // Rise above or descend towards the subject while keeping it centred,
      // even when the target is on the ground and cannot move any lower.
      const d=state.range*Math.cos(state.dip)
      const vertical=clamp(state.range*Math.sin(state.dip)+keys.lift*rate,Math.max(6,d*.095),maxRange)
      state.range=clamp(Math.hypot(d,vertical),45,maxRange)
      state.dip=Math.atan2(vertical,d)
      state.fit=false
      state.dirty=true
    }
  }
  function pose(){
    const {x,s,y,yaw,range}=state
    const {angle:dip,fix,heading,mix,remote}=orbitPose(state),d=range*Math.cos(dip)
    const ex=x-Math.sin(yaw)*d,es=s-Math.cos(yaw)*d
    // Do not let a low orbit tunnel underneath a hillside when panning.
    const target=y-(y+r.elevation)*remote
    const ey=Math.max(target+range*Math.sin(dip),mix===1?-Infinity:ground(ex,es)+6)
    const focusHeight=Math.max(0,target+r.elevation)
    const altitude=Math.hypot(earthRadius+ey+r.elevation,d)-earthRadius
    return {x:ex,s:es,y:ey,yaw,dip:Math.atan2(ey-target,d),range:Math.hypot(ey-target,d),
      heading,fix,region:r,focusHeight,altitude,mix,remote}
  }
  preset(walk?'here':a.grounded?'airport':'plane')
  return {state,preset,step,pose,drag,zoom,rotate,north,locate,visit,aim}
}

// Screen coordinates for the optional location pins, in fractions of the canvas.
export function worldPin(pose,point,aspect){
  if(pose.mix>0)return globePin(pose,point,aspect)
  const dx=point.x-pose.x,ds=point.s-pose.s,dy=point.y-pose.y
  const along=dx*Math.sin(pose.yaw)+ds*Math.cos(pose.yaw)
  const right=dx*Math.cos(pose.yaw)-ds*Math.sin(pose.yaw)
  const up=dy*Math.cos(pose.dip)+along*Math.sin(pose.dip)
  const depth=along*Math.cos(pose.dip)-dy*Math.sin(pose.dip)
  if(depth<=0)return null
  return {u:.5+right/(2*halfWidth*aspect*depth),v:.5-up/(2*halfWidth*depth),depth}
}
