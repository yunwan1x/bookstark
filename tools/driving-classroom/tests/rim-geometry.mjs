import {angles,opening} from '../src/scene/mirror-opening.js'
import assert from 'node:assert/strict'
import {bay} from '../src/courses/bay.js'
import {lensPoint,mirror,aperture} from '../src/model/optics.js'
import {guardedGlass} from '../src/scene/glass-clearance.js'
import {buildStage} from '../src/scene/stage.js'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {vehiclePack,production} from '../scripts/dirs.mjs'
import {readFileSync} from 'node:fs'
async function model(file){
  const b=readFileSync(production+file)
  return (await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'')).scene
}
const stage=buildStage(await model('/'+vehiclePack+'/vehicles.glb'),await model('/mobile/garage.glb'),bay())
for(const side of ['right','left']){
 const lens=guardedGlass(stage,mirror(side))
 const start=performance.now()
 const fast=guardedGlass(stage,mirror(side),true)
 const setup=performance.now()-start
 const bytes=opening(fast)
 const at=i=>(bytes[(i%angles)*2]*256+bytes[(i%angles)*2+1])/65535
 const took=performance.now()-start-setup
 let worst=0,miss=0
 console.log(side,'acceleration + mask',setup,took)
 function visible(x,y){
    if(!aperture(lens,x,y))return false
    const {p,ray}=lensPoint(lens,x,y)
    const ref=lens.clear(p,ray)
    assert.equal(ref,fast.clear(p,ray),'rays disagree')
    const angle=(Math.atan2(.5-y,x-.5)/(Math.PI*2)+1)*angles
    const j=Math.floor(angle)
    const limit=at(j)+(at(j+1)-at(j))*(angle-j)
    const delta=(Math.hypot(x-.5,y-.5)-limit)
    if(ref!==(delta<=0)){miss++;worst=Math.max(worst,Math.abs(delta))}
    return ref
 }
 for(const y of [.1,.25,.4,.5,.65,.75,.9]){
   const steps=[]
   let last=false
   for(let i=0;i<=500;i++){
     const bit=visible(i/500,y)
     if(bit!==last)steps.push(i/500)
     last=bit
   }
   console.log(side,y,steps)
 }
 console.log(side,'3507 casts',Math.round(performance.now()-start),{miss,worst})
}
