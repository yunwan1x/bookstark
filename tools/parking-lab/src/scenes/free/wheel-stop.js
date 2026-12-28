import {frontTires,rearTires} from '../../physics/footprint.js'
import {clearance,corners} from '../../physics/physics.js'

// The tyre chord grows faster than the bevel narrows. The upper edge
// therefore determines first contact on the way into a bay. The setback
// leaves room for a long rear overhang and a centred SU7.
export function wheelStop(road,s,side,width){
  const p=road.pose(s,side*(road.width/2+width-.94))
  return {...p,yaw:p.yaw-side*Math.PI/2,w:1.86,l:.116,h:.107,
    kind:'wheelStop',carOnly:true,name:'橡胶限位器'}
}

// Only nudge an overlapping tyre towards the aisle. Preserve the lateral
// offset and angle of a parked car, including the rack angle on old saves.
export function clearStop(p,car,wheel,stop){
  const sn=Math.sin(stop.yaw),cs=Math.cos(stop.yaw)
  const tyres=[...frontTires(p,car,wheel,stop.h),...rearTires(p,car,stop.h)]
  let move=0
  for(const tyre of tyres){
    if(clearance(tyre,stop)>.001)continue
    for(const pt of corners(tyre)){
      move=Math.max(move,stop.l/2+.015-(pt.x-stop.x)*sn+(pt.z-stop.z)*cs)
    }
  }
  if(move){p.x+=sn*move;p.z-=cs*move}
}

export function drawStop(b,p){
  const c=Math.cos(p.yaw),s=Math.sin(p.yaw),u=p.w/2,d=p.l/2,h=p.h
  const at=(x,y,z)=>[p.x+c*x-s*z,p.y+y,p.z+s*x+c*z]
  const band=(id,x,w,y,z,Y,Z,color)=>b.quad(id,
    at(x-w,y,z),at(x+w,y,z),at(x+w,Y,Z),at(x-w,Y,Z),color)
  const base=.094,rubber=0x343639
  band('rubber',0,u,h,d,h,-d,rubber)
  const stripes=[-.72,-.25,.25,.72]
  for(const side of [-1,1]){
    const face=side*d,foot=side*base
    band('rubber',0,u,0,foot,h,face,rubber)
    b.quad('rubber',at(side*u,0,-base),at(side*u,0,base),
      at(side*u,h,d),at(side*u,h,-d),0x25272b)
    for(const x of stripes){
      const z=t=>foot+(face-foot)*t+side*.001
      band('foil',x,.105,h*.13,z(.13),h*.91,z(.91),0xffc123)
    }
  }
  for(const x of stripes)band('foil',x,.105,h+.001,d,h+.001,-d,0xeeba25)
  // Dark socket, washer and hex head set into the top, away from the
  // tread. Each hexagon is two quads in the existing finish batch.
  for(const x of [-.48,0,.48]){
    const cap=(id,r,y,color)=>{
      const a=r*.866
      b.quad(id,at(x-r,y,0),at(x-r/2,y,a),at(x+r/2,y,a),at(x+r,y,0),color)
      b.quad(id,at(x+r,y,0),at(x+r/2,y,-a),at(x-r/2,y,-a),at(x-r,y,0),color)
    }
    cap('rubber',.037,h+.001,0x141619)
    cap('metal',.024,h+.002,0x848480)
    cap('metal',.014,h+.003,0xbcbcb5)
  }
}
