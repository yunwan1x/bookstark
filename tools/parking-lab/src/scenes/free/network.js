import {districts} from './districts.js'
import {portico} from './access.js'
// All distances in metres. The car points along (sin(yaw),-cos(yaw)).
// Station belongs to a road, not to the car. Never snap to a reference line.
const clamp=(v,l,h)=>Math.min(h,Math.max(l,v)),key=(i,j)=>i*131072+j,size=32
class Grid{
  cells=new Map()
  put(o,left,right,top,bottom){
    for(let i=Math.floor(left/size);i<=Math.floor(right/size);i++)
      for(let j=Math.floor(top/size);j<=Math.floor(bottom/size);j++){
        const id=key(i,j)
        let list=this.cells.get(id)
        if(!list)this.cells.set(id,list=[])
        list.push(o)
      }
  }
  cell(x,z,fallback){return this.cells.get(key(Math.floor(x/size),Math.floor(z/size)))||fallback||[]}
}
// A bay's placement and car dimensions are seeded once. Index the whole
// contact search envelope, but keep the slot so occupancy stays live.
export function indexBays(bays,range){
  const grid=new Grid(),empty=[]
  for(const slot of bays){
    const {x,z,l,w}=slot.car,r=range+Math.max(l,w)
    grid.put(slot,x-r,x+r,z-r,z+r)
  }
  return p=>grid.cell(p.x,p.z,empty)
}
const angle=a=>Math.atan2(Math.sin(a),Math.cos(a))
function roadShape(id,from,to,coords,options){
  const points=[]
  let last,length=0
  function push(x,z,y){
    const d=last?Math.hypot(x-last.x,z-last.z):0
    if(last&&d<1e-5)return
    if(last){
      last.dx=(x-last.x)/d;last.dz=(z-last.z)/d;last.d=d
      last.grade=(y-last.y)/d
      last.tangent=Math.atan2(last.dx,-last.dz)
    }
    length+=d
    points.push(last={x,z,y,s:length})
  }
  for(const [x,z,y=0] of coords){
    if(last){
      const start=last,n=Math.ceil(Math.hypot(start.x-x,start.z-z)/16)
      for(let j=1;j<n;j++)push(start.x+(x-start.x)*j/n,start.z+(z-start.z)*j/n,start.y+(y-start.y)*j/n)
    }
    push(x,z,y)
  }
  if(points.length<2)throw Error('Empty road '+id)
  for(let k=0;k<points.length;k++){
    const a=points[k-1],p=points[k]
    p.yaw=!a?p.tangent:!p.d?a.tangent:a.tangent+.5*angle(p.tangent-a.tangent)
    p.gradeAngle=Math.atan(!a?p.grade:!p.d?a.grade:(p.grade+a.grade)/2)
  }
  // The horizontal survey is fixed, including any wrap through ±π.
  // Channel crossings can still adjust the height and grade after setup.
  for(let i=0;i<points.length-1;i++){
    const p=points[i]
    p.yawStep=angle(points[i+1].yaw-p.yaw)
  }
  function pose(s,offset=0,out){
    s=clamp(s,0,length)
    let i=0,j=points.length-1
    while(i+1<j){const m=(i+j)>>1;if(s<points[m].s)j=m;else i=m}
    const a=points[i],b=points[j],d=s-a.s,t=d/a.d
    const yaw=a.yaw+a.yawStep*t
    const x=a.x+a.dx*d+Math.cos(yaw)*offset,z=a.z+a.dz*d+Math.sin(yaw)*offset
    const y=a.y+a.grade*d,gradeAngle=a.gradeAngle+(b.gradeAngle-a.gradeAngle)*t
    if(!out)return {x,z,y,yaw,gradeAngle}
    out.x=x;out.z=z;out.y=y;out.yaw=yaw;out.gradeAngle=gradeAngle
    return out
  }
  return {lanes:1,limit:30,kind:'city',oneWay:false,width:8,openings:[],...options,id,from,to,points,length,pose}
}
export function roadNetwork(){
  const roads=[],byId=new Map(),nodes=new Map(),places=[],segments=new Grid(),solids=new Grid()
  function add(id,from,to,points,options={}){
    if(byId.has(id))throw Error('Duplicate road '+id)
    const road=roadShape(id,from,to,points,options)
    roads.push(road);byId.set(id,road)
    for(const [k,sign] of [[from,1],[to,-1]]){
      let node=nodes.get(k)
      const p=road.pose(sign===1?0:road.length)
      if(!node)nodes.set(k,node={id:k,...p,edges:[]})
      else if(Math.hypot(node.x-p.x,node.z-p.z,node.y-p.y)>.08)throw Error('Disconnected road '+id+' at '+k)
      if(sign>0||!road.oneWay)node.edges.push({road,sign,to:sign>0?to:from})
    }
    const pad=Math.max(42,road.width/2+18,road.searchWidth||0)
    for(let j=1;j<road.points.length;j++){
      const a=road.points[j-1],b=road.points[j]
      segments.put({a,b,road},Math.min(a.x,b.x)-pad,Math.max(a.x,b.x)+pad,Math.min(a.z,b.z)-pad,Math.max(a.z,b.z)+pad)
    }
    return road
  }
  function nearest(x,z,y){
    let best=Infinity,row,at,off,dist2
    for(const segment of segments.cell(x,z)){
      const {a,b}=segment,dx=x-a.x,dz=z-a.z
      const d=clamp(dx*a.dx+dz*a.dz,0,a.d)
      const u=dx-a.dx*d,v=dz-a.dz*d,d2=u*u+v*v
      if(d2>=best)continue
      const rise=y==null?0:Math.max(0,Math.abs(a.y+a.grade*d-y)-1.25)
      const cost=d2+rise*rise*36+(segment.road.bias?.(x,z,a.s+d)||0)
      if(cost>=best)continue
      best=cost;row=segment;at=d;dist2=d2;off=dx*(-a.dz)+dz*a.dx
    }
    if(!row)return null
    const {road,a,b}=row
    return {road,s:a.s+at,offset:off,y:a.y+at*a.grade,dist:Math.sqrt(dist2),yaw:a.tangent,
      gradeAngle:a.gradeAngle+(b.gradeAngle-a.gradeAngle)*(at/a.d)}
  }
  function solid(box){
    const c=Math.abs(Math.cos(box.yaw||0)),s=Math.abs(Math.sin(box.yaw||0))
    const w=(c*box.w+s*box.l)/2+16,l=(s*box.w+c*box.l)/2+16
    solids.put(box,box.x-w,box.x+w,box.z-l,box.z+l)
    return box
  }
  function place(key,label,roadId,s,offset=0){
    const road=byId.get(roadId)
    const p={key,label,roadId,s,offset,...road.pose(s,offset)}
    places.push(p);return p
  }
  return {roads,nodes,add,get:id=>byId.get(id),places,place,solid,nearby:(x,z)=>solids.cell(x,z),nearest}
}

function corners(vertices,r){
  const list=[vertices[0]]
  for(let i=1;i<vertices.length-1;i++){
    const [x,z]=vertices[i],[u,v]=vertices[i-1],[m,n]=vertices[i+1]
    const a=Math.sign(u-x)*r,b=Math.sign(v-z)*r,c=Math.sign(m-x)*r,d=Math.sign(n-z)*r
    for(let j=0;j<=16;j++){
      const t=j*Math.PI/32
      list.push([x+a+c-c*Math.cos(t)-a*Math.sin(t),z+b+d-d*Math.cos(t)-b*Math.sin(t)])
    }
  }
  list.push(vertices.at(-1))
  return list
}
const smooth=t=>t*t*(3-2*t)
export const floorY=-4.8
export function makeNetwork(addExpress){
  const net=roadNetwork()
  const street=(id,a,b,name,width,limit,coords,opts)=>net.add(id,a,b,coords,{name,width,limit,...opts})
  street('garage','west','portal','B2 地下车库',6.6,10,[[-23,0,floorY],[23,0,floorY]],{kind:'garage',custom:true,noTraffic:true})
  const ramp=[[23,0,floorY]]
  for(let x=30;x<=90;x++)ramp.push([x,0,floorY*(1-smooth((x-30)/60))])
  ramp.push([130,0,0])
  street('ramp','portal','gate','小区坡道',7.4,10,ramp,{kind:'ramp',noTraffic:true,portico})
  const drift=(a,b,f)=>Array.from({length:Math.ceil((b-a)/4)+1},(_,i)=>{
    const t=i/Math.ceil((b-a)/4)
    return f(a+(b-a)*t,smooth(t))
  })
  street('village','gate','jade','榆林巷',8,30,[
    [130,0],...drift(125,397,(d,t)=>[130-295*t,-d]),[-165,-460]
  ])
  street('school','jade','ave','明珠路',15,40,[[-165,-460],[-165,-1620]],{lanes:2,cycle:1.8})
  street('avenue','ave','split','长青大道',15,50,[[-165,-1620],[1200,-1620]],{lanes:2,cycle:1.8})
  street('south','split','hubEast','南环快速路',16,60,[[1200,-1620],[2630,-1620]],{lanes:2})
  const bridges=[]
  for(let d=0;d<=1316;d+=4){
    const rise=c=>Math.abs(c-d)<120?1.9*(1+Math.cos((c-d)*Math.PI/120)):0
    const sweep=smooth(clamp((d-935)/321,0,1))
    bridges.push([2630+18*(1-Math.cos(2*Math.PI*Math.min(d/945,1)))-140*sweep,d-1620,rise(334)+rise(788)])
  }
  street('bridge','hubEast','stop','双桥路',8,30,bridges)
  street('river','stop','corner','滨河街',8,40,[[2490,-304],[2490,0]])
  street('home','corner','gate','回家连接路',10,40,[[2490,0],[130,0]])
  street('shops','jade','curb','榆林商街',7.6,20,[[-165,-460],[690,-460]],{kind:'alley'})
  street('yard','curb','endYard','尽头小院',5.6,10,[[690,-460],[690,-374]],{kind:'alley',noTraffic:true})
  street('hutong','curb','bend','榆林老巷 · 直角弯',5.8,15,
    corners([[690,-460],[1020,-460],[1020,-304],[1640,-304]],10),{kind:'alley'})
  const bends=drift(1640,2490,x=>{
    const t=clamp((x-1710)/294,0,1)
    return [x,-304-55*(1-Math.cos(Math.PI*t*2))]
  })
  street('old','bend','stop','榆林老巷 · S 弯',6.2,20,bends,{kind:'alley'})
  for(const [id,start,span] of [['south',1090,87],['home',202,83],['old',736,85]]){
    const r=net.get(id)
    r.channel=start
    for(const p of r.points)p.y=Math.abs(p.s-start)<span?1.25*(1+Math.cos((p.s-start)*Math.PI/span)):0
    for(const [i,p] of r.points.entries())if(p.d){
      p.grade=(r.points[i+1].y-p.y)/p.d
      p.gradeAngle=Math.atan((p.grade+(r.points[i-1]?.grade||0))*.5)
    }
  }
  districts(net,street,corners)
  net.place('base','回家 · B2 026','garage',23,6.15)
  net.place('gate','小区门口','ramp',81)
  net.place('school','明珠小学','school',205,5.5)
  net.place('bus','明珠路公交站','school',512,6)
  net.place('shops','老街停车位','shops',226.7,5.125)
  net.place('yard','尽头小院','yard',82)
  net.place('alley','榆林老巷','old',360)
  net.place('pickup','滨河街接人点','river',112,5.4)
  net.place('bridge','双桥路','bridge',757,1.8)
  addExpress?.(net)
  net.place('south','南环快速路','south',620,2)
  if(net.get('G40south'))net.place('far','东枢纽','G40south',440,6.15)
  return net
}
