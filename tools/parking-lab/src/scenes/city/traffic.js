import {cyclePeople} from './cycle-people.js'
import {dogWalk} from './dog-walk.js'
import {cityCrowd,castPassers,crossingLook} from './city-crowd.js'
import {taxiSign} from './taxi-sign.js'
import {cafeGuests,busStop,doorstep,pickups,schoolFamilies,parkVisitors} from './street-life.js'
import {edge,far,rise,clamp,signals,crossStop,refuge,kerbHeight} from './route.js'
import {phaseTime,clearance,lightTime,walkDelay} from './platoon.js'
import {rand,tex} from './geom.js'
import {actorState,moment} from './drive.js'
import {bus} from './people.js'
import {doors} from './bus.js'
import {firstBus} from './flow.js'
import {Vector3} from 'three'
import {cycles} from './cycles.js'
import {footway,trackCentre,laneYaw,inPlaza,crossing} from './cycleway.js'
import {pedestrians} from './pedestrians.js'
import {conflict} from './pavement.js'
const {PI,cos,sin}=Math
// People use the actual dropped kerbs. On the first shorter phase some
// walkers are already crossing as the approaching car comes into view.
export function walkers(q,crowd){
 const t=q.t
 for(const j of signals){
   if(q.s<j.s-183||q.s>j.s+92)continue
   const elapsed=phaseTime(q,j.key),grid=j.key==='queue',centre=j.key==='centre'
   const round=q.rounds[j.key]?.n||0,direction=round%2?-1:1
   for(const d of [-1,1]){
     const v=j.s+d*j.walk,left=footway(v,-1),right=footway(v,1)
     const n=centre?4:grid?3:2,spacing=centre?.56:.63
     for(let i=0;i<n;i++){
       const id=j.s+d*8+i,dir=(i%2?1:-1)*direction
       // Fan out onto the pavement in pairs, clear of the signal pole.
       const verge=.6*Math.floor(i/2)
       // Return from the same pavement without snapping back to a spawn.
       const begin=centre?(dir>0?left:right)-dir*(1.08+(round?verge:0)):
         round?(dir>0?left-3.68-verge:right+3.62+verge):dir>0?left-3.08:right+3.18
       const end=centre?(dir>0?right:left)+dir*1.08:dir>0?right+3.62:left-3.68
       // A pair crosses the long boulevard together, in parallel files.
       // The outside file starts first so paths never cross at the corner.
       const speed=centre?1.69+rand(j.s+d,7)*.078:1.26+rand(id,7)*.31
       const duration=Math.abs(begin-end)/speed
       const available=lightTime(q,j.key)-3.51
       const delay=centre?1.04+(d<0?i:3-i)*.54:Math.max(0,Math.min(1.2+i*1.46+(d>0?.3:0),available-duration)-.49*i)
       const time=elapsed-delay,progress=clamp(time/duration)
       const cross=begin+progress*(end-begin)
       const approach=round?clamp(-elapsed/(clearance-.92)):0
       const walk=approach>0?rise(0,.08,approach)*(1-rise(.92,1,approach)):
         rise(-.2,.21,time)*(1-rise(duration+9,duration+9.6,time))
       const turn=rise(duration-.42,duration+.82,time),along=clamp(time-duration,0,9.31)
       const offset=along*rise(0,1.22,along)+9.31*approach*rise(0,.12,approach)
       const station=v+(i-(n-1)*.5)*spacing+d*speed*offset
       const y=centre?.02+.136*rise(0,1.58,Math.max(cross-right,left-cross)+turn*verge+offset):
         .012+.144*rise(1.32,2.87,Math.max(cross-right,left-cross))
       const away=approach?rise(0,.14,approach)-2*(1-rise(-clearance,-clearance+.92,elapsed)):0
       const yaw=dir*PI*.5*(1+(away-turn)*d)
       const bank=cross<0?-1:1
       const x=cross+dir*turn*verge+(centre?footway(station,bank)-footway(v,bank):0)
       crowd.add(id,station,x,y,yaw,t*speed*.77+i,walk,false,.3*Math.sin(i+t*.52),null,crossingLook(j.s,d,i))
     }
     for(const side of [-1,1]){
       const near=side>0?right:left
       const id=j.s+30+d*4+side
       // A turning bus sweeps the side road before the signal gives
       // parallel pedestrians the crossing.
       const since=elapsed-lightTime(q,j.key)-walkDelay(j.key,side)-(centre?.51:grid&&side>0?.22:.8)
       const limit=j.half+(centre?3.86:grid?2.35:3),distance=2*limit
       const u=clamp(since*(1.29+rand(id+7)*.224),0,distance)
       const a=j.s+d*direction*(limit-u)
       const inset=grid?(side===d?4.58:5.7):centre?(side===d?4.42:5.28):side===d?5.39:6.24
       const x=side*(crossStop(j,side)-inset)
       crowd.add(id,a,x,.014+.141*rise(j.half+1.3,j.half+2.54,Math.abs(a-j.s)),d*direction>0?PI:0,t+id,
         u>.03&&u<distance?1:0,false,Math.sin(t*.43+id)*.55)
       const phase=(t+rand(id,2)*66)%52
       // The dropped kerb widens along the rounded corner. Turn back
       // outside the parallel files even on later, reversed crossings.
       const corner=Math.max(Math.abs(near)+6.62,crossStop(j,side)-(grid?3.91:4.7))
       const p=side*(corner+Math.min(phase,52-phase)*1.29)
       crowd.add(id+78,j.s+d*(j.half+2.59),p,.159,(phase<26?1:-1)*side*PI*.5,t,1)
     }
   }
 }
}

// A few people walk along the outer margin of the cycleway. Keep the
// signal approaches clear and leave room for the cyclists on the inside.
export function pathWalkers(q,crowd){
 if(q.s<1240||q.s>2420)return
 for(const side of [-1,1]){
   for(let site=side>0?1430:1457;site<2270;site+=77){
     if(Math.abs(site-crossing.s)<82||site<q.s-104||site>q.s+151)continue
     const speed=1.06+.36*rand(site,4),len=41
     const phase=(q.t*speed+site*.77)%(2*len)
     const s=site+Math.min(phase,2*len-phase)-len/2
     const walk=rise(0,1.05,Math.min(phase,Math.abs(phase-len),2*len-phase))
     const yaw=laneYaw(s,side)+PI*(rise(len-.97,len+.97,phase)-.5*(1-rise(0,.97,phase))+.5*rise(2*len-.97,2*len,phase))
     crowd.add(7000+site,s,trackCentre(s,side)+side*(2.08+.076*Math.sin(q.t*.76+site)),.015,yaw,q.t*speed*.84,walk)
   }
 }
}

// Use the same articulated meshes on both sides of the doorway. The
// interior position follows the exact bus transform, including the turn.
const foot=new Vector3()
export function passengers(q,crowd,v,o){
  const first=v.route===37
  if(v.crossStreet||!first&&v.route!==12)return
  const stop=first?994.6:978.5
  const wait=moment(q,first?'station':'arrived')-(first?0:1.96)
  const t=q.t,from=first?1701:1711
  o.updateMatrix()
  const move=(boarding,id,z,place=0)=>{
    const s=stop-z
    const dt=wait-(boarding&&!first?.64:0)-place*2.12
    const model=['visitor','mother','resident','casual','kenji'][id%5]
    const options={model,priority:4}
    const f=clamp(dt/(boarding?1.43:1.64)),stride=rise(0,.15,f)*(boarding?1-rise(.84,1,f):1)
    const progress=boarding?f:1-f,edgeX=edge(s)+.62
    const x=edgeX+(7.39-edgeX)*progress
    const h=first&&boarding?.234:.156
    const y=h+(.477-h)*rise(8.56,8.05,x)
    const strideYaw=boarding?-PI/2:PI/2
    if(!progress&&boarding){
      // Step forward one place while the person in front boards.
      let gap=0,moving=0
      for(let i=1;i<=place;i++){
        const approach=dt+2.12*i
        gap+=.88*(1-rise(.43,1.58,approach))
        moving+=rise(.43,.72,approach)-rise(1.27,1.58,approach)
      }
      options.phone=place===2?1-rise(-4,-3,dt):0
      options.phase=.88*place-gap
      const yaw=strideYaw*(1+rise(.05,.79,gap))
      if(Math.abs(q.s-s)<136)crowd.add(id,s+gap,x,y,yaw,t,moving,false,.21*sin(t),null,options)
    }else if(progress===1){
      const aisle=!first&&boarding?clamp(dt-1.43,0,3.91-place*1.04):0
      const line=boarding?0:place*1.02*(1-rise(-1.23,-.22,dt))
      const p=foot.set(.366-.35*rise(0,.57,aisle),.477,z+aisle+line).applyMatrix4(o.matrix)
      p.yaw=v.yaw
      const yaw=boarding?strideYaw-PI*.5*rise(1.43,2.22,dt):strideYaw
      options.priority=-4
      crowd.add(id,(v.s??stop)-z-aisle,v.offset??x,y,yaw,t,aisle>0&&aisle<3.91-place*1.04?1:0,false,.1,p,options)
    }else if(progress>0){
      crowd.add(id,s,x,y,strideYaw,t,stride,false,0,null,options)
    }else{
      // The passenger walks away from the rear door, past the queue.
      const end=14-place*3,along=clamp(dt-1.64,0,end)
      const u=clamp(along/1.86)
      const a=s-1.61*(1-cos(u*PI/2))-Math.max(0,along-1.86)*1.22
      const lateral=edgeX+1.61*sin(u*PI/2)
      if(Math.abs(q.s-a)<113)crowd.add(id,a,lateral,.156,(1+u)*PI/2,t,1-rise(end-.5,end,along),false,0,null,options)
    }
  }
  move(true,from,doors[0])
  move(false,from+1,doors[1])
  if(!first){
    move(true,from+2,doors[0],1)
    move(true,from+3,doors[0],2)
    move(false,from+4,doors[1],1)
  }
}

export function traffic(scene,images,paint){
 const photo=tex(images.city_transit,false,6)
 const coaches=new Map(),distant=pedestrians(scene),riders=cycles(scene,distant,paint)
 const crowd=cityCrowd(scene,distant),taxi=taxiSign(scene)
 function coach({id,route}){
   let o=coaches.get(id)
   if(!o){
     o=bus(route,photo,id,images.city_upholstery,images.city_polymer)
     o.name='Route '+route
     o.visible=false
     coaches.set(id,o)
     scene.add(o)
   }
   return o
 }
 // The driver, mirrors and position checks all see the same actual buses.
 function transit(sim){
  for(const o of coaches.values())o.visible=false
  for(const v of sim.traffic){
    if(v.type!=='bus')continue
    const o=coach(v)
    o.userData.board(park,Math.abs(v.s-sim.city.s),sim.time,v)
    o.visible=true
    o.position.set(v.x+sim.origin.x,v.y+sim.origin.y,v.z+sim.origin.z)
    o.rotation.set(v.gradeAngle,-v.yaw,v.bankAngle,'YXZ')
    o.userData.drive(v.travel,v.brake,sim.time,v.signal,v.door,v.steerCurve,v.turnTravel)
    passengers(sim.city,crowd,v,o)
  }
 }
 // Walking routes have independent phases and stable identities. They
 // stop and turn before a crossing, a bus shelter or the edge of a block.
 let walker,park,cyclists
 const addresses=[]
 for(const side of [-1,1]){
   for(let s=side>0?14:27;s<6650;s+=21+Math.round(rand(s,side)*14)){
     if(s>2290&&s<5590||conflict(s,32,side)||side>0&&s>956&&s<1034)continue
     if(side>0&&(s>279&&s<329||s>692&&s<799||s>5829&&s<5871||s>6207&&s<6277||s>6379&&s<6431||
       [66,210,354].some(a=>Math.abs(s-a)<17)))continue
     if(inPlaza(s)||inPlaza(s-12)||inPlaza(s+12))continue
     addresses.push([s,side])
   }
 }
 const passers=castPassers(addresses)
 function update(sim,viewer){
  const q=sim.city,s=q.s,t=q.t,A=actorState(q)
  crowd.begin(q,viewer)
  walker?.begin(q,crowd)
  transit(sim)
  taxi(sim)
  riders(q,cyclists,viewer)
  if(A.person!==null){
    const x=A.person,margin=Math.max(x-edge(refuge.s),far(refuge.s)-x)
    const turn=rise(15.9,16.7,A.crossTime)
    const y=margin>0?kerbHeight(margin)+.002:.012
    crowd.add(1,refuge.s,x,y,(turn-1)*PI/2,t,A.walk,false,A.watch,null,
      {model:'mei',phase:6.99-x,priority:18})
  }
  pickups(q,crowd)
  busStop(q,crowd)
  schoolFamilies(q,crowd)
  doorstep(q,crowd)
  parkVisitors(q,crowd,park)
  cafeGuests(q,crowd,park)
  walkers(q,crowd)
  pathWalkers(q,crowd)
  for(const {s:site,side,id,model,partner} of passers){
    if(site<s-92||site>s+148)continue
    const v=.89+rand(site,2)*.55,d=21+rand(site)*7
    // Pause at a doorway, check the street or a phone, then turn back.
    const pause=.7+rand(site,6)*4.6,half=d/v+pause
    const cycle=(site*1.49+t)%(2*half),reverse=cycle>=half
    const leg=cycle%half,atEnd=leg-d/v
    const phase=(reverse?d:0)+Math.min(d,leg*v)
    const u=site+Math.min(phase,2*d-phase)-d*.5
    const street=footway(u,side)
    const distance=Math.min(phase,Math.abs(phase-d),2*d-phase)
    const walk=Math.min(1,distance*1.35)
    const r=reverse?PI:0,turn=rise(-.3,.36,atEnd)+rise(pause-.36,pause+.15,atEnd)
    const yaw=r+side*(reverse?-1:1)*PI*.5*turn
    const phone=rise(.3,1,atEnd)*(1-rise(pause-1,pause-.25,atEnd))
    const position=street+side*(2.5+.13*Math.sin(site+t*.82))
    crowd.add(id,u,position,.156,yaw,t*v*.84,walk,false,0,null,{model,phone,phase})
    if(partner)crowd.add(id+1,u+.2,position+side*.81,.156,yaw,t*v*.805,walk,false,.19,null,{model:partner,phase})
  }
  crowd.end()
  walker?.end(q)
 }
 // Reuse this exact coach when the timetable brings it into range.
 update.prepare=()=>coach(firstBus)
 update.attach=models=>{
   crowd.attach(models)
   cyclists=cyclePeople(scene,models.riders)
   walker=dogWalk(scene,models.beagle)
   park=models
 }
 update.dispose=()=>{
   for(const o of coaches.values())o.userData.clearRiders()
   cyclists?.dispose();walker?.dispose();crowd.dispose();taxi.dispose();photo.dispose()
 }
 return update
}
