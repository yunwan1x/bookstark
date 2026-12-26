import * as T from 'three'
import {lettering} from './roof-letters.js'

// Columns, handrails and braces join real 3-D endpoints. Cap ends that
// remain exposed above the roof. All hardware shares the scenery batches.
export function tube(b,start,end,r,tint,n=6,r1=r,id='solid'){
  const a=new T.Vector3(...start),z=new T.Vector3(...end)
  const axis=z.clone().sub(a).normalize()
  const u=new T.Vector3().crossVectors(axis,Math.abs(axis.y)<.96?up:right).normalize()
  const v=new T.Vector3().crossVectors(axis,u)
  let p,q,base,tip,lower,upper
  for(let j=0;j<=n;j++){
    const theta=2*Math.PI*j/n
    const normal=u.clone().multiplyScalar(Math.cos(theta)).addScaledVector(v,Math.sin(theta))
    const c=a.clone().addScaledVector(normal,r).toArray(),d=z.clone().addScaledVector(normal,r1).toArray()
    if(j)b.quad(id,p,c,d,q,tint)
    else{base=c;tip=d}
    // Pair neighbouring fan triangles on each cap. An odd-sided rod
    // has just one spare triangle per end in the indexed quad batch.
    if(j>1&&j<n&&n>=8){
      if(j%2){
        b.quad(id,base,c,p,lower,tint)
        b.quad(id,tip,upper,q,d,tint)
      }else if(j===n-1){
        b.quad(id,base,c,p,base,tint)
        b.quad(id,tip,q,d,tip,tint)
      }
    }
    lower=p;upper=q;p=c;q=d
  }
}
const up=new T.Vector3(0,1,0),right=new T.Vector3(1,0,0)
export function lightingMast({b,point},x,d,h=17){
  const rod=(a,z,r,tint,n,r1)=>tube(b,a,z,r,tint,n,r1)
  const p=y=>point(x,y,d)
  rod(p(0),p(1),.283,0x666e75,9)
  rod(p(.97),p(h),.155,0xbac1c3,8,.082)
  rod(p(h-.25),p(h),1.1,0x4a555d,10)
  for(let i=0;i<6;i++){
    const a=i*Math.PI/3,u=Math.cos(a),v=Math.sin(a)
    const w=point(x+u*1.21,h+.39,d+v*1.21)
    rod(p(h-.18),w,.058,0x748091,5)
    rod(w,point(x+u*1.32,h+.32,d+v*1.32),.234,0xeceaeb,8)
  }
}
// The sign has open steel backs. Extrude only the contours of the small
// set of letters used in the two buildings. No transparent billboard.
export function roofName({b,materials,basis,point,site},str,x,y,d,size,side=false){
  const shapes=[],pitch=1.455*size,h=.5*size
  const angle=-basis(d).yaw-(side?Math.PI/2:0),center=point(x,y,d)
  const c=Math.cos(angle),s=Math.sin(angle)
  const pos=(a,r,z)=>[center[0]+c*a+s*z,center[1]+r,center[2]-s*a+c*z]
  const brace=(a,z,r=.028)=>tube(b,a,z,r,0x667078,4)
  // Three narrower digits occupy the first frame on the toll canopy.
  const width=ch=>size*(/\d/.test(ch)?.653:1.455)
  const length=Array.from(str).reduce((n,ch)=>n+width(ch),0)
  let cursor=-length/2
  for(const ch of str){
    const path=new T.ShapePath(),w=width(ch),origin=cursor+w/2
    cursor+=w
    const scale=(w<pitch?.918:1)*size/248
    for(const pts of lettering[ch]??site.roofLetters[ch]){
      path.moveTo(origin+pts[0]*scale,pts[1]*scale)
      for(let i=2;i<pts.length;i+=2)path.lineTo(origin+pts[i]*scale,pts[i+1]*scale)
      path.currentPath.closePath()
    }
    shapes.push(...path.toShapes())
    for(const i of [-1,1]){
      const u=origin+i*w*.3
      brace(pos(u,-.77*size,-.067),pos(u,h,-.067))
      brace(pos(u,h*.61,-.067),pos(u,-.75*size,-.675*size))
      brace(pos(origin-w*.3,h*i,-.067),pos(origin+w*.3,h*i,-.067))
    }
    brace(pos(origin-w*.33,0,-.067),pos(origin+w*.33,0,-.067))
  }
  brace(pos(-length/2,-h-.22,-.067),pos(length/2,-h-.22,-.067),.047)
  const g=new T.ExtrudeGeometry(shapes,{depth:.172,curveSegments:1,bevelEnabled:false})
  const colors=new Float32Array(g.attributes.position.count*3)
  const paint=[new T.Color(0xd71917),new T.Color(0x7c130d)]
  for(const {start,count,materialIndex} of g.groups)
    for(let i=start;i<start+count;i++)paint[materialIndex].toArray(colors,i*3)
  g.setAttribute('color',new T.BufferAttribute(colors,3))
  g.clearGroups()
  const enamel=materials.typeFace=new T.MeshStandardMaterial({vertexColors:true,
    roughness:.48,metalness:.13,emissive:0x400202})
  const sign=new T.Mesh(g,enamel)
  sign.position.fromArray(center);sign.rotation.y=angle
  sign.castShadow=sign.receiveShadow=true
  sign.name=str;b.root.add(sign)
  return sign
}
