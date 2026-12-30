// A fresh checkout can run the complete set without the production workspace,
// Blender, original audio takes, or any external resource requests.
import fs from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {tool,out,write} from './dirs.mjs'
import {mediaFor} from './integrity.mjs'
import {signatures,verifyFilm,collectFilms} from './reels.mjs'
const library=path.join(tool,'assets')
const manifest=path.join(library,'lessons.json')
const sha=file=>createHash('sha256').update(fs.readFileSync(file)).digest('hex')
const valid=name=>/^[a-zA-Z0-9_-]+\.(?:webm|glb|jpg|png|mp3|avif|webp)$/.test(name)

export function restore(media){
  const {files,clip,reels={}}=JSON.parse(fs.readFileSync(manifest,'utf8'))
  if(clip&&files[clip.file]!==clip.sha256)throw Error('Lesson media digest mismatch')
  const live=process.env.CLASSROOM_LIVE_ONLY==='1'
  const names=Object.keys(files).filter(k=>!live||!k.endsWith('.webm'))
  if(!live)for(const [id,film] of Object.entries({bay:clip,...reels})){
    if(film?.audio&&files[id+'.mp3']!==film.audio.original)throw Error('Narration mismatch for '+id)
  }
  if(!live&&Object.keys(reels).length){
    const keys=signatures(files)
    for(const [id,film] of Object.entries(reels))verifyFilm(id,film,keys[id],files[film.file])
  }
  for(const name of names){
    if(!valid(name))throw Error('Bad file name')
    const file=path.join(library,name)
    if(sha(file)!==files[name])throw Error('Invalid bundled asset: '+name)
    fs.copyFileSync(file,path.join(media,name))
  }
  return {clip:live?null:clip,expected:names,reels:live?{}:reels}
}

// Opt-in production step. Revalidate the original takes and clip before
// copying the distributable derivatives. Never archive private voice IDs.
if(process.argv.includes('--retain')){
  if(!process.env.CLASSROOM_PREVIEW)throw Error('Select the validated cut with CLASSROOM_PREVIEW')
  const clip=mediaFor('bay')
  const files={}
  const dir=path.join(out,'media')
  if(!clip)throw Error('Retain requires the selected master')
  const reels=collectFilms(dir,fs.readdirSync(dir))
  const movies=[clip,...Object.values(reels)].map(c=>c.file)
  const names=fs.readdirSync(dir).sort()
  for(const name of names){
    if(!valid(name)||name.endsWith('.webm')&&!movies.includes(name))throw Error('Unexpected file '+name)
    const file=path.join(dir,name)
    files[name]=sha(file)
  }
  if(files[clip.file]!==clip.sha256)throw Error('Build selected clip before retaining')
  for(const name of names)fs.copyFileSync(path.join(dir,name),path.join(library,name))
  write(manifest,JSON.stringify({files,clip,reels},null,2)+'\n')
}
