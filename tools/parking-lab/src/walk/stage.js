import {floorShift} from './foyer.js'
import {pickupGear} from './luggage.js'
import {safetyGear} from './safety-gear.js'
import * as T from 'three'
import {contact,contactPose} from '../scenes/city/hero-gear.js'
import {clamp,rise} from '../scenes/city/route.js'
import {frontDoor} from './door.js'
import {fittings} from './fittings.js'

const V=T.Vector3,rad=Math.PI/180
const eye=new V(),aim=new V(),forward=new V(),sample=new V(),candidate=new V()
const up=new V(0,1,0)
const hfov=(vertical,aspect)=>2*Math.atan(Math.tan(vertical*rad*.5)*aspect)/rad

// Sweep the *camera*, independently of the pedestrian. A close wall brings
// it forward. The last few centimetres switch to eye height to avoid
// displaying the inside of the head or the back side of a shop window.
export function walkCamera(q,p,height,aspect,indoor,boom){
  const {space,mode,azimuth:yaw,pitch}=q
  const boarding=q.phase==='out'||q.phase==='in'
  const orbit=mode==='orbit'
  const anchor=space.anchor
  if(boom&&(mode==='free'||mode==='eyes'||boarding))boom.short=false
  const s=Math.sin(yaw),c=Math.cos(yaw)
  forward.set(s*Math.cos(pitch),Math.sin(pitch),-c*Math.cos(pitch))
  function head(){
    if(boom)boom.short=false
    const bob=.016*q.motion*Math.sin(q.travel*9.83)
    // Lean forward from the hips when inspecting the curb below. Leave
    // the camera behind a nearby wall even when looking at the shoes.
    const lean=.123+.228*rise(.516,1.32,-pitch)
    const sitting=p.lounge?p.sit*(height*.51-p.seat):0
    const y=p.y+height-.114+bob-.29*(lean-.123)-sitting
    let lead=lean
    while(lead>.125&&!space.eyeClear(p.x+s*lead,y,p.z-c*lead,.052))lead-=.043
    eye.set(p.x+s*lead,y,p.z-c*lead)
    aim.copy(eye).add(forward)
    return {eye,aim,fov:Math.min(107,hfov(65,aspect)),show:false,inside:mode==='eyes',recede:lean-lead}
  }
  if(q.task?.stage==='lift'&&q.task.animation){
    const u=q.task.lift,shaft=q.task.shaft
    const x=shaft.x,z=shaft.z+(u>=.55?floorShift:0)
    if(u<.24){
      eye.set(x+1.584,1.523,z+4.593)
      aim.set(x,1.189,z+1.206)
    }else if(u<.889){
      eye.set(x+.806,1.736,z-.871)
      aim.set(x+.096,1.433,z+.344)
    }else{
      eye.set(x-1.386,1.53,z+5.692)
      aim.set(x,1.134,p.z)
    }
    return {eye,aim,fov:Math.min(119,hfov(u<.24?53:u<.889?78:62,aspect)),show:true}
  }
  if(mode==='eyes')return head()
  if(mode==='free'){
    eye.copy(q.fly)
    aim.copy(eye).add(forward)
    const close=Math.hypot(eye.x-p.x,eye.z-p.z)<.45&&eye.y<p.y+height+.17
    return {eye,aim,fov:Math.min(103,hfov(59,aspect)),show:!close}
  }
  const u=boarding?rise(.29,.994,q.progress):1
  if(orbit)aim.set(anchor.x,(anchor.y||0)+1.07,anchor.z)
  else{
    aim.set(p.x,p.y+height*.605,p.z)
    if(boarding)aim.lerp(sample.set(q.out.door.x,q.out.door.y+1.031,q.out.door.z-.01),1-u)
    const away=boarding?0:q.phase==='align'?1-rise(0,1,q.progress):1
    const welcome=q.task?.stage==='unlock'?1-rise(.06,.69,Math.abs(yaw-.12)):0
    const offset=q.out.side*-.348
    const shoulder=(offset-welcome*(offset+1.624)*Math.min(1,aspect*.67))*(1-rise(0,1.8,q.travel)*away)
    aim.x+=c*shoulder;aim.z+=s*shoulder
  }
  const reach=(q.zoom-(1-u)*.42)*(1+.3*clamp(1-aspect))
  // When parked tight against a post or another car, try a shorter
  // sightline above the hood and then a shoulder offset. Sweep those
  // alternatives too, including the last step at the roof or canopy.
  let clearance=0
  function sweep(){
    if(indoor)candidate.y=Math.min(2.675,candidate.y)
    candidate.y=Math.max(candidate.y,space.height(candidate.x,candidate.z)+.184)
    const extent=aim.distanceTo(candidate),n=Math.ceil(extent/.108)
    for(let i=1;i<=n;i++){
      sample.lerpVectors(aim,candidate,i/n)
      if(!space.eyeClear(sample.x,sample.y,sample.z,.156,orbit||boarding)){
        candidate.lerp(aim,1-(i-1)/n);break
      }
    }
    return aim.distanceTo(candidate)
  }
  function probe(length,offset,high){
    candidate.copy(aim).addScaledVector(forward,-length)
    candidate.x+=c*offset;candidate.z+=s*offset
    if(high)candidate.y=Math.max(candidate.y,aim.y+high)
    const range=sweep()
    if(range>clearance){
      clearance=range
      eye.copy(candidate)
    }
  }
  probe(reach,0,0)
  let short=clearance<reach-.051
  if(orbit&&clearance<3.1){
    probe(Math.min(3.9,reach),0,3.29)
    if(clearance<2.08)probe(.82,0,3.29)
  }else if(!orbit&&clearance<Math.min(1.83,reach*.69)){
    probe(Math.min(2.67,reach),0,1.686)
    if(clearance<1.73){
      for(const side of [-1,1])probe(Math.min(2.62,reach),side*1.11,.733)
    }
  }
  if(clearance<.87&&!boarding&&!orbit)return head()
  if(!clearance){
    eye.copy(aim)
    eye.y+=1.48
    eye.z+=.001
  }
  if(boom&&!boarding){
    // Pull in immediately at an obstruction, then ease back out after
    // passing the post. Recheck the full path to the intermediate eye.
    // Work relative to the moving target so horizontal input stays direct.
    const dt=q.time-boom.time
    if(boom.short&&mode===boom.mode&&dt>0&&dt<=.251){
      candidate.copy(boom.offset).applyAxisAngle(up,boom.yaw-yaw).add(aim)
      if(candidate.distanceToSquared(eye)>.0016){
        candidate.lerp(eye,1-Math.exp(-10.8*dt))
        const distance=sweep()
        if(distance>=Math.min(1.24,clearance)){
          eye.copy(candidate)
          clearance=distance
          short=true
        }
      }
    }
    boom.time=q.time;boom.yaw=yaw;boom.mode=mode;boom.short=short
    boom.offset.subVectors(eye,aim)
  }
  const portrait=2*Math.atan(1.32/Math.max(.67,clearance-.25))/rad
  const vertical=orbit?52:clamp(portrait,47,88)
  const fov=Math.min(119,hfov(vertical,aspect))
  return {eye,aim,fov,show:true}
}

export function walkStage(scene,player,car,frame,layout,state){
  const indoor=!layout.outdoor
  const releaseFittings=fittings(scene,layout,state.highway)
  const door=layout.session?.bus?.heavy?null:frontDoor(car,player,frame)
  const shade=new T.InstancedMesh(contact(),new T.MeshBasicMaterial({
    color:0x171b24,
    vertexColors:true,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1
  }),3)
  shade.boundingSphere=new T.Sphere(new V(),1.48)
  shade.name='Driver contact'
  scene.add(shade)
  const boom={offset:new V()}
  let current,equipment
  function draw(walk,aspect){
    const {q,driver}=walk,p=q.actor()
    if(q.task)q.task.pose(p)
    if(driver!==current){
      current?.model.removeFromParent()
      current=driver
      scene.add(driver.model)
    }
    door?.swing(p.swing)
    const {model,height}=driver
    const camera=walkCamera(q,p,height,aspect,indoor,boom)
    driver.inside.value=camera.inside ? .28**2 : 0
    model.visible=(camera.show||!!camera.inside)&&(!p.sit||!!p.lounge||((!!door||p.sit<.29)&&Math.abs(p.swing)>.012))
    shade.visible=model.visible&&!(p.sit>.18)
    if(model.visible){
      const c=Math.cos(p.yaw),s=Math.sin(p.yaw)
      const ground=layout.outdoor&&!(car.heavy&&p.swing)?(x,z)=>q.space.height(p.x-c*x+s*z,p.z-s*x-c*z)-p.y:null
      const dy=driver.pose(p,ground)
      contactPose(shade,driver,dy,p.motion||0,p.sit||0,false,ground)
      const back=camera.inside?camera.recede:0
      model.position.set(p.x-s*back,p.y+dy+.003,p.z+c*back)
      model.rotation.y=Math.PI-p.yaw
      shade.position.set(p.x,p.y+.005,p.z)
      shade.rotation.y=Math.PI-p.yaw
    }
    if(q.task){
      equipment??=q.task.trip?pickupGear(scene,player,car,q.task):safetyGear(scene)
      equipment.draw(q,driver,model.visible)
    }
    return camera
  }
  return {draw,dispose(){
    current?.model.removeFromParent()
    releaseFittings()
    equipment?.dispose()
    shade.removeFromParent()
    shade.dispose()
    shade.geometry.dispose()
    shade.material.dispose()
    door?.dispose()
  }}
}
