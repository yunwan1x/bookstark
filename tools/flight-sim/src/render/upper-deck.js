import * as T from 'three'
import {emergencyOn,seatBelts,servicePower} from '../sim/cabin.js'
import {upperRise,upperRows,upperDoor,stairFoot,stairTop} from '../sim/walk.js'
import {mesh,group,boxes} from './primitives.js'
import {strut,weld} from './airframe-geometry.js'
import {pools} from './apron.js'
import {surfaceBatch} from './structures.js'
import {business} from './business.js'
import {floorCovering,hardwareBatch,headliner,cabinWindows} from './cabin-surfaces.js'
import {rect,galley,air,glass,wood,placard,textile} from './cabin-finishes.js'

export function upperCabin(inside,[fabric,trim,,finish],daylight,zoned){
  const deck=group(inside,0,upperRise,0),parts=[],strips=[],shades=[],exits=[]
  deck.userData.rows=inside.userData.rows
  const carpet=surfaceBatch(),arch=surfaceBatch(),lining=surfaceBatch(),windows=surfaceBatch(),textiles=surfaceBatch()
  const add=(...args)=>parts.push(args),lamp=(...args)=>strips.push(args)
  const pearl=0xeae6dc,stone=0xbab8b5,dark=0x333d46,chrome=0xb5b8b6
  const front=-30.23,rear=stairTop,mid=(front+rear)/2,len=rear-front
  // The shoulder narrows above the under-window lockers. Gaps in the
  // window liners look out into the live scene at the height of the hump.
  for(const side of [-1,1]){
    const sweep=(batch,a,b,z0=front,z1=rear,color=pearl,uv)=>{
      const [x,y]=a,[u,v]=b
      batch.quad([side*x,y,z0],[side*x,y,z1],[side*u,v,z1],[side*u,v,z0],color,uv)
    }
    const archPoints=[[2.124,1.47],[2.029,1.624],[1.886,1.759],[1.58,1.934],[1.283,2.081],[.916,2.193],[.657,2.255],[0,2.284]]
    for(let i=1;i<archPoints.length;i++)sweep(arch,archPoints[i-1],archPoints[i],front,rear,[0,0xebe7df,0xe0dace,0xbcb9b1,0xc4c1b9,0xebe9d9,0xfff8e3,0xeeeae1][i])
    add(side*2.182,.336,mid,.492,.672,len,stone)
    add(side*1.936,.286,mid,.028,.512,len,0x9b9a95)
    add(side*1.913,.067,mid,.05,.13,len,dark)
    const step=.666
    for(let i=0;i<28;i++){
      const z=front+i*step,last=Math.min(z+step,rear)
      if(z>=rear)break
      const door=Math.abs(z+.333-upperDoor)<.74||z< -28.95||z> -13
      sweep(door?arch:windows,[2.38,.635],[2.124,1.47],z,last,door?pearl:0xfffdf9,glass)
      add(side*2.156,.671,(z+last)/2,.46,.034,last-z-.009,pearl)
      // Independent storage lids with recessed lift tabs. Leave the
      // upper exits free of fittings where the door covers the cabinet.
      if(Math.abs(z+step/2-upperDoor)>.89){
        const center=(z+last)/2
        add(side*1.968,.689,center,.065,.006,.144,0x464744)
        add(side*1.973,.694,center,.039,.008,.113,chrome)
        add(side*1.921,.558,center,.014,.112,last-z-.019,0xb9b6af)
        add(side*1.921,.548,center,.017,.009,last-z-.026,0x817e76)
        add(side*1.916,.358,z,.012,.482,.009,0x72706d)
      }
    }
    add(side*1.958,.988,upperDoor,.061,1.976,1.11,pearl)
    add(side*1.914,1.032,upperDoor,.04,.045,.361,chrome)
    exits.push(placard(deck,'EXIT',side*1.907,1.568,upperDoor,.41,.125,-side*Math.PI/2,'#f1efe5','#b71919'))
    // Continuous curved locker doors, recessed PSU, latches and ceiling wash.
    const profile=[[1.71,1.659],[1.45,1.648],[1.178,1.69],[1.038,1.76],[.974,1.876],[.908,2.063],[.843,2.186]]
    for(let j=0;j<13;j++){
      // Split the bin run at the paired doors for standing headroom.
      const before=j<5,start=before?front:upperDoor+.61
      const pitch=((before?upperDoor-.61:rear)-start)/(before?5:8)
      const z=start+(before?j:j-5)*pitch,end=z+pitch-.008
      for(let k=0;k<6;k++){
        sweep(lining,profile[k],profile[k+1],z,end,0xfff9ef,rect(.009,.51+.079*k,.48,.079))
      }
      sweep(lining,[1.676,1.649],[1.221,1.67],z+.43,z+.91,0xffffff,air)
      add(side*.667,2.246,z,1.333,.018,.009,stone)
      add(side*1.084,1.723,z+.64,.045,.029,.19,chrome)
    }
    add(side*.856,2.194,mid,.09,.056,len,stone)
    lamp(side*.762,2.199,mid,.114,.031,len,0xfffaeb)
    for(const [a,b] of [[front,upperDoor-.61],[upperDoor+.61,rear]])
      lamp(side*1.814,1.694,(a+b)/2,.145,.038,b-a,0xfff8e9)
    add(side*.333,.012,mid,.014,.008,len,0xc6b597)
    // Front galley and rear bulkhead frame a single centre aisle.
    for(const z of [front+.26,rear-.17]){
      add(side*1.392,1.083,z,1.762,2.166,.209,stone)
      const f=z<mid?1:-1,p=z+f*.106
      const q=z<mid?textiles:lining,uv=z<mid?galley:wood
      q.quad([side*.53,.063,p],[side*2.19,.063,p],[side*2.19,2.037,p],[side*.53,2.037,p],0xffffff,uv)
      add(side*1.389,1.0,p+f*.065,1.742,.042,.125,chrome)
    }
  }
  business(deck,finish,upperRows,[-1.154,1.154],shades,add,textiles)
  for(let i=0;i<12;i++){
    const z=front+len*i/12
    carpet.quad([-2.12,0,z],[2.12,0,z],[2.12,0,z+len/12],[-2.12,0,z+len/12],0xffffff)
  }
  add(0,1.154,front,4.423,2.31,.123,pearl)
  add(0,1.033,front+.114,.916,2.066,.095,0x585859)
  add(.349,.94,front+.204,.181,.035,.083,chrome)
  placard(deck,'FLIGHT DECK',0,1.61,front+.168,.589,.107)
  placard(deck,'MAIN DECK  ↓',0,2.051,rear-.235,.735,.136,Math.PI)
  add(0,2.103,rear-.14,1.216,.323,.135,0xaaa7a2)
  interdeckStairs(deck,finish,add,lamp,arch,carpet)
  hardwareBatch(deck,finish,parts)
  floorCovering(deck,finish,carpet)
  const lamps=boxes(deck,new T.MeshBasicMaterial({toneMapped:false}),strips)
  headliner(deck,finish,arch,lining,trim)
  mesh(deck,textiles.geometry(),textile(fabric,.34))
  const level=new T.Vector3(),seen=new Set()
  cabinWindows(deck,windows,trim,level,daylight)
  pools(deck,shades)
  deck.traverse(o=>{
    const m=o.material
    if(!m||seen.has(m))return
    seen.add(m)
    if(m.isMeshStandardMaterial||m.isMeshLambertMaterial||m===lamps.material)zoned(m,level,daylight,m===lamps.material,true)
  })
  const belt=placard(deck,'FASTEN BELT',0,2.114,upperDoor,.49,.094,Math.PI,'#151917','#ffc570')
  const guide=[]
  for(const side of [-1,1]){
    guide.push([side*.32,.019,mid,.019,.009,len,0xffe4ac])
    for(const d of [-1,1])guide.push([side*1.096,.019,upperDoor+d*.416,1.551,.011,.022,0xffe4ac])
  }
  const path=boxes(deck,new T.MeshBasicMaterial({toneMapped:false}),guide)
  path.name='Upper path'
  for(const sign of exits)sign.name='Upper exit'
  const call=boxes(deck,new T.MeshBasicMaterial({toneMapped:false}),[[.279,2.11,upperDoor,.042,.036,.037,0x82eaff]])
  return a=>{
    const power=servicePower(a),emergency=emergencyOn(a)
    level.setScalar(Math.max(emergency?.15:0,power?[0,.185,.49,1][a.system.cabin.upperLight]:0))
    path.visible=emergency
    for(const sign of exits)sign.material.color.setScalar(power||emergency?1:.14)
    belt.visible=seatBelts(a)
    call.visible=power&&a.system.cabin.calls[0]
  }
}

export function interdeckStairs(deck,finish,add,lamp,arch,carpet,wide=false){
  const chrome=0xb5b8b6,stone=0xbab8b5,pearl=0xeae6dc
  // 15 treads climb through a real opening in the main deck headliner.
  const count=15,rise=upperRise/count,run=(stairFoot-stairTop)/count
  const rails=group(deck),alloy=finish('alloy',{color:0xbcb6ad,metalness:.82,roughness:.32})
  for(let i=0;i<count;i++){
    const y=-(i+1)*rise,z=stairTop+run*i,edge=z+run
    add(0,y-.102,z+run/2,1.2,.2,run,0x292f38)
    carpet.quad([-.598,y,z],[.598,y,z],[.598,y,edge-.065],[-.598,y,edge-.065],0xe0eeff)
    // Rolled metal nosing with three grip inserts. Only the wall markers emit light.
    add(0,y-.005,edge-.034,1.194,.018,.069,chrome)
    strut(rails,alloy,[-.597,y-.011,edge],[.597,y-.011,edge],.015)
    for(const offset of [.021,.037,.053])add(0,y+.004,edge-offset,1.124,.004,.008,0x3c4042,0,'rubber')
  }
  add(0,-.095,stairTop-.004,1.25,.19,.027,stone)
  const incline=(a,b,y,t)=>[a,(y-upperRise*t),stairTop+b+t*(stairFoot-stairTop)]
  for(const s of [-1,1]){
    const u=.602*s
    const a=incline(u,0,0,0),b=incline(u,0,0,1),c=incline(u,0,2.265,1),d=incline(u,0,2.265,0)
    // On a full-length deck the stairwell has a waist-high balustrade.
    // The 747's sloping bulkhead instead closes off the end of the hump.
    if(wide)arch.quad([u,-upperRise,stairTop],b,[u,0,stairFoot],a,0xaaa9a8)
    else arch.quad(a,b,c,d,0xaaa9a8)
    add(.635*s,-upperRise/2-.072,(stairFoot+stairTop)/2,.056,upperRise-.12,stairFoot-stairTop,0xc8c6c2)
    if(wide){
      add(.646*s,.521,stairTop-.326,.077,1.042,.652,0x817d76)
      add(.646*s,1.052,stairTop-.326,.104,.053,.652,chrome)
      add(.646*s,.52,stairTop-.662,.103,1.04,.027,0x445564)
    }else add(.786*s,.986,stairTop-.39,.42,1.972,.636,pearl)
    if(!wide)for(let i=0;i<4;i++){
      add(.79*s,.316+i*.419,stairTop-.06,.386,.402,.032,0xa7a9ae)
      add(.79*s,.442+i*.419,stairTop-.039,.16,.036,.021,0x606367)
    }
    if(!wide)arch.quad(a,b,[u,-upperRise,stairTop],[u,-upperRise/2,stairTop],0xb1aba4)
    add(.622*s,-upperRise/2,stairTop,.054,upperRise,.06,stone)
    strut(rails,alloy,incline(s*.494,0,.9,0),incline(s*.494,0,.9,1),.032)
    for(const k of [0,1])strut(rails,alloy,incline(s*.494,0,.9,k),incline(s*.495,k?.24:-.24,.9,k),.032)
    for(let i=0;i<=4;i++){
      strut(rails,alloy,incline(s*.494,0,.9,i/4),incline(s*.61,0,.86,i/4),.018)
      strut(rails,alloy,incline(s*.585,0,.86,i/4),incline(s*.601,0,.86,i/4),.049)
    }
    if(!wide)for(const t of [.21,.52,.83]){
      const base=incline(s*.598,0,0,t)
      add(base[0],base[1]+1.124,base[2],.006,2.248,.007,0x868584)
    }
    for(let i=0;i<6;i++)lamp(...incline(s*.59,0,.132,(i+.5)/6),.029,.036,.092,0xfde7bc)
  }
  if(!wide)arch.quad([-.625,2.265,stairTop],[.625,2.265,stairTop],[.625,-upperRise+2.265,stairFoot],[-.625,-upperRise+2.265,stairFoot],pearl)
  add(0,-.206,stairFoot,1.325,.428,.085,pearl)
  add(0,-upperRise/2,stairTop,1.23,upperRise,.051,stone)
  weld(rails)
}
