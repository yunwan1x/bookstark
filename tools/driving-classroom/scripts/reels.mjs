// The camera film and the interactive pose must come from the same
// recording. Screen layout, voice tracks and the player are independent.
import {createHash} from 'node:crypto'
import {existsSync,readFileSync,readdirSync,copyFileSync} from 'node:fs'
import {join} from 'node:path'
import {tool,production} from './dirs.mjs'
import {courses,openCourse} from '../src/courses/catalog.js'
import {shotFor} from '../src/scene/cameras.js'
import {FPS} from '../src/model/vehicle.js'

export const sha=value=>createHash('sha256').update(value).digest('hex')
export const hashFile=file=>sha(readFileSync(file))
const read=file=>JSON.parse(readFileSync(file,'utf8'))
const visuals=name=>/\.(?:glb|png|jpg|webp|avif)$/.test(name)
export const courseIds=courses.map(c=>c.id).filter(id=>id!=='bay')
export function assetHashes(media,names){
  return Object.fromEntries(names.filter(visuals).map(f=>[f,hashFile(join(media,f))]))
}
export function signatures(files,root=tool){
  const data=Object.keys(files).filter(visuals).sort().map(name=>[name,files[name]])
  for(const dir of ['src/scene','src/model']){
    for(const name of readdirSync(join(root,dir)).filter(f=>f.endsWith('.js')).sort()){
      data.push([dir+'/'+name,hashFile(join(root,dir,name))])
    }
  }
  const common=sha(JSON.stringify(data))
  return Object.fromEntries(courseIds.map(id=>[id,sha(common+hashFile(join(root,'src/courses',id+'.js')))]))
}
export function frameMap(id){
  const {record}=openCourse(id)
  const cuts=[]
  const hash=createHash('sha256')
  hash.update(JSON.stringify([record.car,record.objects,record.glass]))
  for(const frame of record.frames){
    const shot=shotFor(frame)
    if(cuts.at(-1)?.[1]!==shot)cuts.push([frame.i,shot])
    // Include other road users, wheel angles, attitude, signal phases
    // and every camera keyframe. Spatial queries are recomputed live.
    const {gaps,...pose}=frame
    hash.update(JSON.stringify(pose))
  }
  return {record,cuts,poses:hash.digest('hex')}
}
export function verifyFilm(id,clip,signature,digest){
  if(!courseIds.includes(id)||clip?.id!==id||clip.file!==id+'-hd.webm'||
      !clip.sha256||clip.sha256!==digest||clip.render!==signature)
    throw Error('Recording or scene changed for '+id+', capture this lesson again')
  const {record,cuts,poses}=frameMap(id)
  if(clip.poses!==poses||JSON.stringify(cuts)!==JSON.stringify(clip.cuts)||
     clip.width!==1920||clip.height!==1080||clip.fps!==FPS||clip.first!==0||
     clip.last!==record.last||clip.frames!==record.frames.length)
    throw Error('Outdated movie timeline for '+id)
}
export function reelDirectory(name){
  if(!/^[a-z][a-z0-9-]*$/.test(name||''))throw Error('Specify a recording group')
  return join(production,'reels',name)
}
export function collectFilms(media,expected){
  const name=process.env.CLASSROOM_REELS
  if(!name||process.env.CLASSROOM_LIVE_ONLY==='1')return {}
  const folder=reelDirectory(name)
  const keys=signatures(assetHashes(media,expected))
  const ids=process.env.CLASSROOM_REEL_IDS?.split(',')||courseIds.filter(id=>existsSync(join(folder,id+'.json')))
  if(!ids.length||new Set(ids).size!==ids.length||ids.some(id=>!courseIds.includes(id)))
    throw Error('Invalid lesson list for '+name)
  const items={}
  for(const id of ids){
    const {clip}=read(join(folder,id+'.json'))
    const file=join(folder,id+'-hd.webm')
    verifyFilm(id,clip,keys[id],hashFile(file))
    if(clip.audio&&clip.audio.original!==hashFile(join(media,id+'.mp3')))throw Error('Changed soundtrack for '+id)
    copyFileSync(file,join(media,clip.file))
    items[id]=clip
    expected.push(clip.file)
  }
  return items
}
