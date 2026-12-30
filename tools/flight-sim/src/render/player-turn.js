import * as T from 'three'
import {doorZ,floorHeight} from '../sim/entry-frame.js'
import {inset,playerStair,nose} from '../sim/player-turn.js'
import {group,boxes} from './primitives.js'
import {vehicleWheels} from './shuttle-finish.js'
import {playerLoader} from './player-loader.js'
import {boardingStairs} from './boarding-stairs.js'
import {standShuttle} from './stand-shuttle.js'
import {crowd} from './stand-transfer.js'
import {rampAgent} from './terminal-people.js'
import {pools} from './apron.js'

function boardingFrame(parent){
  const local=group(parent,-inset,0,doorZ+playerStair.x)
  local.rotation.y=-Math.PI/2
  local.scale.x=-1
  return local
}

export function parkedStairs(parent,wide,sources,dusk){
  const mat=new T.MeshStandardMaterial({roughness:.58,metalness:.145})
  boardingStairs(boardingFrame(parent),mat,vehicleWheels(),dusk,playerStair,sources,wide)({offset:0,jacks:1})
}

export function playerTurn(parent,a,plane,sources,dusk){
  const wide=a.model==='a380',mat=new T.MeshStandardMaterial({roughness:.58,metalness:.145})
  const gear=vehicleWheels(),cargo=playerLoader(parent,plane,gear,wide,dusk,mat,sources)
  const agent=rampAgent(parent,sources,dusk),contact=group(parent)
  pools(contact,[[0,0,.89,.62]])
  const chocks=[]
  for(const k of [-1,1]){
    const wedge=group(parent,0,0,nose(a)+k*(wide?.51:.498))
    chocks.push(wedge)
    const pads=[]
    for(const side of [-1,1]){
      const x=side*(wide?.525:.48)
      for(let i=0;i<6;i++)pads.push([x,.022+i*.03,k*i*.018,.55,.035,.236-i*.031,0xffb11b])
      pads.push([x,.041,0,.58,.055,.111,0x252624])
    }
    boxes(wedge,mat,pads)
  }
  const local=boardingFrame(parent)
  const stairs=boardingStairs(local,mat,gear,dusk,playerStair,sources,wide)
  const bus=standShuttle(local,dusk,gear)
  const people=local.userData.rampPeople=group(local)
  const passengers=crowd(people,mat,dusk)
  const entry=group(parent,0,floorHeight,doorZ)
  boxes(entry,mat,[[0,-.046,0,6.1,.092,2.54,0x4b5361],[0,2.19,0,6.1,.14,2.54,0xd3cfbc],
    [2.5,1.05,0,.12,2.13,2.54,0x53575d],...[-1,1].map(k=>[0,1.05,k*1.27,6.1,2.13,.075,0xd6d4c9])])
  if(a.wet)parent.traverse(obj=>{if(obj.isMesh&&!obj.material?.transparent)obj.layers.enable(1)})
  return t=>{
    const p=t.transfer,u=t.seconds
    const progress=T.MathUtils.clamp(u/6,0,1)-T.MathUtils.clamp((u-10)/6,0,1)
    const bend=T.MathUtils.smoothstep(u,6,7)-T.MathUtils.smoothstep(u,9,10)
    const x=7.29-progress*5.76,z=nose(a)
    agent(u,x,z,-Math.PI/2+Math.PI*T.MathUtils.smoothstep(u,9,10),progress*5.92,bend)
    contact.position.set(x,0,z)
    chocks[0].visible=u>=7.4
    chocks[1].visible=u>=8.7
    cargo(t)
    local.visible=!!p
    entry.visible=!!p?.door
    if(!p)return
    stairs(p)
    bus(p,0,sources)
    people.visible=p.time>0
    if(people.visible)passengers(p,sources,0)
  }
}
