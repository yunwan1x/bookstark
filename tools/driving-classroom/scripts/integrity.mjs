import {createHash} from 'node:crypto'
import path from 'node:path'
import fs from 'node:fs'
import {production,soundFile} from './dirs.mjs'
function digest(file){
  return createHash('sha256').update(fs.readFileSync(file)).digest('hex')
}
export function fingerprint(id){
  const folder=path.join(production,id)
  return {shot:digest(path.join(folder,'shot.glb')),poses:digest(path.join(folder,'frames.json'))}
}
export function verifyTakes(assembly,recordId){
  if(!assembly)return
  if(assembly.course!==recordId)throw Error('Wrong lesson in shot list')
  for(const [take,src] of Object.entries(assembly.sources)){
    if(!/^[a-z][a-z0-9-]+$/.test(take))throw Error('Invalid shot list')
    const current=fingerprint(take)
    if(src.shot!==current.shot||src.poses!==current.poses)throw Error('Shot changed after assembly: '+take)
  }
}
export function mediaFor(id,selected=process.env.CLASSROOM_PREVIEW){
  if(process.env.CLASSROOM_LIVE_ONLY==='1')return null
  if(selected&&!/^[a-z0-9-]+$/.test(selected))throw Error('Invalid film selection')
  const manifest=selected?path.join(production,selected+'.media.json'):path.join(production,id,'media.json')
  if(!selected&&!fs.existsSync(manifest))return null
  const clip=JSON.parse(fs.readFileSync(manifest,'utf8'))
  if(selected&&(clip.file!==selected+'.webm'||!clip.inputs))throw Error('Unverified selected clip')
  if(!clip.inputs){console.warn('Leaving out an older, unverified film for '+id);return null}
  if(clip.audio&&clip.audio.original!==digest(soundFile(id+'.mp3')))throw Error('Narration changed after muxing '+id)
  verifyTakes(clip.assembly,id)
  const inputs=fingerprint(id)
  for(const key of ['shot','poses']){
    if(inputs[key]!==clip.inputs[key])throw Error(id+' clip and current '+key+' do not match, re-encode after rendering')
  }
  if(!/^[a-zA-Z0-9._-]+$/.test(clip.file))throw Error('Invalid media name')
  if(clip.sha256!==digest(path.join(production,clip.file)))throw Error(id+' film failed integrity check')
  // Include the projection from the actual take used in each mirror
  // cut. A missing point explicitly means the target was occluded.
  const lookup={}
  const mirrorFrames={}
  for(let i=clip.first;i<=clip.last;i++){
    const shot=clip.cuts.findLast(([start])=>start<=i)?.[1]
    if(!['left','center','right'].includes(shot))continue
    const source=clip.assembly?.ranges.find(r=>i>=r.start&&i<=r.end)?.src??id
    lookup[source]??=JSON.parse(fs.readFileSync(path.join(production,source,'frames.json'))).frames
    const f=lookup[source][i]
    if(f.i!==i||f.shot!==shot)throw Error('Mirror cut mismatch at '+i)
    mirrorFrames[i]=f.vis[shot]?.crop??null
  }
  return {...clip,mirrorFrames}
}
export const sealClip=(id,file)=>({inputs:fingerprint(id),sha256:digest(path.join(production,file))})
