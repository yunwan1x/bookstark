// Road station, not world distance, ties the paint and obstacle shapes to
// the traffic paths. This also works on the shallow bend along the river.
export const stopLine=3.6
export const signStation=2.52
export const signSetback=.5
export function curbHeight(along,depth){
  if(depth<0)return 0
  const flare=Math.max(0,Math.min(1,(2-Math.abs(along))/.55))
  return .12-.104*flare*Math.max(0,1-depth/1.42)
}
const crosswalks={mall:404,quay:692}
export function streetEvents(net,r){
  const s=crosswalks[r.id]
  if(s){
    r.zebra={s,half:r.width/2,base:r.pose(s)}
    for(const sign of [-1,1]){
      const p=r.pose(s+sign*signStation,sign*(r.width/2+signSetback))
      net.solid({...p,w:.16,l:.16,h:3.05,kind:'fixture',name:'横道标志杆'})
    }
  }
  if(r.id!=='outer')return
  const start=738,end=771,taper=18
  const zone=r.works={start,end,taper,cones:[],barriers:[]}
  const add=(at,x,w,l,h,name)=>{
    const box=net.solid({...r.pose(at,x),w,l,h,name,kind:'roadworks'})
    return box
  }
  for(const sign of [-1,1]){
    const from=sign===1?end:start
    for(let i=0;i<=6;i++){
      const f=i/6
      if(sign<0&&i===1)continue // The trailer occupies this station.
      zone.cones.push(add(from+sign*taper*f,3.38+.76*f,.39,.39,.74,'反光锥桶'))
    }
  }
  for(let d=start+3;d<end-2;d+=3){
    if(d<start+13||d>start+26)zone.cones.push(add(d,3.38,.39,.39,.74,'反光锥桶'))
  }
  zone.board=add(start-2,3.79,1.03,.9,1.76,'养护导向牌')
  for(let i=0;i<6;i++)zone.barriers.push(add(start+14.2+2*i,3.52,.4,1.98,.81,'施工围挡'))
  zone.cut=add(start+19.2,4.03,.54,11.7,.24,'开挖面')
  zone.tools=add(start+28.4,3.9,.75,1.31,.85,'养护工具车')
}

// Narrowing only takes the shoulder side of one lane. Preserve the sign
// convention of onRoad even when the cross street is traversed backwards.
export function narrowedOffset(zone,s,offset){
  const u=Math.max(0,Math.min(1,(s-zone.start+zone.taper+7)/zone.taper,
    (zone.end+zone.taper+7-s)/zone.taper))
  return offset+(Math.min(offset,1.54)-offset)*u*u*(3-2*u)
}

export function streetAdvisory(info,vehicle){
  if(!info||!vehicle)return
  const {s,road,yaw}=info,{works,zebra}=road
  const dir=Math.cos(vehicle.pose.yaw-yaw)*(vehicle.gear==='R'?-1:1)>0?1:-1
  if(road.doorBay?.leftDoor&&dir>0&&s>road.doorBay.s-26&&s<road.doorBay.s+4)return '右侧车门开启 · 留出间距'
  if(road.blindSpot?.active&&dir>0&&s>road.blindSpot.at-42&&s<road.blindSpot.at+2)return '公交车前有行人 · 减速观察'
  if(works){
    const d=dir>0?works.start-works.taper-s:s-works.end-works.taper
    if(d>0&&d<75)return '前方 '+Math.ceil(d)+' 米 · 道路养护'
    if(d<=0&&d>works.start-works.end-2*works.taper-4)
      return dir>0?'右侧施工 · 减速通过':'对向施工 · 注意会车'
  }
  if(zebra){
    const d=(zebra.s-s)*dir
    if(d<0||d>52)return
    if(zebra.person?.visible&&zebra.person.yielding)
      return zebra.person.crossing?'行人正在过街':'横道有人等候'
    if(d>6)return '前方 '+Math.ceil(d)+' 米 · 人行横道'
  }
}

// Lateral extents in the approaching driver's frame. This is shared by
// the traffic painter, the overhead lamp and the dashboard distance.
export function stopPaint(road,bar,width){
  const neck=road.guidance?.guides.find(g=>g.dir===bar.dir&&g.merge&&Math.abs(g.stop-bar.s)<.1)
  if(road.oneWay)return {head:0,spans:[[-width+.10,width-.10]]}
  const lane=road.width/4
  if(neck?.merge<0){
    const spans=[[.16,lane-.10]]
    if(road.cycle)spans.push([2*lane+.10,width-.10])
    return {head:lane/2,spans}
  }
  return {head:neck?lane*1.5:road.width*.22,spans:[[neck?lane+.16:.16,width-.10]]}
}

// Forward clearance to the near edge of the painted bar. It is an
// observation aid only: read the visible head, never change the pedals.
export function signalHint({info,vehicle,car,traffic}){
  if(!info?.road.guidance?.stops.length||!vehicle||!car||
     vehicle.gear==='R'||vehicle.v<-.12)return ''
  const {road,s,offset,yaw}=info
  const angle=vehicle.pose.yaw-yaw,c=Math.cos(angle),dir=Math.sign(c)
  if(Math.abs(c)<.86||!road.oneWay&&dir*offset<.15||Math.abs(offset)>road.width/2)return ''
  const front=(Math.abs(c)*car.l+Math.abs(Math.sin(angle))*car.w)/2+.18
  for(const l of traffic.lights){
    if(l.road!==road||l.lamp!==0&&l.lamp!==1)continue
    for(const bar of l.stopBars){
      if(bar.dir!==dir)continue
      const d=(bar.s-s)*dir-front
      if(d< -1.25||d>Math.max(22,vehicle.v*3.2))continue
      const lamp=l.lamp===1?'黄灯':'红灯'
      const pos=offset*dir
      if(!stopPaint(road,bar,l.width).spans.some(([a,b])=>pos>=a&&pos<=b))
        return lamp+(road.width/2-Math.abs(offset)<.16?'':' · 注意导流区')
      if(d<-.04)return lamp+' · 车头压线'
      const m=Math.max(0,d)
      return lamp+' · 距线 '+(m<5?m.toFixed(1):Math.round(m))+' 米'
    }
  }
  return ''
}
