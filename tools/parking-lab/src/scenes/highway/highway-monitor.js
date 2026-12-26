import {spurPath} from './highway-stops.js'
import {join,mergeEnd} from './highway-junction.js'
import {roadPose} from './highway-sim.js'
import {LEFT,RIGHT,automaticSignalBits} from '../../vehicles/turn-indicators.js'

// Both the compact status strip and the instrument display use bumper gap.
// On a lane change the assistance target can switch before the car centre
// crosses the marking. Keep that distinction in both views.
export const leadRange=260
export function shownLeader(sim){
  return sim.gap<leadRange?sim.traffic.find(v=>v.id===sim.leadId):undefined
}

// The small display has a compressed perspective. Preserve the direction
// of a bend relative to the car while keeping the furthest target in frame.
export function trafficDisplay(ctx,sim,litBits){
  const {ego,traffic}=sim
  // Accept legacy callers that supply only the automatic blinker phase.
  const selfBits=typeof litBits==='boolean'?(litBits?automaticSignalBits(ego.signal):0):litBits||0
  const lead=shownLeader(sim)
  function gradient(x0,y0,x1,y1,stops){
    const p=ctx.createLinearGradient(x0,y0,x1,y1)
    for(const [t,c] of stops)p.addColorStop(t,c)
    return p
  }
  function rect(x,y,w,h,r,color){
    ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=color;ctx.fill()
  }
  function poly(pts,fill){
    ctx.beginPath()
    for(const p of pts)ctx.lineTo(...p)
    ctx.closePath();ctx.fillStyle=fill;ctx.fill()
  }
  const sky=gradient(0,0,0,330,[[0,'#223644'],[.20,'#1b323e'],[1,'#06121b']])
  ctx.fillStyle=sky;ctx.fillRect(0,0,504,330)
  const hub=sim.network?.current,station=ego.s-hub?.s
  const ramp=hub?.chosen&&station<join
  const aux=station>=-260&&station<0||hub?.chosen&&station<mergeEnd
  const spur=sim.stops?.inSpur||sim.stops?.active&&ego.offset>5.62
  const path=d=>spurPath(sim.stops.place,sim.stops.distance+d,sim.stops.ticket)
  const centre=spur?path(0):sim.city?1.8*sim.lanes:ramp?7.5:aux?1.875:0
  const half=spur?2.08:sim.city?1.86+centre:ramp?1.875:aux?7.5:5.625
  const home=sim.city?sim.city.to:ramp?2:Math.max(-1,Math.min(aux?2:1,ego.lane+(ego.signal||0)))
  const pose=sim.network?.pose??roadPose
  const base=pose(ego.s,0,ego.s),sine=Math.sin(base.yaw),cosine=Math.cos(base.yaw)
  const cache=new Map()
  function bend(d){
    if(cache.has(d))return cache.get(d)
    const p=pose(ego.s+d,0,ego.s)
    let offset=2.2*Math.tanh(((p.x-base.x)*cosine+(p.z-base.z)*sine)*.127)
    if(spur){
      const shift=path(d)-centre
      // Use a compressed curve so that the off-ramp remains legible
      // on the small instrument display even 25 m off the main lane.
      offset+=Math.tanh(shift/6)*5.1
    }
    cache.set(d,offset)
    return offset
  }
  function point(x,d){
    const f=1/(1+Math.max(-14,d)*.020)
    return [252+35*(x-.42*ego.offset-.58*centre+bend(d))*f,d>=0?15+223*f:238-d*4.]
  }
  function edge(x,a,b){
    const pts=[point(x,a)]
    if(a<0)pts.push(point(x,0))
    for(let d=8;d<b;d+=10)pts.push(point(x,d))
    pts.push(point(x,b))
    return pts
  }
  function strip(a,b,col){
    poly([...edge(a,-24,304),...edge(b,-24,304).reverse()],col)
  }
  strip(centre-half-.35,centre+half+.35,'#3b5665')
  const asphalt=gradient(0,32,0,330,[[0,'#304854'],[.54,'#1c3242'],[1,'#0b1d29']])
  strip(centre-half,centre+half,asphalt)
  const route=gradient(0,42,0,330,[[0,'#3a6070'],[.50,'#207688'],[1,'#164760']])
  const c=spur?centre:sim.city?3.6*sim.lanes*home:3.75*home
  const auto=!sim.mode||sim.mode==='auto'
  if(auto)strip(c-1.74,c+1.74,route)
  for(const sign of [-1,1]){
    if(auto)strip(c+sign*1.66,c+sign*1.73,'#63c6d4')
    strip(centre+sign*half-.047,centre+sign*half+.047,'#b8c7cd')
  }
  for(let x=centre-half+3.75;!spur&&x<centre+half;x+=3.75){
    ctx.strokeStyle='#adc3cc'
    for(let d=-24-(ego.s%15);d<290;d+=15){
      ctx.lineWidth=Math.min(3.6,2.9/(1+.009*Math.max(0,d)))
      ctx.beginPath();ctx.moveTo(...point(x,d));ctx.lineTo(...point(x,d+6));ctx.stroke()
    }
  }
  const mist=gradient(0,20,0,118,[[0,'#223644'],[.4,'#22364476'],[1,'#23384900']])
  ctx.fillStyle=mist;ctx.fillRect(0,0,504,118)
  function vehicle(v){
    const d=v.s-ego.s,self=v===ego,lock=lead===v
    if(!self&&spur&&Math.abs(v.offset-centre)>3.6||!self&&ramp&&v.lane!==2||v.opposite||d< -23||d>leadRange&&!lock)return
    const [x,y]=point(v.offset,d),tall=v.type==='truck'||v.type==='bus'
    const k=self?1:.32+.61/(1+.036*Math.max(d,0))
    const w=(tall?74:61)*k,h=(tall?104:72)*k
    const body=self?'#52dcd4':lock?'#8cf7ae':'#c6d6e1'
    const trim=self?'#24858a':lock?'#42937f':'#758ca0'
    const tint=gradient(x-w*.52,y,x+w*.49,y,[[0,trim],[.22,'#e4f3fa'],[.51,body],[.8,body],[1,trim]])
    const shade=gradient(x,y-h*.31,x,y+h*.19,[[0,'#395869'],[1,'#0b1b25']])
    const lit=self?selfBits:((sim.time*1.5+v.id*.37)%1)<.5?automaticSignalBits(v.signal):0
    rect(x-w*.58,y-h*.33,w*1.16,h*.97,w*.22,'#07141cc2')
    for(const sign of [-1,1]){
      rect(x+sign*w*.464-w*.078,y+h*.26,w*.156,h*.276,w*.054,'#071216')
    }
    rect(x-w*.5,y-h*.49,w,h,w*(tall?.066:.204),body)
    rect(x-w*.49,y-h*.468,w*.98,h*.93,w*(tall?.062:.194),tint)
    if(tall){
      rect(x-w*.458,y-h*.076,w*.916,h*.467,w*.032,trim)
      rect(x-w*.425,y-h*.045,w*.84,h*.41,w*.02,body)
      rect(x-w*.016,y-h*.04,w*.032,h*.386,0,trim)
      rect(x-w*.48,y+h*.386,w*.96,h*.079,w*.024,'#1f2a33')
    }else{
      poly([[x-w*.438,y-h*.179],[x-w*.323,y-h*.378],[x+w*.323,y-h*.378],
            [x+w*.438,y-h*.179],[x+w*.413,y+h*.157],[x-w*.413,y+h*.157]],shade)
      rect(x-w*.317,y-h*.266,w*.634,h*.206,w*.059,self?'#2c525f':body)
      rect(x-w*.48,y+h*.228,w*.96,h*.106,w*.046,'#1b3441')
      rect(x-w*.32,y+h*.404,w*.64,h*.064,w*.032,trim)
      rect(x-w*.12,y+h*.332,w*.24,h*.048,w*.012,'#e1f4fd')
    }
    for(const sign of [-1,1]){
      const color=lit&(sign<0?LEFT:RIGHT)?'#ffbe4e':v.brake?'#ff4649':'#bd3b46'
      rect(x+sign*w*.329-w*.119,y+h*(tall?.386:.254),w*.238,h*.066,w*.027,color)
    }
    if(lock)rect(x-w*.704,y+h*.667,w*1.408,4,2,'#8cf7ae')
  }
  for(const v of traffic.filter(v=>!v.opposite).sort((a,b)=>b.s-a.s))vehicle(v)
  vehicle(ego)
  if(spur&&sim.stops.place.toll&&sim.stops.distance<2){
    const t=sim.stops
    const d=2.92-t.distance
    if(d<130){
      const [x,y]=point(centre,d)
      const width=137/(1+.02*d),open=t.gates[t.ticket?1:0]>.91
      rect(x-width/2,y-1,width,5,2,open?'#69efae':'#fd8f5b')
    }
  }
  if(lead){
    rect(192,3,120,34,14,'#102a31e3')
    ctx.textAlign='center';ctx.fillStyle='#a9ffdb';ctx.font='bold 25px Arial'
    ctx.fillText(Math.round(sim.gap)+' m',252,29)
  }
}
