import {selectedSignals} from '../vehicles/turn-indicators.js'

const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x))
const ease=t=>t*t*(3-2*t)
const ramp=(a,b,t)=>ease(clamp((t-a)/(b-a)))

// State is local to the animation. It never changes the player's calibrated
// camera, vehicle dynamics, saved driving frames or input latencies.
const durations={belt:1.56,release:1.06,gear:.83,screen:.94,climate:.92,cool:.88,warm:.88,window:.97,
  signal:.56,wiper:.55,start:.84,brake:.87,check:1.52}
const pressure=x=>x===true?1:clamp(Number(x)||0)
const approach=(from,to,rate,dt)=>{
  const x=from+(to-from)*(1-Math.exp(-dt*rate))
  return Math.abs(x-to)<.0008?to:x
}
export function driverMotion(){
  const p={time:0,yaw:0,pitch:0,lean:0,sway:0,bump:0,foot:0,brake:0,gas:0,
    gesture:'',phase:0,reach:0,belt:1,reverse:0}
  let previous,glance=0,timer=0,belted=true,queue=[]
  function play(name,required=false){
    if(!durations[name])return
    // Play guided actions in sequence even when several switches were clicked.
    if(p.gesture){
      // A guided buckle or ignition operation has to run even when
      // players have queued multiple optional control touches.
      if(required)queue=name===p.gesture?[]:[name]
      else if(name!==p.gesture&&queue.at(-1)!==name&&queue.length<2)queue.push(name)
      return
    }
    p.gesture=name;p.phase=p.reach=0
  }
  function reset(belt=true){
    previous=null;glance=timer=0;belted=belt;queue=[]
    Object.assign(p,{time:0,yaw:0,pitch:0,lean:0,sway:0,bump:0,foot:0,brake:0,gas:0,
      gesture:'',phase:0,reach:0,belt:+belt,reverse:0})
  }
  function advance(dt,s,cfg){
    dt=clamp(dt,0,.2)
    const v=s.v||0,gear=s.gear,bits=selectedSignals(s),brake=pressure(s.braking),gas=brake?0:pressure(s.gas)
    const speed=Math.abs(v),prior=previous
    const height=s.pose?.y||0,roll=s.pose?.bankAngle||0,pitch=s.pose?.gradeAngle||0
    if(prior){
      if(s.wiperMode!==prior.wiper&&s.wiperMode)play('wiper')
      if(gear!==prior.gear){play('gear');if(gear==='R'){glance=1.98;timer=2.4}}
      if(bits!==prior.bits&&(bits===1||bits===2)){
        play('signal');glance=bits===1?-1:1;timer=1.55
      }
    }
    previous={gear,bits,wiper:s.wiperMode,speed,height,roll,pitch}
    if(!dt)return false
    p.time+=dt
    let active=!!p.gesture||timer>0
    if(p.gesture){
      const u=p.phase=clamp(p.phase+dt/durations[p.gesture])
      const latch=p.gesture==='belt'||p.gesture==='release'
      p.reach=latch?ramp(0,.23,u)*(1-ramp(.79,1,u)):ramp(0,.39,u)*(1-ramp(.61,1,u))
      if(p.gesture==='belt')p.belt=ramp(.24,.77,u)
      if(p.gesture==='release')p.belt=1-ramp(.33,.78,u)
      if(u===1){
        if(p.gesture==='belt')belted=true
        if(p.gesture==='release')belted=false
        p.belt=+belted;p.gesture='';p.reach=0
        if(queue.length)play(queue.shift())
      }
    }
    const damp=(key,v,k)=>{
      const x=approach(p[key],v,k,dt)
      if(p[key]!==x)active=true
      p[key]=x
    }
    // Use the measured loss of speed and sprung body attitude. A press on
    // the brake of an already parked car must not throw the torso forward.
    const decel=prior?(prior.speed-speed)/Math.max(dt,.016):0
    const jolt=prior?clamp((height-prior.height+(pitch-prior.pitch)*.45)*.065/Math.max(.016,dt),-.033,.033):0
    damp('lean',clamp(decel*.022,-.052,.184),decel>2?14:6)
    damp('sway',clamp(-(s.wheel||0)*speed*.000084+roll*.43,-.095,.095),7)
    damp('bump',jolt,10)
    damp('foot',brake>0?1:0,24)
    damp('brake',brake,28)
    damp('gas',gas,25)
    timer=Math.max(0,timer-dt)
    if(glance>1&&gear!=='R')timer=0
    const check=p.gesture==='check'
    const look=Number(cfg.look)||0
    const reverse=gear==='R'&&speed<4.5
    const target=check?-1.96*p.reach:Math.abs(look)>.08?look:timer>0?
      glance*ramp(0,.54,timer)*(glance>1?1:.72+.55*ramp(1.28,.72,timer)):
      reverse?.5:0
    damp('yaw',clamp(target,-2.25,2.25),10)
    damp('pitch',clamp(cfg.headPitch||0,-.6,.42),12)
    damp('reverse',reverse?1:0,6)
    return active
  }
  return {p,play,advance,reset}
}
