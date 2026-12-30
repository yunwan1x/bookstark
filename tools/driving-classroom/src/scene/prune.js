import {Box3,Frustum,Matrix4} from 'three'

// A new timecode can represent the same parked vehicle. Equality is
// intentionally exact, including control positions, independent wheel roll,
// brake lamps and gear. A moving neighbour invalidates this shortcut.
export function unchangedVehicle(a,b){
  return !a.traffic&&!b.traffic&&a.model===b.model&&a.x===b.x&&a.y===b.y&&a.z===b.z&&
    a.yaw===b.yaw&&a.pitch===b.pitch&&a.wheel===b.wheel&&a.speed===b.speed&&
    a.gear===b.gear&&a.brake===b.brake&&a.gas===b.gas&&a.flash===b.flash&&
    a.front.every((v,i)=>v===b.front[i])&&a.roll.every((v,i)=>v===b.roll[i])
}

// Large shallow car meshes poorly fit a sphere. A second conservative box
// test is most useful for tightly framed mirrors and in-cabin shots. Build
// boxes once for the stationary geometry and update only the moving car.
// Restore visibility before ray tests and before the next camera.
export function boundedRender(renderer,scene,stage){
  const staticNodes=[],mobileNodes=[]
  const clip=new Frustum(),vp=new Matrix4(),scratch=new Box3()
  const hidden=[]
  scene.updateMatrixWorld(true)
  scene.matrixWorldAutoUpdate=false
  for(const parent of stage.root.children){
    parent.traverse(obj=>{
      if(!obj.isMesh)return
      const geom=obj.geometry
      if(!geom.boundingBox)geom.computeBoundingBox()
      if(!geom.boundingSphere)geom.computeBoundingSphere()
      if(parent===stage.hero||parent===stage.traffic)mobileNodes.push(obj)
      else staticNodes.push({obj,world:geom.boundingBox.clone().applyMatrix4(obj.matrixWorld)})
    })
  }
  const hide=obj=>{hidden.push(obj);obj.visible=false}
  return function render(camera){
    clip.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    for(const {obj,world} of staticNodes){
      if(obj.visible&&!clip.intersectsBox(world))hide(obj)
    }
    for(const obj of mobileNodes){
      if(!obj.visible)continue
      const bounds=scratch.copy(obj.geometry.boundingBox).applyMatrix4(obj.matrixWorld)
      if(!clip.intersectsBox(bounds))hide(obj)
    }
    try{renderer.render(scene,camera)}
    finally{
      for(const obj of hidden)obj.visible=true
      hidden.length=0
    }
  }
}

// Only a visible patch can show reflected light. Test the bounding box of
// the *curved surface* in its own coordinate frame, not the housing or an
// enclosing sphere. Include a 0.1 mm guard for float matrix uploads.
// This deliberately keeps a lens if even the rim might cross a clip plane.
const lensFrustum=new Frustum(),lensClip=new Matrix4(),lensBounds=new Box3()
export function glassInFrame(surface,vp){
  const geom=surface.geometry
  if(!geom.boundingBox)geom.computeBoundingBox()
  lensFrustum.setFromProjectionMatrix(lensClip.multiplyMatrices(vp,surface.matrixWorld))
  return lensFrustum.intersectsBox(lensBounds.copy(geom.boundingBox).expandByScalar(.0001))
}
