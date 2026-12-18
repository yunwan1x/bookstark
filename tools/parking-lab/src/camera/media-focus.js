// Small-viewports: inspect the SAME physical touchscreen from the driver's
// eye. Only a temporary render camera changes; never rewrite a saved seat,
// driving gaze, car pose, or the backing glass geometry.
import * as T from 'three'
import {driverCamera,lookAtCabinPoint} from '../mirrors/optics.js'
import {screenMount} from '../cockpit/monitor.js'
export function focusForMedia(car,config,width,height){
  if(!config.cockpitMedia||config.view!==0||config.expand>=0||width>820&&height>500||width<=0||height<=0)return config
  const m=screenMount(car),position=new T.Vector3(m.x,m.y,m.z)
  const aim=lookAtCabinPoint(car,config,position)
  const pose={...config,...aim,fov:90},aspect=width/height
  const cam=driverCamera(new T.PerspectiveCamera(),{x:0,z:0,yaw:0},car,pose,aspect)
  const q=new T.Quaternion().setFromEuler(new T.Euler(m.tilt,m.yaw,0,'YXZ'))
  let tangent=.14
  for(const x of [-.5,.5])for(const y of [-.5,.5]){
    const p=new T.Vector3(x*m.width,y*m.height,.00138).applyQuaternion(q).add(position).project(cam)
    tangent=Math.max(tangent,Math.abs(p.x)/.89,Math.abs(p.y)/.83)
  }
  pose.fov=Math.min(90,Math.atan(tangent)*360/Math.PI);pose.glance=null
  return pose
}
