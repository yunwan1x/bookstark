import {knots,feet} from '../sim/aero.js'
import {rad} from '../sim/regions.js'
import {headingText} from '../sim/guidance.js'
import {takeoffSpeeds} from '../sim/runway.js'
import {fuelFlow} from '../ui/instruments.js'

// Local coordinates use the same tangent plane as the simulator map.
// Magnetic bearings are based on the local runway, not true north.
export function position(a){
  const r=a.region,s=a.s-r.threshold,t=r.bearing*rad
  const metres=40075016.686/360
  return {
    lat:r.lat+(s*Math.cos(t)-a.x*Math.sin(t))/metres,
    lon:r.lon+(s*Math.sin(t)+a.x*Math.cos(t))/(metres*Math.cos(r.lat*rad))
  }
}
function coordinate(value,axis){
  const minute=Math.round(Math.abs(value)*6000)
  const direction=axis==='lat'?(value<0?'S':'N'):(value<0?'W':'E')
  return direction+String(Math.floor(minute/6000)).padStart(axis==='lat'?2:3,'0')+'°'+
    (minute%6000/100).toFixed(2).padStart(5,'0')
}
const clock=units=>Math.floor(units/60)+':'+String(Math.floor(units)%60).padStart(2,'0')
export function progress(a){
  const ds=a.region.threshold-a.s,range=Math.hypot(ds,a.x)
  const closing=range>1?(ds*a.vs-a.x*a.vx)/range:0
  const seconds=!a.grounded&&closing>1?Math.round(range/closing):Infinity
  return {
    distance:(range/1852).toFixed(1),
    speed:Math.round(Math.hypot(a.vx,a.vs)*knots),
    fuel:a.system.tank.reduce((sum,v)=>sum+v,0)/1000,
    bearing:range>1?headingText(a.region.magnetic+Math.atan2(-a.x,ds)/rad)+'°':'---',
    // Time to the runway at current closing speed. Suppress a misleading
    // time estimate while stationary, taxiing or diverging from the field.
    ete:seconds<3600?clock(seconds):seconds<360000?clock(seconds/60):'--:--',
    eteLabel:seconds<3600?'ETE M:S':'ETE H:M'
  }
}

// Each flight-planning page has three line-select positions. The small
// right column carries live reference values, never uncommitted targets.
export function cduPage(a){
  const {page,flightNo}=a.fmc,p=a.ap,r=a.region
  const data=progress(a)
  const groundSpeed=Math.hypot(a.vx,a.vs)
  switch(page){
    case 'RTE':return ['ACT RTE 1','1/3',[
      ['HDG',headingText(p.heading)+'°','RWY',r.runway],
      ['ALT FT',p.altitude,'FIELD',r.airport],
      ['FLT NO',flightNo||'--------']
    ]]
    case 'PERF':return ['APPROACH REF','2/3',[
      ['IAS KT',p.speed,'ACTUAL',Math.round(a.air.ias)],
      ['VREF KT',p.vref,'FLAPS',Math.round(a.flaps)+'°'],
      ['GROSS T',(a.mass/1000).toFixed(1),'RWY',r.runway]
    ]]
    case 'PROG':return ['PROGRESS','3/3',[
      ['DIST NM',data.distance,'RWY',r.runway],
      ['GS KT',data.speed,data.eteLabel,data.ete],
      ['FUEL T',data.fuel.toFixed(1),'FIELD',r.airport]
    ]]
    case 'NAV':return ['NAV DATA','1/4',[
      ['BRG MAG',data.bearing,'DIST NM',data.distance],
      ['TRK MAG',groundSpeed>.5?headingText(r.magnetic+Math.atan2(a.vx,a.vs)/rad)+'°':'---','GS KT',data.speed],
      ['RWY CRS',headingText(r.magnetic)+'°','RWY',r.runway]
    ]]
    case 'POS':{
      const {lat,lon}=position(a)
      return ['POS REF','2/4',[
        ['LATITUDE',coordinate(lat,'lat')],
        ['LONGITUDE',coordinate(lon,'lon')],
        ['ALT FT',Math.round((a.h+r.elevation)*feet),'FIELD',r.airport]
      ]]
    }
    case 'FUEL':{
      const flow=a.system.tank.reduce((sum,_,i)=>sum+fuelFlow(a,i),0)
      return ['FUEL DATA','3/4',[
        ['FOB T',data.fuel.toFixed(2),'FF KG/H',Math.round(flow)],
        ['GW T',(a.mass/1000).toFixed(1),'ZFW T',(a.mass/1000-data.fuel).toFixed(1)],
        ['ENDUR H:M',flow>0?clock(data.fuel*60000/flow):'--:--']
      ]]
    }
    case 'TO':{
      const valid=a.grounded&&!a.touch&&!a.ground.rejected&&a.flaps>=9.95&&a.flaps<=20.05&&Math.abs(a.flaps-a.flapTarget)<.05
      const {v1,vr,v2}=takeoffSpeeds(a)
      return ['TAKEOFF REF','4/4',[
        ['V1 KT',valid?v1:'---','RWY',r.runway],
        ['VR KT',valid?vr:'---','FLAPS',Math.round(a.flaps)+'°'],
        ['V2 KT',valid?v2:'---','SURFACE',a.wet?'WET':'DRY']
      ]]
    }
  }
}
