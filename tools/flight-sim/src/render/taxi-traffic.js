import {standTransfer} from './stand-transfer.js'
import * as T from 'three'
import {createTraffic,bindTrafficShape} from '../sim/taxi-traffic.js'
import {parkedAircraft} from './ramp-jets.js'
import {parkedObstacles} from './ground-obstacles.js'
import {pools} from './apron.js'
import {groundFleet} from './ground-fleet.js'
import {rampService} from './ramp-service.js'
import {surfaceBatch,structural} from './structures.js'
import {cladding} from './airside.js'
import {boxes,mesh} from './primitives.js'

// Keep both trains in their marked service lanes. Mirror via yaw so the
// cab leads on either field. Only the selected bay's train moves.
function baggageTrain(root,field,bay,materials,dusk){
  const train=new T.Group(),parts=[],lit=[],shade=[]
  const {obstacles,barriers}=train.userData={obstacles:[],barriers:[]}
  const details=surfaceBatch()
  const fleet=groundFleet(train,materials,parts,lit,shade,dusk,details)
  fleet.vehicle(0,0,0,'tug',0xf0a625)
  for(const d of [4.6,8.5])fleet.vehicle(d,0,0,'cart',0xdee0dd,d===4.6?-field.side:0)
  fleet.finish()
  structural(mesh(train,details.geometry(),cladding(root.userData.fleetAtlas,.373,.18,dusk?.129:0)))
  parts.push([4,.42,0,5,.1,.12,0x383e43,0])
  boxes(train,new T.MeshStandardMaterial({roughness:.65}),parts)
  if(lit.length)boxes(train,new T.MeshBasicMaterial(),lit)
  pools(train,shade)
  root.add(train)
  train.rotation.y=field.side===1?0:Math.PI
  train.position.set(field.side*bay.tug.x,0,-bay.s-9)
  obstacles.forEach((body,i)=>{
    const bounds=barriers[i],offset=body.x
    body.z=bounds[1]=train.position.z
    body.x=bounds[0]=field.side*(bay.tug.x+offset)
    root.userData.obstacles.push(body)
    root.userData.barriers.push(bounds)
    bay.tug.parts.push({body,bounds,offset})
  })
  return eye=>{
    train.position.x=field.side*bay.tug.x
    train.visible=Math.hypot(train.position.x-eye.x,train.position.z-eye.z,eye.y)<650
  }
}

// Reuse the original ramp meshes, decals and component-level collision
// shapes. Pitch about the main gear while the nose rotates off the pavement.
export function taxiTraffic(root,region,materials,dusk){
  const {obstacles,barriers}=root.userData
  if(!obstacles||!barriers||!region.length)return
  const field=createTraffic(region,obstacles,barriers)
  const group=new T.Group(),scale=.76
  const poses=field.slots.map(({x,s},i)=>[x,-s,Math.PI/2,scale,i,0])
  parkedAircraft(group,poses,materials,true)
  root.add(group)
  const transform=new T.Object3D()
  const light=new T.MeshBasicMaterial()
  const signals=field.slots.map((t,i)=>{
    const first=obstacles.length
    parkedObstacles(root,[poses[i]])
    bindTrafficShape(t,obstacles.slice(first),barriers)
    const mount=new T.Group(),shadow=new T.Group()
    root.add(mount,shadow)
    pools(shadow,[[0,-22,10,47],[0,-5.65,1.8,2],[-3.64,-23,3,4],[3.64,-23,3,4]])
    const beacon=boxes(mount,light,[[0,7.16,-20,.42,.27,.42,0xff2510]])
    boxes(mount,light,[[21.12,5.29,-28.62,.46,.3,.38,0xff3424],[-21.12,5.29,-28.62,.46,.3,.38,0x22ff78]])
    const lamps=new T.Group()
    mount.add(lamps)
    boxes(lamps,light,[[0,1.26,-5.05,.52,.36,.25,0xfff7de]])
    if(dusk)pools(lamps,[[0,9,9,26]],true)
    return {mount,shadow,beacon,lamps}
  })
  const service=rampService(root,field,dusk)
  const transfer=standTransfer(root,field,dusk)
  const trains=field.bays.map(b=>baggageTrain(root,field,b,materials,dusk))
  let last=-1
  root.userData.updateJets=(eye,sources)=>{
    service(eye,sources)
    transfer(eye,sources)
    for(const update of trains)update(eye)
    const move=last!==field.clock
    if(move)for(const mesh of group.children){
      field.slots.forEach((t,i)=>{
        const wheels=mesh.name==='Retractable gear'
        transform.position.set(t.x,t.h+23*Math.sin(t.pitch)+(wheels?3*(1-t.gear):0),-t.s)
        transform.rotation.set(0,Math.PI/2-t.turn,-t.pitch,'YXZ')
        transform.scale.set(.93*scale,scale,.89*scale)
        if(t.phase==='idle'||t.phase==='departed'||wheels&&!t.gear)transform.scale.setScalar(0)
        transform.updateMatrix()
        mesh.setMatrixAt(i,transform.matrix)
      })
      mesh.instanceMatrix.needsUpdate=true
      mesh.boundingSphere=null
    }
    last=field.clock
    field.slots.forEach((t,i)=>{
      const {mount,lamps,beacon,shadow}=signals[i]
      mount.position.set(t.x,t.h+23*Math.sin(t.pitch),-t.s)
      mount.rotation.set(-t.pitch,-t.turn,0,'YXZ')
      shadow.position.set(t.x,0,-t.s)
      shadow.rotation.y=-t.turn
      shadow.visible=t.h<6
      shadow.children[0].material.opacity=.79*Math.max(0,1-t.h/6)
      mount.visible=t.phase!=='idle'&&Math.hypot(t.x-eye.x,t.s+eye.z,eye.y)<1400
      lamps.visible=t.speed>.2&&t.h<.2
      beacon.visible=t.spool>0&&(field.clock+i*.39)%1.24<.16
    })
  }
}
