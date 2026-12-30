// Derive the grazing ray of the forward sightline on the distributed car.
// Only vertices on the upper envelope of each section can be limiting.
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {readFileSync,writeFileSync} from 'node:fs'
import {buildStage} from '../src/scene/stage.js'
import {bay} from '../src/courses/bay.js'
import {seat} from '../src/model/optics.js'
async function asset(key){
  const file=readFileSync(new URL('../assets/'+key+'.glb',import.meta.url))
  return (await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength),'')).scene
}
const {hero}=buildStage(await asset('vehicles'),await asset('garage'),bay())
hero.position.set(0,0,0);hero.rotation.set(0,0,0);hero.updateMatrixWorld(true)
const rows=Array.from({length:15},()=>[])
hero.traverseVisible(o=>{
  if(!o.isMesh||o.material.transparent||/MirrorSurface|Glazing/.test(o.name))return
  const position=o.geometry.getAttribute('position')
  const points=Array.from({length:position.count},(_,j)=>new T.Vector3().fromBufferAttribute(position,j).applyMatrix4(o.matrixWorld))
  function edge(a,b){
    if(a.x>b.x)[a,b]=[b,a]
    if(a.x===b.x||a.x>-.29||b.x<-.44)return
    for(let j=0;j<=14;j++){
      const x=seat[0]+(j-7)*.01
      if(x<a.x||x>b.x)continue
      const t=(x-a.x)/(b.x-a.x)
      const y=a.y+t*(b.y-a.y),z=a.z+t*(b.z-a.z)
      if(y>.48&&y<1.113&&z< -1.61&&z>=-3.61)rows[j].push([y,z])
    }
  }
  const idx=o.geometry.index?.array??Array.from(points.keys())
  for(let k=0;k<idx.length;k+=3){
    const a=points[idx[k]],b=points[idx[k+1]],c=points[idx[k+2]]
    edge(a,b);edge(b,c);edge(c,a)
  }
})
const apron=rows.map(line=>{
  const visible=new Set()
  for(const z of [-.07,0,.08])for(let j=-6;j<=8;j++){
    const p=seat[1]+j*.01
    const slope=([y,d])=>(p-y)/(seat[2]+z-d)
    const best=line.reduce((a,b)=>slope(a)<slope(b)?a:b)
    visible.add(best)
  }
  return [...visible].map(p=>p.map(v=>+v.toFixed(6)))
})
console.log(apron.map(a=>a.length),apron[7])
writeFileSync(new URL('../src/model/cowl.js',import.meta.url),
  '// Forward sections in metres from scripts/cowl.mjs. One per centimetre of lateral eye travel.\n'+
  'const edge='+JSON.stringify(apron)+'\n'+
  'export function grazingSlope([x,y,z]){\n'+
  '  const row=edge[Math.max(0,Math.min(14,Math.round((x+.433)*100)))]\n'+
  '  return Math.min(...row.map(([height,depth])=>(y-height)/(z-depth)))\n}\n')
