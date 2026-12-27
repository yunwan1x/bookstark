import {feet} from './aero.js'
import {autopilot,headingOf,unavailable} from './guidance.js'
import {command} from './systems.js'
import {cabinWalkState,walkStep} from './walk.js'
import {step,stepSize} from './flight.js'
import {recordStep} from './recorder.js'

// The observer seat and a ground disembarkation do not use this handover.
// Keep a running route or coupled approach exactly as the pilot left it.
// In manual flight use a temporary set of targets, preserving the pilot's
// selected values for the return. The normal guidance and actuators fly it.
export function leaveInFlight(a){
  if(a.grounded||a.ended)return {error:'飞行已结束或已接地'}
  if(a.air.stall)return {error:'请先解除失速'}
  if(a.warning)return {error:a.warning+' · 请先稳定飞行'}
  const w=cabinWalkState(a)
  if(a.journey?.auto)w.control='journey'
  else if(a.ap.cmd)w.control='coupled'
  else{
    const fault=unavailable(a)
    if(fault)return {error:fault}
    // Keep takeoff thrust in HOLD and let the existing departure guidance
    // transition into climb as normal. A level-off would discard that thrust.
    if(a.ap.vertical==='TO'&&a.ap.fd&&a.ap.at){
      const error=command(a,'cmd')
      if(error)return {error}
      w.control='relief'
      w.departure=true
      return {walk:w}
    }
    const original=a.ap
    a.ap=Object.assign(autopilot(a),{
      mode:'HDG',vertical:'ALT',heading:headingOf(a),hold:a.h,
      altitude:Math.round((a.h+a.region.elevation)*feet),track:false,path:false,
      speed:a.air.ias,fd:true,at:original.at
    })
    const error=command(a,'cmd')
    if(error){a.ap=original;return {error}}
    if(!a.ap.at&&a.system.linked)command(a,'at')
    w.control='relief'
    w.savedPanel=original
  }
  return {walk:w}
}

export function returnToFlight(a,w){
  if(w.departure){
    w.departure=false
    a.ap.cmd=false
    a.pitchTarget=a.pitch
    return
  }
  if(!w.savedPanel)return
  const saved=w.savedPanel
  w.savedPanel=null
  // Never revive a disconnected or failed autothrottle.
  if(!a.ap.at||a.grounded||a.ended||unavailable(a))saved.at=false
  a.ap=saved
  a.pitchTarget=a.pitch
}

export function cabinFlightStep(a,w,axes,world){
  // Only a single pass through systems.js may run per step. It already
  // updates the cabin electrics. Walking axes never reach the flight controls.
  step(a,{},world.surface,world.obstacles)
  recordStep(a)
  if(a.ended||a.grounded)return '已接地 · 返回驾驶位'
  if(a.air.stall)return '失速警告 · 请接管'
  if(a.warning)return a.warning+' · 已回座，请接管'
  if(w.control==='journey'?!a.journey?.auto:!a.ap.cmd)return '自动驾驶已断开 · 请接管'
  walkStep(w,a,axes,stepSize)
  return ''
}

export function cabinReadout(a,w){
  const control=w.control==='journey'?'全程辅助':w.control==='coupled'?'自动驾驶':'副驾驶代飞'
  const t=Math.floor(a.time)
  return control+'　'+Math.round((a.h+a.region.elevation)*feet)+' ft　'+Math.floor(t/60)+'′'+String(t%60).padStart(2,'0')+'″'
}
