import * as T from 'three'
import {mesh} from './primitives.js'
import {mix} from './airframe-geometry.js'

// From the inboard views of D-ABYG (Flight-Report LH778, Dec 2023)
// and D-AIMM (Mario Trusch, Planespotters 1678103). Dimensions are
// visual fits to the two fan cases in turbofan.js, before Trent scaling.
// These fixed vortex generators do not move with the reverse sleeve.
// Fore and aft root stations, elevation on the case, rake, cant and span.
export const chines=[
  {fore:-1.493,aft:-.238,angle:.636,rake:.033,cant:.186,span:.293,root:.062},
  {fore:-1.47,aft:-.161,angle:.688,rake:.019,cant:.129,span:.344,root:.074}
]

// z, half breadth, upper and lower fairing. The two mounting rails meet
// the swept nose of the wing at different stations and heights. The outer
// Trent's aft fairing ends before the thinner wing turns down to the flap.
function saddle(wide,outer){
  if(wide)return [
    [-1.282,.028,1.687,1.619],[-1.033,.12,1.788,1.589],
    [-.582,.212,1.884,1.472],[.018,.267,1.929,1.306],
    [.841,.303,1.974,1.139],[1.49,.344,2.014,1.038],
    [2.214,.373,2.067,.912],[2.913,.382,2.113,.894],
    [3.79,.348,2.162,1.008],[4.88,.239,2.136,1.385],
    outer?[5.87,.052,2.024,1.879]:[6.48,.063,2.096,1.876]
  ]
  return [
    [-1.159,.029,1.695,1.636],[-.902,.117,1.794,1.572],
    [-.413,.211,1.866,1.487],[.052,.243,1.913,1.349],
    [.816,.299,1.982,1.162],[1.515,.336,2.068,.997],
    [2.286,.365,outer?2.162:2.117,.847],[3.139,.382,2.233,.841],
    [3.879,.369,2.288,1.012],[5.118,.246,2.266,1.323],
    [6.692,.044,2.199,2.02]
  ]
}

// x and section height, going anticlockwise when viewed from aft.
const arch=[[0,1],[-.611,.985],[-.94,.913],[-1,.762],[-.986,.234],
  [-.844,.079],[0,0],[.844,.079],[.986,.234],[1,.762],[.94,.913],[.611,.985]]
// Rounded leading edge, thinner trailing edge and a small flat at the tip.
const foil=[[0,0],[.022,.553],[.107,.892],[.314,1],[.67,.745],[.961,.242],
  [1,0],[.961,-.242],[.67,-.745],[.314,-1],[.107,-.892],[.022,-.553]]

function bladePoint(shape,shell){
  const {fore,aft,angle,rake,cant,span,root}=shape
  // The buried station meets a flared foot tangent to the fan case.
  // Moving the two skins around the case keeps both edges seated.
  const rows=[[-.043,root],[.009,root*.88],[.091,.022],[.252,.013],
    [.765,.0095],[.965,.0088],[1,.0068]]
  return (j,k)=>{
    const [f,t]=rows[j],[u,h]=foil[k]
    const d=span*f
    const z=mix(fore+d*(1.92+.31*f),aft-.328*d,u)
    const i=shell.findIndex(row=>row[0]>=z),a=shell[i-1],b=shell[i]
    const r=mix(a[1],b[1],(z-a[0])/(b[0]-a[0]))
    const az=angle+rake*(z+1)+h*t/r
    return [r*Math.cos(az)+d*Math.cos(cant),r*Math.sin(az)+d*Math.sin(cant),z,u,6+f]
  }
}

// Two capped lofts, one indexed batch. Reuse the 432 triangles formerly
// spent on an open saddle, overlapping cheek strips and eight round rods.
// The existing alloy texture repeats. UV.y above 3 separates engine parts
// from the moving slats and flap-track fairings using that same material.
function mountGeometry(wide,outer,shell){
  const points=[],uv=[],faces=[],crowns=[]
  function loft(stations,sample){
    const first=points.length/3
    function point([x,y,z,u,v]){
      points.push(x,y,z)
      uv.push(u,v)
    }
    for(let j=0;j<stations;j++){
      const start=points.length/3
      crowns.push(start)
      for(let i=0;i<=12;i++){
        point(sample(j,i%12,i/12))
        if(j&&i){
          const a=start+i
          faces.push(a-14,a-13,a,a-14,a,a-1)
        }
      }
    }
    // Duplicate the rims for a crisp edge between the skin and each cap.
    for(const end of [false,true]){
      const ring=first+(end?stations-1:0)*13,centre=points.length/3
      const x=3*ring,u=2*ring
      const mid=i=>(points[x+i]+points[x+18+i])*.5
      point([mid(0),mid(1),mid(2),.5,(uv[u+1]+uv[u+13])*.5])
      for(let i=0;i<12;i++){
        point(sample(end?stations-1:0,i,i/12))
        const l=centre+i+1,r=centre+1+(i+1)%12
        if(end)faces.push(centre,l,r)
        else faces.push(centre,r,l)
      }
    }
  }
  const rails=saddle(wide,outer)
  loft(rails.length,(j,i,u)=>{
    const [z,b,top,base]=rails[j],[x,h]=arch[i]
    return [x*b,mix(base,top,h),z,u,4+h]
  })
  loft(7,bladePoint(chines[+wide],shell))
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setIndex(faces)
  geometry.computeVertexNormals()
  const n=geometry.attributes.normal,v=new T.Vector3(),other=new T.Vector3()
  for(const i of crowns){
    v.fromBufferAttribute(n,i).add(other.fromBufferAttribute(n,i+12)).normalize()
    for(const k of [i,i+12])n.setXYZ(k,v.x,v.y,v.z)
  }
  return geometry
}

export function engineMounts(m,wide,shell){
  const shapes=[],zero=new T.Vector3()
  // Store live vector references. Both materials see the same individual
  // stroke on every camera pass, including the two fixed A380 outboards.
  const sleeves=Array(4).fill(zero)
  const mounts=m.pylon.userData.mounts={origin:zero,sleeves}
  return (parent,assembly,sleeve,x)=>{
    const outer=+(Math.abs(x)>17)
    mounts.origin=parent.position
    sleeves[outer+(x>0?2:0)]=sleeve.position
    const geometry=shapes[outer]??=mountGeometry(wide,outer,shell)
    const mount=mesh(assembly,geometry,m.pylon)
    // Mirror only the fixed rail and chine, preserving the fan direction,
    // drain positions and the handedness of the existing livery and UVs.
    mount.scale.x=x>0?-1:1
    mount.name='Pylon and inboard chine'
  }
}
