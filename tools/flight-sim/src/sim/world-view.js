import {clamp} from './aero.js'
import {rad} from './regions.js'
import {suspension} from './runway.js'
import {worldPoint,walkerPosition} from './walk.js'

// The inspection camera uses the same runway-relative metres as the simulator.
// Its heading increases to the right, with zero pointing down the runway.
export const worldFov=49
const halfWidth=Math.tan(worldFov*rad/2)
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
  const r=a.region,side=sideOf(r),map=geo.proj
  const plane={x:a.x,s:a.s,y:suspension(a).height}
  const person=walk&&walkerPin(a,walk,plane.y)
  const state={plane,person,region:r,dirty:true}
  const limit=a.route?120000:12500
  const ground=(x,s)=>Math.max(-r.elevation,(geo.cameraSurface||geo.surface)(x,s))
  function focus(x,s,y,range,yaw,dip,id){
    Object.assign(state,{x,s,y,range,yaw,dip,id,fit:true,dirty:true})
  }
  function preset(id,aspect=1.6){
    const portrait=clamp(aspect,.45,1)
    if(id==='here'&&person){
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
  function moveTo(x,s){
    // Only the practice circuit is confined to a single airport atlas.
    const [u,v]=map.uv(x,s)
    const q=a.route?{x,s}:map.local(clamp(u,.06,.94),clamp(v,.06,.94))
    const offset=Math.max(0,state.y-ground(state.x,state.s))
    state.x=q.x;state.s=q.s
    state.y=ground(q.x,q.s)+offset
    state.dirty=true
    state.id=''
  }
  function locate(x,s){
    state.y=ground(state.x,state.s)
    moveTo(x,s)
    state.range=clamp(state.range,640,3600)
    state.dip=Math.max(.67,state.dip)
  }
  function pan(right,forward){
    const {x,s,yaw}=state,c=Math.cos(yaw),sn=Math.sin(yaw)
    moveTo(x+c*right+sn*forward,s-sn*right+c*forward)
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
    state.range=clamp(state.range*factor,45,limit)
    state.dirty=true
  }
  function drag(dx,dy,height,orbit){
    if(orbit)return rotate(-dx*.0054,dy*.0054)
    const m=2*halfWidth*state.range/Math.max(1,height)
    pan(-dx*m,dy*m/Math.max(.24,Math.sin(state.dip)))
  }
  function step(dt,keys){
    const t=clamp(dt,0,.16),rate=state.range*t*(keys.run?2.2:.53)
    if(keys.turn||keys.tilt)rotate(t*keys.turn*1.34,t*keys.tilt*.93)
    if(keys.ahead||keys.across)pan(keys.across*rate,keys.ahead*rate)
    if(keys.lift){
      // Rise above or descend towards the subject while keeping it centred,
      // even when the target is on the ground and cannot move any lower.
      const d=state.range*Math.cos(state.dip)
      const vertical=clamp(state.range*Math.sin(state.dip)+keys.lift*rate,Math.max(6,d*.095),limit)
      state.range=clamp(Math.hypot(d,vertical),45,limit)
      state.dip=Math.atan2(vertical,d)
      state.fit=false
      state.dirty=true
    }
  }
  function pose(){
    const {x,s,y,yaw,dip,range}=state,d=range*Math.cos(dip)
    const ex=x-Math.sin(yaw)*d,es=s-Math.cos(yaw)*d
    // Do not let a low orbit tunnel underneath a hillside when panning.
    const ey=Math.max(y+range*Math.sin(dip),ground(ex,es)+6)
    return {x:ex,s:es,y:ey,yaw,dip:Math.atan2(ey-y,d),range:Math.hypot(ey-y,d),
      heading:((yaw/rad+r.bearing)%360+360)%360}
  }
  preset(walk?'here':a.grounded?'airport':'plane')
  return {state,preset,step,pose,drag,zoom,rotate,north,locate}
}

// Screen coordinates for the optional location pins, in fractions of the canvas.
export function worldPin(pose,point,aspect){
  const dx=point.x-pose.x,ds=point.s-pose.s,dy=point.y-pose.y
  const along=dx*Math.sin(pose.yaw)+ds*Math.cos(pose.yaw)
  const right=dx*Math.cos(pose.yaw)-ds*Math.sin(pose.yaw)
  const up=dy*Math.cos(pose.dip)+along*Math.sin(pose.dip)
  const depth=along*Math.cos(pose.dip)-dy*Math.sin(pose.dip)
  if(depth<=0)return null
  return {u:.5+right/(2*halfWidth*aspect*depth),v:.5-up/(2*halfWidth*depth),depth}
}
