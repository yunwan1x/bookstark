import {Box3,Frustum,Matrix4} from 'three'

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
      if(parent===stage.hero)mobileNodes.push(obj)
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
