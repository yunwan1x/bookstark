// Test visible line strokes separately from a visible mathematical vertex.
import {bay} from '../src/courses/bay.js'
import {recognition,findClearFrame} from '../src/model/recognition.js'
import {reflectedGoal,mirror} from '../src/model/optics.js'
import {guardedGlass} from '../src/scene/glass-clearance.js'
import {buildStage} from '../src/scene/stage.js'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {production} from '../scripts/dirs.mjs'
import fs from 'node:fs'
import assert from 'node:assert/strict'
async function model(id){
  const b=fs.readFileSync(production+'/mobile/'+id+'.glb')
  return (await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'')).scene
}
const stage=buildStage(await model('vehicles'),await model('garage'),bay())
for(const [tag,options,expected] of [
  ['calibrated',{},'full'],['inward',{mirrorYaw:-6},'hidden'],
  ['offset',{startX:.25,startZ:.20},'hidden'],
  ['cropped',{startX:.24,startZ:.19,mirrorPitch:5,mirrorYaw:6},'partial'],
  ['raised',{eyeY:.08}],['out',{mirrorYaw:6}],['low',{eyeY:-.06}],['raisedGlass',{mirrorPitch:5}],
  ['lowerGlass',{mirrorPitch:-5}],['near',{startX:-.25,startZ:-.20}]
]){
  const c=bay(options),g=guardedGlass(stage,mirror('right',options))
  const {look,turn}=c.eventIndex
  const focus=findClearFrame(c,g,264,look,turn)
  const status=recognition(c,c.frames[264],g)
  const witnesses=[{point:c.goal.point},...c.goal.branches.flat().map(([x,z])=>({point:[c.goal.point[0]+x,.003,c.goal.point[2]+z]}))]
  const uv=witnesses.map(goal=>{
    const v=reflectedGoal(c,c.frames[264],g,goal)
    return v?[v.u,v.v].map(t=>Math.round(t*10000)/10000):null
  })
  console.log(tag,status,focus,JSON.stringify(uv))
  if(expected)assert.equal(status,expected)
  if(tag==='calibrated')assert.equal(focus,264)
  for(const d of [-2,0,2])if(focus!=null)assert.equal(recognition(c,c.frames[focus+d],g),'full')
}
