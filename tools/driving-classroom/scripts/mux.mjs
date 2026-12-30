// Put the matching Mandarin narration and ambience on the native movie
// timeline. Preserve the original single-file MP3 for the interactive modes.
import {execFileSync} from 'node:child_process'
import {readFileSync,mkdirSync,renameSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {production,soundFile,write} from './dirs.mjs'
import {mediaFor} from './integrity.mjs'
import {courseIds,reelDirectory,hashFile} from './reels.mjs'
import {FPS} from '../src/model/vehicle.js'
const [id,input,output]=process.argv.slice(2)
assert.ok(id==='bay'||courseIds.includes(id),'Use bay or a full recorded lesson')
for(const key of [input,output])assert.match(key,/^[a-z][a-z0-9-]+$/)
assert.notEqual(input,output)
const bay=id==='bay'
const src=bay?production:reelDirectory(input)
const dest=bay?production:reelDirectory(output)
const meta=bay?{clip:mediaFor('bay',input)}:JSON.parse(readFileSync(join(src,id+'.json')))
const {clip}=meta
assert.equal(clip.fps,FPS)
assert.equal(clip.file,bay?input+'.webm':id+'-hd.webm')
assert.ok(!clip.audio,'Use an original video-only recording')
const film=join(src,clip.file)
assert.equal(hashFile(film),clip.sha256)
mkdirSync(dest,{recursive:true})
const name=bay?output+'.webm':clip.file
const staging=join(dest,name+'.tmp.webm'),file=join(dest,name)
const sound=soundFile(id+'.mp3')
const track=file=>JSON.parse(execFileSync('ffprobe',['-v','error','-threads','1','-select_streams','v:0',
  '-show_entries','packet=pts_time,flags,data_hash:stream=width,height,codec_name,r_frame_rate',
  '-show_data_hash','sha256','-of','json',file],{maxBuffer:8*1024*1024}))
const before=track(film)
const samples=48000/FPS
assert.ok(Number.isInteger(samples))
const first=clip.first*samples,last=(clip.last+1)*samples
assert.equal(before.packets.length,clip.frames)
execFileSync('ffmpeg',['-v','error','-nostdin','-threads','1','-filter_threads','1',
  '-i',film,'-threads','1','-i',sound,'-map','0:v:0','-map','1:a:0','-c:v','copy',
  '-af','aresample=48000,apad,atrim=start_sample='+first+':end_sample='+last+',asetpts=PTS-STARTPTS',
  '-c:a','libopus','-b:a','96k','-ar','48000','-threads','1','-y',staging],{stdio:'inherit'})
const after=track(staging)
assert.deepEqual(after,before,'Movie packet or timestamp changed while muxing narration')
for(const [i,p] of after.packets.entries())assert.ok(Math.abs(+p.pts_time-i/FPS)<.00051)
const audio=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','a:0','-show_entries',
    'stream=codec_name,start_time,sample_rate:format=duration,size','-of','json',staging]))
const [stream]=audio.streams
assert.ok(stream.codec_name==='opus'&&+stream.sample_rate===48000&&Math.abs(+stream.start_time)<.001)
assert.ok(Math.abs(+audio.format.duration-clip.frames/FPS)<.012)
const decoded=execFileSync('ffmpeg',['-v','error','-nostdin','-threads','1','-filter_threads','1','-i',staging,
    '-map','0:a:0','-ac','1','-ar','48000','-f','s16le','-'],{maxBuffer:16*1024*1024})
assert.equal(decoded.length,2*(last-first))
const {mirrorFrames,...data}=clip
const next={...data,file:name,audio:{codec:'opus',samples:last-first,original:hashFile(sound)},
   originalVideo:clip.sha256,sha256:hashFile(staging)}
const index=join(dest,bay?output+'.media.json':id+'.json')
write(index+'.pending',JSON.stringify(bay?next:{...meta,clip:next},null,2)+'\n')
renameSync(staging,file)
renameSync(index+'.pending',index)
console.log(id,name,'video frames verified',before.packets.length,'sound samples',decoded.length/2,audio.format,next.sha256)
