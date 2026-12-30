// Record the real WebGL drawing buffer in the offline QA player.
// The UI still selects the lesson. Only the QA build exposes deterministic
// director samples, allowing ALL frames to be checked independently of wall
// time. This is an encoding/geometry probe, not a frame-rate measurement.
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
import {appendFileSync,writeFileSync,readFileSync,existsSync,renameSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
const {ROUND,PAGE_PATH,UNITS='posts:178-257,merge:619-698',FORMAT='avc',BITRATE,CHUNK}=process.env
const bitrate=Number(BITRATE||12e6),chunk=Number(CHUNK||120)
const digest=bytes=>createHash('sha256').update(bytes).digest('hex')
const source=digest(readFileSync(fileURLToPath(PAGE_PATH)))
await inspect(ROUND,PAGE_PATH,async(p,shot,dir)=>{
  p.setDefaultTimeout(70000)
  const {ready,click,frame,wait}=operate(p)
  await ready()
  const support=await p.evaluate(async bitrate=>{
    const avc={codec:'avc1.64002a',avc:{format:'annexb'}},vp9={codec:'vp09.00.41.08'}
    const out={}
    if(typeof VideoEncoder!=='function')return out
    for(const [name,base] of Object.entries({avc,vp9})){
      const config={...base,width:1920,height:1080,framerate:30,bitrate,latencyMode:'realtime'}
      for(const hardwareAcceleration of ['prefer-hardware','no-preference']){
        const c={...config,hardwareAcceleration}
        const result=await VideoEncoder.isConfigSupported(c).catch(()=>null)
        if(result?.supported){out[name]=c;break}
      }
    }
    return out
  },bitrate)
  console.log('VideoEncoder support',JSON.stringify(support))
  writeFileSync(dir+'/codecs.json',JSON.stringify(support,null,2))
  const config=support[FORMAT]
  if(!config)throw Error('No selected codec')
  for(const spec of UNITS.split(',')){
    const [id,span]=spec.split(':')
    if(!/^[a-z]+$/.test(id))throw Error('Select a course')
    if(id!=='bay'){
      await click('#courseSwitch');await click('[data-course="'+id+'"]');await ready()
    }
    assert.equal(await frame(),0)
    assert.equal(await p.isVisible('#plan'),false)
    await p.waitForFunction(()=>!!window.lesson?.scene)
    const state=await p.evaluate(()=>{
      const {record:c,scene}=window.lesson
      const gl=scene.canvas.getContext('webgl2')
      return {id:c.id,last:c.last,render:window.lesson.render,events:c.eventIndex,samples:gl.getParameter(gl.SAMPLES)}
    })
    assert.equal(state.id,id)
    if(id!=='bay')assert.match(state.render||'',/^[a-f0-9]{64}$/,'Use a new signed QA build')
    assert.equal(state.samples,4)
    const [start,last]=span?span.split('-').map(Number):[0,state.last]
    assert.ok(Number.isInteger(start)&&start>=0&&start<=last&&last<=state.last)
    await shot(id+'-page')
    await wait()
    const name=dir+'/'+id+'-'+start+'-'+last
    const file=name+(FORMAT==='vp9'?'.ivf':'.h264')
    const packetFile=file+'.pending'
    const complete=name+'.json'
    if(existsSync(complete)){
      const info=JSON.parse(readFileSync(complete))
      assert.equal(info.source,source)
      assert.deepEqual(info.config,config)
      assert.equal(info.sha256,digest(readFileSync(file)))
      console.log('verified',id,start,last);continue
    }
    const header=Buffer.alloc(FORMAT==='vp9'?32:0)
    if(FORMAT==='vp9'){
      header.write('DKIF');header.writeUInt16LE(32,6);header.write('VP90',8)
      header.writeUInt16LE(1920,12);header.writeUInt16LE(1080,14)
      header.writeUInt32LE(30,16);header.writeUInt32LE(1,20);header.writeUInt32LE(last-start+1,24)
    }
    writeFileSync(packetFile,header)
    const frames=[],cuts=[]
    const begin=performance.now()
    for(let first=start;first<=last;first+=chunk){
      const end=Math.min(first+chunk-1,last)
      const batch=await p.evaluate(async({first,end,config})=>{
        const {record:c,scene}=window.lesson
        scene.size(config.width,config.height,1)
        const web=scene.canvas,gl=web.getContext('webgl2')
        const check=document.createElement('canvas')
        check.width=web.width;check.height=web.height
        const flipped=check.getContext('2d',{alpha:false})
        flipped.setTransform(-1,0,0,1,web.width,0)
        const log=[],packets=[]
        let failure,previous
        const encoder=new VideoEncoder({error:e=>{failure=e.message||'unavailable'},
          output:packet=>{
            const bytes=new Uint8Array(packet.byteLength)
            packet.copyTo(bytes)
            packets.push({t:packet.timestamp,key:packet.type==='key',data:bytes.toBase64()})
          }})
        encoder.configure(config)
        const stamp=i=>Math.round(i*1e6/30)
        for(let i=first;i<=end;i++){
          while(encoder.encodeQueueSize>2&&!failure)await new Promise(r=>setTimeout(r,3))
          if(failure)throw Error(failure)
          const f=c.frames[i],then=performance.now()
          const ctx=scene.draw(f,'film',{pure:true,cutaway:false})
          scene.submitted()
          const shot=ctx.shot
          if(shot.flipped)flipped.drawImage(web,0,0)
          const picture=new VideoFrame(shot.flipped?check:web,{timestamp:stamp(i),duration:stamp(i+1)-stamp(i)})
          const keyFrame=previous!==shot.key||(i-first)%30===0
          encoder.encode(picture,{keyFrame})
          picture.close()
          previous=shot.key
          log.push({i,lens:shot.key,flip:!!shot.flipped,keyFrame,gear:f.gear,wheel:f.wheel,ms:performance.now()-then})
        }
        await encoder.flush()
        encoder.close()
        if(failure||gl.isContextLost()||gl.getError())throw Error(failure||'WebGL failed')
        return {packets,log}
      },{first,end,config})
      assert.equal(batch.packets.length,end-first+1,'encoder must retain every frame')
      for(const [k,packet] of batch.packets.entries()){
        const info=batch.log[k],data=Buffer.from(packet.data,'base64')
        assert.equal(info.i,first+k);assert.equal(packet.t,Math.round(info.i*1e6/30))
        assert.ok(!info.keyFrame||packet.key)
        if(cuts.at(-1)?.[1]!==info.lens)cuts.push([info.i,info.lens])
        if(FORMAT==='vp9'){
          const prefix=Buffer.alloc(12)
          prefix.writeUInt32LE(data.byteLength,0);prefix.writeBigUInt64LE(BigInt(info.i-start),4)
          appendFileSync(packetFile,prefix)
        }
        appendFileSync(packetFile,data)
        frames.push({...info,key:packet.key,bytes:data.byteLength})
      }
      console.log(id,first,end,Math.round(performance.now()-begin),'ms')
    }
    assert.equal(frames.length,last-start+1)
    renameSync(packetFile,file)
    const meta={source,config,state,start,last,elapsed:performance.now()-begin,
      sha256:digest(readFileSync(file)),cuts,frames}
    writeFileSync(complete,JSON.stringify(meta))
    console.log('complete',id,frames.length,JSON.stringify(cuts),meta.sha256)
  }
},{width:1340,height:872})
