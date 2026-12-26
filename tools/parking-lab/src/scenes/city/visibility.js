import * as T from 'three'

// The bounding sphere of an instanced batch can cover a whole intersection.
// Keep off-camera shadow casters without drawing them into the first lens.
// A separate output stream matters here. Three caches the uploaded buffers
// for the shadow draw through the next projection, even if their CPU arrays
// change in between. Only the per-instance data needs a second buffer.
function stream(source){
  const geometry=source.geometry,state=geometry.attributes.trafficState
  let mesh=geometry
  if(state){
    mesh=new T.BufferGeometry()
    mesh.setIndex(geometry.index)
    for(const [name,attr] of Object.entries(geometry.attributes))
      mesh.setAttribute(name,attr===state?state.clone():attr)
  }
  const draw=new T.InstancedMesh(mesh,source.material,source.instanceMatrix.count)
  draw.name=source.name+' (view)'
  draw.frustumCulled=false
  draw.matrixAutoUpdate=false
  draw.receiveShadow=source.receiveShadow
  // Shadows run first. Only the prefix of the same buffer is visible in
  // colour, so neither draw needs the matrix of an unrelated instance.
  draw.onBeforeRender=()=>{draw.count=draw.userData.lensCount}
  draw.instanceMatrix.setUsage(T.DynamicDrawUsage)
  draw.instanceColor=source.instanceColor?.clone()??null
  if(source.morphTexture){
    const {data,width,height}=source.morphTexture.image
    draw.morphTexture=new T.DataTexture(new Float32Array(data.length),width,height,T.RedFormat,T.FloatType)
  }
  draw.visible=false
  source.parent.add(draw)
  return draw
}
function gather(dst,src,order,n){
  if(!dst)return
  const size=dst.itemSize
  for(let i=0;i<n;i++){
    const from=order[i]*size
    for(let k=0;k<size;k++)dst.array[i*size+k]=src.array[from+k]
  }
  dst.clearUpdateRanges()
  dst.addUpdateRange(0,n*size)
  dst.needsUpdate=true
}
export function cityVisibility(streets,vehicles){
  const clip=new T.Matrix4(),local=new T.Matrix4(),model=new T.Matrix4()
  const frustum=new T.Frustum(),sphere=new T.Sphere()
  const sunClip=new T.Matrix4(),lit=new T.Frustum()
  // A mirror, the bonnet and the windscreen can all be queued on the GPU
  // at once. Reuse a small set of instance buffers by pass number so a
  // later projection never has to wait to overwrite an earlier one.
  const actors=streets.userData.cityBatches??new Set(),changed=[],views=[]
  let streams,shadowPass,onlySun
  let order=new Uint32Array(160)
  streets.traverse(o=>{if(o.isInstancedMesh)actors.add(o)})
  function limit(o){
    if(!o.visible||!o.count)return
    const {geometry,instanceMatrix,count}=o
    if(count>order.length)order=new Uint32Array(count)
    if(!geometry.boundingSphere)geometry.computeBoundingSphere()
    o.updateWorldMatrix(true,false)
    frustum.setFromProjectionMatrix(local.multiplyMatrices(clip,o.matrixWorld))
    const cast=shadowPass&&o.castShadow
    if(cast&&onlySun)lit.setFromProjectionMatrix(local.multiplyMatrices(sunClip,o.matrixWorld))
    let n=0,tail=count
    for(let i=0;i<count;i++){
      model.fromArray(instanceMatrix.array,i*16)
      sphere.copy(geometry.boundingSphere).applyMatrix4(model)
      sphere.radius+=.15
      if(frustum.intersectsSphere(sphere))order[n++]=i
      else if(cast&&(!onlySun||lit.intersectsSphere(sphere)))order[--tail]=i
    }
    if(n===count)return
    o.visible=false
    changed.push(o)
    const total=n+count-tail
    if(!total)return
    if(tail<count)order.copyWithin(n,tail,count)
    let draw=streams.get(o)
    if(!draw){draw=stream(o);streams.set(o,draw)}
    draw.matrix.copy(o.matrix)
    draw.matrixWorldNeedsUpdate=true
    draw.castShadow=cast
    draw.userData.lensCount=n
    draw.count=total
    draw.visible=true
    gather(draw.instanceMatrix,instanceMatrix,order,total)
    gather(draw.instanceColor,o.instanceColor,order,total)
    // Three indexes morph weights by gl_InstanceID. After compaction each
    // pedestrian must still have their own gait and seated/standing pose.
    if(o.morphTexture){
      const {data,width}=o.morphTexture.image
      const copy=draw.morphTexture.image.data
      for(let i=0;i<total;i++){
        const from=order[i]*width
        for(let j=0;j<width;j++)copy[i*width+j]=data[from+j]
      }
      draw.morphTexture.needsUpdate=true
    }
    gather(draw.geometry.attributes.trafficState,geometry.attributes.trafficState,order,total)
  }
  function end(){
    for(const o of changed){
      o.visible=true
      const draw=streams.get(o)
      if(draw)draw.visible=false
    }
    changed.length=0
  }
  return {
    begin(camera,pass=0,withShadows=false,sun=null){
      shadowPass=withShadows
      // If headlamps also cast shadows the union must cover their individual
      // projectors, so keep the whole caster set in that case.
      onlySun=shadowPass&&sun
      if(onlySun){
        sun.updateWorldMatrix(true,false)
        sun.target.updateWorldMatrix(true,false)
        sun.shadow.updateMatrices(sun)
        const view=sun.shadow.camera
        sunClip.multiplyMatrices(view.projectionMatrix,view.matrixWorldInverse)
      }
      streams=views[pass]??=new Map()
      if(!camera.parent&&camera.matrixWorldAutoUpdate)camera.updateMatrixWorld()
      clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
      for(const o of actors)limit(o)
      for(const o of vehicles)limit(o)
    },
    end,
    dispose(){
      end()
      for(const view of views)for(const [source,draw] of view??[]){
        draw.removeFromParent()
        draw.dispose()
        if(draw.geometry!==source.geometry)draw.geometry.dispose()
      }
      views.length=0
      streams=null
    }
  }
}
