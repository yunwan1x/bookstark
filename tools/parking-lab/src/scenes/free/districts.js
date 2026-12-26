// A junction in the middle of a street has two through arms. Keep station
// numbers on the original survey so a new crossroad never moves bus stops,
// markings, curb reservations or saves on the remainder of the street.
function crossing(net,id,host,half){
  const road=net.get(host),p=net.nodes.get(id)
  let at
  for(const a of road.points){
    if(!a.d)continue
    const u=p.x-a.x,v=p.z-a.z,t=u*a.dx+v*a.dz
    if(t>=-.001&&t<=a.d+.001&&Math.abs(u*a.dz-v*a.dx)<.001){at=a.s+t;break}
  }
  if(at==null||Math.abs(Math.sin(road.pose(at).yaw*2))>.001)throw Error('Unaligned junction '+id)
  const junction={id,s:at,half}
  ;(road.crossings??=[]).push(junction)
  p.through={road,s:at}
  p.half=half
  for(const sign of [1,-1])if(sign===1||!road.oneWay)p.edges.push({road,sign,s:at})
}

export function districts(net,street,round){
  const lane=(id,a,b,name,w,speed,coords,style,opts={})=>
    street(id,a,b,name,w,speed,coords,{district:style,...opts})
  lane('campus','schoolSide','schoolShops','学校侧街',7.4,20,
    round([[-165,-808],[310,-808],[310,-460]],46),'school')
  lane('mall','mallNorth','mallSouth','商街联络路',9,30,
    round([[536,-1620],[536,-1010],[875,-1010],[875,-460]],76),'mall')
  lane('quay','upperBank','oldBank','河西路',8,30,
    [[2020,-1620],[2020,-1250],...Array.from({length:121},(_,i)=>[2020+56*(1-Math.cos(Math.PI*i/120)),-1250+i*6]),[2132,-304]],'park')
  lane('embankment','oldBank','lowerBank','河西路南段',7.5,20,
    round([[2132,-304],[2132,-164],[1850,-164],[1850,0]],48),'park')
  lane('residence','eastCourt','southCourt','榆林新苑内街',7,10,
    round([[130,-88],[494,-88],[494,0]],33),'homes')
  lane('arcade','westArch','eastArch','槐树胡同 · 单行',4.8,15,
    round([[1170,-304],[1170,-671],[1510,-671],[1510,-304]],24),'old',{kind:'alley',oneWay:true})
  lane('mews','sideArch','blind','槐树里 · 尽头',5.6,10,[[1338,-671],[1338,-842]],'old',{kind:'alley'})
  lane('outer','freightNorth','freightSouth','西郊路',9,40,
    round([[-165,-1390],[-1250,-1390],[-1250,-1042],[-165,-1042]],125),'rural')
  lane('depot','truckGate','depotGate','物流园路',10,20,[[-697,-1390],[-697,-1042]],'depot')
  lane('forecourt','pumpIn','pumpOut','西郊加油站',8,10,
    round([[-869,-1042],[-869,-918],[-453,-918],[-453,-1042]],32),'fuel',{oneWay:true})
  for(const [id,name,x,z,side,distance,depth,style] of [
    ['mallLot','商场停车场',536,-1440,1,273,202,'mall'],
    ['parkLot','河滨停车场',2020,-1540,-1,216,174,'park'],
    ['homesLot','小区停车场',203,-88,-1,175,132,'homes']
  ]){
    const horizontal=id==='homesLot'
    const coords=horizontal?[[x,z],[x,z+side*depth],[x+distance,z+side*depth],[x+distance,z]]:
      [[x,z],[x+side*depth,z],[x+side*depth,z+distance],[x,z+distance]]
    lane(id,id+'A',id+'B',name,7.4,10,round(coords,22),style,{lot:true,noTraffic:true})
  }
  for(const [host,size,ids] of [
    ['school',11,['schoolSide','freightNorth','freightSouth']],['shops',7,['schoolShops']],
    ['avenue',11,['mallNorth']],['hutong',7,['mallSouth','westArch','eastArch']],
    ['south',11,['upperBank']],['old',7,['oldBank']],['home',8,['lowerBank','southCourt']],
    ['village',7,['eastCourt']],['arcade',6,['sideArch']],['outer',9,['truckGate','depotGate','pumpIn','pumpOut']],
    ['mall',8,['mallLotA','mallLotB']],['quay',7,['parkLotA','parkLotB']],['residence',7,['homesLotA','homesLotB']]
  ])for(const id of ids)crossing(net,id,host,size)
  net.nodes.get('blind').half=6
  for(const r of net.roads){
    r.crossings?.sort((a,b)=>a.s-b.s)
    if(!r.district)continue
    // A through vehicle in an outside lane still belongs to its street
    // while crossing the mouth of a side road.
    const reach=id=>{
      const host=net.nodes.get(id).through?.road
      return host?host.width/2+(host.cycle||0):0
    }
    const a=reach(r.from),b=reach(r.to)
    r.bias=(x,z,s)=>s<a||r.length-s<b?130:0
  }
  for(const [id,s] of [['campus',198],['mall',314],['quay',749],['residence',136],['arcade',520],['mews',158],
    ['outer',845],['depot',177],['forecourt',298],['parkLot',238],['mallLot',290],['homesLot',191]]){
    const r=net.get(id)
    net.place(id,r.name,id,s,1.54)
  }
}

export const atJunction=(road,s,pad=0)=>road.crossings?.some(c=>Math.abs(c.s-s)<c.half+pad)
