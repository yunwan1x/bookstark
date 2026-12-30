import * as T from 'three'
import {strut,weld} from './airframe-geometry.js'
import {motion,park,travel} from './wiper-drive.js'

const vec=()=>new T.Vector3()
const stripCount=16

// A fixed-axis crank swings over a curved pane. Project the actual triangles
// onto its plane, then lift each blade station back to the glass. The arm
// and the wet shader use the same metric coordinates, including handedness.
function fitPane(geometry,wide,side,coords,offset){
  const {position,normal,uv}=geometry.attributes
  const points=Array.from({length:position.count},(_,i)=>vec().fromBufferAttribute(position,i))
  const normals=points.map((_,i)=>vec().fromBufferAttribute(normal,i))
  const row=points.findIndex((_,i)=>uv.getY(i)>0)
  const last=points.length-row
  const along=points[row-1].clone().sub(points[0]).normalize()
  const up=points[last].clone().sub(points[0]).projectOnPlane(along).normalize()
  // Inboard mounting on the sill. The shaft offsets, sweep stops and arm
  // dimensions are visual estimates fitted to the two model apertures.
  const anchor=(wide?.186:.157)*(row-1),i=Math.floor(anchor)
  const axle=vec().lerpVectors(normals[i],normals[i+1],anchor-i).normalize()
  const hinge=vec().lerpVectors(points[i],points[i+1],anchor-i).addScaledVector(up,wide?-.047:-.064)
  const flat=points.map((point,k)=>{
    const p=point.clone().sub(hinge)
    const q=new T.Vector2(p.dot(along),p.dot(up))
    coords.setXYZ(offset+k,q.x,q.y,side)
    return q
  })
  const border=flat.slice(0,row)
  const crank=Math.max(...border.map(q=>q.y))+.024
  for(let k=row*2-1;k<last;k+=row)border.push(flat[k])
  for(let k=points.length-1;k>=last;k--)border.push(flat[k])
  for(let k=last-row;k>0;k-=row)border.push(flat[k])

  // Intersect a rotating line, offset by the crank, with the perimeter.
  // Pick the largest wiped area that fits the aperture for the entire
  // stroke. A few extra degrees near the upper post may require a much
  // shorter blade. The offset cancels out of the annular sector's area.
  let start=.119,end=Infinity,area=0,inner,outer,stop
  for(let j=0;j<=48;j++){
    const angle=travel*j/48,c=Math.cos(angle),s=Math.sin(angle)
    let low=Infinity,high=-Infinity
    for(let k=0;k<border.length;k++){
      const a=border[k],b=border[(k+1)%border.length]
      const u=c*a.y-s*a.x-crank,v=c*b.y-s*b.x-crank
      if((u>0)===(v>0))continue
      const t=u/(u-v)
      const r=c*(a.x+(b.x-a.x)*t)+s*(a.y+(b.y-a.y)*t)
      low=Math.min(low,r)
      high=Math.max(high,r)
    }
    start=Math.max(start,low+.026)
    end=Math.min(end,high-.026)
    if(end<=start)break
    const swept=.5*angle*(end*end-start*start)
    if(swept>area){
      area=swept
      inner=start;outer=end;stop=angle
    }
  }
  if(!area)throw Error('雨刷行程超出前风挡轮廓')

  const faces=[]
  for(let k=0;k<geometry.index.count;k+=3){
    const a=geometry.index.getX(k),b=geometry.index.getX(k+1),d=geometry.index.getX(k+2)
    const p=flat[a],e=flat[b].clone().sub(p),f=flat[d].clone().sub(p)
    const det=e.cross(f)
    if(Math.abs(det)>1.e-10)faces.push({a,b,d,p,e,f,inv:1/det})
  }
  function contact(x,y,point,n){
    let best=-Infinity,selected,w1,w2
    for(const face of faces){
      const {p,e,f,inv}=face,dx=x-p.x,dy=y-p.y
      const u=(dx*f.y-dy*f.x)*inv,v=(dy*e.x-dx*e.y)*inv
      const margin=Math.min(u,v,1-u-v)
      if(margin<=best)continue
      best=margin;selected=face;w1=u;w2=v
      if(margin>=0)break
    }
    const {a,b,d}=selected
    point.copy(points[a]).multiplyScalar(1-w1-w2).addScaledVector(points[b],w1).addScaledVector(points[d],w2)
    n.copy(normals[a]).multiplyScalar(1-w1-w2).addScaledVector(normals[b],w1).addScaledVector(normals[d],w2).normalize()
  }
  return {hinge,axle,along,inner,outer,crank,stop,contact}
}

function mechanism(body,m,profile,parts){
  const {hinge,axle,along,inner,outer,crank,stop,contact}=profile
  const shaft=h=>hinge.clone().addScaledVector(axle,h)
  // Fixed ferrule, drive spindle and fastener remain in the welded skin.
  strut(body,m.carbon,shaft(-.093).toArray(),shaft(.015).toArray(),.039,.036,12)
  strut(body,m.titanium,shaft(.013).toArray(),shaft(.039).toArray(),.03,.026,12)
  strut(body,m.steel,shaft(.039).toArray(),shaft(.059).toArray(),.016,.016,6)

  const rubber=0x111519,alloy=0x343e47,brushed=0x7a828a
  const rail=(a,b,n,w,h,color)=>parts.push({a,b,n,w,h,color})
  const stations=Array.from({length:stripCount+1},()=>({
    point:vec(),n:vec(),blade:vec(),back:vec(),joint:vec(),cap:vec()
  }))
  // Finger supports spread the centre load to four feet. The soft lip
  // and its spring backing bend along the pane independently of the arm.
  for(let i=0;i<stripCount;i++){
    const a=stations[i],b=stations[i+1]
    rail(a.blade,b.blade,a.n,.010,.0047,rubber)
  }
  for(let i=0;i<stripCount;i++){
    const a=stations[i],b=stations[i+1]
    rail(a.back,b.back,a.n,.006,.004,alloy)
  }
  const middle=stations[8],drive=shaft(.041),elbow=vec()
  for(const sign of [-1,1]){
    const bridge=stations[8+sign*4]
    rail(middle.joint,bridge.joint,bridge.n,.008,.0054,alloy)
    rail(bridge.joint,bridge.cap,along,.006,.006,brushed)
    for(const foot of [1,7]){
      const tip=stations[8+sign*foot]
      rail(bridge.joint,tip.back,tip.n,.005,.004,alloy)
      rail(tip.back,tip.cap,along,.007,.007,rubber)
    }
  }
  rail(drive,elbow,axle,.021,.012,alloy)
  rail(elbow,middle.joint,middle.n,.014,.009,alloy)
  rail(middle.back,middle.joint,along,.014,.014,alloy)
  rail(middle.joint,middle.cap,along,.009,.009,brushed)
  let last
  return angle=>{
    if(angle===last)return false
    last=angle
    const theta=(angle-park)/travel*stop,c=Math.cos(theta),s=Math.sin(theta)
    for(let k=0;k<=stripCount;k++){
      const r=inner+(outer-inner)*k/stripCount
      const {point,n,blade,back,joint,cap}=stations[k]
      contact(c*r-s*crank,s*r+c*crank,point,n)
      blade.copy(point).addScaledVector(n,.007)
      back.copy(point).addScaledVector(n,.015)
      joint.copy(point).addScaledVector(n,k===8?.058:.038)
      cap.copy(point).addScaledVector(n,k===8?.072:k===4||k===12?.046:.022)
    }
    elbow.lerpVectors(drive,middle.joint,.34).addScaledVector(axle,.019)
    return true
  }
}

// Keep the two moving assemblies in a single instanced draw. Reuse the
// contact points and matrices. Parked blades cause no per-frame uploads.
export function weldNose(body,m,wide){
  const panes=body.children.filter(o=>o.material===m.glass)
  const count=panes.reduce((n,o)=>n+o.geometry.attributes.position.count,0)
  const coords=new T.BufferAttribute(new Float32Array(count*3),3)
  const parts=[],arms=[]
  let offset=0
  for(const pane of panes){
    const side=pane.userData.frontSide
    if(side){
      const profile=fitPane(pane.geometry,wide,side,coords,offset)
      const {inner,outer,crank,stop}=profile
      const bounds=m.glass.userData.wiperArc??=new T.Vector4()
      bounds.set(inner,outer,crank,stop)
      arms[side<0?0:1]=mechanism(body,m,profile,parts)
    }
    offset+=pane.geometry.attributes.position.count
  }
  // weld() concatenates each material in source order. Keep all six
  // original UV rectangles intact, with plane.z = 0 on the side windows.
  weld(body)
  const glass=body.children.find(o=>o.material===m.glass)
  glass.geometry.setAttribute('wiperPlane',coords)
  const gear=new T.InstancedMesh(new T.CylinderGeometry(1,1,1,8),
    new T.MeshStandardMaterial({roughness:.49,metalness:.34}),parts.length)
  gear.name='Exterior windshield wipers'
  gear.userData.stripCount=stripCount
  gear.instanceMatrix.setUsage(T.DynamicDrawUsage)
  gear.boundingBox=new T.Box3().setFromBufferAttribute(glass.geometry.attributes.position).expandByScalar(.25)
  gear.boundingSphere=gear.boundingBox.getBoundingSphere(new T.Sphere())
  for(let k=0;k<parts.length;k++)gear.setColorAt(k,new T.Color(parts[k].color))
  const x=vec(),y=vec(),z=vec(),centre=vec(),transform=new T.Matrix4()
  function pose(motors){
    const left=arms[0](motors?.[0].angle??park)
    const right=arms[1](motors?.[1].angle??park)
    if(!left&&!right)return
    for(let k=left?0:parts.length/2;k<(right?parts.length:parts.length/2);k++){
      const {a,b,n,w,h}=parts[k]
      y.subVectors(b,a)
      x.crossVectors(y,n).normalize()
      z.crossVectors(x,y).normalize()
      transform.makeBasis(x.multiplyScalar(w),y,z.multiplyScalar(h))
      transform.setPosition(centre.lerpVectors(a,b,.5))
      gear.setMatrixAt(k,transform)
    }
    gear.instanceMatrix.needsUpdate=true
  }
  pose()
  body.add(gear)
  body.userData.wipers=a=>pose(motion(a))
  return body
}
