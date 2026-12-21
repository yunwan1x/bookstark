import {BufferAttribute,BufferGeometry,DynamicDrawUsage,Frustum,Matrix4} from 'three'

// The cabin and exterior shell span most of the vehicle. Their bounding
// spheres intersect even narrow mirror views. Work in car space so that
// moving the car doesn't rebuild the list.
// Keep a generous margin for shader precision and MSAA at the clip planes.
const margin=.025
function contained(planes,old,radius){
  if(!old)return false
  for(let i=0;i<6;i++){
    const a=planes[i],b=old[i]
    // For every vertex v: |(n1-n0).v + d1-d0| <= |dn| R + |dd|.
    if(!(a.normal.distanceTo(b.normal)*radius+Math.abs(a.constant-b.constant)<margin*.5))return false
  }
  return true
}

// Only remove triangles with all three corners outside the SAME half
// space. A triangle crossing the view can have three off-screen vertices.
export function clipIndices(planes,xyz,indices,codes,out,surface){
  codes.fill(0)
  for(let j=0;j<6;j++){
    const {normal:{x,y,z},constant}=planes[j],bit=1<<j,cut=-constant-margin
    for(let i=0,k=0;i<codes.length;i++,k+=3)
      if(x*xyz[k]+y*xyz[k+1]+z*xyz[k+2]<cut)codes[i]|=bit
  }
  // The exterior shader can deform tyre vertices, brake brackets and
  // cast lettering. Always retain triangles touching those surfaces.
  if(surface)for(let i=0;i<codes.length;i++){
    const v=surface[i]
    if(v===6||v===16||v===20||v===22)codes[i]=0
  }
  let n=0
  for(let i=0;i<indices.length;i+=3){
    const a=indices[i],b=indices[i+1],c=indices[i+2]
    if(codes[a]&codes[b]&codes[c])continue
    out[n++]=a;out[n++]=b;out[n++]=c
  }
  return n
}

export function cabinFrustum(mesh,exterior=false){
  const source=mesh?.geometry,pos=source?.attributes.position,index=source?.index
  const surface=exterior&&source?.attributes.surface
  const fixed=exterior?surface?.itemSize===1&&!surface.isInterleavedBufferAttribute:source?.attributes.stitchLength
  const eligible=index&&fixed&&pos?.itemSize===3&&
    !pos.isInterleavedBufferAttribute&&!source.groups.length&&index.count>30000&&
    source.drawRange.start===0&&source.drawRange.count>=index.count
  const frustum=new Frustum(),matrix=new Matrix4(),views=new Map()
  let codes,radius
  function geometryFor(key,camera){
    mesh.updateWorldMatrix(true,false)
    matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(mesh.matrixWorld)
    const {planes}=frustum.setFromProjectionMatrix(matrix)
    let view=views.get(key)
    if(!view){
      if(!source.boundingSphere)source.computeBoundingSphere()
      radius=source.boundingSphere.radius+source.boundingSphere.center.length()
      view={planes:new Frustum().copy(frustum).planes}
      views.set(key,view)
      return source
    }
    if(!contained(planes,view.planes,radius)){
      // Sweep the full mesh during a head turn. Build once the eye settles.
      for(let i=0;i<6;i++)view.planes[i].copy(planes[i])
      view.ready=false
      return source
    }
    if(!view.ready){
      if(!view.geometry){
        const g=view.geometry=new BufferGeometry()
        for(const [name,attr] of Object.entries(source.attributes))g.setAttribute(name,attr)
        g.boundingSphere=source.boundingSphere.clone()
        g.setIndex(new BufferAttribute(new index.array.constructor(index.count),1).setUsage(DynamicDrawUsage))
      }
      codes??=new Uint8Array(pos.count)
      const g=view.geometry
      const count=clipIndices(view.planes,pos.array,index.array,codes,g.index.array,surface?.array)
      g.setDrawRange(0,count)
      g.index.clearUpdateRanges()
      if(count)g.index.addUpdateRange(0,count)
      g.index.needsUpdate=true
      view.ready=true
    }
    return view.geometry
  }
  function draw(key,camera,render){
    if(!eligible||mesh.geometry!==source)return render()
    // Write trim colour and depth in one draw. Separately linked shaders
    // can round clip positions differently, so a depth-only copy can
    // reject the visible triangles of its own colour pass as the car moves.
    // Restore the full geometry for picking and measurements.
    mesh.geometry=geometryFor(key,camera)
    try{return render()}finally{
      mesh.geometry=source
    }
  }
  return {draw,dispose(){
    for(const {geometry:g} of views.values())if(g){
      // The source mesh owns the attributes and may survive a scene switch.
      for(const name of Object.keys(g.attributes))g.deleteAttribute(name)
      g.dispose()
    }
    views.clear()
  }}
}
