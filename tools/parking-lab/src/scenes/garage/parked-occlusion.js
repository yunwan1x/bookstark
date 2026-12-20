// One triangle index per distinct parked vehicle. Repeated colours, number
// plates, locations, mirror views and both eyes share it. Positions are in
// car space so moving between exercises never requires refitting a tree.
import {Matrix4,Vector3,Ray,DoubleSide,BackSide} from 'three'
import {makeCar,exteriorBody} from '../../vehicles/cars.js'
import {localCars} from '../../vehicles/mod-mesh.js'

const cache=new WeakMap(),identity=new Matrix4()

function geometryOf(root){
  const meshes=[]
  let n=0,m=0
  root.updateMatrixWorld(true)
  root.traverseVisible(o=>{
    if(!o.isMesh||o.name==='Wheel contact')return
    meshes.push(o)
    const {attributes:{position},index}=o.geometry
    n+=position.count
    m+=(index?.count??position.count)/3
  })
  const p=new Float32Array(3*n),f=new Uint32Array(4*m),v=new Vector3()
  let base=0,i=0
  for(const o of meshes){
    const {attributes:{position},index,groups}=o.geometry
    const reflected=o.matrixWorld.determinant()<0
    // The untransformed stock body already stores car-space floats.
    if(o.matrixWorld.equals(identity)&&!position.isInterleavedBufferAttribute&&
       position.itemSize===3&&!position.normalized)p.set(position.array,3*base)
    else for(let j=0;j<position.count;j++)
      v.fromBufferAttribute(position,j).applyMatrix4(o.matrixWorld).toArray(p,3*(base+j))
    const vertex=k=>3*(base+(index?index.getX(k):k))
    const materials=Array.isArray(o.material)
    for(let j=0;j<(index?.count??position.count);j+=3){
      const mat=materials?o.material[groups.find(g=>g.start<=j&&j<g.start+g.count)?.materialIndex??0]:o.material
      if(!mat?.visible)continue
      const reverse=reflected!==(mat.side===BackSide)
      f[i++]=vertex(j+(reverse?2:0))
      f[i++]=vertex(j+1)
      f[i++]=vertex(j+(reverse?0:2))
      f[i++]=+(mat.side!==DoubleSide)
    }
    base+=position.count
  }
  return {p,f,end:i}
}

// Leave two bits free between each of the five coordinate bits.
// Interleaving all three coordinates gives a 15-bit cell number.
const spread=Uint16Array.from({length:32},(_,value)=>{
  let code=0
  for(let b=0;b<5;b++)code|=((value>>b)&1)<<(3*b)
  return code
})

// Group triangle centres by Morton cell. The grid controls traversal order
// only. Intersect the original vertices and keep full bounds even when
// triangles extend across cell boundaries.
function spatial(p,f,end){
  const n=end/4,count=new Uint32Array(32768),codes=new Uint16Array(n)
  let minX=Infinity,minY=Infinity,minZ=Infinity,maxX=-Infinity,maxY=-Infinity,maxZ=-Infinity
  for(let i=0;i<p.length;i+=3){
    minX=Math.min(minX,p[i]);minY=Math.min(minY,p[i+1]);minZ=Math.min(minZ,p[i+2])
    maxX=Math.max(maxX,p[i]);maxY=Math.max(maxY,p[i+1]);maxZ=Math.max(maxZ,p[i+2])
  }
  const x=31/(3*(maxX-minX)||1),y=31/(3*(maxY-minY)||1),z=31/(3*(maxZ-minZ)||1)
  for(let i=0,j=0;i<n;i++,j+=4){
    const a=f[j],b=f[j+1],c=f[j+2]
    const u=spread[(p[a]+p[b]+p[c]-3*minX)*x|0]
    const v=spread[(p[a+1]+p[b+1]+p[c+1]-3*minY)*y|0]
    const w=spread[(p[a+2]+p[b+2]+p[c+2]-3*minZ)*z|0]
    codes[i]=v|(u<<1)|(w<<2)
    count[codes[i]]++
  }
  for(let i=0,k=0;i<count.length;i++){
    const c=count[i];count[i]=k;k+=c
  }
  const sorted=new Uint32Array(end),order=new Uint16Array(n)
  for(let i=0,u=0;i<n;i++,u+=4){
    const code=codes[i],index=count[code]++,v=4*index
    order[index]=code
    sorted[v]=f[u];sorted[v+1]=f[u+1];sorted[v+2]=f[u+2];sorted[v+3]=f[u+3]
  }
  f.set(sorted)
  return order
}

// Each preorder record stores the box, the next record outside its
// subtree, and the [start,end) range of face data (empty for a branch).
// Leaves have at most twelve faces, each stored as three offsets + cull.
function partition(p,f,end){
  if(!end)return new Float32Array()
  const order=spatial(p,f,end),size=4*12
  let nodes=new Float32Array(9*Math.ceil(4*end/size)),next=0
  function split(lo,hi){
    const start=next
    next+=9
    if(next>nodes.length){
      const more=new Float32Array(2*nodes.length)
      more.set(nodes);nodes=more
    }
    if(hi-lo<=size){
      let x=Infinity,y=Infinity,z=Infinity,r=-Infinity,t=-Infinity,b=-Infinity
      for(let i=lo;i<hi;i+=4)for(let j=0;j<3;j++){
        const a=f[i+j]
        x=Math.min(x,p[a]);y=Math.min(y,p[a+1]);z=Math.min(z,p[a+2])
        r=Math.max(r,p[a]);t=Math.max(t,p[a+1]);b=Math.max(b,p[a+2])
      }
      nodes[start]=x;nodes[start+1]=y;nodes[start+2]=z
      nodes[start+3]=r;nodes[start+4]=t;nodes[start+5]=b
      nodes[start+7]=lo;nodes[start+8]=hi
    }else{
      let m=lo/4,n=hi/4
      // Split at the highest differing bit. If the whole range falls
      // in one cell, cut by count instead. Both children are nonempty.
      const diff=order[m]^order[n-1]
      if(diff){
        const bit=1<<(31-Math.clz32(diff))
        while(m<n){
          const u=(m+n)>>>1
          if(order[u]&bit)n=u
          else m=u+1
        }
      }else m=(m+n)>>>1
      const mid=m*4,left=next
      split(lo,mid)
      const right=next
      split(mid,hi)
      for(let k=0;k<3;k++){
        nodes[start+k]=Math.min(nodes[left+k],nodes[right+k])
        nodes[start+k+3]=Math.max(nodes[left+k+3],nodes[right+k+3])
      }
    }
    nodes[start+6]=next
  }
  split(0,end)
  return nodes.slice(0,next)
}

function tracer({p,f,end}){
  const nodes=partition(p,f,end)
  const ray=new Ray(),point=new Vector3()
  const a=new Vector3(),b=new Vector3(),c=new Vector3()
  return (x,y,z,dx,dy,dz)=>{
    const length=ray.direction.set(dx,dy,dz).length()
    if(length<=1e-5)return false
    ray.origin.set(x,y,z)
    ray.direction.multiplyScalar(1/length)
    const far2=(length-1e-5)**2
    const ix=1/ray.direction.x,iy=1/ray.direction.y,iz=1/ray.direction.z
    const x0=ix<0?3:0,y0=iy<0?4:1,z0=iz<0?5:2
    const x1=3-x0,y1=5-y0,z1=7-z0
    for(let k=0;k<nodes.length;){
      // Clip the finite ray to the box. For a parallel ray on the slab,
      // 0 * Infinity is NaN and neither comparison narrows the interval.
      let lo=0,hi=length
      const ax=(nodes[k+x0]-x)*ix,bx=(nodes[k+x1]-x)*ix
      if(ax>lo)lo=ax
      if(bx<hi)hi=bx
      if(lo>hi){k=nodes[k+6];continue}
      const ay=(nodes[k+y0]-y)*iy,by=(nodes[k+y1]-y)*iy
      if(ay>lo)lo=ay
      if(by<hi)hi=by
      if(lo>hi){k=nodes[k+6];continue}
      const az=(nodes[k+z0]-z)*iz,bz=(nodes[k+z1]-z)*iz
      if(az>lo)lo=az
      if(bz<hi)hi=bz
      if(lo>hi){k=nodes[k+6];continue}
      for(let j=nodes[k+7];j<nodes[k+8];j+=4){
        a.fromArray(p,f[j]);b.fromArray(p,f[j+1]);c.fromArray(p,f[j+2])
        if(!ray.intersectTriangle(a,b,c,!!f[j+3],point))continue
        const d2=point.distanceToSquared(ray.origin)
        if(d2>1e-12&&d2<far2)return true
      }
      k+=9
    }
    return false
  }
}

export function parkedTrace(car){
  const key=localCars.get(car.id)??exteriorBody(car).body
  let trace=cache.get(key)
  if(!trace){
    trace=tracer(geometryOf(makeCar(car)))
    cache.set(key,trace)
  }
  return trace
}
