// Centreline section to support the interior mirror on the actual screen.
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {production} from './dirs.mjs'
import fs from 'node:fs'
const data=fs.readFileSync(production+'/master/vehicles.glb')
const {scene}=await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')
scene.updateMatrixWorld(true)
const groups=['Cabin','Body','Mount_center'].map(n=>scene.getObjectByName(n))
for(const root of groups)root.traverse(o=>{if(o.isMesh)o.material.side=T.DoubleSide})
const ray=new T.Raycaster()
for(const z of [-1.3,-2.49]){
  for(let h=1.215;h<1.421;h+=.005){
    const trace=x=>{
      ray.set(new T.Vector3(x,h,z),new T.Vector3(0,0,-1))
      ray.far=1.28
      return ray.intersectObjects(groups,true).slice(0,7).map(h=>h.object.name+' '+h.point.z.toFixed(4)).join(' / ')
    }
    console.log(h.toFixed(3),trace(.016))
  }
}
