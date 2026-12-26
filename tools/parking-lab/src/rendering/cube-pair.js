// CubeCamera.update initialises the six face cameras on the first full
// capture. Reuse those axes and one fixed origin for subsequent batches.
// Pair the expensive street views with the ceiling and ground.
const faces=[0,2,1,3,4,5]
export function capturePair(renderer,scene,camera,start){
  const rt=camera.renderTarget,texture=rt.texture
  const target=renderer.getRenderTarget(),face=renderer.getActiveCubeFace(),level=renderer.getActiveMipmapLevel()
  const mip=texture.generateMipmaps
  camera.updateMatrixWorld()
  try{
    for(let i=start;i<start+2;i++){
      texture.generateMipmaps=mip&&i===5
      renderer.setRenderTarget(rt,faces[i])
      renderer.render(scene,camera.children[faces[i]])
    }
    if(start===4)texture.needsPMREMUpdate=true
  }finally{
    texture.generateMipmaps=mip
    renderer.setRenderTarget(target,face,level)
  }
}
