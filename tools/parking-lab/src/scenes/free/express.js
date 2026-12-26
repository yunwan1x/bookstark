// Same city frame all the way. The southern viaduct carries through
// traffic over both toll roads; it is not a scene change.
import {expressSites,expressState} from './express-sites.js'

const {sin,cos,PI}=Math,deck=8.3
const ramp={kind:'highway',custom:true,oneWay:true,width:7,limit:60}
const trunk={kind:'highway',lanes:2,width:19,limit:100}
const blend=(v,min,max)=>{
  const t=Math.max(0,Math.min(1,(v-min)/(max-min)))
  return t*t*(3-2*t)
}
const sample=(count,fn)=>Array.from({length:count+1},(_,i)=>fn(i/count))
const xyz=p=>[p.x,p.z,p.y]
function curve(start,a,b,end,n=360){
  return sample(n,t=>start.map((x,i)=>x*(1-t)**3+3*a[i]*t*(1-t)**2+3*b[i]*t*t*(1-t)+end[i]*t**3))
}
function arc(x,z,r,a,b,y=0){
  const n=Math.ceil(Math.abs(a-b)*r/8)
  return sample(n,t=>[x+r*sin(a+(b-a)*t),z-r*cos(a+(b-a)*t),y])
}
function elevation(points,fn){
  return points.map(([x,z],i)=>[x,z,fn(i/(points.length-1))])
}
// One continuous 2 x 2-lane ring. Keep both service tapers on straight,
// level sections so their deck, doors, wheels and barriers coincide.
function mainline(net){
  const west=curve([1160,-4450],[1160,-6040],[-1150,-6510],[-1150,-8100])
  const east=curve([4950,-7730],[4950,-6230],[2670,-5950],[2670,-4450])
  net.add('G3','gMerge','restIn',[
    ...elevation(west,t=>deck*(1-blend(t,0,1))+7*sin(PI*t)**2),
    ...arc(300,-9400,1450,-PI/2,0),[1450,-10850]
  ],{...trunk,name:'G3 北岭高速'})
  const rest=net.add('G3park','restIn','restOut',[[1450,-10850],[2300,-10850]],{...trunk,name:'G3 云栖段'})
  net.add('G40','restOut','bayIn',[
    [2300,-10850],...arc(3500,-9400,1450,0,PI/2),[4950,-8580]
  ],{...trunk,name:'G40 滨河高速'})
  const bay=net.add('G40bay','bayIn','bayOut',[[4950,-8580],[4950,-7730]],{...trunk,name:'G40 应急带'})
  net.add('G40north','bayOut','binExit',elevation(east,t=>deck*blend(t,0,1)+8*sin(PI*t)**2),
    {...trunk,name:'G40 滨河出口'})
  const se=net.add('G40south','binExit','gReturn',[
    [2670,-4450,deck],...arc(1915,-3410,755,PI/2,PI,deck)
  ],{...trunk,name:'南枢纽 · 返程匝道',limit:80})
  const sw=net.add('G3south','gReturn','gMerge',[
    ...arc(1915,-3410,755,PI,PI*1.5,deck),[1160,-4450,deck]
  ],{...trunk,name:'南枢纽 · 北岭方向',limit:80})
  return {rest,bay,se,sw}
}

// The same cross sections define each strip of asphalt, the folded metal
// rails and their swept-contact boxes. A null edge leaves an open merge.
function ribbon(data,road,sections){
  data.strips.push({road,sections})
  let a
  for(const b of sections){
    if(a)for(const key of ['left','right']){
      if(a[key]&&b[key])data.rail(a[key],b[key])
    }
    a=b
  }
}
function splitMarker(net,data,trunk,start,end,entering=false){
  const pose=(d,l)=>trunk.pose(entering?end-d:start+d,l)
  const p=pose(end-start-1.12,9.39)
  if(entering)p.yaw+=PI
  net.solid({...p,w:.5,l:1.71,h:1.86,name:'匝道防撞垫'})
  data.tapers.push({pose,p,length:end-start})
}
function crossings(net,data,{se,sw}){
  // The two city ramps pass under the southern deck. The return connector
  // shares a taper with the exit ramp before the bridge.
  for(const entering of [true,false]){
    const trunk=entering?sw:se
    const start=entering?'qingOut':'binExit',end=entering?'gMerge':'returnJoin'
    const length=entering?2116:1260
    const frame=(d,off=0)=>{
      const p=d<800?trunk.pose(entering?trunk.length-d:d):
        {x:entering?1160:2670,z:-4450+d,yaw:entering?0:PI}
      return {x:p.x+off*cos(p.yaw),z:p.z+off*sin(p.yaw),yaw:p.yaw,
        y:deck*(1-blend(d,470,1040))}
    }
    const lateral=d=>40*blend(d,0,610)
    const points=sample(Math.ceil(length/4),t=>{
      const d=t*length
      return xyz(frame(d,lateral(d)))
    })
    const road=net.add(entering?'merge':'leave',start,end,entering?points.reverse():points,
      {...ramp,name:entering?'青岚加速车道':'滨河减速车道'})
    const strips=sample(Math.ceil(length/4),t=>{
      const d=t*length,x=lateral(d)
      const u=x-3.5,v=Math.max(x+3.5,9.5+3.8*blend(d,0,126))
      const l=frame(d,Math.max(9.49,u)),r=frame(d,v)
      return {l,r,left:u>9.5?l:null,right:entering||d<1198?r:null,d}
    })
    const opening=strips.find(q=>q.left).d
    const first=entering?trunk.length-opening:0,last=entering?trunk.length:opening
    trunk.openings.push({side:1,start:first,end:last})
    splitMarker(net,data,trunk,first,last,entering)
    ribbon(data,road,strips)
  }

  // Missed exit. The next right turn dives inside the elevated loop and
  // joins the lower road, without changing the vehicle state or its yaw.
  const p=sw.pose(185,23)
  const R=240,cx=p.x+R*cos(p.yaw),cz=p.z+R*sin(p.yaw)
  const turn=arc(cx,cz,R,p.yaw-PI/2,-PI/2,deck)
  const tail=curve([2560,-3505],[2560,-3400],[2630,-3300],[2630,-3190],90)
  const split=sample(47,t=>xyz(sw.pose(185*t,23*blend(t,0,1))))
  const branch=net.add('returnRamp','gReturn','returnJoin',[
    ...split,...turn,
    ...sample(76,t=>[cx-R,cz+(-3400-cz)*t,deck*(1-blend(t,0,1))]),
    ...arc(cx-R+375,-3400,375,-PI/2,0),
    ...arc(2290,-3505,270,0,PI/2),...tail
  ],{...ramp,name:'南枢纽 · 滨河返程',limit:50})
  sw.openings.push({side:1,start:0,end:108})
  splitMarker(net,data,sw,0,108)
  const strips=sample(47,t=>{
    const d=t*185,x=23*blend(t,0,1)
    const l=sw.pose(d,Math.max(9.49,x-3.5)),r=sw.pose(d,Math.max(9.5+3.8*blend(d,0,66),x+3.5))
    return {l,r,left:x-3.5>9.5?l:null,right:r,d}
  })
  for(const p of branch.points.slice(48)){
    const l=branch.pose(p.s,-3.5),r=branch.pose(p.s,3.5)
    strips.push({l,r,left:l.x<2626.5?l:null,right:r,d:p.s})
  }
  ribbon(data,branch,strips)
  net.add('tollApproach','returnJoin','binIn',[[2630,-3190],[2630,-2334]],
    {...ramp,name:'滨河收费站 · 入口广场'})
  const approach=net.get('tollApproach')
  ribbon(data,approach,approach.points.map(p=>{
    const l=approach.pose(p.s,-3.5),r=approach.pose(p.s,3.5)
    return {l,r,left:l,right:r,d:p.s}
  }))
}

// Distinguish graph endpoints (the surveyed centre of the carriageway)
// from the lane path a driver actually takes. Bias only the projection at
// a shared fork, so passing on the through lane never selects the slip road.
function assignLane(road,offset,bias){
  const at=s=>road.pose(s,offset(s))
  road.drivePose=s=>{
    const p=at(s),a=at(Math.max(0,s-.15)),b=at(Math.min(s+.15,road.length))
    p.yaw=Math.atan2(b.x-a.x,a.z-b.z)
    return p
  }
  road.bias=bias
}
function orient(net,data){
  for(const id of ['merge','leave','returnRamp']){
    const road=net.get(id),returning=id==='returnRamp'
    const station=s=>id==='merge'?road.length-s:s
    const lateral=d=>returning?23*blend(d,0,185):40*blend(d,0,610)
    assignLane(road,s=>{
      const d=station(s)
      return Math.max(0,6.15+4.46*blend(d,0,returning?66:126)-lateral(d))
    },(x,z,s)=>{
      if(station(s)>330)return 0
      const dist=returning?755-Math.hypot(x-1915,z+3410):id==='merge'?x-1160:2670-x
      return dist<9.35?110:0
    })
  }
  // The navigable split is a zone, not a single graph vertex. A driver
  // on the outside through lane can still enter until the painted nose.
  for(const [id,branch,end] of [['G3park','serviceLane',186],['G40bay','emergencyLane',181],
    ['G40south','leave',146],['G3south','returnRamp',69]]){
    net.get(id).taper={branch:net.get(branch),end}
  }
  for(const site of data.sites){
    if(site.toll)continue
    const road=site.road
    assignLane(road,s=>6.15*(1-blend(Math.min(s,road.length-s),0,61)),
      (x,z)=>site.local({x,z}).l<6.95?110:0)
  }
}

export function addExpress(net){
  const data={strips:[],tapers:[],rails:[],sites:[],obstacles:[],rail(a,b,solid=true){
    data.rails.push([a,b])
    if(!solid)return
    const dx=b.x-a.x,dz=b.z-a.z
    net.solid({x:(a.x+b.x)/2,z:(a.z+b.z)/2,y:(a.y+b.y)/2,w:.26,l:Math.hypot(dx,dz)+.09,
      yaw:Math.atan2(dx,-dz),h:1.03,name:'高速护栏'})
  }}
  const roads=mainline(net)
  crossings(net,data,roads)
  expressSites(net,data,roads)
  orient(net,data)
  net.express=expressState(net,data)
  return net.express
}
