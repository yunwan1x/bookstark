// Local coordinates in metres, shared with the urban street network.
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
// Both road decks run east along the south face of Beiling. The return
// carriageway follows the far side of the ridge. Only the slip roads fan
// south towards the city. Station zero on a taper is the painted fork.
const lineZ=-4400,mergeX=-1420,exitX=4900,returnX=5880
function mainline(net){
  const east=(x,end,h=0)=>sample(Math.ceil((end-x)/6),t=>[x+t*(end-x),lineZ,h])
  const west=sample(410,t=>[mergeX+(1090-mergeX)*t,lineZ-156*sin(PI*t)**4,6.8*sin(PI*t)**4])
  net.add('G3','gMerge','restIn',west,{...trunk,name:'G3 北岭高速'})
  const rest=net.add('G3park','restIn','restOut',east(1090,1940),{...trunk,name:'G3 云栖段'})
  net.add('G40','restOut','bayIn',elevation(east(1940,2990),t=>7.3*sin(PI*t)**2),{...trunk,name:'G40 滨河高速'})
  const bay=net.add('G40bay','bayIn','bayOut',east(2990,3840),{...trunk,name:'G40 应急带'})
  net.add('G40north','bayOut','binExit',east(3840,exitX),{...trunk,name:'G40 滨河出口'})
  const se=net.add('G40south','binExit','gReturn',elevation(east(exitX,returnX),t=>deck*blend(t,.36,.91)),
    {...trunk,name:'东枢纽 · 返程分流',limit:80})
  const high=sample(1140,t=>[6300-8470*t,-6600-290*sin(PI*2*t)**2+105*sin(PI*4*t)**2,
    12+22*sin(PI*2*t)**2+7*sin(PI*4*t)**2])
  const sw=net.add('G3south','gReturn','gMerge',[
    ...east(returnX,6300,deck),...elevation(arc(6300,-5500,1100,PI,0),t=>deck+(12-deck)*blend(t,0,1)),
    ...high,...elevation(arc(-2170,-5500,1100,0,-PI),t=>12*(1-blend(t,0,1))),
    ...east(-2170,mergeX)
  ],{...trunk,name:'北岭回环 · 青岚方向',limit:90})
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
  // At the eastern junction the missed-exit overpass clears the near
  // ramp before descending. Its right-hand merge has a shared nose.
  const joinX=3730,westZ=-3320
  const joinOffset=x=>180*blend(x,joinX,4640)
  for(const id of ['merge','leave','returnRamp']){
    const entry=id==='merge',back=id==='returnRamp'
    const road=entry||back?sw:se
    const w=back?23:40,run=back?185:610
    const taper=d=>w*blend(d,0,run)
    const x0=entry?mergeX:back?returnX:exitX
    const h=back?deck:0
    const start=sample(Math.ceil(run/3),t=>[x0+(entry?-1:1)*run*t,lineZ+taper(run*t),h])
    const path=entry?[
      ...curve([1200,-2334],[1200,-2680],[1000,-2870],[628,-2870]),
      ...curve([628,-2870],[-820,-2870],[-970,-3160],[-2030,-3160]),
      ...arc(-2030,-3760,600,PI,2*PI),...start.reverse()
    ]:back?[
      ...start,[6500,-4377,deck],...arc(6500,-3938.5,438.5,0,PI,deck),
      ...sample(500,t=>{
        const x=6500-(6500-joinX)*t
        return [x,westZ-joinOffset(x),deck*blend(x,4660,5510)]
      })
    ]:[
      ...start,...arc(5510,-3840,520,0,PI),
      ...sample(350,t=>[5510-(5510-joinX)*t,westZ])
    ]
    const branch=net.add(id,entry?'qingOut':back?'gReturn':'binExit',entry?'gMerge':'returnJoin',path,
      {...ramp,name:entry?'青岚加速车道':back?'东枢纽 · 滨河返程':'滨河减速车道',limit:back?50:60})
    const sections=branch.points.map(p=>{
      const d=entry?mergeX-p.x:p.x-x0
      if((entry?branch.length-p.s:p.s)<run+1&&d>=0){
        const x=taper(d),l0=x-3.5,r0=Math.max(x+3.5,9.5+3.8*blend(d,0,back?66:126))
        const at=u=>({x:p.x,y:p.y,z:lineZ+u})
        const l=at(Math.max(9.49,l0)),r=at(r0)
        return {l,r,left:l0>9.5?l:null,right:r}
      }
      const l=branch.pose(p.s,-3.5),r=branch.pose(p.s,3.5)
      const joining=!entry&&p.x<4640&&joinOffset(p.x)<7.3
      return {l,r,left:back&&joining?null:l,right:!back&&joining?null:r}
    })
    // solve for the first section with two independent rails
    let a=0,b=run
    for(let j=0;j<16;j++){const m=(a+b)*.5;if(taper(m)<13)a=m;else b=m}
    const first=entry?road.length-b:0,last=entry?road.length:b
    road.openings.push({side:1,start:first,end:last})
    splitMarker(net,data,road,first,last,entry)
    ribbon(data,branch,sections)
  }
  const approach=net.add('tollApproach','returnJoin','binIn',[
    [joinX,westZ],...arc(3080,-2870,450,0,-PI/2),[2630,-2334]
  ],{...ramp,name:'滨河收费站 · 入口广场'})
  ribbon(data,approach,approach.points.map(p=>{
    const l=approach.pose(p.s,-3.5),r=approach.pose(p.s,3.5)
    return {l,r,left:l,right:r}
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
      const dist=z-lineZ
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
    if(site.key==='service'){
      // The first row of angled lorry stalls is closer to G3's centreline
      // than to the service aisle. The continuous guardrail separates them.
      net.get('G3park').bias=(x,z)=>{
        const p=site.local({x,z})
        return p.l>9.2&&Math.abs(p.s)<144?1024:0
      }
    }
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
