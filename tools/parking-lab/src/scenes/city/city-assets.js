import {GLTFLoader} from '../../../vendor-local/examples/jsm/loaders/GLTFLoader.js'

// Split assets are content-addressed. Reuse a verified response when
// re-entering the city, even on a host with no freshness headers. Keep
// only the digest here so closing the scene can release the actual GLB.
const verified=new WeakMap()

// Packed pages can be opened directly from disk. In the split distribution,
// defer all 3D city downloads until the player selects this trip.
export async function readCityModel(packet,signal){
  const {citySrc,integrity}=packet.dataset
  if(citySrc){
    const cache=integrity&&verified.get(packet)===integrity?'force-cache':'default'
    // A failed or interrupted read must not pin a cached error on retry.
    verified.delete(packet)
    const response=await fetch(citySrc,{integrity,signal,cache})
    if(!response.ok)throw Error('HTTP '+response.status)
    const data=await response.arrayBuffer()
    if(integrity)verified.set(packet,integrity)
    return data
  }
  if(Uint8Array.fromBase64)return Uint8Array.fromBase64(packet.textContent).buffer
  const raw=atob(packet.textContent),bytes=new Uint8Array(raw.length)
  for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i)
  return bytes.buffer
}

export function releaseModels(models){
  const resources=new Set()
  for(const model of Object.values(models)){
    model.scene.traverse(o=>{
      if(o.skeleton)resources.add(o.skeleton)
      if(!o.isMesh)return
      resources.add(o.geometry)
      resources.add(o.material)
      for(const v of Object.values(o.material))if(v?.isTexture)resources.add(v)
    })
  }
  for(const item of resources){
    item.dispose()
    if(item.isTexture)item.image?.close?.()
  }
}

export function loadCityModels(attach,only){
  const controller=new AbortController(),{signal}=controller
  const models={},loader=new GLTFLoader()
  const packets=globalThis.document?.querySelectorAll?.('script[data-city-model]')??[]
  const ready=Promise.all(Array.from(packets,async packet=>{
    const key=packet.dataset.cityModel
    if(only?!only.has(key):key==='worker')return
    try{
      const data=await readCityModel(packet,signal)
      if(signal.aborted)return
      const asset=await loader.parseAsync(data,'')
      if(signal.aborted)releaseModels([asset])
      else models[key]=asset
    }catch(e){
      // Keep the instanced pedestrians and original pavement on failed loads.
      if(!signal.aborted)console.warn('城市模型载入失败',key,e)
    }
  })).then(()=>{if(!signal.aborted)attach(models)})
  return {ready,dispose(){controller.abort();releaseModels(models)}}
}
