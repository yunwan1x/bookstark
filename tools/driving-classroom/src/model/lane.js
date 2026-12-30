import {arc} from './drive.js'

// Two equal, opposite rack inputs. Solve the peak heading, not the
// bicycle's final lateral position: all four wheels keep rolling.
export function laneShift(car,width,radius=21.2,ramp=1.72){
  const sign=Math.sign(width)
  let a=Math.max(ramp/radius*1.15,.011),b=.74
  function pair(angle){
    const lead=arc(car,angle*sign,radius,ramp),p=lead.displacement
    const follow=arc(car,-angle*sign,radius,ramp),q=follow.displacement
    const achieved=p.x+q.x*Math.cos(p.yaw)-q.z*Math.sin(p.yaw)
    return {lead,follow,achieved}
  }
  for(let j=0;j<25;j++){
    const m=(a+b)*.5
    if(Math.abs(pair(m).achieved)>Math.abs(width))b=m
    else a=m
  }
  const {lead,follow,achieved}=pair((a+b)*.5)
  if(Math.abs(achieved-width)>.0002)throw Error('Displacement outside this steering range')
  const half=lead.length
  return {half,length:2*half,wheel:d=>lead.rack(d)+follow.rack(d-half)}
}

export function headlamp(object,side=1){
  const name=object.label
  const target={id:object.id+'.light',object:object.id,label:(side>0?'左':'右')+'镜里'+name+'靠近我们的前灯',
    short:name+'前灯',planLabel:name+'前灯投影',normal:[side*.56,0,-.83],
    point(f){
      const car=f.traffic.find(o=>o.id===object.id)
      return [car.x+side*.613,.651,car.z-1.9395]
    },
    intersect(f,p,ray){
      const c=Math.cos(f.yaw),s=Math.sin(f.yaw)
      const x=f.x+c*p.x-s*p.z,z=f.z+s*p.x+c*p.z
      const u=c*ray.x-s*ray.z,v=s*ray.x+c*ray.z
      const [a,b,k]=target.point(f)
      const d=(k-z+(x-a)*side*.64)/(v-u*side*.64)
      if(Math.abs(p.y+d*ray.y-b)<.064&&Math.abs(x+d*u-a)<.146)return d
    }}
  return target
}
