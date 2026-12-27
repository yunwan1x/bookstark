import {heavyHalfTrack,stakeSize} from '../../vehicles/heavy-spec.js'

// Survey the loading lanes in road coordinates. All four approaches face the
// direction of travel. The door and the passenger island are on the right.
const yards={
  coach:[
    ['coachWest','长青客运站','avenue',370,14.8],
    ['coachEast','滨河客运站','home',920,12]
  ],
  stake:[
    ['stakeWest','西郊物流园','outer',300,12],
    ['stakeEast','东仓卸货台','home',1540,12],
    ['stakeScale','西郊地磅','outer',335,12]
  ]
}
export function heavyStations(net,id){
  if(id!=='coach'&&id!=='stake')return []
  return yards[id].map(([key,label,roadId,s,offset],index)=>{
    const pose=net.get(roadId)?.pose(s,offset)
    return {...pose,key,label,roadId,s,offset,heavy:id,scale:index===2}
  })
}

// A long, tapered lay-by keeps boarding, freight handling and the complete
// weighbridge off the traffic lanes. The leading roof and all furnishings
// are outside the open door and its swept path.
export function stationLanes(net){
  for(const id of ['coach','stake']){
    const [origin,destination,scale]=heavyStations(net,id)
    for(const point of [origin,destination]){
      const road=net.get(point.roadId)
      if(!road||road.stations?.some(l=>l.key===point.key))continue
      const weigh=id==='stake'&&point===origin
      const begin=point.s-26,end=point.s+(weigh?58:26),taper=41
      const lane={...point,begin,end,start:begin-taper,finish:end+taper,taper,edge:point.offset+2.3}
      if(weigh)lane.weigh=scale
      ;(road.stations??=[]).push(lane)
      road.searchWidth=Math.max(road.searchWidth||16,lane.edge+.5)
      const fixed=(name,x,d,w,l,h,walkOnly=false)=>net.solid({
        ...road.pose(point.s+d,point.offset+x),w,l,h,name,walkOnly,kind:'station'})
      for(const d of [-20,-10,10,20])fixed('站台立柱',5.58,d,.402,.412,4.6,true)
      fixed('指示牌立柱',5.53,17,.322,.33,5.6,true)
      if(id==='coach'){
        for(const d of [-16,-8.65,12.43])fixed('行李车',5.32,d,.8,1.68,1.26,true)
        for(const d of [-12.8,16.1])fixed('候车座椅',5.66,d,.66,2.9,1.08,true)
      }else{
        for(const d of [-13,-1.62,13.32])fixed('货物托盘',5.394,d,1.17,1.391,1.68,true)
        if(weigh){
          // Keep a straight path down the full bridge, including the
          // front overhang and both mirrors while entering the deck.
          for(const d of [-8.7,8.7])fixed('地磅警示桩',2.02,scale.s-point.s+d,.15,.15,.91)
          fixed('地磅显示器',2.92,42,.61,.52,2.37,true)
        }else{
          // Back up to the rubber dock stops from the painted aisle.
          fixed('卸货台',.856,-8.935,5.41,2.77,1.25)
          for(const x of [-.88,.88])fixed('防撞胶墩',x,-7.493,.37,.177,1.1)
        }
      }
    }
  }
}

export function stationAt(road,s,side=1,pad=0){
  return side>0&&road.stations?.find(lane=>s>=lane.start-pad&&s<=lane.finish+pad)
}
export function laneEdge(lane,s,width){
  const active=Math.min(1,(s-lane.start)/lane.taper,(lane.finish-s)/lane.taper)
  return width+(lane.edge-width)*Math.max(0,active)
}

// Both navigation and the job interlock use the same physical target.
// Coordinates are relative to the bay centre, positive right and forward.
export function dockingHint(b,lat,along,delta){
  const c=Math.cos(delta),s=Math.sin(delta)
  const correct=x=>'向'+(x>0?'左':'右')+'对齐 '+Math.abs(x).toFixed(1)+' 米'
  const move=x=>(x<0?'前进':'倒车')+Math.abs(x).toFixed(1)+' 米'
  if(c<=.96)return '沿站台箭头方向摆正车身'
  if(b.scale){
    // 3.86 × 17.56 m platform with 195 mm edge strips. Check the
    // outside of both steering tyres and both outer duals, axle by axle.
    for(const [i,z] of stakeSize.axles.entries()){
      const reach=heavyHalfTrack(stakeSize,i)+.295/2
      const x=lat-z*s
      if(Math.abs(x)+reach*c>1.838)
        return Math.abs(lat)>.25?correct(lat):'摆正车身 · 第'+(i+1)+'轴压线'
      if(Math.abs(along-z*c)+reach*Math.abs(s)+.14>8.78)return move(along)
    }
    return ''
  }
  if(b.key==='stakeEast'){
    // Front face of the two rubber buffers is 7.4045 m behind the
    // reference point. Check rear alignment and both corners.
    const rear=stakeSize.l/2,x=lat-rear*s
    const gap=along+7.4045-rear*c,skew=stakeSize.w/2*Math.abs(s)
    if(Math.abs(s)>.075)return '摆正车尾，对正卸货台'
    if(Math.abs(x)>.48)return correct(x)
    if(gap-skew<.08||gap+skew>1.55)return move(gap-.7)
    return ''
  }
  if(Math.abs(lat)>=1.1)return correct(lat)
  return Math.abs(along)>=3.4?move(along):''
}
