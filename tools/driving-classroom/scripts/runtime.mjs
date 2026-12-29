// A fresh checkout can run both lessons without the production workspace,
// Blender, original audio takes, or any external resource requests.
import fs from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {tool,out,write} from './dirs.mjs'
import {mediaFor} from './integrity.mjs'
const library=path.join(tool,'assets')
const manifest=path.join(library,'lessons.json')
const sha=file=>createHash('sha256').update(fs.readFileSync(file)).digest('hex')
const valid=name=>/^[a-zA-Z0-9_-]+\.(?:webm|glb|jpg|png|mp3|avif|webp)$/.test(name)

export function restore(media){
  const {files,clip}=JSON.parse(fs.readFileSync(manifest,'utf8'))
  if(clip&&files[clip.file]!==clip.sha256)throw Error('Lesson media digest mismatch')
  const names=Object.keys(files)
  for(const name of names){
    if(!valid(name))throw Error('Bad file name')
    const file=path.join(library,name)
    if(sha(file)!==files[name])throw Error('Invalid bundled asset: '+name)
    if(name!==clip?.file||process.env.CLASSROOM_LIVE_ONLY!=='1')
      fs.copyFileSync(file,path.join(media,name))
  }
  const live=process.env.CLASSROOM_LIVE_ONLY==='1'
  return {clip:live?null:clip,expected:names.filter(k=>!live||k!==clip?.file)}
}

// Opt-in production step. Revalidate the original takes and clip before
// copying the distributable derivatives. Never archive private voice IDs.
if(process.argv.includes('--retain')){
  if(!process.env.CLASSROOM_PREVIEW)throw Error('Select the validated cut with CLASSROOM_PREVIEW')
  const clip=mediaFor('bay')
  const files={}
  const dir=path.join(out,'media')
  for(const name of fs.readdirSync(dir).sort()){
    if(!valid(name)||name.endsWith('.webm')&&name!==clip.file)throw Error('Unexpected file '+name)
    const file=path.join(dir,name)
    files[name]=sha(file)
    fs.copyFileSync(file,path.join(library,name))
  }
  if(files[clip.file]!==clip.sha256)throw Error('Build selected clip before retaining')
  write(manifest,JSON.stringify({files,clip},null,2)+'\n')
}
