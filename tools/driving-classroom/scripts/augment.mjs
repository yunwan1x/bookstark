// Keep collision-checked door and mirror topology byte-for-byte unchanged.
// Only an approaching close-up of a background hatch needs these trim parts.
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import fs from 'node:fs'
import {production} from './dirs.mjs'
import {save,group} from './scene/kit.mjs'
const load=async folder=>{
  const b=fs.readFileSync(production+'/'+folder+'/vehicles.glb')
  return (await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'')).scene
}
const base=await load('mobile'),source=await load('mobile-close')
const set=group(base.children[0],'HatchFinish')
const lookup=['Enamel','Grille','Tail','Chrome']
for(const name of lookup){
  const part=source.getObjectByName('Golf_'+name).clone()
  part.material=base.getObjectByName('Golf_'+name).material
  part.name='HatchFinish_'+name
  set.add(part)
}
const dest=production+'/mobile-display/vehicles.glb'
await save(base,dest)
const actual=await load('mobile-display')
for(const n of lookup){
  const original=base.getObjectByName('Golf_'+n).geometry
  const current=actual.getObjectByName('Golf_'+n).geometry
  if(!actual.getObjectByName('HatchFinish_'+n))throw Error('Missing surface '+n)
  for(const key of ['index','position','normal']){
    const array=g=>(key==='index'?g.index:g.attributes[key]).array
    const bytes=g=>{const a=array(g);return Buffer.from(a.buffer,a.byteOffset,a.byteLength)}
    if(!bytes(original).equals(bytes(current)))throw Error('Scene pack changed '+n+'/'+key)
  }
  console.log('Checked original',n,original.index.count/3,'faces')
}
