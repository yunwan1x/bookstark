import {BufferGeometry,BufferAttribute,Scene,Mesh} from 'three'

// The sun only needs positions. The GLB uses separate vertices at UV,
// hard-normal and material seams. Share bit-identical positions, preserving
// the original index order and every triangle (including tyre tread).
export function depthGeometry(geometries){
  let vertices=0,count=0
  for(const g of geometries){
    vertices+=g.attributes.position.count
    count+=g.index?.count??g.attributes.position.count
  }
  const coords=new Float32Array(vertices*3),bits=new Uint32Array(coords.buffer)
  const triangles=new Uint32Array(count),remap=new Uint32Array(vertices)
  const size=2**Math.ceil(Math.log2(Math.max(4,vertices*2)))
  const slots=new Int32Array(size).fill(-1)
  let n=0,k=0
  for(const g of geometries){
    const a=g.attributes.position
    for(let i=0;i<a.count;i++){
      const p=3*n
      coords[p]=a.getX(i);coords[p+1]=a.getY(i);coords[p+2]=a.getZ(i)
      const x=bits[p],y=bits[p+1],z=bits[p+2]
      let h=Math.imul(x,73856093)^Math.imul(y,19349663)^Math.imul(z,83492791)
      h=(h^(h>>>16))&(size-1)
      while(slots[h]>=0){
        const j=slots[h]*3
        if(x===bits[j]&&y===bits[j+1]&&z===bits[j+2])break
        h=(h+1)&(size-1)
      }
      if(slots[h]<0)slots[h]=n++
      remap[i]=slots[h]
    }
    if(g.index){
      for(const i of g.index.array)triangles[k++]=remap[i]
    }else{
      for(let i=0;i<a.count;i++)triangles[k++]=remap[i]
    }
  }
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new BufferAttribute(coords.slice(0,n*3),3))
  geometry.setIndex(new BufferAttribute(n<65535?new Uint16Array(triangles):triangles,1))
  geometry.computeBoundingSphere()
  return geometry
}

// Keep the physical caster separate from each camera's presentation. No
// colour material swaps per frame, and a hidden mirror or transparent body
// in an analysis view cannot alter a subsequent shadow.
export function vehicleDepth(stage,material){
  const cache=new Map(),moving=new Set(stage.animated)
  function meshFor(parts){
    if(parts.length===1)return parts[0].geometry
    const id=parts.map(p=>p.geometry.id).join('/')
    if(!cache.has(id))cache.set(id,depthGeometry(parts.map(p=>p.geometry)))
    return cache.get(id)
  }
  function build(root){
    if(!root)return null
    const scene=new Scene()
    scene.matrixWorldAutoUpdate=false
    // Only group rigid siblings with identical local matrices. Independently
    // animated parts may happen to share a pose at rest.
    root.traverse(parent=>{
      if(root===stage.hero&&stage.alternate){
        for(let p=parent;p;p=p.parent)if(p===stage.alternate)return
      }
      const groups=[]
      for(const child of parent.children){
        if(!child.isMesh||child.userData.noShadow||child.material.transparent||child.material.name==='Joint')continue
        const group=!moving.has(child)&&groups.find(([p])=>!moving.has(p)&&p.matrix.equals(child.matrix))
        if(group)group.push(child)
        else groups.push([child])
      }
      for(const parts of groups){
        const mesh=new Mesh(meshFor(parts),material)
        mesh.matrixWorld=parts[0].matrixWorld
        mesh.matrixAutoUpdate=mesh.matrixWorldAutoUpdate=false
        scene.add(mesh)
      }
    })
    return scene
  }
  const base=build(stage.hero),other=build(stage.alternate),traffic=build(stage.traffic)
  return {
    select(oncoming){return oncoming?traffic:stage.alternate?.visible?other:base},
    dispose(){for(const g of cache.values())g.dispose();cache.clear()}
  }
}
