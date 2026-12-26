import {GLTFLoader} from '../../vendor-local/examples/jsm/loaders/GLTFLoader.js'
import {readCityModel,releaseModels} from '../scenes/city/city-assets.js'
import {driverActor} from './driver.js'

export async function loadDriver(key,signal,vest=false){
  const packet=document.querySelector('script[data-driver-model="'+key+'"]')
  const bytes=await readCityModel(packet,signal)
  if(signal.aborted)return null
  const asset=await new GLTFLoader().parseAsync(bytes,'')
  const dispose=()=>releaseModels([asset])
  if(signal.aborted){dispose();return null}
  try{return {...driverActor(asset.scene,vest),key,dispose}}
  catch(error){dispose();throw error}
}
