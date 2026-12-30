import {courses} from '../src/courses/catalog.js'
import {cityMaps} from '../src/scene/city-assets.js'
import {restore} from './runtime.mjs'
import {collectFilms,signatures,assetHashes} from './reels.mjs'
import {build} from 'esbuild'
import {mediaFor} from './integrity.mjs'
import {out,tool,production,soundFile,vehiclePack,write} from './dirs.mjs'
import fs from 'node:fs'
import path from 'node:path'
import {execFileSync} from 'node:child_process'
const license=fs.readFileSync(path.join(tool,'node_modules/three/LICENSE'),'utf8')
const media=path.join(out,'media')
fs.mkdirSync(media,{recursive:true})
function productionFiles(){
  const body=process.env.CLASSROOM_STANDARD==='1'?'mobile':vehiclePack
  fs.copyFileSync(production+'/'+body+'/vehicles.glb',media+'/vehicles.glb')
  fs.copyFileSync(production+'/mobile-props/garage.glb',media+'/garage.glb')
  for(const k of ['probe','ground','Floor','Concrete','Wall']){
    const src=k[0]===k[0].toLowerCase()?production+'/maps/'+k+'.png':tool+'/../parking-lab/assets/textures/'+k.toLowerCase()+'.png'
    const file=media+'/'+k+'.jpg'
    if(fs.existsSync(file)&&fs.statSync(file).mtime>fs.statSync(src).mtime)continue
    execFileSync('ffmpeg',['-v','error','-threads','1','-i',src,'-filter_threads','1','-vf',k==='probe'||k==='ground'?'null':'scale=640:-2','-q:v','2','-threads','1','-y',file])
  }
  const clip=mediaFor('bay')
  const fields=['hatch.png','door.png','upper.png','boot.png']
  for(const k of fields)fs.copyFileSync(path.join(production,'mobile-close',k),path.join(media,k))
  const pack=['bay.mp3','bay-adjusted.mp3','posts.mp3']
  if(clip)pack.push(clip.file)
  for(const f of pack){
    if(!/^[a-zA-Z0-9._-]+$/.test(f))throw Error('Unexpected media path')
    fs.copyFileSync(f.endsWith('.mp3')?soundFile(f):path.join(production,f),path.join(media,f))
  }
  const expected=['vehicles.glb','garage.glb','probe.jpg','ground.jpg','Floor.jpg','Concrete.jpg','Wall.jpg',...fields,...pack]
  return {clip,expected}
}
const {clip,expected,reels:bundled}=process.env.CLASSROOM_PREVIEW||process.env.CLASSROOM_WORKING==='1'?
  productionFiles():restore(media)
for(const {id} of courses){
  const track=id+'.mp3'
  if(expected.includes(track))continue
  fs.copyFileSync(soundFile(track),path.join(media,track))
  expected.push(track)
}
for(const name of Object.values(cityMaps)){
  if(expected.includes(name))continue
  fs.copyFileSync(path.join(tool,'../parking-lab/assets/textures',name),path.join(media,name))
  expected.push(name)
}
const reels=bundled??collectFilms(media,expected)
const debug=process.argv.includes('--debug')
const stamps=debug?signatures(assetHashes(media,expected)):{}
for(const f of fs.readdirSync(media))if(!expected.includes(f)){
  const dst=path.join(production,'retired',Date.now()+'-'+path.basename(f))
  fs.mkdirSync(path.dirname(dst),{recursive:true})
  fs.renameSync(path.join(media,f),dst)
}
const cfg={entryPoints:['src/main.js'],format:'iife',bundle:true,legalComments:'none',target:'es2021',minify:true,write:false,define:{__THREE_LICENSE__:JSON.stringify(license),__CLIP__:JSON.stringify(clip),__REELS__:JSON.stringify(reels),__DEBUG__:JSON.stringify(debug),__SIGNATURES__:JSON.stringify(stamps)}}
const js=(await build(cfg)).outputFiles[0].text
const css=fs.readFileSync('src/ui/style.css','utf8')
const html=fs.readFileSync('src/index.html','utf8').replace('/*STYLE*/',()=>css).replace('/*PROGRAM*/',()=>js)
write(out+'/index.html',html)
const notice=fs.readFileSync('docs/ATTRIBUTION.md','utf8')+'\n\n'+license
write(out+'/NOTICE.txt',notice)
write(out+'/tool.json',JSON.stringify({title:'驾驶技巧课堂',entry:'index.html',category:'media',access:'public',version:JSON.parse(fs.readFileSync(path.join(tool,'package.json'))).version,
 description:'从驾驶位、后视镜与车外回看驾驶动作。逐帧分解，比较操作时机对路径和余量的影响。',permissions:{schema:1,read_files:false,save_files:false,socket_tcp:false}},null,2))
console.log(Math.round(html.length/1024)+' KiB player, '+fs.readdirSync(media).length+' media files')
