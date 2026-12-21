import * as T from 'three'
import {rise} from './route.js'

// Vehicle space is +X to the rider's right and -Z forward. All dimensions
// are in metres. The meshes and both two-link chains use these hard points.
export const scooter={powered:true,radius:.236,front:-.543,rear:.525,
  hipY:.799,hipZ:.158,gripX:.238,gripY:1.026,gripZ:-.298,deck:.223}
export const bicycle={powered:false,radius:.325,front:-.535,rear:.536,
  hipY:.934,hipZ:.202,gripX:.236,gripY:1.037,gripZ:-.335}
export const sprocket={y:.304,z:.057,r:.163,x:.113}
const {max,hypot,sqrt,sin,cos}=Math

// Fit local -Y, keeping the original cross-section and the exact endpoints.
// A bent knee or elbow can move sideways as well as forward.
export function fitLink(m,a,b,length){
  const x=b.x-a.x,y=b.y-a.y,z=b.z-a.z,h=hypot(y,z),l=hypot(h,x)
  return m.set(h/l,-x/length,0,a.x,
    -x*y/(h*l),-y/length,z/h,a.y,
    -x*z/(h*l),-z/length,-y/h,a.z,0,0,0,1)
}
function bend(a,b,joint,l,tx,ty,tz){
  const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,d2=dx*dx+dy*dy+dz*dz
  const dot=(dx*tx+dy*ty+dz*tz)/d2
  tx-=dx*dot;ty-=dy*dot;tz-=dz*dot
  const k=sqrt(max(0,l*l-.25*d2)/(tx*tx+ty*ty+tz*tz))
  joint.set(a.x+.5*dx+tx*k,a.y+.5*dy+ty*k,a.z+.5*dz+tz*k)
}

export function links(){
  return {root:new T.Vector3(),joint:new T.Vector3(),end:new T.Vector3(),pedal:new T.Vector3(),pitch:0}
}
export function armPose(out,model,side,chest){
  const {root,joint,end}=out
  root.set(side*.17,1.319,0).applyMatrix4(chest)
  end.set(side*model.gripX,model.gripY,model.gripZ)
  bend(root,end,joint,.273,side*.32,-1,.24)
}
export function legPose(out,model,d,angle,v,roll){
  const {root,joint,end,pedal}=out
  const {powered,hipY,hipZ}=model
  root.set(d*.106,hipY,hipZ)
  const riding=rise(.12,1.45,v)
  const stop=d<0?1-riding:0
  const x=powered?.104:.158
  const {r,y,z}=sprocket
  pedal.set(d*x,powered?model.deck:y+d*r*sin(angle)+.012,powered?-.092:z+d*r*cos(angle))
  // The ball of the foot, not the ankle, is supported by the pedal.
  const pitch=powered?0:(-.052+.14*d*cos(angle))*riding
  out.pitch=pitch
  const ankleY=pedal.y+.09*cos(pitch)-.078*sin(pitch)
  const ankleZ=pedal.z+.09*sin(pitch)+.078*cos(pitch)
  // Swing clear of the deck before planting the left sole on the road.
  const lift=rise(.29,1,stop),reach=rise(0,.59,stop)
  const fx=d*(x+((powered?.28:.25)-x)*reach)
  const ground=(.09-sin(roll)*fx)/cos(roll)
  end.set(fx,ankleY+(ground-ankleY)*lift+.036*sin(stop*Math.PI),
    ankleZ+(.091-ankleZ)*stop)
  bend(root,end,joint,powered?.395:.424,d*(.13+.12*stop),0,-1)
}
