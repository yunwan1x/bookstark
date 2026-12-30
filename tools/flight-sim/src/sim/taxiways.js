import {pad} from './remote-stands.js'
import {a380} from './models.js'
// Local manoeuvring chart in metres. All path points follow the nose wheel.
// The planner, pavement markings, pilot display and steering controller share it.
export const stands=[226,366,466,566,666,766].map((s,i)=>({id:'P'+(i+1),s}))
export const apronStart=107,apronEnd=stands.at(-1).s+99
export const apronX=325, lane=173.5, noseArm=27, radius=55
export const noseArmFor=a=>a?.model==='a380'?a380.noseArm:noseArm
export const sideOf=r=>r.id==='hk'?-1:1
export const countLinks=r=>r.id==='hk'?9:7
export function linkAt(r,i,sign){
  const n=countLinks(r)
  return 77+i*(r.length-154)/(n-1)+(i>0&&i<n-1?Math.sin(i*4.7+sign*2.8)*42:0)
}
export function nosePosition(a){
  const noseArm=noseArmFor(a)
  return [a.x+noseArm*Math.sin(a.yaw),a.s+noseArm*Math.cos(a.yaw)]
}
// The two quarter-circle turns must fit between a runway connector and
// the stand. Reserve a straight section so steering can reverse smoothly.
const minimumExit=(a,stand)=>stands[stand].s+2*radius+(a.model==='a380'?80:5)
export function canReachStand(a,index,stand){
  const r=a.region
  return !!stands[stand]&&index>0&&index<countLinks(r)&&linkAt(r,index,sideOf(r))>minimumExit(a,stand)
}
export function canChangeStand(a,target){
  if(target!==undefined&&!stands[target])return false
  if(!a.grounded||a.touch)return true
  const g=a.ground
  if(!g.afterLanding)return false
  const [x,s]=nosePosition(a)
  // Once a turn has begun, a new path would point back behind the nose.
  const swing=a.model==='a380'&&g.exit>0&&s>linkAt(a.region,g.exit,sideOf(a.region))-radius-100
  if(Math.abs(x)>lane+(swing?6.5:1.5))return false
  const reachable=i=>!(g.exit>0)||canReachStand(a,g.exit,i)
  if(reachable(g.stand)&&s<=stands[g.stand].s+radius+5)return false
  const available=i=>s>stands[i].s+radius+5&&reachable(i)
  return target===undefined?stands.some((_,i)=>i!==g.stand&&available(i)):available(target)
}
export function roundCorners(points){
  const out=[points[0]]
  for(let i=1;i<points.length-1;i++){
    const [x,s]=points[i],prev=points[i-1],next=points[i+1]
    const ux=Math.sign(prev[0]-x),us=Math.sign(prev[1]-s)
    const vx=Math.sign(next[0]-x),vs=Math.sign(next[1]-s)
    for(let j=0;j<=40;j++){
      const theta=j*Math.PI/80,c=1-Math.sin(theta),d=1-Math.cos(theta)
      out.push([x+radius*(ux*c+vx*d),s+radius*(us*c+vs*d)])
    }
  }
  out.push(points.at(-1))
  return out
}
export function standLine(side,stand,a){
  return roundCorners([[side*lane,stand.s+radius],[side*lane,stand.s],[side*(apronX+noseArmFor(a)),stand.s]])
}
export function taxiLines(r,a){
  const paths=[],side=sideOf(r),n=countLinks(r)
  for(const sign of [-1,1])for(let i=0;i<n;i++){
    const s=linkAt(r,i,sign)
    if(i<n-1)paths.push(roundCorners([[sign*116,s],[0,s],[0,s+radius]]))
    if(i>0)paths.push(roundCorners([[0,s-radius],[0,s],[sign*116,s]]))
    if(sign===side){
      const start=[sign*lane,s+radius]
      if(i<n-1)paths.push(roundCorners([start,[sign*lane,s],[sign*116,s]]))
      if(i>0)paths.push(roundCorners([[sign*116,s],[sign*lane,s],[sign*lane,s-radius]]))
    }
  }
  for(const stand of stands)paths.push(standLine(side,stand,a))
  return paths
}
export function taxiRoute(a,inbound,index,stand){
  const noseArm=noseArmFor(a)
  const r=a.region,side=sideOf(r),d=lane*side
  const s=linkAt(r,index,side)
  if(inbound){
    const stop=stands[stand].s
    // Longer A380 wheelbase requires the nose to swing outside the
    // painted line to keep the inside wing gear on the paved fillet.
    if(a.model==='a380'&&canReachStand(a,index,stand)){
      const swing=side*5
      const route=roundCorners([[0,0],[0,s],[d+swing,s],[d+swing,s-radius]])
      route.pop()
      const blend=Math.min(100,s-stop-2*radius-5)
      for(let i=1;i<20;i++)route.push([d+swing*(1+Math.cos(i*Math.PI/20))/2,s-radius-blend*i/20])
      return route.concat(roundCorners([[d,s-radius-blend],[d,stop],[(apronX+noseArm)*side,stop]]))
    }
    return roundCorners([[0,0],[0,s],[d,s],[d,stop],[(apronX+noseArm)*side,stop]])
  }
  const short=Math.cos(a.yaw)>-.35&&Math.sin(a.yaw)*side<-.9
  return roundCorners([...(short?[]:[[d,Math.max(500,stands[stand].s+radius+10)]]),[d,77],[0,77],[0,264]])
}
export function routePoint(route,x,s){
  let best=Infinity,hit,remain=0
  for(let i=route.length-1;i>0;i--){
    const [x0,s0]=route[i-1],[x1,s1]=route[i]
    const dx=x1-x0,ds=s1-s0,len=Math.hypot(dx,ds)
    if(len<.00001)continue
    const along=Math.max(0,Math.min(len,((x-x0)*dx+(s-s0)*ds)/len))
    const px=x0+along*dx/len,ps=s0+along*ds/len
    const dist=(x-px)**2+(s-ps)**2
    if(dist<best){
      best=dist
      hit={i,px,ps,along,left:len-along,heading:Math.atan2(dx,ds),error:((x-px)*ds-(s-ps)*dx)/len,remaining:remain+len-along}
    }
    remain+=len
  }
  return hit
}
export function lookAhead(route,hit,meters){
  let {px,ps,i}=hit
  while(i<route.length){
    const [x,s]=route[i++],len=Math.hypot(x-px,s-ps)
    if(meters<len)return [px+meters*(x-px)/len,ps+meters*(s-ps)/len]
    px=x;ps=s;meters-=len
  }
  return [px,ps]
}
// Do not treat a pedal correction as a runway exit. Wait for the nose
// to reach the edge at an actual paved turn-off, allowing for tyre width.
export function manualExit(a){
  const r=a.region,[x,s]=nosePosition(a),side=Math.sign(x)
  if(Math.abs(x)<r.width/2-1.2||side*Math.sin(a.yaw)<.12||!onPavement(r,side*(r.width/2+1),s))return null
  if(side!==sideOf(r))return -1
  let best=0
  for(let i=1;i<countLinks(r);i++)
    if(Math.abs(linkAt(r,i,side)-s)<Math.abs(linkAt(r,best,side)-s))best=i
  return best
}
export function exitIndex(a){
  const side=sideOf(a.region)
  // Allow deceleration to taxi speed and leave room for both turns.
  const v=Math.hypot(a.vx,a.vs)
  const threshold=Math.max(a.s+noseArmFor(a)+radius+Math.max(10,(v*v-25)/(a.wet?2.65:3.6)),minimumExit(a,a.ground.stand))
  for(let i=1;i<countLinks(a.region);i++){
    if(linkAt(a.region,i,side)>threshold)return i
  }
  return -1
}
export function onPavement(r,x,s){
  const d=Math.abs(x)
  if(d<=r.width/2)return s>=0&&s<=r.length
  if(s<44.5||s>r.length-44.5)return false
  if(d>133&&Math.sign(x)!==sideOf(r))return d<=pad.outer&&s>=pad.start&&s<=pad.end
  if(d>=154){
    if(s<58.5||s>r.length-58.5)return false
    // The apron and service lanes form a single concrete slab (airfield.js).
    return d<=906
  }
  if(d>=99&&d<=133)return true
  const width=d>133?27+Math.abs(d-143.5)*1.2:16+Math.max(0,(61-d)*32/31,(d-87)*23/12)
  const i=Math.max(0,Math.min(countLinks(r)-1,Math.round((s-77)/(r.length-154)*(countLinks(r)-1))))
  return Math.abs(s-linkAt(r,i,Math.sign(x)))<=width
}
