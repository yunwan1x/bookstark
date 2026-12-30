import {Vector3} from 'three'
import {eyeAt,mirror,mirrors,reflectPoint,intersects} from './optics.js'
import {local,inverse} from './vehicle.js'
import {grazingSlope} from './cowl.js'
// Flat ground visible from an upright, forward-facing observer. A point
// must clear the cowl or the beltline and lie outside the A pillars. Use
// a fixed seating position to compare vehicle blind regions between frames.
export function groundMask(config,car,road) {
  const eye=eyeAt(config),glass=mirrors.map(s=>mirror(s,config))
  const center=new Vector3(0,.507,(car.rear-car.wb-car.front)/2)
  const shell=new Vector3(car.width-.04,.936,car.wb+car.front+car.rear-.08)
  const step=.34,areas=[]
  const target=new Vector3()
  function seen(x,z){
    if(Math.abs(x)<car.width/2&&z<=car.rear&&z>=-car.wb-car.front)return true
    const dz=eye.z-z,dx=x-eye.x,az=Math.atan2(dx,dz)
    if(dz>=.05&&Math.abs(az)<1.43){
      const scale=(dx>0?.735-eye.x:-.735-eye.x)/dx
      if(scale>0&&scale<1&&eye.z-scale*dz>-2.02&&eye.y*(1-scale)>.998)return true
      const front=(eye.z+2.42)/dz
      if(front<1&&Math.abs(eye.x+dx*front)<.677&&eye.y*(1-front)>1.009)return true
    }
    if(z<-2.151)return false
    target.set(x,0,z)
    return glass.some(g=>{
      const h=reflectPoint(g,target)
      return h&&!intersects(h.p,target,center,shell)
    })
  }
  for(let zi=road?-10:-20;zi<22;zi++){
    let start=null
    for(let xi=-17;xi<=17;xi++){
      const on=xi<17&&!seen((xi+.5)*step,(zi+.5)*step)
      if(on&&start===null)start=xi
      if(!on&&start!==null){areas.push([start*step,zi*step,xi*step,(zi+1)*step]);start=null}
    }
  }
  return p=>{
    const result=areas.map(([a,b,c,d])=>[local(p,a,b),local(p,c,b),local(p,c,d),local(p,a,d)])
    if(!road)return result
    const {crest,edge}=road
    const visible=crest.ahead(p,eye.toArray(),grazingSlope(eye.toArray()))
    const z0=local(p,0,-3.4)[2]
    for(let j=0;j<50;j++){
      const a=z0-j*step,b=a-step,m=(a+b)/2
      if(m< -12.5)break
      const [,,z]=inverse(p,[0,crest.height(m),m])
      if(z>=-car.wb-car.front)continue
      const width=m<-6?4.8:edge
      const below=!visible(m)
      // The central forward rays use a section of the actual cowl.
      // Side limits use the projected A-pillars on this row of road.
      const d=(eye.z-z)/(eye.z+2.42)
      const left=below?width:Math.max(-width,eye.x+(-.677-eye.x)*d)
      const right=below?width:Math.min(width,eye.x+(.677-eye.x)*d)
      for(const [start,end] of [[-width,left],[right,width]]){
        if(end-start<.001)continue
        const row=(x,t)=>[x,crest.height(t),t]
        result.push([row(start,a),row(end,a),row(end,b),row(start,b)])
      }
    }
    return result
  }
}
