// Timed, lossless capture of the packaged lesson's own Three.js pass.
// Keep the button-driven baseline separate from the high-resolution read.
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const {ROUND,PAGE_PATH,UNITS='posts:0-2:231-233,merge:560-562:926-927'}=process.env
await inspect(ROUND,PAGE_PATH,async(p,shot,dir)=>{
  p.setDefaultTimeout(65000)
  const {ready,click,wait,frame}=operate(p)
  const checks=[]
  await ready()
  for(const spec of UNITS.split(',')){
    const [id,...spans]=spec.split(':')
    await click('#courseSwitch');await click('[data-course="'+id+'"]')
    await ready()
    assert.equal(await frame(),0)
    assert.equal(await p.isVisible('#plan'),false)
    await shot(id+'-ui')
    await p.evaluate(()=>{
      const scrub=document.querySelector('#scrub')
      const play=document.querySelector('#play')
      const sound=window.lesson.audio.tag
      const observations=window.sampleLog=[]
      play.addEventListener('click',()=>{
        const start=performance.now()
        function update(){
          const dt=performance.now()-start
          observations.push([dt,+scrub.value,sound.currentTime,sound.paused,sound.seeking])
          if(dt<3900)requestAnimationFrame(update)
        }
        requestAnimationFrame(update)
      },{once:true})
    })
    await p.click('#play')
    await p.waitForFunction(()=>window.sampleLog.at(-1)?.[0]>=3900)
    await click('#play')
    const readings=await p.evaluate(()=>window.sampleLog)
    writeFileSync(dir+'/'+id+'-clock.json',JSON.stringify(readings))
    console.log(id,'live',readings.length,'frames',await frame(),'max audio drift in ticks',
      Math.max(...readings.filter(t=>!t[3]&&!t[4]).map(t=>Math.abs(30*t[2]-t[1]))))
    await wait(3)
    for(const span of spans){
      const [from,to=from]=span.split('-').map(Number)
      for(let i=from;i<=to;i++){
        const start=performance.now()
        const entry=await p.evaluate(i=>{
          const {record,scene}=window.lesson
          scene.size(1920,1080,1)
          const canvas=scene.canvas,gl=canvas.getContext('webgl2')
          const t=performance.now()
          const ctx=scene.draw(record.frames[i],'film',{pure:true,cutaway:false})
          scene.submitted()
          const submitted=performance.now()
          gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4))
          const finish=performance.now()
          let src=canvas
          if(ctx.shot.flipped){
            src=document.createElement('canvas')
            src.width=1920;src.height=1080
            const image=src.getContext('2d',{alpha:false})
            image.setTransform(-1,0,0,1,1920,0);image.drawImage(canvas,0,0)
          }
          const encoded=src.toDataURL('image/png').split(',')[1]
          return {i,id:record.id,shot:ctx.shot.key,flipped:!!ctx.shot.flipped,
            size:[src.width,src.height,gl.getParameter(gl.SAMPLES)],error:gl.getError(),
            draw:submitted-t,render:finish-submitted,read:performance.now()-finish,encoded}
        },i)
        const image=Buffer.from(entry.encoded,'base64')
        delete entry.encoded
        entry.bytes=image.byteLength;entry.ms=performance.now()-start
        console.log(entry.id,entry.i,entry.shot,[entry.draw,entry.render,entry.read,entry.ms].map(Math.round).join('/'),entry.bytes)
        writeFileSync(dir+'/'+id+'-'+i+'.png',image)
        checks.push(entry)
        writeFileSync(dir+'/capture.json',JSON.stringify(checks,null,2))
        assert.equal(entry.id,id)
        assert.equal(entry.error,0)
        assert.deepEqual(entry.size,[1920,1080,4])
      }
    }
  }
},{width:1200,height:800})
