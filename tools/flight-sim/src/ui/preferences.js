import {readRollout} from '../sim/rollout-log.js'
import {stands} from '../sim/taxiways.js'
import {readTrack,flightTrack} from '../sim/recorder.js'
import {feet,knots} from '../sim/aero.js'
import {landingReport} from './landing.js'
import {scenarios,createFlight} from '../sim/flight.js'

export const weatherNames={day:['多云','16:20'],sunset:['黄昏','18:10'],night:['雨夜','20:40']}

// Older saves may contain form values as strings. Never coerce objects or
// discard unrelated preferences when a scene or a control has been retired.
function number(value){
  return typeof value==='string'&&/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(value.trim())?Number(value):value
}
const metLimits=[['gust',0,12],['shear',-15,15],['isaOffset',-25,25],['qnh',970,1040],['wind',-10,20],['crossShear',-12,12],['crosswind',-10,10]]
function readConditions(value){
  if(!value||typeof value.weather!=='string'||!Object.hasOwn(weatherNames,value.weather))return
  const out={weather:value.weather}
  for(const [key,min,max] of metLimits){
    if((key==='gust'||key==='crossShear')&&value[key]===undefined)continue
    const n=value[key]
    if(!Number.isInteger(n)||n<min||n>max)return
    out[key]=n
  }
  return out
}
export function restoreSettings(saved,mobile){
  const config={stand:0,lesson:'manual',id:'takeoff',weather:'day',wind:0,crosswind:0,direct:false,quality:1,view:'cockpit',assist:true,mobile,audio:true}
  if(!saved||typeof saved!=='object'||Array.isArray(saved))return config
  if(typeof saved.id==='string'&&Object.hasOwn(scenarios,saved.id))config.id=saved.id
  if(config.id==='circuit'&&saved.route===true){
    config.route=true
    config.routeStart=['manual','walk'].includes(saved.routeStart)?saved.routeStart:'auto'
  }
  if(['gentle','off'].includes(saved.motion))config.motion=saved.motion
  if(saved.onlineTerrain===true)config.onlineTerrain=true
  if(typeof saved.weather==='string'&&Object.hasOwn(weatherNames,saved.weather))config.weather=saved.weather
  if(['manual','auto','challenge'].includes(saved.lesson))config.lesson=saved.lesson
  if(['cockpit','external','wing','engine','side','tail','terminal'].includes(saved.view))config.view=saved.view
  const stand=number(saved.stand)
  if(Number.isInteger(stand)&&stands[stand])config.stand=stand
  const quality=number(saved.quality)
  if([.75,1,1.5].includes(quality))config.quality=quality
  for(const [key,min,max] of metLimits){
    const value=number(saved[key])
    if(Number.isInteger(value)&&value>=min&&value<=max)config[key]=value
  }
  for(const key of ['direct','assist','mobile','audio']){
    const value=saved[key]
    if(typeof value==='boolean')config[key]=value
    else if(value==='true'||value==='false')config[key]=value==='true'
  }
  return config
}

export function planLabels({region,full,route}){
  if(route)return [['VHHH','香港国际'],['RJTT','东京羽田']]
  const airport=[region.airport,region.id==='tokyo'?'东京羽田':'香港国际']
  return [airport,full?airport:[region.runway,'本场跑道']]
}

// The practice hints end after touchdown, but restarting still uses the original entry point.
export function launchFlight(config,{hangar=false,practice=false,explore=false,taxiStart=false,quickStart=false}={}){
  const weather=hangar||practice?'day':config.weather
  const id=hangar||explore||quickStart?'takeoff':practice?'final':taxiStart?(scenarios[config.id].region.id==='tokyo'?'circuitJP':'circuit'):config.id
  const route=!!config.route&&id==='circuit'&&!taxiStart
  const a=createFlight(id,{route,model:config.model,isaOffset:practice||hangar?0:config.isaOffset,qnh:practice||hangar?1013:config.qnh,shear:practice||hangar?0:(config.shear??0)/knots,
    crossShear:practice||hangar?0:(config.crossShear??0)/knots,
    gust:practice||hangar?0:(config.gust??0)/knots,
    wind:practice||hangar?0:config.wind/knots,crosswind:practice||hangar?0:config.crosswind/knots,
    stand:config.stand,taxiStart,parked:explore||hangar,direct:!practice&&config.direct,wet:weather==='night',
    challenge:!practice&&config.lesson==='challenge',auto:!practice&&config.lesson==='auto'})
  const [hh,mm]=weatherNames[weather][1].split(':').map(Number)
  a.conditions={weather,qnh:a.qnh,isaOffset:a.isaOffset,wind:Math.round(a.wind*knots),
    crosswind:Math.round(a.crosswind*knots),shear:Math.round((a.windLayer?.delta??0)*knots)}
  if(a.windLayer){
    a.conditions.wind=Math.round(a.windLayer.head*knots)
    a.conditions.crosswind=Math.round(a.windLayer.cross*knots)
  }
  if(a.windLayer?.crossDelta)a.conditions.crossShear=Math.round(a.windLayer.crossDelta*knots)
  if(a.gust)a.conditions.gust=Math.round(a.gust*knots)
  a.terminalMinutes=hh*60+mm
  a.motion=config.motion||'normal'
  a.practice=practice
  a.launch={practice,explore}
  if(route||config.onlineTerrain===true)a.launch.onlineTerrain=config.onlineTerrain===true
  if(route){
    a.name='香港 → 东京羽田'
    a.launch.routeStart=config.routeStart||'auto'
  }
  if(taxiStart)a.launch.taxiStart=true
  if(quickStart)a.launch.quickStart=true
  return {a,weather}
}

export function restoreHistory(rows){
  if(!Array.isArray(rows))return []
  const logs=[]
  for(const row of rows){
    if(typeof row?.name!=='string'||!row.name.trim())continue
    const log={name:row.name}
    for(const key of ['date','result','details'])
      log[key]=typeof row[key]==='string'?row[key]:''
    for(const key of ['seconds','distance','height']){
      const n=number(row[key])
      log[key]=Number.isFinite(n)&&n>=0?row[key]:'—'
    }
    if(typeof row.aircraft==='string')log.aircraft=row.aircraft.slice(0,64)
    const conditions=readConditions(row.conditions)
    if(conditions)log.conditions=conditions
    const rollout=readRollout(row.rollout)
    if(rollout)log.rollout=rollout
    const track=readTrack(row.track)
    if(track)log.track=track
    logs.push(log)
    if(logs.length===30)break
  }
  return logs
}

// Continuing taxi or reboarding keeps the same aircraft and cumulative clock.
// Update its summary in place. Restarting creates a new aircraft and record.
export function flightLogger(logs,save){
  let aircraft,record,lastTime
  return a=>{
    if(!a||a.time<1)return
    const done=a.journey?.phase==='done'
    if(aircraft!==a){
      aircraft=a
      record={date:new Date().toLocaleString('zh-CN'),name:a.name}
      if(a.aircraft)record.aircraft=a.aircraft
      if(a.conditions)record.conditions={...a.conditions}
      logs.unshift(record)
      if(logs.length>30)logs.length=30
    }else if(lastTime===a.time&&(!done||record.result==='航程完成'))return
    lastTime=a.time
    const rollout=readRollout(a.rolloutLog?.rows)
    if(rollout)record.rollout=rollout
    else delete record.rollout
    const track=flightTrack(a)
    if(track)record.track=track
    record.seconds=Math.floor(a.time)
    record.height=Math.round((a.maxHeight+(a.route?a.region.elevation:0))*feet)
    record.distance=(a.distance/1000).toFixed(1)
    record.result=a.ended||(done?'航程完成':record.result||(a.landing?'已着陆':'结束飞行'))
    record.details=a.touch||a.landing?landingReport(a).stats.map(pair=>pair.join(' ')).join(' · '):''
    save()
  }
}
