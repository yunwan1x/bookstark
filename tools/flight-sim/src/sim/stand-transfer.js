// Coordinates in the remote stand frame. Passenger lane is opposite baggage.
export const stair={x:191.3,sill:4.05,start:3.62,count:22,run:.305}
export const shuttle={z:24,stop:187,door:4.3,floor:.386}
export const party=12,spacing=2.45
const defaultStair=stair
const levelTime=1.65
const duration=stair=>levelTime+stair.count*.47+(23.6-stair.start-stair.count*stair.run)/1.27
const clamp=x=>Math.min(1,Math.max(0,x))
const ease=x=>x*x*(3-2*x)

export function transferAction(t){
  if(t?.phase!=='parked'||t.service.stage!=='done')return ''
  const trip=t.transfer
  if(!trip)return '接客梯'
  if(trip.stage==='ready')return '开始离机'
  if(trip.stage==='walk')return trip.paused?'继续离机':'暂停离机'
  return ''
}
export function transferCommand(t){
  if(!transferAction(t))return false
  if(t.transfer?.stage==='walk'){
    t.transfer.paused=!t.transfer.paused
    return true
  }
  if(t.blocked||t.spool||t.speed||!t.service.chocked||t.service.belt||t.service.door)return false
  if(!t.transfer){
    t.transfer={stage:'dock',camera:0,offset:9,jacks:0,bus:158,door:0,gate:0,time:0,boarded:0,paused:false,view:0}
  }else t.transfer.stage='walk'
  return true
}
export function transferStatus(p){
  if(p.paused)return '离机暂停'
  if(p.stage==='walk')return '已上车 '+p.boarded+'/'+party
  return {dock:'客梯对接',bus:'摆渡进位',open:'开舱门',ready:'可离机',close:'关舱门',withdraw:'撤客梯',leave:'摆渡发车',done:'接送完成'}[p.stage]
}

// The tread under the planted foot stays fixed. The trailing foot
// advances through two risers in one swing before accepting the load.
export function passengerPose(time,index,stair=defaultStair){
  const walkTime=duration(stair),apronStart=stair.start+stair.count*stair.run,stairTime=stair.count*.47
  const age=time-index*spacing
  if(age<0||age>=walkTime)return null
  const n=(age-levelTime)/.47
  if(n>=0&&n<stair.count){
    const step=Math.floor(n),u=n-step,drop=stair.sill/stair.count
    const swing=ease(u)
    return {z:stair.start+n*stair.run,y:stair.sill-(step+swing)*drop,
      phase:Math.PI*n,step,swing}
  }
  const before=age<levelTime
  const z=before?2.03+age*(stair.start-2.03)/levelTime:apronStart+(age-levelTime-stairTime)*1.27
  const level=shuttle.floor*ease(clamp((z-21.96)/.81))
  return {z,y:before?stair.sill:level,phase:Math.PI*(z-stair.start)/.59}
}
// Boarding counts crossing the door, not reaching the standing place.
// Fill the far end first, leaving the central aisle free for the next rider.
export function riderPose(p,index){
  const stair=p.profile??defaultStair
  const age=p.time-index*spacing-duration(stair)
  if(age<0)return passengerPose(p.time,index,stair)
  const k=index%2?1:-1
  const run=9.04-index*.679
  const stride=Math.min(run,Math.max(0,age-.4)*1.1)
  const settle=ease(clamp((age-.4-run/1.1)/.62))
  const turn=ease(clamp(age/.4))
  const z=23.6+.4*clamp(age/.4)+k*.37*settle
  return {x:p.bus+shuttle.door-stride,z,y:shuttle.floor,
    yaw:-Math.PI/2*turn+(k<0?Math.PI:0)*settle,
    motion:1-settle,phase:Math.PI*(z-stair.start+stride)/.59}
}
function move(p,key,target,rate,dt){
  const distance=target-p[key]
  const v=Math.min(rate,Math.sqrt(1.3*Math.abs(distance)),(p.velocity||0)+dt*.65)
  p[key]+=Math.sign(distance)*Math.min(Math.abs(distance),v*dt)
  p.velocity=p[key]===target?0:v
  return p[key]===target
}
export function transferStep(t,side,dt){
  const p=t.transfer
  if(!p)return
  p.view=clamp(p.view+dt/6)
  if(t.blocked||p.paused||!t.service.chocked||t.speed||t.spool)return
  if(p.stage==='close'||p.stage==='withdraw')p.time+=dt
  switch(p.stage){
    case 'dock':
      if(move(p,'offset',0,.92,dt))p.stage='bus'
      break
    case 'bus':
      p.jacks=clamp(p.jacks+dt/1.6)
      if(move(p,'bus',shuttle.stop,3.6,dt)&&p.jacks===1)p.stage='open'
      break
    case 'open':
      p.door=p.gate=clamp(p.door+dt/3)
      if(p.door===1)p.stage='ready'
      break
    case 'walk':
      p.time+=dt
      p.boarded=Math.max(0,Math.min(party,1+Math.floor((p.time-duration(p.profile??stair))/spacing)))
      if(p.boarded===party)p.stage='close'
      break
    case 'close':
      p.door=p.gate=clamp(p.door-dt/3)
      if(!p.door)p.stage='withdraw'
      break
    case 'withdraw':
      if(p.jacks>0){
        p.jacks=clamp(p.jacks-dt/1.6)
        break
      }
      if(move(p,'offset',9,.92,dt))p.stage='leave'
      break
    case 'leave':
      if(move(p,'bus',p.exit??220,4,dt))p.stage='done'
  }
  for(const [i,section] of t.transferBodies.entries()){
    const {body,bounds}=section
    body.active=true
    body.x=bounds[0]=side*(i?p.bus:stair.x)
    body.z=bounds[1]=-t.s+(i?shuttle.z:6.4+p.offset)
  }
}
