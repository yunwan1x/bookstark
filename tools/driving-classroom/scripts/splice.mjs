// Concatenate complete, previously checked shot runs, without encoding
// earlier VP9 frames again. Check the hash of every single media packet
// and restore the source clock instead of accumulating container rounding.
import fs from 'node:fs'
import path from 'node:path'
import {execFileSync as exec} from 'node:child_process'
import assert from 'node:assert/strict'
import {production,home,write,soundFile} from './dirs.mjs'
import {mediaFor,sealClip,verifyTakes} from './integrity.mjs'

const [course,dst,...parts]=process.argv.slice(2)
const segments=parts.filter(k=>k!=='--mp4')
if(segments.length<2||[course,dst,...segments].some(id=>!/^[a-z][a-z0-9-]*$/.test(id))||segments.includes(dst))
  throw Error('splice.mjs course destination head tail ...')
const sources={},ranges=[],cuts=[],flip=[],packets=[],edits=[]
const assembled=segments.map(id=>mediaFor(course,id))
const {first,width,height,fps}=assembled[0]
let start=first
const raw=path.join(production,dst+'.part.webm')
const file=dst+'.webm'
const dest=path.join(production,file)
const list=path.join(production,dst+'.ffconcat')
function verifyPackets(source,frames,compare=false){
  const probe=JSON.parse(exec('ffprobe',['-v','error','-select_streams','v:0','-show_entries',
    'stream=codec_name,width,height,time_base,color_space,pix_fmt:packet=pts_time,flags,data_hash','-show_data_hash','sha256',
    '-of','json',source],{maxBuffer:8*1024*1024}))
  const stream=probe.streams[0]
  assert.equal(stream.codec_name,'vp9')
  assert.equal(stream.color_space,'bt709')
  assert.equal(stream.time_base,'1/1000')
  assert.equal(stream.width,width)
  assert.equal(stream.height,height)
  assert.equal(stream.pix_fmt,'yuv420p')
  assert.equal(probe.packets.length,frames)
  const ids=probe.packets.map((p,i)=>{
    assert.ok(p.data_hash&&Math.abs(+p.pts_time-i/fps)<.00051,'Wrong timestamp at '+i)
    if(i===0)assert.ok(p.flags.includes('K'),'Each segment must begin with a keyframe')
    if(compare)assert.equal(p.data_hash,packets[i],'Packet changed at '+i)
    return p.data_hash
  })
  return ids
}
for(const part of assembled){
  assert.equal(part.first,start,'Segments must be contiguous')
  assert.equal(part.last-part.first+1,part.frames)
  assert.equal(part.fps,fps)
  const assembly=part.assembly||{ranges:part.cuts.map(([i,k],j)=>({
    start:i,end:(part.cuts[j+1]?.[0]??part.last+1)-1,src:course,shot:k
  })),sources:{[course]:part.inputs}}
  for(const [name,meta] of Object.entries(assembly.sources)){
    if(sources[name])assert.deepEqual(sources[name],meta)
    sources[name]=meta
  }
  let j=start
  for(const row of assembly.ranges){
    assert.ok(sources[row.src])
    assert.equal(row.start,j)
    assert.ok(row.end>=j&&row.end<=part.last)
    j=row.end+1
    if(cuts.at(-1)?.[1]!==row.shot)cuts.push([row.start,row.shot])
    ranges.push(row)
  }
  assert.equal(j,part.last+1)
  for(const [a,b] of part.flip)flip.push([a+start-first,b+start-first])
  const ids=verifyPackets(path.join(production,part.file),part.frames)
  packets.push(...ids)
  edits.push({file:part.file,digest:part.sha256,first:start,last:part.last})
  start=part.last+1
}
const assembly={course,sources,ranges}
verifyTakes(assembly,course)
const frames=start-first,last=start-1
try{
  write(list,'ffconcat version 1.0\n'+assembled.map(c=>'file '+c.file+'\nduration '+(c.frames/fps).toFixed(9)+'\n').join(''))
  const tick='round(N*1000/'+fps+')'
  exec('ffmpeg',['-v','error','-nostdin','-threads','1','-f','concat','-safe','1','-i',list,'-map','0:v:0',
    '-c:v','copy','-bsf:v','setts=pts='+tick+':dts='+tick+':duration=round((N+1)*1000/'+fps+')-'+tick+':time_base=1/1000',
    '-threads','1','-y',raw],{stdio:'inherit'})
  verifyPackets(raw,frames,true)
  fs.renameSync(raw,dest)
  const out={...sealClip(course,file),assembly,file,first,last,width,height,cuts,flip,frames,fps,edits}
  write(path.join(production,dst+'.media.json'),JSON.stringify(out)+'\n')
  console.log(JSON.stringify({file,first,last,cuts,packets:packets.length,bytes:fs.statSync(dest).size,sha256:out.sha256}))
}finally{
  if(fs.existsSync(list))fs.unlinkSync(list)
  if(fs.existsSync(raw))fs.unlinkSync(raw)
}

// For a shareable H.264 cut, reuse the PNG encodes. Never use the
// delivery VP9 as a source for H.264. Replace all audio in one pass
// from the current 48 kHz narration so no AAC priming crosses a cut.
if(parts.includes('--mp4')){
  const folder=path.join(home,'downloads')
  const list=path.join(folder,dst+'.ffconcat')
  const tmp=path.join(folder,dst+'.working.mp4')
  const hashFrames=movie=>{
    const frames=exec('ffmpeg',['-nostdin','-v','error','-threads','1','-i',movie,'-map','0:v:0',
      '-an','-threads','1','-fps_mode','passthrough','-f','framehash','-hash','sha256','-'],
      {encoding:'utf8',maxBuffer:4*1024*1024})
    return frames.split('\n').filter(l=>l&&!l.startsWith('#')).map(l=>l.split(',').at(-1).trim())
  }
  try{
    write(list,'ffconcat version 1.0\n'+assembled.map(c=>'file '+c.file.replace(/\.webm$/,'.mp4')+'\nduration '+(c.frames/fps).toFixed(9)+'\n').join(''))
    // The AAC priming packet starts 1024 samples before zero and can
    // change the demuxer's format start. Keep the actual (zero-based)
    // video PTS and trim decoded samples on their own clock.
    exec('ffmpeg',['-nostdin','-v','error','-threads','1','-copyts','-f','concat','-safe','1','-i',list,
      '-i',soundFile(course+'.mp3'),'-map','0:v:0','-map','1:a:0','-t',String(frames/fps),
      '-af','atrim=start_sample='+Math.round(first*48000/fps)+':end_sample='+Math.round((last+1)*48000/fps)+',asetpts=PTS-STARTPTS,apad','-c:v','copy','-c:a','aac','-b:a','144k','-movflags','+faststart',
      '-video_track_timescale','90000','-threads','1','-y',tmp],{stdio:'inherit'})
    const stamps=exec('ffprobe',['-v','error','-select_streams','v:0','-show_entries','frame=best_effort_timestamp_time',
      '-of','json',tmp],{encoding:'utf8'})
    const timeline=JSON.parse(stamps).frames
    assert.equal(timeline.length,frames)
    for(const [j,f] of timeline.entries())assert.ok(Math.abs(+f.best_effort_timestamp_time-j/fps)<.00001,'H.264 timestamp drift at '+j+' = '+f.best_effort_timestamp_time)
    const output=hashFrames(tmp)
    assert.equal(output.length,frames)
    for(const [j,c] of assembled.entries()){
      const series=hashFrames(path.join(folder,segments[j]+'.mp4'))
      assert.equal(series.length,c.frames)
      for(const [i,value] of series.entries())assert.equal(output[c.first-first+i],value,'Decoded H.264 image changed at '+(c.first+i))
    }
    fs.renameSync(tmp,path.join(folder,dst+'.mp4'))
    console.log(dst+'.mp4',frames,'decoded frames matched pixel for pixel')
  }finally{
    if(fs.existsSync(list))fs.unlinkSync(list)
    if(fs.existsSync(tmp))fs.unlinkSync(tmp)
  }
}
