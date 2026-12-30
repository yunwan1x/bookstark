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
  const rubber=0x343639
  // The shoulder still ends at +/-d and h. The foot and both bevels
  // recede from the contact chord of the tyre below that edge.
  const profile=[[0,.094,0x191c20],[.014,.094,0x414448],[.021,.09,rubber],
    [h-.01,d+.006,0x494b4e],[h,d]]
  const stripes=[-.742,-.247,.247,.742]
  for(const side of [-1,1]){
    for(let i=1;i<profile.length;i++){
      const [y,z,color]=profile[i-1],[Y,Z]=profile[i]
      b.quad('rubber',at(-u,y,side*z),at(u,y,side*z),at(u,Y,side*Z),at(-u,Y,side*Z),color)
      b.quad('rubber',at(side*u,y,-z),at(side*u,y,z),at(side*u,Y,Z),at(side*u,Y,-Z),0x25272b)
    }
    // Four sloping reflector inserts with a narrow recessed surround.
    const [low,start]=profile[2],[high,end]=profile[3]
    for(const x of stripes){
      const insert=(id,w,t,depth,color)=>{
        const edge=(dx,f)=>at(x+dx+side*(.5-f)*.062,low+f*(high-low),
          side*(start+f*(end-start)+depth))
        b.quad(id,edge(-w,t),edge(w,t),edge(w,1-t),edge(-w,1-t),color)
      }
      insert('rubber',.122,.012,.0006,0x17181a)
      insert('foil',.116,.07,.0013,0xffc123)
    }
  }
  // Continue the bright face over the crown, between the fixings. The
  // outer strips remain visible beside a tyre at a grazing mirror angle.
  for(const x of stripes){
    const tab=(dx,side)=>at(x+dx-side*.028,h+.0008,side*(d-.004))
    b.quad('foil',tab(-.116,1),tab(.116,1),tab(.116,-1),tab(-.116,-1),0xeeba25)
  }
  // Tile the crown around the three actual holes. Each countersink goes
  // down to the bolt head, with no flat lid covering the recess.
  const pitch=.494
  for(let i=-1;i<=1;i++){
    const x=i*pitch
    const left=i===-1?-u:x-pitch*.5,right=i===1?u:x+pitch*.5
    const ring=(r,y)=>[[-.5,-.866],[.5,-.866],[1,0],[.5,.866],[-.5,.866],[-1,0]]
      .map(([dx,dz])=>at(x+r*dx,y,r*dz))
    const crown=[at(left,h,-d),at(right,h,-d),at(right,h,0),at(right,h,d),at(left,h,d),at(left,h,0)]
    const rim=ring(.028,h),cap=ring(.0135,h-.011)
    for(let j=0;j<6;j++){
      const k=(j+1)%6
      b.quad('rubber',crown[j],rim[j],rim[k],crown[k],rubber)
      b.quad('rubber',rim[j],cap[j],cap[k],rim[k],0x17191d)
    }
    b.quad('metal',cap[0],cap[5],cap[4],cap[3],0x939592)
    b.quad('metal',cap[3],cap[2],cap[1],cap[0],0x939592)
  }
}
