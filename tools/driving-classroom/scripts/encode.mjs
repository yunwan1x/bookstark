// Build the locally bundled film, a portable voiced viewing copy and a
// validated source-frame map. Camera changes are read from the shot list.
import fs from 'node:fs'
import {sealClip,verifyTakes} from './integrity.mjs'
import path from 'node:path'
import {execFileSync} from 'node:child_process'
import {home,production,soundFile,write} from './dirs.mjs'

const [course,folder,lo,hi,name,...options]=process.argv.slice(2)
if(!name)throw Error('encode.mjs course folder firstFrame lastFrame clipName [--mp4] [--no-index]')
const first=Number(lo),last=Number(hi),n=last-first+1
const record=JSON.parse(fs.readFileSync(path.join(production,course,'frames.json')))
const src=path.resolve(home,folder)
const input=path.join(src,'film-%04d.png')
const ledger=path.join(src,'takes.json')
const assembly=fs.existsSync(ledger)?JSON.parse(fs.readFileSync(ledger)):undefined
verifyTakes(assembly,course)
const missing=[],cuts=[],flip=[]
let active,start=null
for(let i=first;i<=last;i++){
  const f=record.frames[i],p=path.join(src,'film-'+String(i).padStart(4,'0')+'.png')
  if(!f||!fs.existsSync(p)||fs.statSync(p).size<99)missing.push(i)
  if(!f)continue
  if(assembly){
    const row=assembly.ranges.find(r=>r.start<=i&&r.end>=i)
    if(!row||row.shot!==f.shot||!assembly.sources[row.src])throw Error('Unverified shot for frame '+i)
  }
  if(active!==f.shot){active=f.shot;cuts.push([i,active])}
  if(f.cameras[f.shot].flipped&&start==null)start=i
  if(start!=null&&(!f.cameras[f.shot].flipped||i===last)){
    flip.push([start-first,(f.cameras[f.shot].flipped?i:i-1)-first])
    start=null
  }
}
if(missing.length||!Number.isSafeInteger(n)||n<=0)throw Error('Invalid interval or missing '+missing.length+' frames '+missing.slice(0,10))
const filter=flip.map(([a,b])=>"hflip=enable='between(n,"+a+","+b+")'").concat('scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p').join(',')
const call=(...args)=>execFileSync('ffmpeg',['-v','error','-nostdin','-threads','1','-filter_threads','1',...args],{stdio:'inherit'})
const inputArgs=['-framerate',String(record.fps),'-start_number',lo,'-i',input]
const visual=['-frames:v',String(n),'-vf',filter,'-colorspace','bt709','-color_trc','bt709','-color_primaries','bt709','-g','15']
function meta(p){
  const report=JSON.parse(execFileSync('ffprobe',['-v','error','-threads','1','-count_frames','-show_entries',
     'stream=codec_name,width,height,nb_read_frames,r_frame_rate:format=duration','-of','json',p]))
  if(+report.streams[0].nb_read_frames!==n||report.streams[0].r_frame_rate!==record.fps+'/1')throw Error('Frame map mismatch')
  console.log(path.basename(p),fs.statSync(p).size,report)
  return report.streams[0]
}
const file=name+'.webm',dst=path.join(production,file)
const webm=dst+'.working.webm'
call(...inputArgs,...visual,'-threads','1','-c:v','libvpx-vp9','-deadline','good','-cpu-used','3','-b:v','0',
  '-crf',process.env.WEB_CRF||'25','-an','-y',webm)
const {width,height}=meta(webm)
fs.renameSync(webm,dst)
const clip={...sealClip(course,file),assembly,file,first,last,width,height,cuts,flip,frames:n,fps:record.fps}
write(path.join(production,name+'.media.json'),JSON.stringify(clip)+'\n')
if(!options.includes('--no-index'))write(path.join(production,course,'media.json'),JSON.stringify(clip)+'\n')
if(options.includes('--mp4')){
  const result=path.join(home,'downloads',name+'.mp4'),tmp=result+'.working.mp4'
  fs.mkdirSync(path.dirname(result),{recursive:true})
  const body=tmp+'.video.mp4',seconds=String(n/record.fps)
  call(...inputArgs,...visual,'-c:v','libx264','-threads','1','-pix_fmt','yuv420p','-preset','medium',
    '-crf','16','-an','-video_track_timescale','90000','-y',body)
  // Separate pass: -frames:v otherwise cuts the audio before the encoder
  // has had a chance to drain the last samples.
  call('-i',body,'-ss',String(first/record.fps),'-i',soundFile(course+'.mp3'),
    '-map','0:v:0','-map','1:a:0','-t',seconds,'-af','apad','-c:v','copy','-c:a','aac','-b:a','144k',
    '-movflags','+faststart','-video_track_timescale','90000','-y',tmp)
  const duration=+execFileSync('ffprobe',['-v','error','-select_streams','a:0','-show_entries','stream=duration',
    '-of','default=nw=1:nk=1',tmp])
  if(!(Math.abs(duration-Number(seconds))<.035))throw Error('Incomplete audio '+duration+' expected '+seconds)
  fs.unlinkSync(body)
  const stats=meta(tmp)
  if(stats.width!==width||stats.height!==height)throw Error('Mismatched video dimensions')
  fs.renameSync(tmp,result)
}
console.log(JSON.stringify(clip))
