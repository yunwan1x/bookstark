// Convert a full, ordered WebGL capture into a seekable offline movie.
// node scripts/replay-encode.mjs GROUP REVIEWS_SUBDIR ID [quality] [preset] [--mp4]
import {execFileSync} from 'node:child_process'
import {mkdirSync,readFileSync,statSync,renameSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {courseIds,frameMap,reelDirectory,hashFile} from './reels.mjs'
import {reviews,soundFile,write} from './dirs.mjs'
import {FPS} from '../src/model/vehicle.js'
import {viewOf} from '../src/scene/cameras.js'

const [group,source,id,q='31',preset='7',...opts]=process.argv.slice(2)
assert.ok(courseIds.includes(id)&&/^[a-z0-9-]+(\/[a-z0-9-]+)*$/.test(source))
assert.ok(/^(?:[123]\d|40)$/.test(q)&&/^[4-9]$/.test(preset))
const dest=reelDirectory(group)
mkdirSync(dest,{recursive:true})
const {record,cuts,poses}=frameMap(id)
const n=record.frames.length,stem=join(reviews,source,id+'-0-'+record.last)
const raw=stem+'.h264',take=JSON.parse(readFileSync(stem+'.json'))
const {state,config,frames}=take
const input=['-r',String(FPS),'-i',raw]
assert.equal(take.sha256,hashFile(raw),'Changed capture')
assert.equal(state.id,id)
assert.deepEqual(state.events,record.eventIndex)
assert.deepEqual([take.start,take.last,state.last,frames.length,state.samples],[0,record.last,record.last,n,4])
assert.deepEqual([config.width,config.height,config.framerate],[1920,1080,FPS])
assert.equal(config.avc.format,'annexb')
assert.deepEqual(take.cuts,cuts)
const keyFrames=new Set(cuts.map(row=>row[0]))
let bytes=0
for(const f of record.frames){
  const shot=viewOf(f,'film',record.glass),p=frames[f.i]
  assert.deepEqual([p.i,p.lens,p.gear,p.flip],[f.i,shot.key,f.gear,!!shot.flipped])
  assert.ok(Math.abs(p.wheel-f.wheel)<.00001,'Steering mismatch at '+f.i)
  assert.ok(p.bytes>0&&(!keyFrames.has(f.i)||p.key))
  bytes+=p.bytes
}
assert.equal(statSync(raw).size,bytes)
// Reject unsigned captures even when the vehicle samples match. Materials,
// mirrors and lighting can change without moving the car.
const {render}=state
assert.match(render||'',/^[a-f0-9]{64}$/)
const cmd=(...args)=>execFileSync('ffmpeg',['-v','error','-nostdin','-threads','1','-filter_threads','1','-filter_complex_threads','1',...args],{stdio:'inherit'})
const probe=(file,items)=>JSON.parse(execFileSync('ffprobe',['-v','error','-threads','1','-select_streams','v:0','-show_entries',items,'-of','json',file],{maxBuffer:8*1024*1024}))
const src=probe(raw,'stream=codec_name,color_range,color_space,width,height')
assert.deepEqual(src.streams,[{codec_name:'h264',width:1920,height:1080,color_range:'pc',color_space:'bt709'}])
const timings=file=>{
  const meta=probe(file,'stream=codec_name,r_frame_rate,width,height,color_range:frame=best_effort_timestamp_time,key_frame:format=duration,size')
  const [v]=meta.streams
  assert.deepEqual([v.width,v.height,v.r_frame_rate,meta.frames.length],[1920,1080,FPS+'/1',n])
  assert.ok(Math.abs(+meta.format.duration-n/FPS)<.002)
  let maxError=0,prev=0,maxGop=0
  for(const [i,f] of meta.frames.entries()){
    const error=Math.abs(+f.best_effort_timestamp_time-i/FPS)
    maxError=Math.max(maxError,error)
    if(keyFrames.has(i))assert.equal(f.key_frame,1,'Need a key frame at '+i)
    maxGop=Math.max(maxGop,i-prev)
    if(f.key_frame)prev=i
  }
  assert.ok(maxError<.00051,'Timestamps lost alignment')
  assert.ok(maxGop<=90,'Reel key frames too far apart')
  return {...v,...meta.format,frames:n,maxError,maxGop}
}
const normalize='scale=in_range=full:out_range=tv:in_color_matrix=bt709:out_color_matrix=bt709,format=yuv420p'
const file=id+'-hd.webm'
const base=join(dest,id)
const staging=base+'.partial.webm'
const info=base+'.json'
const previous=existsSync(info)?JSON.parse(readFileSync(info)):null
const settings={crf:+q,preset:+preset,format:'av1-bt709-v1'}
if(previous?.raw===take.sha256&&previous?.clip.render===render&&previous?.clip.poses===poses&&
   JSON.stringify(settings)===JSON.stringify(previous.settings)&&previous.clip.sha256===hashFile(join(dest,file))){
  console.log('Verified retained movie',file)
}else{
  console.log('Encoding',id,n,'frames',settings)
  cmd(...input,'-vf',normalize,'-color_range','tv','-colorspace','bt709','-color_trc','bt709','-color_primaries','bt709',
      // A rounded-up decimal second can force the *next* sample
      // (e.g. 5.166667). Name the exact frame on the encoder clock.
      '-force_key_frames','expr:'+cuts.map(([i])=>'eq(n,'+i+')').join('+'),'-an','-c:v','libsvtav1',
      '-svtav1-params','lp=1:tune=0','-preset',preset,'-crf',q,'-g','60','-y',staging)
  const movie=timings(staging)
  console.log('Decoded',JSON.stringify(movie))
  const stats=base+'.ssim'
  cmd(...input,'-threads','1','-i',staging,'-filter_complex',
    '[0:v]'+normalize+',settb=1/30,setpts=N[orig];[1:v]settb=1/30,setpts=N[encoded];[orig][encoded]ssim=stats_file='+stats,'-f','null','-')
  const ssim=readFileSync(stats,'utf8').trim().split('\n').map(line=>Number(line.match(/All:([\d.]+)/)?.[1]))
  assert.equal(ssim.length,n)
  assert.ok(ssim.every(Number.isFinite))
  const quality=cuts.map(([start,shot],j)=>{
    const values=ssim.slice(start,cuts[j+1]?.[0])
    const min=Math.min(...values)
    return {start,shot,min,worst:start+values.indexOf(min),mean:values.reduce((a,b)=>a+b,0)/values.length}
  })
  console.log('SSIM',JSON.stringify(quality))
  const clip={file,id,first:0,last:record.last,frames:n,width:1920,height:1080,fps:FPS,render,poses,cuts,
    codec:'av1',sha256:hashFile(staging)}
  const result={clip,settings,source:take.source,raw:take.sha256,config,movie,quality}
  write(info+'.part',JSON.stringify(result,null,2)+'\n')
  renameSync(staging,join(dest,file))
  renameSync(info+'.part',info)
}
if(opts.includes('--mp4')){
  const mp4=base+'.partial.mp4'
  cmd(...input,'-threads','1','-i',soundFile(id+'.mp3'),'-map','0:v','-map','1:a','-af','apad','-t',String(n/FPS),
      '-c:v','copy','-c:a','aac','-b:a','144k','-video_track_timescale','90000','-movflags','+faststart','-y',mp4)
  console.log('Viewing copy',JSON.stringify(timings(mp4)))
  renameSync(mp4,base+'.mp4')
}
