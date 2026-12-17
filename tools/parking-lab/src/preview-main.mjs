// Preview only. Feed the offline build's exact binary packets through the
// existing registration path before the normal app selects a saved car.
import {registerMesh} from './vehicles/mod-mesh.js'
import {expandMesh} from './vehicles/mesh-packet.mjs'

export async function launchPreview(){
  const packets=Array.from(document.querySelectorAll('script[data-mesh]'))
  if(packets.map(n=>n.dataset.car).sort().join()!=='b17,golf,su7')throw Error('预览车模清单不完整')
  await Promise.all(packets.map(async node=>{
    const {car,mesh,integrity}=node.dataset
    try{
      const response=await fetch(mesh,{integrity})
      if(!response.ok)throw Error('HTTP '+response.status)
      registerMesh(car,expandMesh(new Uint8Array(await response.arrayBuffer())))
    }catch(e){throw Error(car+' 车模加载失败：'+e.message)}
  }))
  await import('./main.js')
}
