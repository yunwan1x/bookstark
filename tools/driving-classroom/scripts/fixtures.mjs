// Survey the face of each bumper in the actual mesh before positioning registration plates.
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import fs from 'node:fs'
import {production} from './dirs.mjs'
const bin=fs.readFileSync(production+'/master/vehicles.glb')
const library=(await new GLTFLoader().parseAsync(bin.buffer.slice(bin.byteOffset,bin.byteOffset+bin.byteLength),'')).scene
const ray=new T.Raycaster()
for(const type of ['Body','Golf']){
  const body=library.getObjectByName(type)
  body.traverse(n=>{if(n.isMesh)n.material.side=T.DoubleSide})
  body.updateMatrixWorld(true)
  for(const s of [-1,1]){
    console.log(type,s)
    for(let j=30;j<79;j+=2){
      const y=j/100
      const at=[0,.128,.21,.244].map(x=>{
        ray.set(new T.Vector3(x,y,s*6),new T.Vector3(0,0,-s))
        return ray.intersectObject(body,true).filter(h=>!/(?:Plate|Ink|Black)$/.test(h.object.name)).slice(0,2).map(h=>h.point.z.toFixed(4)+h.object.name.split('_').pop().slice(0,2)).join(' ')
      })
      console.log(y,at.join('  /  '))
    }
  }
}
