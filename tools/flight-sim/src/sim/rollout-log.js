import {knots} from './aero.js'

// One entry per observed transition. Keep the original impact separate
// from weight on wheels, which can follow a rebound.
export const stages=['首次接地','弹跳离地','左主轮承重','右主轮承重','前轮承重','扰流板展开','开始制动','反推起效','降至 60 节','降至 30 节','停稳','转入滑行']

function mark(log,a,id){
  if(log.flags&(1<<id))return
  log.flags|=1<<id
  log.rows.push([id,Math.round((a.time-log.time)*100),Math.round(a.s-log.s),Math.round(Math.hypot(a.vs,a.vx)*knots)])
}

export function captureRollout(a){
  if(!a.touch){
    if(!a.landing||a.landing.time!==a.rolloutLog?.time)a.rolloutLog=null
    else if(a.rolloutLog)mark(a.rolloutLog,a,11)
    return
  }
  if(!a.rolloutLog||a.rolloutLog.time!==a.touch.time){
    if(a.ended)return
    a.rolloutLog={time:a.touch.time,s:a.touch.s,flags:0,rows:[]}
    mark(a.rolloutLog,a,0)
  }
  const log=a.rolloutLog,g=a.ground,s=a.system
  if(g.rebounds)mark(log,a,1)
  if(!a.grounded)return
  const left=g.loads[0]+g.loads[1],right=g.loads[2]+g.loads[3]
  if(left>.002)mark(log,a,2)
  if(right>.002)mark(log,a,3)
  if(g.nose)mark(log,a,4)
  if(s.spoiler>=.95)mark(log,a,5)
  if((g.brake[0]+g.brake[1])>.02&&left+right>.002)mark(log,a,6)
  if(s.reversePower>.05)mark(log,a,7)
  const speed=Math.hypot(a.vs,a.vx)*knots
  if(speed<=60)mark(log,a,8)
  if(speed<=30)mark(log,a,9)
  if(a.ended==='着陆完成')mark(log,a,10)
}

// A malformed optional trace must not invalidate an otherwise readable flight.
export function readRollout(rows){
  if(!Array.isArray(rows)||!rows.length||rows.length>stages.length)return
  let flags=0,time=0
  for(const row of rows){
    if(!Array.isArray(row)||row.length!==4||!row.every(Number.isSafeInteger))return
    const [id,t,s,v]=row
    if(id<0||id>=stages.length||(flags&(1<<id))||t<time||t>360000||
      Math.abs(s)>10000||v<0||v>600||(!flags&&(id!==0||t!==0||s!==0)))return
    time=t
    flags|=1<<id
  }
  return rows.map(row=>row.slice())
}

// A short-term projection for the coach, independent of pilot inputs.
// Only use observed runway-axis deceleration, never assume future braking.
export function sampleStop(a,previous,dt){
  const g=a.ground
  if(!(a.touch||g.rejected)||!a.grounded||a.vs<5||a.ended||
    Math.abs(a.x)>a.region.width/2||Math.cos(a.yaw)<.984){
    g.deceleration=0
    g.sampleTime=0
    return
  }
  const elapsed=Math.min(1.5,(g.sampleTime||0)+dt)
  const rate=(previous-a.vs)/dt
  g.deceleration=(g.deceleration||0)+(rate-(g.deceleration||0))*dt/elapsed
  g.sampleTime=elapsed
}
export function stopProjection(a){
  const g=a.ground
  if(!(g.sampleTime>=1.25&&g.deceleration>.3))return null
  return a.vs*a.vs/(2*g.deceleration)
}
