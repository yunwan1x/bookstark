import {parkedInBay} from '../../driver/trip.js'

export function garageHint({vehicle,car,destination,route},bay){
  const {pose,gear,v}=vehicle
  const goal=destination?.key==='base'
  const along=Math.sin(pose.yaw),noseIn=Math.cos(pose.yaw)<0
  const returning=goal||!destination&&along<-.6
  if(parkedInBay(pose,car,bay)){
    if(gear==='P'&&Math.abs(v)<.01){
      if(goal)return '已回到 026 · 停稳可下车  Y'
      return noseIn?'踩刹车 + R 挂倒挡 · 倒车出位':'踩刹车 + F 挂 D · M 地图'
    }
    if(returning)return '026 车位 · 停稳挂 P'
    if(noseIn)return '倒车出位 · 注意车后行人'
  }else if(goal&&Math.abs(pose.x-bay.x)<bay.w/2&&Math.abs(pose.z-bay.z)<bay.l/2){
    return '026 车位 · 车身未完全入线'
  }
  if(returning)return '地下车库 · 返回 026 车位'
  // Only the turn out of a south-side bay calls for a right turn.
  // Inside the aisle the driver can already be aligned with the ramp.
  if(Math.abs(along)>.6){
    if(destination&&route?.label)return route.label
    return along>0?'直行驶出 · 沿坡道上行':'地下车库 · 出口在后方'
  }
  if(Math.abs(pose.z)>3.4&&(pose.z>0)===noseIn)return '倒车出位 · 注意车后行人'
  return noseIn?'向左驶出 · 沿坡道上行':'向右驶出 · 沿坡道上行'
}

// Keep the map, ground numbers, clearances and the reserved gap on the
// same survey. A postcode along the aisle is not a parking-space centre.
export function indexParking(net,bays){
  for(const slot of bays){
    const {road}=slot
    const spaces=road.parking??=[],lines=road.parkingLines??=[]
    const previous=spaces.at(-1),depth=road.lot?slot.l:slot.w
    // Neighbours share the same painted stripe. Start a new pair only
    // after a gap or a change of side, including on curved parallel rows.
    const stripe=s=>{
      const p=road.pose(s,slot.side*(road.width+depth)/2)
      const mark={...p,s,span:depth-.15}
      lines.push(mark)
      return mark
    }
    const contiguous=previous?.side===slot.side&&Math.abs(slot.s-previous.s-road.pitch)<1e-4
    slot.startMark=contiguous?previous.endMark:stripe(slot.s-road.pitch/2)
    slot.endMark=stripe(slot.s+road.pitch/2)
    spaces.push(slot)
    if(road.lot){
      const bank={mallLot:0,parkLot:1,homesLot:2}[road.id]
      const index=Math.floor((slot.number-1)/18)
      slot.zone=String.fromCharCode(65+bank)+(index+1)
      const zones=road.zones??=[]
      if(!zones[index])zones.push({id:bank*4+index,zone:slot.zone,slots:[]})
      zones[index].slots.push(slot)
    }
    if(!slot.reserved)continue
    const mark=net.places.find(p=>p.roadId===road.id)
    if(!mark)continue
    const offset=slot.side*(road.width/2+(road.lot?slot.l:slot.w)/2)
    Object.assign(mark,road.pose(slot.s,offset),{s:slot.s,offset,bay:slot.key})
  }
  for(const road of net.roads)for(const z of road.zones||[]){
    const {slots}=z,side=slots[0].side
    // At the gap between two bays, with the support on the kerb side of
    // the tactile path. Give existing trees and lighting columns priority.
    let best=Infinity
    for(let i=1;i<slots.length;i++){
      const s=(slots[i-1].s+slots[i].s)/2
      if(road.furniture.some(f=>f.side===side&&Math.abs(f.s-s)<1.8))continue
      if(Math.abs(i-slots.length/2)>=best)continue
      best=Math.abs(i-slots.length/2)
      z.s=s
    }
    if(z.s==null)continue
    z.base=road.pose(z.s,side*(road.edge(z.s,side)+.64))
    z.base.yaw+=side*Math.PI/2
    net.solid({...z.base,w:.29,l:.27,h:2.84,kind:'fixture',name:'车位分区牌'})
  }
}

// Signed distances to the inner edges of both pairs of stripes. Use the
// whole body in either direction. Mirrors and tyres have separate contact
// checks and should not count as a painted-line violation.
export function bayClearance(slot,p,car){
  const c=Math.cos(slot.yaw),s=Math.sin(slot.yaw),dx=p.x-slot.x,dz=p.z-slot.z
  const angle=p.yaw-slot.yaw,C=Math.abs(Math.cos(angle)),S=Math.abs(Math.sin(angle))
  const lateral=dx*c+dz*s,along=dx*s-dz*c
  const width=(car.w*C+car.l*S)/2,reach=(car.l*C+car.w*S)/2
  let side=slot.w/2-.055-width-Math.abs(lateral)
  let end=slot.l/2-.055-reach-Math.abs(along)
  if(slot.startMark&&!slot.road.lot){
    // Inside a bend the stripes converge. Project the full front and
    // rear on each stripe's own normal, independent of vehicle heading.
    const margin=(p0,dir)=>{
      const delta=p.yaw-p0.yaw
      const extent=(car.l*Math.abs(Math.cos(delta))+car.w*Math.abs(Math.sin(delta)))/2
      const d=(p.x-p0.x)*Math.sin(p0.yaw)-(p.z-p0.z)*Math.cos(p0.yaw)
      return dir*d-extent-.055
    }
    end=Math.min(margin(slot.startMark,1),margin(slot.endMark,-1))
    if(Math.abs(Math.sin(slot.endMark.yaw-slot.startMark.yaw))>1e-5){
      // Match each corner to the local kerb, not the tangent at mid-bay.
      const sn=Math.sin(p.yaw),cs=Math.cos(p.yaw)
      const mid=slot.side*(slot.road.width+slot.w)/2
      const q={}
      side=Infinity
      for(const x of [-car.w/2,car.w/2])for(const z of [-car.l/2,car.l/2]){
        const X=p.x+cs*x+sn*z,Z=p.z+sn*x-cs*z
        let station=slot.s
        for(let i=0;i<4;i++){
          slot.road.pose(station,mid,q)
          station+=(X-q.x)*Math.sin(q.yaw)-(Z-q.z)*Math.cos(q.yaw)
        }
        const dist=Math.abs((X-q.x)*Math.cos(q.yaw)+(Z-q.z)*Math.sin(q.yaw))
        side=Math.min(side,slot.w/2-.055-dist)
      }
    }
  }
  return {lateral,along,side,end,inside:side>=0&&end>=0,angle:Math.atan2(S,C)}
}

const centimetres=n=>Math.max(1,Math.ceil(n*100))+' 厘米'
export function parkingHint({info,car,vehicle,destination,bus}){
  const road=info?.road,spaces=road?.parking
  if(!spaces||!car||!vehicle||bus||car.heavy)return ''
  const {pose,v,gear}=vehicle
  let best,goal,near=Infinity
  for(const slot of spaces){
    if(slot.busy)continue
    if(slot.key===destination?.bay)goal=slot
    const d=(slot.x-pose.x)**2+(slot.z-pose.z)**2
    if(d<near){best=slot;near=d}
  }
  if(!best)return ''
  const prefix=slot=>slot.number?slot.zone+' · '+String(slot.number).padStart(2,'0')+' 号位':'路侧车位'
  // Give the driver a reference before turning, then follow the space
  // actually entered, even when it is not the suggested empty space.
  if(Math.abs(v)<2.9&&near<13&&(!destination||goal||gear==='P')){
    const k=bayClearance(best,pose,car),label=prefix(best)
    if(k.inside){
      if(Math.abs(v)>.01)return label+' · 车身已入线'
      if(gear!=='P')return label+' · 停稳后挂 P'
      return label+' · 已停妥 · Y 下车'
    }
    if(Math.abs(k.along)<best.l*.5&&Math.abs(k.lateral)<best.w*.5){
      if(k.angle>.12)return label+' · 车身与车位未对齐'
      if(k.side<0)return label+' · 侧面越线 '+centimetres(-k.side)
      return label+' · 车身超出 '+centimetres(-k.end)
    }
  }
  if(goal){
    const f=Math.cos(pose.yaw-info.yaw)
    const delta=(goal.s-info.s)*Math.sign(f)
    if(Math.abs(f)<.61||delta< -9||delta>45)return ''
    const side=goal.side*f>0?'右':'左'
    const at=Math.abs(delta)<1.5?side+'侧':side+(delta>0?'前方':'后方')+' '+Math.round(Math.abs(delta))+' 米'
    return at+' · '+prefix(goal)
  }
  return ''
}
