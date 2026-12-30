import {lapBelt} from './cabin-riders.js'
import * as T from 'three'
import {bridgeY} from '../sim/boarding.js'
import {passengerCount,passengerPose} from '../sim/passengers.js'
import {mesh,group,paint,boxes} from './primitives.js'
import {rounded} from './interior-materials.js'
import {party,riderMotion} from '../sim/cabin-riders.js'
import {captain} from './captain.js'
import {movingLight,sillLight} from './cabin-actor.js'

// Body scale, shell finish. The suit is assigned to the gate attendant.
const finishes=[0xad7560,0,0x53676b,0x233f5d,0,0x5a4540,0]
const actors=[...party.map(([id,size],i)=>[id,size,finishes[i]]),[7,.942,0]]

function contact(base,disc,width,length,opacity){
  const patch=mesh(base,new T.PlaneGeometry(width,length),new T.MeshBasicMaterial({
    color:0x101519,map:disc,transparent:true,opacity,depthWrite:false}))
  patch.rotation.x=-Math.PI/2
  return patch
}

// Keep the hardware in the owner's pass for the whole near-eye fade.
function accessory(root){
  const materials=new Set()
  root.traverse(o=>{
    if(o.material&&!o.material.transparent)materials.add(o.material)
  })
  let previousVisibility
  return visibility=>{
    if(visibility===previousVisibility)return
    previousVisibility=visibility
    for(const material of materials){
      material.opacity=visibility
      if(material.transparent!==(visibility<1)){
        material.transparent=visibility<1
        material.needsUpdate=true
      }
    }
  }
}

function carryOn(root,disc,finish,index,cabin){
  const bag=group(root)
  const shell=paint(finish,.51,.21)
  const dark=0x24262a
  mesh(bag,rounded(.355,.493,.226,.047,7),shell,0,.311,0).castShadow=true
  mesh(bag,rounded(.361,.499,.041,.02,5),paint(dark),0,.313,.022)
  const trim=[]
  for(const side of [-1,1]){
    for(let i=-3;i<=3;i++)trim.push([.043*i,.31,.113*side,.021,.393,.009,finish])
    for(const end of [-1,1]){
      trim.push([.126*side,.067,.061*end,.045,.053,.043,dark])
      const wheel=mesh(bag,new T.CylinderGeometry(.039,.039,.047,12),paint(0x1a1c1d),side*.126,.04,end*.061)
      wheel.rotation.z=Math.PI/2
    }
    trim.push([.06*side,.571,-.068,.027,.039,.033,dark])
  }
  trim.push([0,.477,-.12,.075,.024,.005,0xbcbabb],[0,.479,-.125,.063,.015,.003,dark],
    [0,.572,.04,.155,.021,.032,dark],[.111,.498,.119,.058,.076,.006,0xf0efda],
    [.111,.49,.123,.049,.023,.003,0xa44428])
  boxes(bag,paint(0xffffff,.42,.22),trim,rounded(1,1,1,.172))
  const handle=group(bag,0,.562,-.068)
  boxes(handle,paint(0xffffff,.34,.63),[-1,1].map(s=>[.061*s,.5,0,.018,1,.021,0xb5bcc1]))
  const bar=mesh(bag,rounded(.174,.037,.037,.014),paint(dark))
  const hit=new T.Vector3()
  const patch=contact(bag,disc,.55,.414,.51)
  patch.position.y=.019
  const {smoothstep,lerp}=T.MathUtils
  bag.name='carry-on'
  bar.name='carry-on-grip'
  handle.matrixAutoUpdate=false
  const fade=accessory(bag),light=movingLight(cabin,bag)
  return (actor,pose,t,visibility,a,daylight)=>{
    const {step,row,z,x,angle,seat}=pose
    // In open space, swivel the spinner so its narrow dimension is
    // alongside the calf. Roll behind the walker before the L1 taper.
    const trail=smoothstep(x,-8.9,-6.3)
    const previous=trail?passengerPose(index,t-.61):pose
    const side=.39
    const back=smoothstep(trail,0,.61)
    const inward=smoothstep(trail,.51,1)
    const yaw=angle+(previous.angle-angle)*back
    const offset=side*(1-inward)
    const px=lerp(x,previous.x,back)-offset*Math.cos(yaw)
    const pz=lerp(z,previous.z,back)+offset*Math.sin(yaw)
    // Feed the case across the gap between the console and footrest,
    // then park it in front of the unoccupied adjacent seat.
    const park=seat<-1?-2.638:.39
    const approach=smoothstep(z,row-2.5,row-1.54)
    const beside=seat<-1?-1.329:-.917
    const settle=smoothstep(step,0,.45),across=smoothstep(step,.38,.99)
    bag.position.x=lerp(lerp(px,beside,approach),park,across)
    bag.position.z=lerp(pz,row-.896,settle)
    bag.position.y=bridgeY(bag.position.z)-pose.y
    fade(visibility)
    light(a,daylight,sillLight(bag.position.x,bag.position.z))
    patch.material.opacity=.51*visibility
    bag.rotation.order='YXZ'
    bag.rotation.y=lerp(yaw-Math.PI*(.5+.5*inward),-Math.PI,approach)
    const slope=bag.position.z>=-54&&bag.position.z<=-30.2?.0269:0
    bag.rotation.x=slope*Math.cos(bag.rotation.y)
    bag.rotation.z=slope*Math.sin(bag.rotation.y)
    // A sheared pair of rails keeps both sockets connected to the
    // crossbar, even when the case is trailing on a turn or a slope.
    actor.grip.updateWorldMatrix(true,false)
    hit.copy(actor.hand).applyMatrix4(actor.grip.matrixWorld)
    bag.worldToLocal(hit)
    const release=smoothstep(step,0,.41)
    const dx=hit.x*(1-release),dz=(hit.z+.068)*(1-release)
    const dy=lerp(Math.max(.022,hit.y-.571),.022,release)
    handle.matrix.set(1,dx,0,0, 0,dy,0,.562, 0,dz,1,-.068, 0,0,0,1)
    handle.matrixWorldNeedsUpdate=true
    bar.position.set(dx,.562+dy,dz-.068)
  }
}

function boardingPass(parent,actor){
  const card=group(parent)
  const detail=[[0,0,0,.153,.003,.084,0xf4f3e7],[0,.002,-.033,.153,.001,.014,0x1b5592],
    [-.029,.002,.014,.059,.001,.008,0x243f55]]
  for(let k=0;k<12;k++)detail.push([.023+.00375*k,.002,.012,k%3?.0013:.0027,.001,.038,0x172733])
  boxes(card,paint(0xffffff),detail)
  const fade=accessory(card)
  return (p,visibility)=>{
    card.visible=p.z< -61.45
    if(!card.visible)return
    fade(visibility)
    actor.scanGrip.updateWorldMatrix(true,false)
    card.position.copy(actor.scanHand).applyMatrix4(actor.scanGrip.matrixWorld)
    parent.worldToLocal(card.position)
    card.position.x+=.055*p.scan
    card.position.z+=.037
    card.position.y-=.05*(1-p.scan)
    card.rotation.z=-1.27*(1-p.scan)
  }
}

// Occupy selected seats with different clothing dyes and body scales.
const waiting=[
  [1,-26,-67,-2,1,0x4b788e],[3,-26,-67,-1,1,0xb2997c],
  [6,-26,-61,2,-1,0x277b66],[4,-1.4,-67,2,1,0x764e62],
  [5,-1.4,-73.6,-2,-1,0x487883],[0,7,-61,1,1,0x7e5262],
  [7,-37.5,-67,0,-1,0x767776],[2,7,-73.6,3,-1,0x816966],
  [3,19,-67,-2,1,0x97a5aa],[4,-37.5,-73.6,-3,-1,0x586589]
]
async function seatedPerson(root,disc,source,[id,x,z,chair,side,dye]){
  const [personId,size]=actors[id]
  const actor=await captain(personId,source[id].model)
  const {model}=actor
  model.scale.setScalar(size*.985)
  const color=new T.Color(dye),{position:p,color:c}=model.geometry.attributes
  for(let i=0;i<p.count;i++){
    const y=p.getY(i)
    if(y<.94||y>1.46)continue
    const mix=T.MathUtils.smoothstep(y,.94,1.015)*(1-T.MathUtils.smoothstep(y,1.398,1.46))
    c.setXYZ(i,c.getX(i)*(1+(color.r-1)*mix),c.getY(i)*(1+(color.g-1)*mix),c.getZ(i)*(1+(color.b-1)*mix))
  }
  const block=group(root,x+.674*(chair+.5),5.6,z+side*.44)
  block.rotation.y=side<0?Math.PI:0
  block.add(model)
  contact(block,disc,.82,1.04,.64).position.set(0,.017,.302)
  return (t,w)=>{
    block.visible=!w.airborne&&w.z< -30&&Math.hypot(w.x-x,w.z-z)<47
    if(block.visible)actor.pose({phase:0,blend:0,sit:1,bench:true,time:t+.65*x+chair})
  }
}

// Terminal, stand and substitute riders can be built late, even while an
// actual traveller is fading close to the eye. Snapshot the bare rig before
// fitting its belt and light pass. These templates are never added to the
// scene or posed. Geometry, skeleton and all texture maps keep their owner
// on the active model so retireBranch can account for shared GPU resources.
function wardrobe(actor){
  const model=actor.model.clone(),source=model.material
  const material=model.material=source.clone()
  material.portraitMap=source.portraitMap
  material.customProgramCacheKey=source.customProgramCacheKey
  material.onBeforeCompile=source.onBeforeCompile
  return {...actor,model}
}

export async function travellers(root,disc,cabin){
  const people=await Promise.all(actors.map(([id])=>captain(id)))
  const fixed=group(root)
  const seated=await Promise.all(waiting.map(row=>seatedPerson(fixed,disc,people,row)))
  const sources=cabin?people.map((actor,i)=>i<passengerCount?wardrobe(actor):actor):people
  const sensor=mesh(fixed,rounded(.206,.013,.052,.006),new T.MeshBasicMaterial({toneMapped:false}),-10.32,6.697,-62.263)
  const active=actors.map(([,size,finish],index)=>{
    const actor=people[index]
    const base=group(root),{model}=actor
    base.add(model)
    model.scale.setScalar(size)
    const bag=finish&&carryOn(base,disc,finish,index,cabin)
    const patch=contact(base,disc,.849,.90,.19)
    patch.name='Passenger ambient shade'
    const feet=[-1,1].map(side=>({
      foot:model.skeleton.getBoneByName('Foot'+side),
      contact:contact(base,disc,.227,.388,.87)
    }))
    const attendant=index===passengerCount
    const belt=!attendant&&lapBelt(model)
    const fadeBelt=belt&&accessory(belt)
    const light=!attendant&&movingLight(cabin,model,[patch.material,...feet.map(f=>f.contact.material)])
    const card=!attendant&&index>=3&&boardingPass(base,actor)
    // Keep full-opacity travellers in the solid pass, ahead of the
    // laminated walls and their transparent safety markings.
    return (t,w,dock,a,daylight)=>{
      const p=attendant?{x:-16.04,y:5.6,z:-61.07,angle:2.94,time:t,phase:0,blend:0}:passengerPose(index,t)
      // Make room for the case between the passenger and the row before
      // turning in. Leave the assigned seat and seating time unchanged.
      if(bag&&p.z>p.row-2.14&&p.sit===0){
        const wait=T.MathUtils.smoothstep(p.z,p.row-2.14,p.row-.95)*
          (1-T.MathUtils.smoothstep(p.step,.405,1))
        p.x=T.MathUtils.lerp(p.x,p.seat<-1?-.935:-1.31,wait)
        p.angle*=1-wait
        p.blend*=1-wait
      }
      const distance=Math.hypot(w.x-p.x,w.z-p.z)
      // A seated head is below the eye line. Keep the adjacent seat
      // solid while a first-person walker passes down the aisle.
      const sit=p.sit||0
      const visibility=w.first?T.MathUtils.smoothstep(distance,.35-.15*sit,.61-.24*sit):1
      base.visible=visibility>0&&!(p.through&&w.zone==='gate')&&!(attendant&&(w.airborne||w.z> -26))
      if(!base.visible)return 0
      const fading=visibility<1
      if(model.material.transparent!==fading){
        model.material.transparent=fading
        model.material.needsUpdate=true
      }
      model.material.opacity=visibility
      // Move the group about the walker's feet so the bag, boarding
      // pass, contact shadows and animated grip stay in the same frame.
      const at=dock?.bridge(p.x,p.z)
      const angle=at?.angle??0,c=Math.cos(angle),s=Math.sin(angle)
      base.rotation.y=angle
      base.position.set((at?.x??p.x)-c*p.x-s*p.z,p.y,(at?.z??p.z)+s*p.x-c*p.z)
      model.position.set(p.x,0,p.z)
      model.rotation.y=p.angle
      patch.position.set(p.x,.012,p.z)
      patch.material.opacity=visibility*(.17+.19*T.MathUtils.smoothstep(distance,10,15))
      patch.rotation.x=-Math.PI/2+(p.z>=-54&&p.z<=-30.2?.0269:0)
      if(belt){
        belt.visible=p.sit===1
        if(belt.visible)fadeBelt(visibility)
      }
      if(w.flight){
        p.ride=riderMotion(w.flight,p.z,actors[index][0])
      }
      actor.pose({...p,bag:!!bag})
      if(light)light(a,daylight,sillLight(p.x,p.z))
      if(bag)bag(actor,p,t,visibility,a,daylight)
      if(card)card(p,visibility)
      for(const {foot,contact} of feet){
        contact.visible=distance<15&&!w.airborne
        if(!contact.visible)continue
        foot.updateWorldMatrix(true,false)
        base.worldToLocal(contact.position.set(0,-.085,.081).applyMatrix4(foot.matrixWorld))
        const ground=w.airborne?0:bridgeY(contact.position.z)-p.y
        const lift=T.MathUtils.smoothstep(contact.position.y-ground,.003,.056)
        contact.material.opacity=visibility*(.81-.66*lift)
        contact.scale.set(1+.78*lift,1+.45*lift,1)
        contact.position.y=ground+.012
        // Tilt the receiving plane with the bridge in hall coordinates.
        // The sole orientation is a rotation within the plane.
        contact.rotation.set(patch.rotation.x,0,p.angle,'XYZ')
      }
      return p.scan||0
    }
  })
  const updatePeople=(w,dock,a=w.flight,daylight=w.daylight??0)=>{
    const origin=dock?.fixed(0,0)
    fixed.position.set(origin?.x??0,0,origin?.z??0)
    fixed.rotation.y=origin?.angle??0
    let scan=0
    const t=w.boardTime||0
    for(const update of active)scan=Math.max(scan,update(t,w,dock,a,daylight))
    sensor.visible=!w.airborne
    sensor.material.color.setHex(scan>.6?0x4fffaf:0x4793b1)
    for(const update of seated)update(t,w)
  }
  updatePeople.sources=sources
  return updatePeople
}
