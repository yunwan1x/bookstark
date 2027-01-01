import {parkedResult} from '../sim/flight.js'
import {canLeave} from '../sim/walk.js'
import {landingReport} from './landing.js'
import {rolloutPanel} from './rollout.js'

const $=id=>document.getElementById(id)
export function closePause(){
  const sheet=$('overlay')
  if(sheet.open)sheet.close()
  sheet.hidden=true
}

export function openPause(a,walk,keys=false){
  $('continueTaxi').hidden=!!walk||!parkedResult(a)
  $('keys').open=!!keys
  $('leaveAfter').hidden=!!walk||!canLeave(a)
  $('walkHelp').hidden=!walk
  $('resume').textContent=walk?'继续步行':'继续飞行'
  $('status').textContent=walk?'步行暂停':a.ended||(keys?'驾驶操作':'飞行暂停')
  $('resume').hidden=!walk&&!!a.ended
  $('keys').hidden=!!walk||!!a.ended
  const report=walk?{tip:'已步行 '+Math.round(walk.travel)+' 米',stats:[]}:landingReport(a)
  $('event').textContent=report.tip||'飞行 '+Math.floor(a.time)+' 秒 · '+(a.distance/1000).toFixed(1)+' km'
  $('landingStats').hidden=!report.stats.length
  $('landingStats').replaceChildren()
  for(const [label,value] of report.stats){
    const row=document.createElement('div'),b=document.createElement('b')
    b.textContent=value
    row.append(label,b)
    $('landingStats').append(row)
  }
  if(!walk&&report.stats.length&&a.rolloutLog?.rows.length){
    $('landingStats').append(rolloutPanel(a.rolloutLog.rows))
  }
  $('overlay').hidden=false
  $('overlay').showModal()
  $('pauseBody').scrollTop=0
}
