import {TextureLoader} from 'three'
import {GLTFLoader} from '../../vendor-local/examples/jsm/loaders/GLTFLoader.js'

// BookStark allows embedded GLB images via img-src blob:. Three's default
// ImageBitmapLoader fetches the temporary object URL via connect-src, which
// the online frame blocks. Use Three's native image path for this parser
// only. GLTFLoader still owns the URL, UV orientation, samplers and sRGB.
export function embeddedModelLoader(manager){
  const loader=new GLTFLoader(manager)
  loader.register(parser=>{
    if(parser.textureLoader.isImageBitmapLoader&&globalThis.document?.createElementNS){
      parser.textureLoader=new TextureLoader(parser.options.manager)
        .setCrossOrigin(parser.options.crossOrigin)
        .setRequestHeader(parser.options.requestHeader)
    }
    return {name:'ParkingEmbeddedImages'}
  })
  return loader
}
