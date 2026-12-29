// Validate frame sequence before handing any clip to the browser.
import {execFileSync} from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import {home} from './dirs.mjs'
import {FPS} from '../src/model/vehicle.js'
const [src,tag,a,b,file,crf='17']=process.argv.slice(2)
if(!file)throw Error('Usage: node scripts/film.mjs folder prefix from through output.mp4 [crf]')
const dir=path.resolve(home,src),begin=Number(a),end=Number(b)
const missing=[]
for(let i=begin;i<=end;i++){
  const p=path.join(dir,tag+'-'+String(i).padStart(4,'0')+'.png')
  if(!fs.existsSync(p)||fs.statSync(p).size<99)missing.push(i)
}
if(missing.length)throw Error('Missing '+missing.length+' frames: '+missing.slice(0,12).join(' '))
const target=path.resolve(home,file)
fs.mkdirSync(path.dirname(target),{recursive:true})
execFileSync('ffmpeg',['-loglevel','error','-threads','1','-framerate',String(FPS),'-start_number',a,'-i',path.join(dir,tag+'-%04d.png'),
  '-frames:v',String(end-begin+1),'-c:v','libx264','-threads','1','-pix_fmt','yuv420p','-preset','medium','-crf',crf,'-g','15',
  '-keyint_min','15','-movflags','+faststart','-video_track_timescale','90000','-y',target],{stdio:'inherit'})
const details=JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries','stream=width,height,nb_frames,duration,r_frame_rate,bit_rate','-of','json',target]))
if(+details.streams[0].nb_frames!==end-begin+1)throw Error('Frame count mismatch')
console.log(target,fs.statSync(target).size,details.streams[0])
