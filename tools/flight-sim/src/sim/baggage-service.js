// Local teaching sequence, not a type-specific turnaround checklist.
// Each case travels from the sill to a free slot on the first trailer.
export const bagCount=6
export const chockTime=18
// One full belt length passes per case. Stop while it is being stowed.
export function beltProgress(job){
  return Math.min(1,job.travel/.82)
}
export function newService(){
  return {crew:0,chocked:false,stage:'ready',door:0,belt:0,bags:0,travel:0,paused:false}
}
export function serviceAction(t){
  if(t?.phase!=='parked'||!t.service?.chocked)return ''
  const job=t.service
  if(job.stage==='done')return ''
  if(job.stage==='ready')return '开始卸载'
  return job.paused?'继续卸载':'暂停卸载'
}
export function commandService(t){
  if(!serviceAction(t))return false
  const job=t.service
  if(job.stage==='ready'){
    if(t.blocked||t.speed||t.spool||t.bay.tug.speed)return false
    job.stage='open'
  }else job.paused=!job.paused
  return true
}
export function serviceStatus(job){
  if(job.paused)return '卸载暂停'
  if(job.stage==='transfer')return '卸载 '+job.bags+'/'+bagCount
  return {ready:'地勤就位',open:'开启货舱',extend:'输送带展开',retract:'输送带收回',close:'关闭货舱',done:'卸载完成'}[job.stage]
}
export function serviceStep(t,dt){
  const job=t.service
  if(!job.chocked||t.blocked||job.paused||t.speed||t.spool||t.bay.tug.speed)return
  switch(job.stage){
    case 'open':
      job.door=Math.min(1,job.door+dt/4)
      if(job.door===1)job.stage='extend'
      break
    case 'extend':
      job.belt=Math.min(1,job.belt+dt/5)
      if(job.belt===1)job.stage='transfer'
      break
    case 'transfer':
      job.travel+=dt/7
      if(job.travel>=1){
        job.travel=0
        if(++job.bags===bagCount)job.stage='retract'
      }
      break
    case 'retract':
      job.belt=Math.max(0,job.belt-dt/5)
      if(!job.belt)job.stage='close'
      break
    case 'close':
      job.door=Math.max(0,job.door-dt/4)
      if(!job.door)job.stage='done'
  }
}
