import {Box3,Vector3,Matrix4,DoubleSide,BackSide,StaticDrawUsage} from 'three'

// Cabin panels and wheel strips are emitted in surface order. Keep short
// contiguous runs together. One pass bounds the leaves, then each parent
// needs only the union of its two children. No per-triangle objects or
// repeated sorting when a new car or mirror setting is selected.
const span=3*12, stride=8
const identity=new Matrix4()
function bounds(xyz,index,count){
  const n=Math.ceil(count/span)
  const tree=new Float64Array((2*n-1)*stride)
  let next=0
  function build(lo,hi){
    const at=next
    next+=stride
    if(hi-lo===1){
      const end=Math.min(count,hi*span)
      let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity
      for(let j=lo*span;j<end;j++){
        const k=3*(index?index[j]:j),x=xyz[k],y=xyz[k+1],z=xyz[k+2]
        x0=Math.min(x,x0);y0=Math.min(y,y0);z0=Math.min(z,z0)
        x1=Math.max(x,x1);y1=Math.max(y,y1);z1=Math.max(z,z1)
      }
      tree[at]=x0;tree[at+1]=y0;tree[at+2]=z0
      tree[at+3]=x1;tree[at+4]=y1;tree[at+5]=z1
      tree[at+7]=end
    }else{
      const mid=(lo+hi)>>1,left=next
      build(lo,mid)
      const right=next
      build(mid,hi)
      for(let j=0;j<3;j++){
        tree[at+j]=Math.min(tree[left+j],tree[right+j])
        tree[at+j+3]=Math.max(tree[left+j+3],tree[right+j+3])
      }
    }
    // Index of the first record outside this subtree.
    tree[at+6]=next
  }
  build(0,n)
  return tree
}

export function trianglesOf(root,limit,share=false){
  root.updateMatrixWorld(true)
  const meshes=[],v=new Vector3()
  root.traverseVisible(obj=>{
    if(!obj.isMesh||obj.name==='Wheel contact')return
    const {geometry:g,material}=obj,position=g.attributes.position
    const count=obj===root&&limit!=null?limit:g.index?.count??position.count
    if(!count)return
    const index=g.index?.array
    let xyz
    // Indexed render trim is already in car space. Freeze moving blades
    // in their original parked pose and keep full precision on transforms.
    if(obj.matrixWorld.equals(identity)&&!position.isInterleavedBufferAttribute&&
       position.itemSize===3&&!position.normalized){
      xyz=share&&position.usage===StaticDrawUsage?position.array:position.array.slice()
    }else{
      xyz=new Float64Array(position.count*3)
      for(let j=0;j<position.count;j++)
        v.fromBufferAttribute(position,j).applyMatrix4(obj.matrixWorld).toArray(xyz,3*j)
    }
    meshes.push({xyz,index,tree:bounds(xyz,index,count),back:material.side===BackSide,
      cull:material.side!==DoubleSide,pane:obj.userData.mirror,uv:obj.userData.wheelFace&&g.attributes.uv})
  })
  return meshes
}

// Keep the triangle available for the windscreen blind-distance query.
// Scratch storage belongs to one eye. Successive rays do not allocate.
export function sightTrace(ray,point){
  const box=new Box3(),a=new Vector3(),b=new Vector3(),c=new Vector3()
  const hit={a,b,c}
  function test(meshes,skip,accept,sideMirror){
    for(const {tree,xyz,index,cull,back,pane,uv} of meshes){
      if(pane===skip)continue
      for(let k=0;k<tree.length;){
        box.min.fromArray(tree,k);box.max.fromArray(tree,k+3)
        if(!ray.intersectBox(box,point)){k=tree[k+6];continue}
        const end=tree[k+7]
        k+=stride
        if(!end)continue
        for(let j=end-1-(end-1)%span;j<end;j+=3){
          const first=back?j+2:j,last=back?j:j+2
          const i0=index?index[first]:first,i1=index?index[j+1]:j+1,i2=index?index[last]:last
          a.fromArray(xyz,3*i0);b.fromArray(xyz,3*i1);c.fromArray(xyz,3*i2)
          if(!ray.intersectTriangle(a,b,c,cull,point))continue
          if(uv){
            a.u=uv.getX(i0);a.v=uv.getY(i0)
            b.u=uv.getX(i1);b.v=uv.getY(i1)
            c.u=uv.getX(i2);c.v=uv.getY(i2)
          }
          if(accept(hit,!!uv,sideMirror))return true
        }
      }
    }
    return false
  }
  return {test,hit}
}
