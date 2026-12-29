import {occupiedUpper} from '../sim/cabin-riders.js'
import {servicePower,seatBelts,emergencyOn,cabinLight} from '../sim/cabin.js'
import * as T from 'three'
import {group,mesh,boxes} from './primitives.js'
import {surfaceBatch} from './structures.js'
import {floorCovering,hardwareBatch,headliner,cabinWindows} from './cabin-surfaces.js'
import {upperDoors as doors,upperBusiness,upperCoach,upperSeats} from '../sim/a380-cabin.js'
import {upholsteryBatch} from './upholstery.js'
import {pools} from './apron.js'
import {glass,screen,galley,air,rect,placard,textile} from './cabin-finishes.js'
import {interdeckStairs} from './upper-deck.js'
import {upperRise,stairTop,stairFoot,aisle,cockpitDoorZ} from '../sim/walk.js'
import {cockpitEntry} from './cockpit-entry.js'

const front=cockpitDoorZ(true),rear=19.72
const pearl=0xece7dd,alloy=0xb5b8b6,slate=0x445564

// A380-800, illustrative airline fit. Both aisles continue alongside
// the stair opening, with a crossover at its forward landing.
export function wideUpper(inside,[fabric,trim,,finish],daylight,zoned){
  const deck=group(inside,0,upperRise,0),parts=[],lights=[],exits=[]
  deck.name='A380 upper deck'
  deck.userData.rows=inside.userData.rows
  const arch=surfaceBatch(),carpet=surfaceBatch(),lining=surfaceBatch(),windows=surfaceBatch(),fabricPanels=surfaceBatch()
  const add=(...v)=>parts.push(v),lamp=(...v)=>lights.push(v)
  const len=rear-front,mid=(rear+front)/2
  const floor=(x,u,a,b)=>carpet.quad([x,0,a],[u,0,a],[u,0,b],[x,0,b],0xd8e2ec)
  floor(-2.69,2.69,front,stairTop)
  floor(-2.69,2.69,stairFoot,rear)
  for(const side of [-1,1]){
    floor(.628*side,2.69*side,stairTop,stairFoot)
    const panel=(batch,x,y,u,v,z=front,b=rear,tint=pearl,uv)=>{
      batch.quad([side*x,y,z],[side*x,y,b],[side*u,v,b],[side*u,v,z],tint,uv)
    }
    const profile=[[2.49,1.47],[2.29,1.68],[1.96,1.89],[1.64,2.039],[1.27,2.169],[.83,2.244],[0,2.279]]
    for(let i=1;i<profile.length;i++)panel(arch,...profile[i-1],...profile[i])
    add(side*2.711,.34,mid,.158,.68,len,0xbebcb6)
    add(side*2.612,.099,mid,.044,.198,len,slate)
    panel(arch,2.766,.635,2.49,1.47,front,-26.234)
    for(let i=0;i<69;i++){
      const z=-26.234+i*.666
      const door=doors.some(d=>Math.abs(z+.333-d)<.81)
      panel(door?arch:windows,2.766,.635,2.49,1.47,z,z+.666,pearl,glass)
      add(side*2.643,.681,z+.333,.254,.037,.659,pearl)
    }
    panel(arch,2.766,.635,2.49,1.47,-26.234+69*.666,rear)
    for(const z of doors){
      add(side*2.363,.931,z,.088,1.862,1.09,pearl)
      add(side*2.314,1.058,z,.055,.049,.398,alloy)
      exits.push(placard(deck,'EXIT',side*2.315,1.549,z,.405,.136,-side*Math.PI/2,'#efeee6','#aa2525'))
    }
    const bins=[[2.27,1.668],[1.886,1.643],[1.706,1.726],[1.614,1.857],[1.556,2.076]]
    // The latch follows the slope of the bin face. Keep the full width
    // of each exit clear of low bins and passenger service units.
    for(let k=0;k<=doors.length;k++){
      const from=k?doors[k-1]+.64:front,to=k<doors.length?doors[k]-.64:rear
      const n=Math.round((to-from)/1.4),pitch=(to-from)/n
      for(let j=0;j<n;j++){
        const z=from+j*pitch,b=z+pitch-.009,center=(z+b)/2
        for(let i=1;i<bins.length;i++)panel(lining,...bins[i-1],...bins[i],z,b,0xfffaf1,rect(.009,.51+.11*(i-1),.48,.11))
        panel(lining,2.21,1.655,1.901,1.635,center-.245,center+.245,0xffffff,air)
        const latch=(a,d,offset,length,tint)=>{
          const edge=t=>[1.706-.092*t-offset,1.726+.131*t]
          panel(arch,...edge(a),...edge(d),center-length/2,center+length/2,tint)
        }
        latch(.11,.57,.003,.189,0x636467)
        latch(.19,.495,.005,.169,0x313437)
        latch(.32,.541,.007,.157,alloy)
      }
      lamp(side*2.246,1.641,(from+to)/2,.076,.027,to-from,0xffedcc)
    }
    for(let j=0;j<35;j++)add(side*.604,2.196,front+j*len/35,1.16,.018,.01,0xbcb7b2)
    lamp(side*1.447,2.082,mid,.094,.04,len,0xfff4db)
    for(const edge of [-.31,.31])add(side*(aisle+edge),.006,mid,.014,.009,len,0xb09873)
    // Upper rail follows the full stair opening rather than the rising handrail.
    const dz=stairFoot-stairTop
    add(side*.646,.521,stairTop+dz/2,.077,1.043,dz,0x817d76)
    add(side*.646,1.052,stairTop+dz/2,.104,.053,dz,alloy)
    const x=side*1.37
    fabricPanels.quad([x-1.12,.03,rear-.074],[x+1.12,.03,rear-.074],[x+1.12,1.88,rear-.074],[x-1.12,1.88,rear-.074],0xffffff,galley)
  }
  add(0,.52,stairFoot,.133+1.22,1.04,.081,slate)
  add(0,1.116,rear,5.34,2.232,.12,pearl)
  const syncEntry=cockpitEntry(inside,deck,finish,add,front,true)
  interdeckStairs(deck,finish,add,lamp,arch,carpet,true)
  salons(deck,finish,add,lamp,fabricPanels)
  const belts=group(deck),paths=[]
  belts.name='Upper belts'
  const calls=doors.map((z,i)=>{
    const lamps=[]
    for(const side of [-1,1]){
      const x=side*aisle
      add(x,2.026,z,.526,.105,.074,slate)
      for(const d of [-1,1]){
        placard(belts,'FASTEN BELT',x,2.026,z+d*.039,.464,.082,d<0?Math.PI:0,'#151917','#ffc570').material.toneMapped=false
        paths.push([side*1.75,.021,z+d*.461,1.136,.01,.021,0xffdb94])
      }
      lamps.push([x-side*.232,2.025,z,.045,.042,.082,0x82eaff])
    }
    const lamp=boxes(deck,new T.MeshBasicMaterial({toneMapped:false}),lamps)
    lamp.name='Upper call '+i
    return lamp
  })
  for(const s of [-1,1])for(const edge of [-.31,.31]){
    for(let z=front+.62;z<rear-.35;z+=.801)paths.push([s*(aisle+edge),.021,z,.022,.01,.593,0xffdb94])
  }
  const path=boxes(deck,new T.MeshBasicMaterial({toneMapped:false}),paths)
  path.name='Upper path'
  hardwareBatch(deck,finish,parts)
  floorCovering(deck,finish,carpet)
  const lamps=boxes(deck,new T.MeshBasicMaterial({toneMapped:false}),lights)
  headliner(deck,finish,arch,lining,trim)
  mesh(deck,fabricPanels.geometry(),textile(fabric,.31))
  const levels=new T.Vector3(1,1,1),seen=new Set()
  cabinWindows(deck,windows,trim,levels,daylight)
  deck.traverse(({material:m})=>{
    if(!m||seen.has(m))return
    seen.add(m)
    if(m.isMeshStandardMaterial||m.isMeshLambertMaterial||m===lamps.material)zoned(m,levels,daylight,m===lamps.material,true)
  })
  lamps.name='Upper strips'
  return a=>{
    syncEntry(a)
    const power=servicePower(a),emergency=emergencyOn(a),c=a.system.cabin
    levels.setScalar(Math.max(emergency?.15:0,cabinLight(a,3)))
    belts.visible=seatBelts(a)
    path.visible=emergency
    for(const [i,lamp] of calls.entries())lamp.visible=power&&c.calls[i]
    for(const sign of exits)sign.material.color.setScalar(power||emergency?1:.14)
  }
}

function salons(deck,finish,add,lamp,panels){
  const {add:seat,build}=upholsteryBatch(deck,finish,{compact:true}),shades=[]
  for(const [i,z] of [...upperBusiness,...upperCoach].entries()){
    const premium=upperBusiness.includes(z)
    for(const side of [-1,1]){
      for(const column of upperSeats(z)){
        const x=column*side,w=premium?.505:.435
        const navy=premium?0x29475a:i%4?0x305169:0x3b6175
        const tan=premium?0xe6bd82:0xc1dada
        seat('seat',x,.472,z-.15,w,.142,premium?.612:.477,.018,navy)
        seat('back',x,.911,z+.073,w,.856,.165,.125,navy)
        seat('head',x,1.262,z+.096,w,.259,.171,.133,navy)
        seat('cover',x,1.262,z+.096,w*.69,.259,.171,.133,tan)
        seat('arm',x+side*w*.51,.67,z-.121,.049,.065,.445,0,slate)
        add(x,.211,z-.064,.109,.422,.192,slate)
        add(x,.042,z-.097,.134,.084,.451,alloy)
        add(x,.374,z-.097,w,.091,.376,slate)
        add(x+side*w*.51,.516,z-.049,.043,.266,.079,alloy)
        const face=(u,v)=>[x+u,.59+v,z+.142+.125*v]
        panels.quad(face(-.195,0),face(.195,0),face(.195,.61),face(-.195,.61),0xcad2d3,screen)
        add(x,.575,z+.199,.364,.097,.043,0x24384c)
        add(x,.633,z+.196,.267,.023,.011,tan)
        if(premium){
          if(!occupiedUpper('a380',x,z))seat('pillow',x,.729,z-.247,.383,.327,.152,.32,0xe9ddd0,0,.09*side)
          add(x,.23,z+.444,.42,.46,.395,0xb6ada0)
          seat('arm',x,.47,z+.444,.42,.066,.399,0,slate)
        }
      }
      shades.push([side*2.071,z-.04,1.29,1.37])
    }
    shades.push([0,z-.04,2.48,1.41])
    if(premium){
      add(0,.367,z-.153,.158,.734,.811,slate)
      add(0,.736,z-.153,.167,.027,.82,0xb98a68,0,'walnut')
    }
  }
  // Catering modules face the side aisles at the stair landing.
  for(const side of [-1,1])for(let i=0;i<4;i++){
    const z=-11.6+1.51*i
    add(side*2.08,.806,z,.948,1.612,1.48,pearl)
    const x=side*1.603
    panels.quad([x,.042,z-.731],[x,.042,z+.731],[x,1.579,z+.731],[x,1.579,z-.731],0xffffff,galley)
    lamp(x,1.589,z,.043,.017,1.46,0xffe2a3)
    add(x,.837,z,.047,.043,1.46,alloy)
  }
  build()
  pools(deck,shades)
}
