// The stationary wheel-well shields must not look like extra wheels.
// Reproduce the independent reviewer's low boom angle using pointer drags.
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
const brief=process.env.BRIEF
await inspect(process.env.ROUND||'24/before',process.env.PAGE_PATH||'dist/',async(p,shot,dir)=>{
  p.setDefaultTimeout(36000)
  const {seek,ready,frame,wait,view,tab,click}=operate(p)
  const rows=[]
  await ready();await tab('views')
  await view('orbit');await seek(521)
  const r=await p.locator('#world').boundingBox()
  async function drag(dx,dy=0){
    await p.mouse.move(r.x+r.width*.5,r.y+r.height*.51)
    await p.mouse.down();await p.mouse.move(r.x+r.width*.5+dx,r.y+r.height*.51+dy);await p.mouse.up()
    await wait(2)
  }
  async function save(tag){
    await wait()
    const i=await frame()
    assert.equal(await p.innerText('#mode'),'实时三维')
    const title=await p.innerText('#angle')
    rows.push({i,tag,title,r})
    writeFileSync(dir+'/camera.json',JSON.stringify(rows,null,2))
    await shot(tag)
    console.log(tag,i,title)
  }
  await drag(413,-44)
  await save('low')
  for(const [dx,tag] of [[-23,'low-quarter'],[41,'side'],[107,'nose'],[34,'nose-2']]){
    await drag(dx);await save(tag)
  }
  await view('tire');await seek(811);await save('tread')
  if(brief)return
  await view('orbit');await seek(116);await drag(467,-43);await save('start')
  await drag(-115);await save('other')
  await view('front');await seek(441);await save('front')
  await view('right');await seek(264);await save('mirror')
  await view('orbit');await seek(521);await drag(413,-44)
  await click('#prev');await save('rewind')
  await click('#next');await save('again')
},{width:1440,height:900})
