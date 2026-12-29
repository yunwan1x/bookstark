// Assemble a matched shot sequence from the early cut and its additional
// seven steering close-ups. Never duplicate or interpolate missing frames.
import {reviews,production,write} from './dirs.mjs'
import fs from 'node:fs'
import path from 'node:path'
const pilot=JSON.parse(fs.readFileSync(production+'/pilot/frames.json'))
const updated=JSON.parse(fs.readFileSync(production+'/bay/frames.json'))
const folder=reviews+'/05/pilot-cut'
fs.mkdirSync(folder,{recursive:true})
const manifest=[]
for(let i=159;i<=602;i++){
  const before=pilot.frames[i],after=updated.frames[i]
  const check=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
  for(const k of ['x','z','wheel','s','yaw','roll','gear','front']){
    if(!check(before[k],after[k]))throw Error('Different motion at '+i+' '+k)
  }
  const suffix='-'+String(i).padStart(4,'0')+'.png'
  const replacement=before.shot!==after.shot
  const filename=replacement?'05/patch/'+after.shot+suffix:'01/pilot/film'+suffix
  const src=path.join(reviews,filename),dst=path.join(folder,'film'+suffix)
  if(!fs.existsSync(src))throw Error('Missing '+filename)
  if(!fs.existsSync(dst))fs.linkSync(src,dst)
  if(fs.statSync(dst).ino!==fs.statSync(src).ino)throw Error('Mismatched file '+dst)
  manifest.push({i,shot:after.shot,file:filename,replacement})
}
write(folder+'/sources.json',JSON.stringify(manifest,null,2))
console.log('pilot',manifest.length,'camera replacements',manifest.filter(f=>f.replacement).length)
