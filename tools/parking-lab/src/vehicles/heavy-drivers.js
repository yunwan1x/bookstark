import {BufferGeometry,DoubleSide,Float32BufferAttribute,Group,Mesh,MeshLambertMaterial} from 'three'
import {heroPeople} from '../scenes/city/hero-people.js'

// Simplified shoulder webbing for the two fixed traffic seats. The
// driver's frame controls both its position and its visibility.
function shoulderStrap(){
  const geometry=new BufferGeometry(),positions=[],indices=[]
  const path=[[-.211,1.064,.087],[-.177,1.008,-.074],[-.13,.958,-.147],
    [-.035,.837,-.189],[.069,.694,-.191],[.184,.536,-.16],[.211,.469,-.11]]
  for(const [x,y,z] of path){
    const i=positions.length/3
    positions.push(x-.018,y-.013,z,x+.018,y+.013,z)
    if(i)indices.push(i-2,i-1,i,i-1,i+1,i)
  }
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return new Mesh(geometry,new MeshLambertMaterial({color:0x24272a,side:DoubleSide}))
}

// Reuse the city bus operator, including his existing seated IK. Keep
// the skeleton local to the seat so only the parent follows the road
// bank and the grade. The wheel centre is 424 mm ahead and 783 mm up.
export function heavyDrivers(parent,models){
  const pool=[],strap=shoulderStrap()
  const coachSeat={x:-.594,y:1.027,z:-4.943,yaw:0},truckSeat={x:-.614,y:1.155,z:-4.694,yaw:0}
  let visible=0
  function createSlot(){
    const frame=new Group(),actor=heroPeople(frame,models)
    const belt=strap.clone()
    frame.add(belt)
    frame.name='Heavy vehicle driver'
    frame.matrixAutoUpdate=false
    parent.add(frame)
    return {frame,actor,belt,time:-Infinity}
  }
  return {
    draw(v,matrix,t,distance){
      const slot=pool[visible]??=createSlot()
      visible++
      const {frame,actor}=slot
      frame.matrix.copy(matrix)
      frame.matrixWorldNeedsUpdate=true
      frame.visible=true
      slot.belt.visible=v.belt!==false
      if(slot.id===v.id&&t>=slot.time&&t-slot.time<(distance<15?1/24:1/9))return
      actor.begin()
      const coach=v.heavy==='coach',seat=coach?coachSeat:truckSeat
      const key=coach||!models.resident?'kenji':'resident'
      slot.belt.position.set(seat.x,seat.y,seat.z)
      actor.add(key,v.id,seat,0,t,0,false,
        -.045*Math.sin(.91*t+.49*v.id),{sit:1,seatHeight:.454,scale:1,steering:v.steerCurve||0})
      actor.end()
      if(slot.key!==key)frame.traverse(o=>{
        if(o.name==='Pedestrian contact')o.visible=false
        if(o.isMesh)o.castShadow=o.receiveShadow=false
      })
      slot.id=v.id
      slot.key=key
      slot.time=t
    },
    finish(){
      // Retain one spare seat for the next passing vehicle.
      while(pool.length>visible+1){
        const spare=pool.pop()
        spare.actor.dispose()
        spare.frame.removeFromParent()
      }
      if(pool[visible])pool[visible].frame.visible=false
      visible=0
    },
    dispose(){
      for(const {frame,actor} of pool){
        actor.dispose()
        frame.removeFromParent()
      }
      strap.geometry.dispose()
      strap.material.dispose()
      pool.length=0
    }
  }
}
