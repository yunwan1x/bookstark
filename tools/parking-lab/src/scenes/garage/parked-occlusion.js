// One triangle index per distinct parked vehicle. Repeated colours, number
// plates, locations, mirror views and both eyes share it. Positions are in
// car space so moving between exercises never requires refitting a tree.
import {Vector3,Ray,Box3,DoubleSide,BackSide} from 'three'
import {makeCar,exteriorBody} from '../../vehicles/cars.js'
import {localCars} from '../../vehicles/mod-mesh.js'

const cache=new WeakMap()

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
    for(let j=0;j<position.count;j++)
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

// Preorder traversal. Each record holds the first record past its subtree
// so an entire missed branch can be skipped without a stack or allocation.
function partition(p,f,end){
  const nodes=[]
  const box=new Box3(),v=new Vector3()
  function split(lo,hi,depth){
    const start=nodes.length
    box.makeEmpty()
    for(let i=lo;i<hi;i+=4)for(let j=0;j<3;j++)box.expandByPoint(v.fromArray(p,f[i+j]))
    nodes.push(...box.min,...box.max,0,lo,hi)
    if(hi-lo>48&&depth<40){
      const {x,y,z}=box.getSize(v)
      const a=x>y&&x>z?0:y>z?1:2
      const cut=1.5*(nodes[start+a]+nodes[start+a+3])
      let mid=lo
      for(let i=lo;i<hi;i+=4){
        if(p[f[i]+a]+p[f[i+1]+a]+p[f[i+2]+a]>=cut)continue
        if(i!==mid)for(let j=0;j<4;j++){
          const t=f[mid+j];f[mid+j]=f[i+j];f[i+j]=t
        }
        mid+=4
      }
      if(mid===lo||mid===hi)mid=lo+4*Math.floor((hi-lo)/8)
      nodes[start+8]=0
      split(lo,mid,depth+1)
      split(mid,hi,depth+1)
    }
    nodes[start+6]=nodes.length
  }
  if(end)split(0,end,0)
  return new Float32Array(nodes)
}

function tracer({p,f,end}){
  const nodes=partition(p,f,end)
  const ray=new Ray(),point=new Vector3(),box=new Box3()
  const a=new Vector3(),b=new Vector3(),c=new Vector3()
  return (x,y,z,dx,dy,dz)=>{
    const length=ray.direction.set(dx,dy,dz).length()
    if(length<=1e-5)return false
    ray.origin.set(x,y,z)
    ray.direction.multiplyScalar(1/length)
    const far2=(length-1e-5)**2
    for(let k=0;k<nodes.length;){
      box.min.fromArray(nodes,k);box.max.fromArray(nodes,k+3)
      if(!box.containsPoint(ray.origin)&&(!ray.intersectBox(box,point)||point.distanceToSquared(ray.origin)>=far2)){
        k=nodes[k+6]
        continue
      }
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
