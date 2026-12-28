import {parkingFloor,parkingClear} from '../scenes/free/parking-scene.js'
import {inFoyer,floorShift} from './foyer.js'
import {entryHalf,entryPlane,entrance} from '../scenes/highway/service-plan.js'
import {stopFrame,outerEdge,vergeRail,barrier} from '../scenes/highway/highway-stops.js'
import * as T from 'three'
import {clamp,pose,edge,express,far} from '../scenes/city/route.js'
import {parkEntrance,parkPath} from '../scenes/city/building-plan.js'
import {walkStreet} from '../scenes/free/street-walk.js'
import {hingeX,hingeZ} from '../scenes/city/taxi-boarding.js'
import {doorAngles,doorFrame,landingOffset} from './door.js'

const sq=x=>x*x
export const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
export function localPoint(p,x,z){
  const c=Math.cos(p.yaw),s=Math.sin(p.yaw)
  return {x:p.x+c*x-s*z,z:p.z+s*x+c*z}
}
// Signed distance also lets a stationary observer take a step away if
// a passing rider or a vehicle has already encroached on their space.
function gap(x,z,box){
  const dx=x-box.x,dz=z-box.z
  const c=Math.cos(box.yaw||0),s=Math.sin(box.yaw||0)
  const u=Math.abs(c*dx+s*dz)-box.w*.5,v=Math.abs(c*dz-s*dx)-box.l*.5
  return u>0&&v>0?Math.sqrt(u*u+v*v):Math.max(u,v)
}
function nearBox(x,z,box,r,from){
  if(Math.abs(x-box.x)>box.w+box.l+r||Math.abs(z-box.z)>box.w+box.l+r)return false
  const d=gap(x,z,box)
  return d<r&&(!from||d<=gap(from.x,from.z,box))
}
// Test the swept footprint for the time from unlatching to closing.
// Follow the actor's own heading, including oncoming and crossing traffic.
function approach(b,vehicle){
  if(!(b.v>.3)||b.parked)return
  const d=b.v*1.89
  if(distance(b,vehicle)>d+b.l+vehicle.l)return
  const path={...b,x:b.x+Math.sin(b.yaw)*d/2,z:b.z-Math.cos(b.yaw)*d/2,l:b.l+d}
  // A car queuing in our own lane stops behind us. It cannot pass
  // through the parked car to reach a door.
  if(Math.cos(b.yaw-vehicle.yaw)>.95&&nearBox(vehicle.x,vehicle.z,path,vehicle.w*.46))return
  return path
}
// Intersect relative motion with a padded vehicle footprint over the
// next second. Only automatic travel uses this early stop. Manual input
// keeps the usual contact and slide behaviour.
function collisionCourse(p,vx,vz,b){
  if(b.parked||!(b.v>.3))return false
  const x=p.x-b.x,z=p.z-b.z
  if(x*x+z*z>sq(b.l+5+b.v*1.15))return false
  const c=Math.cos(b.yaw),s=Math.sin(b.yaw)
  const half=b.w*.5+.432,end=b.l*.5+.52
  const lateral=x*c+z*s,ahead=x*s-z*c
  const across=vx*c+vz*s,along=vx*s-vz*c-b.v
  if(Math.abs(lateral)<half&&Math.abs(ahead)<end)return false
  let enter=0,leave=1.15
  if(Math.abs(across)<1e-7){
    if(Math.abs(lateral)>half)return false
  }else{
    const t=(-half-lateral)/across,u=(half-lateral)/across
    enter=Math.max(enter,Math.min(t,u));leave=Math.min(leave,Math.max(t,u))
  }
  if(leave<enter)return false
  if(Math.abs(along)<1e-7)return Math.abs(ahead)<=end
  const t=(-end-ahead)/along,u=(end-ahead)/along
  return Math.max(enter,Math.min(t,u))<=Math.min(leave,Math.max(t,u))
}
function edgeDistance(x,z,ax,az,bx,bz){
  const u=bx-ax,v=bz-az
  const t=clamp(((x-ax)*u+(z-az)*v)/(u*u+v*v||1))
  return sq(ax+t*u-x)+sq(az+t*v-z)
}
function inside(x,z,t){
  if(!t.inv)return false
  const {ax,az,bx,bz,cx,cz,inv}=t
  const u=((x-ax)*(cz-az)-(z-az)*(cx-ax))*inv
  const v=((z-az)*(bx-ax)-(x-ax)*(bz-az))*inv
  return u>=-1e-6&&v>=-1e-6&&u+v<=1.000001
}
function touches(x,z,t,r){
  if(x<t.x0-r||x>t.x1+r||z<t.z0-r||z>t.z1+r)return false
  const {ax,az,bx,bz,cx,cz}=t
  return inside(x,z,t)||edgeDistance(x,z,ax,az,bx,bz)<r*r||
    edgeDistance(x,z,bx,bz,cx,cz)<r*r||edgeDistance(x,z,cx,cz,ax,az)<r*r
}

// A small spatial index of the *rendered* street. It is built on dismount,
// never on a driving frame. The city world is rebased to the stopped car.
// Separate the height samples from the walls so people can step up onto
// the pavement but cannot cross the railing, tree trunks or shop fronts.
const noCollision=new Set(['服务区陈设','服务区旅客','leaf','grass','hills','letters','readings','shelf','shade','detail','lit','sliding','paint','turnPaint','curbLine','target','ceiling','Street tree canopy','Street contact'])
function field(root,origin,radius){
  const unit=2,cells=new Map(),key=(x,z)=>Math.floor(x/unit)*1024+Math.floor(z/unit)
  // A cell stores references to the source geometry, not a second copy
  // of the whole block. Only cells visited by a foot, lens or door need
  // world-space planes. Limit the lifetime of those decoded contacts.
  const loaded=[],sources=[null]
  let resident=0
  function near(x,z){
    const cell=cells.get(key(x,z))
    if(!cell)return
    if(cell.data)return cell.data
    const floor=[],solids=[]
    let source
    for(const i of cell.refs){
      if(i<0){source=sources[-i];continue}
      const {pts,idx,matrix}=source
      const a=v0.fromBufferAttribute(pts,idx?idx[i]:i).applyMatrix4(matrix)
      const b=v1.fromBufferAttribute(pts,idx?idx[i+1]:i+1).applyMatrix4(matrix)
      const c=v2.fromBufferAttribute(pts,idx?idx[i+2]:i+2).applyMatrix4(matrix)
      const x0=Math.min(a.x,b.x,c.x),x1=Math.max(a.x,b.x,c.x)
      const z0=Math.min(a.z,b.z,c.z),z1=Math.max(a.z,b.z,c.z)
      const lo=Math.min(a.y,b.y,c.y),hi=Math.max(a.y,b.y,c.y)
      const det=(b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x)
      const inv=Math.abs(det)<1e-8?0:1/det
      const dx=((b.y-a.y)*(c.z-a.z)-(c.y-a.y)*(b.z-a.z))*inv
      const dz=((c.y-a.y)*(b.x-a.x)-(b.y-a.y)*(c.x-a.x))*inv
      const t={ax:a.x,ay:a.y,az:a.z,bx:b.x,bz:b.z,cx:c.x,cz:c.z,lo,hi,x0,x1,z0,z1,inv,dx,dz}
      if(inv&&dx*dx+dz*dz<.16)floor.push(t)
      solids.push(t)
    }
    while(loaded.length&&resident+solids.length>24000){
      const old=loaded.shift()
      resident-=old.data.solids.length
      old.data=null
    }
    resident+=solids.length
    loaded.push(cell)
    cell.data={solids,floor}
    return cell.data
  }
  const transform=new T.Matrix4(),instance=new T.Matrix4()
  const xMin=Math.floor((origin.x-radius)/unit),zMin=Math.floor((origin.z-radius)/unit)
  const xMax=Math.floor((origin.x+radius)/unit),zMax=Math.floor((origin.z+radius)/unit)
  const v0=new T.Vector3(),v1=new T.Vector3(),v2=new T.Vector3()
  function index(mesh,matrix){
    const g=mesh.geometry,pts=g.attributes.position,idx=g.index?.array
    const n=idx?.length||pts.count
    if(!g.boundingBox)g.computeBoundingBox()
    const bounds=g.boundingBox.clone().applyMatrix4(matrix)
    if(bounds.max.x<origin.x-radius||bounds.min.x>origin.x+radius||
       bounds.max.z<origin.z-radius||bounds.min.z>origin.z+radius||
       bounds.min.y>9||bounds.max.y< -8)return
    const source=-sources.length
    sources.push({pts,idx,matrix:matrix.clone()})
    for(let i=0;i<n;i+=3){
      const a=v0.fromBufferAttribute(pts,idx?idx[i]:i).applyMatrix4(matrix)
      const b=v1.fromBufferAttribute(pts,idx?idx[i+1]:i+1).applyMatrix4(matrix)
      const c=v2.fromBufferAttribute(pts,idx?idx[i+2]:i+2).applyMatrix4(matrix)
      const x0=Math.min(a.x,b.x,c.x),x1=Math.max(a.x,b.x,c.x)
      if(x0>origin.x+radius||x1<origin.x-radius)continue
      const z0=Math.min(a.z,b.z,c.z),z1=Math.max(a.z,b.z,c.z)
      if(z0>origin.z+radius||z1<origin.z-radius)continue
      const lo=Math.min(a.y,b.y,c.y),hi=Math.max(a.y,b.y,c.y)
      if(lo>7||hi< -7||x1-x0>140||z1-z0>140)continue
      const endX=Math.min(xMax,(x1+.36)/unit),endZ=Math.min(zMax,(z1+.36)/unit)
      for(let x=Math.max(xMin,Math.floor((x0-.36)/unit));x<=endX;x++)for(let z=Math.max(zMin,Math.floor((z0-.36)/unit));z<=endZ;z++){
        const id=x*1024+z
        let cell=cells.get(id)
        if(!cell){
          cell={data:null,refs:[],last:0}
          cells.set(id,cell)
        }
        // A negative index starts a mesh or instance. All following
        // offsets reference that same vertex and index buffer.
        if(cell.last!==source){cell.refs.push(source);cell.last=source}
        cell.refs.push(i)
      }
    }
  }
  function scan(node){
    if(!node.visible||node===root.userData.cityActors||noCollision.has(node.name))return
    if(node.isMesh&&!node.isSkinnedMesh&&node.geometry?.attributes.position){
      if(node.isInstancedMesh){
        for(let i=0;i<node.count;i++){
          node.getMatrixAt(i,instance)
          index(node,transform.multiplyMatrices(node.matrixWorld,instance))
        }
      }else index(node,node.matrixWorld)
    }
    for(const child of node.children)scan(child)
  }
  root.updateWorldMatrix(true,true)
  scan(root)
  return near
}

export function walkSpace({layout,car,state,world}){
  const sim=layout.city?state.highway:null
  const highway=layout.highway&&!layout.city?state.highway:null
  const free=layout.freeDrive,visitor=free?layout.atSite(state.pose):null,local=visitor?.local(state.pose)
  const site=visitor||highway?.stops?.place
  const frame=visitor?{route:'G40',road:(x,z)=>visitor.local({x,z}),point:(s,l)=>visitor.world(l,s)}:site&&stopFrame(highway)
  const anchor=visitor?{...state.pose,s:local.s,offset:local.l}:sim?.ego??highway?.ego??state.pose,origin=sim?.origin
  const pedestrian=[]
  // Walkable streets, bridges and B2 form a single surface. Comparing
  // every step with the parked car's elevation selects a segment behind
  // the walker on a grade. Motorway stops use their own local frame.
  const location=(x,z)=>layout.net.nearest(x,z)
  // The renderer ends the sidewalk at the first bridge section. Match its
  // exact segment endpoints, including the two separate spans on 双桥路.
  const decks=new Map()
  function onDeck(road,s,r=0){
    if(!decks.has(road))decks.set(road,road.stretches?.filter(seg=>seg.bridge)||[])
    return decks.get(road).some(seg=>s+r>=seg.s&&s-r<=seg.t)
  }
  const vehicle={...anchor,w:car.w,l:car.l,h:car.h}
  const obstacles=(layout.obstacles||[]).filter(b=>b.h==null||b.h>.249)
  const radius=site?.refuge?235:site?134:sim?94:54
  const park=sim&&Math.abs(sim.city.s-parkEntrance.s)<radius+10&&pose(parkEntrance.s,parkEntrance.front)
  let near
  const nearby=[]
  function rebuild(){
    if(!world||!layout.outdoor||free)return
    // Populate the same pedestrian and rider contacts used by the first
    // frame *before* selecting a door, even if the world had been paused.
    if(sim)world.userData.update?.(sim,viewer({person:anchor}))
    if(site){
      // Do not index an entire motorway. The concourse and the footpath
      // are an independent batch. Visit-specific cars and moving people
      // stay separate so their coordinates do not get baked into walls.
      world.userData.update?.(anchor.s,highway.network)
      if(world.userData.court)near=field(world.userData.court,anchor,radius+2)
    }else near=field(world,anchor,radius+2)
  }
  rebuild()
  // Invert the metre-sampled road centreline at the query point. This also
  // handles a bend where using only the original tangent would miss a kerb.
  function road(x,z){
    if(frame)return frame.road(x,z)
    if(free){const q=location(x,z);return {s:q?.s||0,l:q?.offset||0,y:q?.y??anchor.y}}
    let s=sim.city.s,p=origin
    x+=origin.x;z+=origin.z
    for(let i=0;i<4;i++){
      const ds=(x-p.x)*Math.sin(p.yaw)-(z-p.z)*Math.cos(p.yaw)
      if(Math.abs(ds)<.001)break
      s+=ds;p=pose(s)
    }
    return {s,l:(x-p.x)*Math.cos(p.yaw)+(z-p.z)*Math.sin(p.yaw),y:p.y-origin.y}
  }
  function height(x,z){
    if(free){
      const y=layout.net.express.walkHeight?.({x,z})
      if(y!=null)return y
      const q=location(x,z)
      if(!q)return anchor.y
      const raised=(q.road.lot?parkingFloor(q):null)??walkStreet(layout.net,q,x,z)
      if(raised!=null)return raised
      if(q.road.id==='ramp'&&x>=90&&Math.abs(z)>3.7)return q.y+.12
      if(['city','alley'].includes(q.road.kind)&&Math.abs(q.offset)>q.road.edge(q.s,Math.sign(q.offset))&&
        !onDeck(q.road,q.s)&&q.s>q.road.startTrim&&q.s<q.road.length-q.road.endTrim&&!q.road.crossings?.some(c=>Math.abs(c.s-q.s)<c.half))return q.y+.12
      return q.y
    }
    const base=sim||site?road(x,z).y:0,cell=near?.(x,z)
    let floor=-Infinity
    if(cell)for(const t of cell.floor){
      if(t.lo>base+.27||t.hi<base-.25||t.hi<=floor||!inside(x,z,t))continue
      const y=t.ay+(x-t.ax)*t.dx+(z-t.az)*t.dz
      if(y<=base+.263&&y>=base-.232)floor=Math.max(floor,y)
    }
    return Number.isFinite(floor)?floor:base
  }
  function sensor(q,dt){
    if(free||site?.kind!=='service')return
    const active=p=>{
      const {l,s}=road(p.x,p.z)
      return Math.abs(l-entryPlane)<2.74&&Math.abs(s-site.s-entrance)<2.04
    }
    // Sensors work from inside too. Keep both leaves open while the
    // driver or the detached camera is still in the doorway.
    const opening=active(q.person)||q.mode==='free'&&active(q.fly)
    const stop=highway.stops
    const eye=q.mode==='free'?q.fly:q.person
    stop.walker=road(q.person.x,q.person.z)
    stop.visitor=eye===q.person?stop.walker:road(eye.x,eye.z)
    stop.door=clamp(stop.door+dt*(opening?1.63:-.86))
  }
  const lift=layout.pickup?.lift
  function bounded(x,z,r,lensY){
    const lens=lensY!=null
    if(lift&&z< -20)return inFoyer(x-lift.x,z-lift.z-floorShift,r,lens)
    if(site){
      const {s,l}=road(x,z),d=s-site.s
      if(l>=outerEdge(site,d)-r-.16||l<9.29+r)return false
      if(!site.refuge)return d> -106+r&&d<113-r&&l<80.81-r
      if(lens)return d> -212+r&&d<33-r
      if(d<=-200+r||d>=19-r)return false
      // In the breakdown exercise only the right door and the protected
      // corridor are walkable. There is no path into a live lane.
      if(vergeRail(d+r)||vergeRail(d-r))return l>barrier+.25+r
      if(d< -148)return l>=12.26+r
      // The right door follows the parked body's heading. Keep the
      // shoulder boundary outside the car, but allow its angled opening.
      const side=car.w/2-.22+r
      if(l>=anchor.offset+side)return true
      const dx=x-anchor.x,dz=z-anchor.z,c=Math.cos(anchor.yaw),a=Math.sin(anchor.yaw)
      return Math.abs(dx*a-dz*c)<=car.l/2&&dx*c+dz*a>=side
    }
    if(free){
      const q=location(x,z)
      if(!q)return false
      if(q.road.id==='garage')return Math.abs(x)<23.05&&Math.abs(z)<9.1-r
      const a=q.road
      if(a.kind==='highway'||a.kind==='toll'||a.kind==='service')return false
      if(a.id==='ramp')return q.dist<(x<90?3.7:8.42)-r
      // A walker approaching along the sidewalk can otherwise pass around
      // the end of the guardrail and keep walking above the river.
      if(!lens&&onDeck(a,q.s,r))return q.dist<a.edge(q.s,Math.sign(q.offset))-r
      // A clamped station can be metres beyond the end of a cul-de-sac.
      // Permit an approach only on its sidewalk or inside the paved square.
      const mid=a.crossings?.find(c=>Math.abs(q.s-c.s)<c.half)
      const node=mid?layout.net.nodes.get(mid.id):q.s<a.startTrim?layout.net.nodes.get(a.from):q.s>a.length-a.endTrim?layout.net.nodes.get(a.to):null
      if(node&&Math.max(Math.abs(x-node.x),Math.abs(z-node.z))<node.half-r)return true
      const street=q.dist<a.edge(q.s,Math.sign(q.offset))+3.47-r
      if(!a.lot)return street
      return (street||parkingFloor(q,r)!=null)&&parkingClear(q,r,lensY)
    }
    if(!sim)return Math.abs(x)<23-r&&Math.abs(z)<9.1-r
    if(sq(x-anchor.x)+sq(z-anchor.z)>sq(radius-r))return false
    const {l,s}=road(x,z)
    // Follow the actual promenade between the two rows of raised beds.
    // Its far end extends past the usual strip along a shop front.
    if(park&&l>=edge(s)+11-r){
      const dx=x+origin.x-park.x,dz=z+origin.z-park.z
      const c=Math.cos(park.yaw),a=Math.sin(park.yaw)
      const depth=dx*c+dz*a
      return depth>0&&depth<parkPath.depth-r&&Math.abs(dz*c-dx*a)<parkPath.halfWidth-r
    }
    return !express(s)&&l>far(s)-10+r&&l<edge(s)+11-r&&s> -31&&s<6462
  }
  function solid(x,z,r,bottom,top,skipSelf,from,planning=false){
    const level=vehicle.y||0
    if(!skipSelf&&bottom<level+car.h&&(top>level&&nearBox(x,z,vehicle,r)))return true
    if(free){
      for(const b of layout.contacts({x,z,y:bottom},pedestrian,true)){
        if(planning&&(b.name==='感应门'||b.v>0))continue
        const y=b.y??height(x,z)
        if((b.h??3)<.25||bottom>=y+(b.h??3)||top<y)continue
        if(nearBox(x,z,b,r,from))return true
      }
      return false
    }
    if(site){
      for(const b of highway.stops.parked)if(bottom<b.y+b.h&&b.y<top&&nearBox(x,z,b,r))return true
      if(top-bottom>1)for(const p of highway.stops.people||[]){
        if(planning&&p.moving)continue
        const d=sq(p.x-x)+sq(p.z-z)
        if(d<sq(r+p.radius)&&(!from||d<=sq(p.x-from.x)+sq(p.z-from.z)))return true
      }
      const {l,s}=road(x,z)
      if(!planning&&site.kind==='service'&&bottom<road(x,z).y+3.11&&Math.abs(l-entryPlane)<r+.081){
        const a=Math.abs(s-site.s-entrance)
        if(a<entryHalf+r&&a>=entryHalf*highway.stops.door-r-.048)return true
      }
      if(site.refuge&&vergeRail(s-site.s)&&bottom<height(x,z)+1.06&&Math.abs(l-barrier)<r+.23)return true
    }
    for(const b of obstacles)if(bottom<(b.h||4)&&nearBox(x,z,b,r))return true
    if(sim)for(const b of sim.traffic){
      if(bottom<b.y+b.h&&b.y<top&&nearBox(x,z,b,r,b.parked?null:from))return true
      if(b.taxi&&b.rearDoor>0&&bottom<b.y+1.43&&b.y+.24<top){
        const a=b.rearDoor
        const centre=localPoint(b,hingeX+.49*Math.sin(a),hingeZ+.49*Math.cos(a))
        if(nearBox(x,z,{...centre,yaw:b.yaw-a,w:.18,l:.98},r,from))return true
      }
    }
    if(top-bottom>1)for(const p of nearby){
      if(p.l){
        if(nearBox(x,z,p,r,from))return true
      }else{
        const d=sq(p.x-x)+sq(p.z-z)
        if(d<sq(r+p.radius)&&(!from||d<=sq(p.x-from.x)+sq(p.z-from.z)))return true
      }
    }
    const cell=near?.(x,z)
    if(cell)for(const t of cell.solids){
      if(t.lo>=top||t.hi<=bottom||!touches(x,z,t,r))continue
      if(t.inv&&t.dx*t.dx+t.dz*t.dz<.16){
        const y=t.ay+(x-t.ax)*t.dx+(z-t.az)*t.dz
        if(y<=bottom||y>=top)continue
      }
      return true
    }
    return false
  }
  function open(x,z,r=.283,skipSelf=false,from=null,planning=false){
    if(!bounded(x,z,r))return false
    const y=height(x,z)
    return !solid(x,z,r,y+.249,y+1.756,skipSelf,from,planning)
  }
  function eyeClear(x,y,z,r=.103,skipSelf=false,from=null){
    return bounded(x,z,r,y)&&y>height(x,z)+.099&&y<(free&&x<46&&Math.abs(z)<12?height(x,z)+2.73:layout.outdoor?height(x,z)+13:2.73)
      &&!solid(x,z,r,y-r,y+r,skipSelf,from)
  }
  function move(p,dx,dz,fly=false,dy=0){
    const test=(x,z)=>fly?eyeClear(x,p.y,z,.103,false,p):open(x,z,.283,false,p)
    const n=Math.ceil(Math.max(1,Math.hypot(dx,dy,dz)/.092))
    for(let i=0;i<n;i++){
      const x=p.x+dx/n,z=p.z+dz/n
      if(test(x,z)){p.x=x;p.z=z}
      else if(dx&&test(x,p.z))p.x=x
      else if(dz&&test(p.x,z))p.z=z
      if(fly&&dy&&eyeClear(p.x,p.y+dy/n,p.z))p.y+=dy/n
    }
    if(!fly)p.y=height(p.x,p.z)
  }
  function crossing(p,vx,vz){
    if(free)return layout.session.traffic.obstacles.some(b=>collisionCourse(p,vx,vz,b))
    if(!sim)return false
    for(const b of sim.traffic){
      if(b.y<p.y+1.68&&b.y+b.h>p.y+.24&&collisionCourse(p,vx,vz,b))return true
    }
    for(const b of nearby)if(b.l&&collisionCourse(p,vx,vz,b))return true
    return false
  }
  function exit(choose=0){
    // Project traffic just once per door check, never on a driving frame.
    const paths=free||sim?(free?layout.session.traffic.obstacles:[...sim.traffic,...nearby]).map(b=>approach(b,vehicle)).filter(Boolean):[]
    const safe=(p,r,skipSelf)=>open(p.x,p.z,r,skipSelf)&&!paths.some(b=>nearBox(p.x,p.z,b,r))
    for(const side of choose?[choose]:site?.refuge||car.heavy==='coach'?[1]:[-1,1]){
      if(site?.refuge&&side!==1)continue
      const frame=doorFrame(car,side)
      const front=frame.z,len=frame.end-front
      if(car.heavy){
        // The coach folds inwards. On a truck check the outward arc
        // before committing the driver to the lower step.
        const coach=car.heavy==='coach',spread=coach?.79:.94
        const door=localPoint(anchor,side*(car.w*.5+spread),front+(coach?.57:.92))
        if(!safe(door,.32,false))continue
        let clear=true
        for(let j=1;j<=10&&clear;j++){
          const a=j*.113
          const p=localPoint(anchor,frame.x+side*(coach?.16:len*Math.sin(a)),front+(coach?j*.1:len*Math.cos(a)))
          clear=safe(p,.16,true)
        }
        if(clear)return {side,angle:1.13,spread,door:{...door,y:height(door.x,door.z)},frame}
        continue
      }
      for(const angle of doorAngles){
        const spread=landingOffset(frame,angle)
        const door=localPoint(anchor,side*(car.w*.5+spread),frame.end+.285)
        if(!safe(door,.283,false))continue
        let clear=true
        for(let a=.1;a<angle+.09&&clear;a+=.09){
          const swing=Math.min(a,angle)
          for(let i=1;i<=8;i++){
            const t=len*i/8
            const p=localPoint(anchor,frame.x+side*t*Math.sin(swing),front+t*Math.cos(swing))
            if(!safe(p,.098,true)){clear=false;break}
          }
        }
        if(clear)return {side,angle,spread,door:{...door,y:height(door.x,door.z)},frame}
      }
    }
    return null
  }
  // The focus point controls visual detail. A detached lens must never
  // drag the driver's own collision shape along with it.
  function viewer(q){
    if(!sim)return
    const p=q.mode==='free'?q.fly:q.mode==='orbit'?anchor:q.person
    const {s,l}=road(p.x,p.z),person=road(q.person.x,q.person.z)
    nearby.length=0
    return {s,off:l,person,register(world,radius,bike){
      const x=world.x-origin.x,z=world.z-origin.z
      if(sq(x-q.person.x)+sq(z-q.person.z)<(bike?400:144))nearby.push({x,z,radius,...bike})
    }}
  }
  return {anchor,vehicle,frame,open,eyeClear,height,move,crossing,exit,rebuild,road,viewer,sensor}
}
