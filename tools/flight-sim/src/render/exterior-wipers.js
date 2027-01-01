import * as T from 'three'
import {strut,weld} from './airframe-geometry.js'
import {motion,park,travel} from './wiper-drive.js'
import {rainExposure} from '../sim/rain.js'

const vec=()=>new T.Vector3()
const stripCount=16
// Lower seal run-out, as a fraction of the glass height. The spring
// settles here on the outward stroke and lifts here on the return.
export const sillSeat=.031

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
  // A380 and 747-8 nose photos show the parked rubber below the lower
  // retainer. The offsets, clearances and linkage dimensions are model
  // fits. Treat the A380 lifting roller as a cam profile at the seal.
  const anchor=(wide?.186:.157)*(row-1),i=Math.floor(anchor)
  const axle=vec().lerpVectors(normals[i],normals[i+1],anchor-i).normalize()
  const hinge=vec().lerpVectors(points[i],points[i+1],anchor-i).addScaledVector(up,wide?-.191:-.17)
  const axis=vec().crossVectors(along,up)
  const flat=points.map((point,k)=>{
    const p=point.clone().sub(hinge)
    const q=new T.Vector2(p.dot(along),p.dot(up))
    coords.setXYZ(offset+k,q.x,q.y,side)
    return q
  })
  // Extend only the lower edge of the search polygon down to the
  // spindle. A blade may leave the glass at the sill, never at a post.
  const border=[new T.Vector2(flat[0].x,0),new T.Vector2(flat[row-1].x,0),flat[row-1]]
  const crank=wide?.022:.019
  for(let k=row*2-1;k<last;k+=row)border.push(flat[k])
  for(let k=points.length-1;k>=last;k--)border.push(flat[k])
  for(let k=last-row;k>=0;k-=row)border.push(flat[k])

  // Intersect a rotating line, offset by the crank, with the perimeter.
  // Maximise the swept sector. The offset cancels out of its area.
  let start=wide?.30:.265,end=Infinity,area=0,inner,outer,stop
  for(let j=0;j<=48;j++){
    const angle=travel*j/48,c=Math.cos(angle),s=Math.sin(angle)
    let low=Infinity,high=-Infinity
    for(let k=0;k<border.length;k++){
      const a=border[k],b=border[(k+1)%border.length]
      const u=c*a.y-s*a.x-crank,v=c*b.y-s*b.x-crank
      if((u>0)===(v>0))continue
      const t=u/(u-v)
      const r=c*(a.x+(b.x-a.x)*t)+s*(a.y+(b.y-a.y)*t)
      // Near the A380 centre post the blade and edge are almost parallel.
      // A fixed inset along the rubber would leave its end on the seal.
      // Keep 18 mm measured perpendicular to the edge as well.
      const inset=Math.max(.026,.018*a.distanceTo(b)/Math.abs(u-v))
      if(u>v)low=Math.min(low,r+inset)
      else high=Math.max(high,r-inset)
    }
    start=Math.max(start,low)
    end=Math.min(end,high)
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
    // Below the aperture continue the curved sill along its local
    // tangent. Extrapolating whichever glass triangle was closest made
    // a returning tip jump between adjacent facets on the nose.
    if(x>=flat[0].x&&x<=flat[row-1].x){
      let k=1
      while(k<row-1&&flat[k].x<x)k++
      const a=flat[k-1],b=flat[k],t=(x-a.x)/(b.x-a.x)
      const dy=y-T.MathUtils.lerp(a.y,b.y,t)
      if(dy<0){
        n.lerpVectors(normals[k-1],normals[k],t).normalize()
        point.lerpVectors(points[k-1],points[k],t).addScaledVector(up,dy)
        point.addScaledVector(axis,-dy*n.dot(up)/n.dot(axis))
        return 0
      }
    }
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
    return uv.getY(a)*(1-w1-w2)+uv.getY(b)*w1+uv.getY(d)*w2
  }
  contact(0,0,hinge,axle)
  return {hinge,axle,along,inner,outer,crank,stop,contact}
}

// Each assembly shares a mesh, even where spring steel meets the rubber.
// An 8-bit triplet records dry roughness, wet roughness and metal fraction
// per link. Powder coating stays dielectric, including over metal. These
// are visual fits. The rain film is the same deposit as the outside glass.
const rubber={paint:0x111519,dry:.82,wet:.4,metal:0}
const alloy={paint:0x38434d,dry:.53,wet:.255,metal:.045}
const brushed={paint:0x929ba3,dry:.39,wet:.23,metal:.87}
function bladeFinish(gear,parts){
  const film={value:0}
  const packed=new T.InstancedBufferAttribute(new Uint8Array(3*parts.length),3,true)
  const color=new T.Color()
  for(const [k,{finish}] of parts.entries()){
    gear.setColorAt(k,color.setHex(finish.paint))
    packed.setXYZ(k,finish.dry,finish.wet,finish.metal)
  }
  gear.geometry.setAttribute('bladeFinish',packed)
  gear.material.customProgramCacheKey=()=>'exterior-wiper-coatings'
  gear.material.onBeforeCompile=shader=>{
    shader.uniforms.bladeFilm=film
    shader.vertexShader='attribute vec3 bladeFinish; uniform float bladeFilm; varying vec2 bladeSurface;\n'+
      shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        bladeSurface=vec2(mix(bladeFinish.x,bladeFinish.y,bladeFilm),bladeFinish.z);
      `)
    shader.fragmentShader='varying vec2 bladeSurface;\n'+shader.fragmentShader
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=bladeSurface.x;')
      .replace('#include <metalnessmap_fragment>','float metalnessFactor=bladeSurface.y;')
  }
  return film
}

function mechanism(body,m,profile,parts){
  const {hinge,axle,along,inner,outer,crank,stop,contact}=profile
  const shaft=h=>hinge.clone().addScaledVector(axle,h)
  // Fixed ferrule, drive spindle and fastener remain in the welded skin.
  strut(body,m.carbon,shaft(-.093).toArray(),shaft(.015).toArray(),.039,.036,12)
  strut(body,m.titanium,shaft(.013).toArray(),shaft(.039).toArray(),.03,.026,12)
  strut(body,m.steel,shaft(.039).toArray(),shaft(.059).toArray(),.016,.016,6)

  const rail=(a,b,n,w,h,finish)=>parts.push({a,b,n,w,h,finish})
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
      const v=contact(c*r-s*crank,s*r+c*crank,point,n)
      const lift=(1-T.MathUtils.smoothstep(v,0,sillSeat))*.014
      point.addScaledVector(n,lift)
      blade.copy(point).addScaledVector(n,.0053)
      back.copy(point).addScaledVector(n,.013)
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
    new T.MeshStandardMaterial(),parts.length)
  gear.name='Exterior windshield wipers'
  gear.userData.stripCount=stripCount
  gear.instanceMatrix.setUsage(T.DynamicDrawUsage)
  gear.boundingBox=new T.Box3().setFromBufferAttribute(glass.geometry.attributes.position).expandByScalar(.25)
  gear.boundingSphere=gear.boundingBox.getBoundingSphere(new T.Sphere())
  const film=bladeFinish(gear,parts)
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
  body.userData.wipers=a=>{
    film.value=a.system?.instruments?.rainFilm??rainExposure(a)
    pose(motion(a))
  }
  return body
}
