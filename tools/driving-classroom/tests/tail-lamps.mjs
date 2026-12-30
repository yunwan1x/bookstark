// The same camera arc is applied to baseline and revision. Read true
// movement from the course only after taking the UI-controlled capture.
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
import {openCourse} from '../src/courses/catalog.js'
import {writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const {ROUND,PAGE_PATH,BRIEF}=process.env
const [width,height]=(process.env.SCREEN||'1920x1080').split('x').map(Number)
const scenes=[
  ['merge',[955,676,677,689,690,703,713,955],268],
  ['overhang',[169,170,181,203,221,169],268],
  ['encounter',[583,595,1043,1044,1056,1382,583],268],
  ['bay',[77,78,126,186,77],443]
]
await inspect(ROUND,PAGE_PATH,async(p,shot,dir)=>{
  p.setDefaultTimeout(68000)
  const {ready,click,tab,view,seek,wait,frame}=operate(p)
  const rows={}
  await ready()
  for(const [id,frames,dx] of scenes){
    if(process.env.LAMP_IDS&&!process.env.LAMP_IDS.split(',').includes(id))continue
    const {record}=openCourse(id)
    await click('#courseSwitch');await click('[data-course="'+id+'"]');await ready()
    await tab('views');await seek(frames[0]);await view('orbit')
    await wait(3)
    const b=await p.locator('#catch').boundingBox()
    const x=Math.round(b.x+b.width/2),y=Math.round(b.y+b.height/2)
    const arc=async(dx,dy)=>{
      await p.mouse.move(x,y);await p.mouse.down()
      await p.mouse.move(x+dx,y+dy,{steps:3});await p.mouse.up();await wait(3)
    }
    await p.mouse.move(x,y);await p.mouse.wheel(0,-422);await p.waitForTimeout(280)
    await arc(dx,-18)
    async function capture(i,key=id+'-'+i){
      await wait(3)
      const entry=await p.evaluate(()=>{
        const q=id=>document.querySelector('#'+id)
        const c=q('world'),gl=c.getContext('webgl2')
        return {frame:+q('scrub').value,mode:q('mode').innerText,angle:q('angle').innerText,
          size:[c.width,c.height,gl.getParameter(gl.SAMPLES)],error:gl.getError(),image:c.toDataURL().split(',')[1]}
      })
      const image=Buffer.from(entry.image,'base64');delete entry.image
      assert.equal(entry.frame,i)
      assert.equal(entry.mode,'实时三维')
      assert.equal(entry.error,0)
      const {gear,brake,flash=0}=record.frames[i]
      const sum=createHash('sha256').update(image).digest('hex')
      console.log(key,gear,brake.toFixed(3),flash,entry.angle,sum.slice(0,7))
      if(rows[key])assert.equal(rows[key].sum,sum,'frame changed when scrubbing back')
      rows[key]={...entry,gear,brake,flash,sum}
      writeFileSync(dir+'/'+key+'.png',image)
      writeFileSync(dir+'/views.json',JSON.stringify(rows,null,2))
    }
    for(const i of (BRIEF?[frames[0],frames[2],frames[4]]:frames)){
      if(await frame()!==i)await seek(i)
      await capture(i)
    }
    const i=await frame()
    if(!BRIEF){
      await shot(id+'-page')
      await arc(-69,-6);await capture(i,id+'-angled')
      await arc(139,14);await capture(i,id+'-opposite')
      await arc(-70,-8);await capture(i)
      await view('driver');assert.equal(await frame(),i)
      await view('left');assert.equal(await frame(),i)
    }
  }
},{width,height})
