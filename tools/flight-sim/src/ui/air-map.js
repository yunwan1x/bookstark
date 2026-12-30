import {knots} from '../sim/aero.js'
import {rad,regions} from '../sim/regions.js'
import {inverse} from '../sim/globe.js'
import {approachFix} from '../sim/route.js'
import {circuitGeometry} from '../sim/journey.js'
import {sideOf} from '../sim/taxiways.js'
import {magneticAxis,headingOf,headingText,annunciations,approaching,deviation} from '../sim/guidance.js'

const nm=1852, white='#e4edf7',cyan='#80daf2',pink='#f861ef',ink='#080e1a'
const halfTurn=Array.from({length:49},(_,i)=>[Math.cos(i*Math.PI/48),Math.sin(i*Math.PI/48)])
const {start,end,radius}=circuitGeometry
export function circuitTrack(side){
  const arc=(centre,d)=>halfTurn.map(([x,s])=>[side*radius*(1-d*x),centre+d*radius*s])
  return [[0,0],...arc(start,1),...arc(end,-1),[0,0]]
}
const circuits=[circuitTrack(-1),circuitTrack(1)]
// Direction is where the wind originates in magnetic degrees. The arrow
// points downwind in the rotated chart, including during a crosswind crab.
export function windData(a){
  const direction=Math.atan2(-a.crosswind,a.wind)
  return {speed:Math.round(Math.hypot(a.wind,a.crosswind)*knots),
    from:headingText(magneticAxis(a)+direction/rad),relative:direction-a.yaw}
}

export const ndField=a=>a.route&&(!a.grounded||a.system?.instruments?.nd)?regions.tokyo:a.region

export function airFrame(a){
  const r=a.region
  const distance=(a.route?a.route.remaining:Math.hypot(a.x,r.threshold-a.s))/nm
  const approach=a.ap.mode==='APP'||a.arrival&&!a.missed
  const local=approach&&distance<3?3:approach&&distance<6?6:distance<10?10:20
  const auto=a.hazardMap?3:a.route&&distance>20?(distance>80?160:distance>40?80:40):local
  const range=[0,3,6,10,20,40][a.system?.instruments?.range]||auto
  const k=118/(range*nm),cos=Math.cos(a.yaw),sin=Math.sin(a.yaw)
  const point=(x,s)=>[k*((x-a.x)*cos-(s-a.s)*sin),-k*((x-a.x)*sin+(s-a.s)*cos)]
  const drift=Math.atan2(a.vx,a.vs)-a.yaw
  return {distance,range,point,drift}
}

// Plot great-circle bearings relative to the nose. The airport coordinate
// system changes in flight, so a distant fix cannot use runway x/s.
function routeLine(c,a,radius,range,roll){
  // During the initial go-around the fix is behind the aircraft. Wait
  // until the runway is clear before displaying the return leg.
  if(a.missed&&!a.clearedField)return
  const {lat,lon,joined}=a.route
  const project=target=>{
    const {distance,bearing}=inverse(lat,lon,target.lat,target.lon)
    const offset=(bearing-a.region.bearing)*rad-a.yaw
    const d=distance*radius/(range*nm)
    return [d*Math.sin(offset),-d*Math.cos(offset)]
  }
  const fix=project(approachFix),dest=project(regions.tokyo)
  const active=a.journey?.auto||roll==='DIR'||roll==='LOC'
  c.save()
  c.strokeStyle=active?pink:cyan;c.lineWidth=2
  if(!active)c.setLineDash([5,4])
  c.beginPath();c.moveTo(0,0)
  if(!joined)c.lineTo(...fix)
  c.lineTo(...dest);c.stroke()
  if(!joined&&Math.hypot(...fix)<radius){
    c.translate(...fix);c.rotate(Math.PI/4);c.setLineDash([])
    c.fillStyle=ink;c.fillRect(-3,-3,6,6);c.strokeRect(-3,-3,6,6)
  }
  c.restore()
}

// Heading-up local display. The runway extension is a reference only.
export function drawAirMap(c,a,text,line){
  const {distance,range,point,drift}=airFrame(a),p=a.ap,r=a.region
  c.save()
  c.beginPath();c.arc(0,0,119,-Math.PI,0);c.lineTo(119,14);c.lineTo(-119,14);c.clip()
  if(a.hazardMap){
    const {cells,width}=a.hazardMap
    const size=width*118/(range*nm)
    for(const {x,s,height} of cells){
      const [u,v]=point(x,s)
      if(v>size||u*u+v*v>(119+size)**2)continue
      const above=height-a.h
      c.fillStyle=above>=0?'#ef3838cb':above>=-75?'#ffad36af':'#53805c99'
      c.save();c.translate(u,v);c.rotate(-a.yaw)
      c.fillRect(-size/2,-size/2,size+.2,size+.2)
      c.restore()
    }
  }
  function path(points,color,width=2,dash=[]){
    c.setLineDash(dash);c.strokeStyle=color;c.lineWidth=width
    c.beginPath()
    for(const [x,s] of points)c.lineTo(...point(x,s))
    c.stroke();c.setLineDash([])
  }
  const target=[0,r.threshold],roll=annunciations(a).active[1]
  path([[0,r.threshold-10*nm],target],roll==='LOC'?pink:cyan,1.6,[6,4])
  if(a.route&&(!a.route.joined||a.s<r.threshold))routeLine(c,a,118,range,roll)
  else if(roll==='DIR'&&Number.isFinite(p.directS)){
    path([[a.x,a.s],[0,p.directS]],pink,2.4)
    const [x,y]=point(0,p.directS)
    c.save();c.translate(x,y);c.rotate(Math.PI/4)
    c.strokeStyle=pink;c.lineWidth=2;c.strokeRect(-3,-3,6,6);c.restore()
  }else if(!a.route&&a.journey?.auto&&p.mode!=='APP'){
    path(circuits[sideOf(r)<0?0:1],pink,2.3)
  }
  path([target,[0,r.length]],white,4.5)
  path([target,[0,r.length]],ink,1.5)
  const [u,v]=point(...target)
  if(v< -21&&v> -79&&Math.abs(u)<67){
    const x=u+(u>12?-21:21)
    c.fillStyle=ink;c.fillRect(x-13,v-9,26,15)
    text(r.runway,x,v+3,12,white)
  }
  // Ground track and the two range arcs make crosswind drift visible.
  c.save();c.rotate(drift)
  line(0,-11,0,-85,'#e0f0fcaa',1.1)
  for(const m of [118/3,236/3])line(-4,-m,4,-m,white,1.4)
  c.restore();c.restore()
  if(roll==='HDG'){
    c.save();c.rotate((p.heading-headingOf(a))*rad)
    line(-7,-120,-7,-112,pink,2)
    line(-7,-112,0,-117,pink,2);line(0,-117,7,-112,pink,2);line(7,-112,7,-120,pink,2)
    c.restore()
  }
  if(a.model==='a380'){
    line(-11,0,11,0,'#ffdb67',2.2);line(0,-10,0,11,'#ffdb67',2)
    line(-4,8,4,8,'#ffdb67',2)
  }else{
    line(-10,6,0,-9,white,1.8);line(0,-9,10,6,white,1.8);line(0,-9,0,10,white,1.8)
  }
  c.fillStyle=ink;c.fillRect(-102,1,47,19);c.fillRect(31,1,72,19)
  if(a.hazardMap)text('TERR',-64,-13,11,a.terrainRisk?.urgent?'#ff564c':'#ffb54d')
  text(range+' NM',-99,15,12,cyan,'left')
  text('RW '+distance.toFixed(1),99,15,12,white,'right')
}

// A full heading rose and a local runway course display share the same card.
export function drawRose(c,a,text,line,ils){
  const {distance,range,point,drift}=airFrame(a),hdg=headingOf(a)
  const bug=a.model==='a380'?cyan:pink
  c.save();c.translate(0,-58)
  const circle=(x,y,r,color=white)=>{
    c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.strokeStyle=color;c.lineWidth=1;c.stroke()
  }
  circle(0,0,65)
  for(let i=0;i<360;i+=5){
    c.save();c.rotate((i-hdg)*rad)
    line(0,-65,0,i%10?-62:-59,white,1.2)
    if(i%30===0)text(i/10||36,0,-47,11)
    c.restore()
  }
  for(let i=0;i<8;i++){
    c.save();c.rotate(i*Math.PI/4)
    line(0,-70,0,-65,i?white:'#ffdb67',i?1.3:2.2)
    c.restore()
  }
  c.save();c.rotate((a.ap.heading-hdg)*rad)
  line(-5,-69,0,-63,bug,2);line(5,-69,0,-63,bug,2);c.restore()
  if(ils){
    const valid=approaching(a)
    c.save();c.rotate((ndField(a).magnetic-hdg)*rad)
    line(0,-46,0,-25,pink,2);line(-4,-34,0,-43,pink,2);line(4,-34,0,-43,pink,2)
    line(0,25,0,46,pink,2)
    if(valid){
      for(const i of [-2,-1,1,2])circle(16*i,0,2)
      const dx=Math.max(-38,Math.min(38,-a.x*1.41*16/20))
      line(dx,-24,dx,24,pink,2)
    }
    c.restore()
    for(let i=-2;i<=2;i++)circle(86,19*i,2)
    text('G/S',86,-48,11,cyan)
    if(valid){
      const dy=Math.max(-43,Math.min(43,deviation(a)*1.9*19/23))
      for(const d of [-1,1]){
        line(80,dy,86,dy+6*d,pink,2);line(86,dy+6*d,92,dy,pink,2)
      }
    }else text('NO ILS',0,28,11,'#ffb24b')
  }else{
    circle(0,0,32.5,'#496682')
    c.save();c.beginPath();c.arc(0,0,65,0,Math.PI*2);c.clip()
    const project=(x,s)=>point(x,s).map(n=>n*65/118)
    const runway=project(0,a.region.threshold),roll=annunciations(a).active[1]
    line(...project(0,a.region.threshold-10*nm),...runway,roll==='LOC'?pink:cyan,1)
    line(...runway,...project(0,a.region.length),white,3)
    if(a.route&&(!a.route.joined||a.s<a.region.threshold))routeLine(c,a,65,range,roll)
    else if(roll==='DIR'&&Number.isFinite(a.ap.directS))line(0,0,...project(0,a.ap.directS),pink,2)
    else if(!a.route&&a.journey?.auto&&a.ap.mode!=='APP'){
      c.beginPath()
      for(const [x,s] of circuits[sideOf(a.region)<0?0:1])c.lineTo(...project(x,s))
      c.strokeStyle=pink;c.lineWidth=1.7;c.stroke()
    }
    if(Math.hypot(a.vx,a.vs)>1){
      c.rotate(drift);line(0,-11,0,-61,'#70ed9f',1.6)
    }
    c.restore()
  }
  line(-11,0,11,0,'#ffdb67',2);line(0,-12,0,11,'#ffdb67',2);line(-5,9,5,9,'#ffdb67',2)
  c.restore()
  text(ils?'ILS':'ROSE',-99,-102,12,cyan,'left')
  text(ils?'CRS '+Math.round(ndField(a).magnetic)+'°':range+' NM',-99,15,12,cyan,'left')
  text('RW '+distance.toFixed(1),99,15,12,white,'right')
}
