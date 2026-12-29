// Compare the actual lens opening, including the area beyond the near T.
import assert from 'node:assert/strict'
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
import {writeFileSync} from 'node:fs'
await inspect(process.env.ROUND||'15/before',process.env.PAGE_PATH||'dist/',async(p,shot,dir)=>{
  p.setDefaultTimeout(80000)
  const {wait,action,ready,tab,seek,view,frame}=operate(p)
  await ready()
  const record=[]
  const save=async name=>{
    await wait()
    const box=await p.locator('#screenBox').boundingBox()
    const bounds=s=>p.locator(s).evaluateAll(e=>e[0]?.getBoundingClientRect().toJSON()||null)
    const mark=await bounds('[data-callout="goal"] rect')
    const ring=await bounds('circle[stroke="#ffd96f"]')
    record.push({name,box,mark,ring,i:await frame()})
    await shot(name)
  }
  await tab('views')
  await view('right')
  assert.equal(await p.textContent('#mode'),'实时三维')
  for(const i of (process.env.QUICK?[159,192,264,418]:[159,192,228,254,264,272,418])){
    await seek(i);assert.equal(await frame(),i);await save('right-'+i)
  }
  await view('left');await seek(475);await save('left-475')
  await tab('lesson');await action('find')
  assert.equal(await frame(),264)
  await action('hint')
  for(const [width,height] of [[1440,960],[844,390],[390,844],[320,690]]){
    await p.setViewportSize({width,height})
    await wait(4)
    await save('hint-'+width)
  }
  writeFileSync(dir+'/geometry.json',JSON.stringify(record,null,2))
  const {box}=record.at(-1)
  const pick=async(x,y)=>{await p.mouse.click(box.x+x*box.width,box.y+y*box.height);await wait()}
  await pick(.554,.283)
  assert.doesNotMatch(await p.textContent('.note h3'),/找到了/)
  await pick(.652,.445)
  assert.match(await p.textContent('.note h3'),/找到了/)
  await action('top');assert.equal(await frame(),264)
  await shot('found')
},{width:1440,height:960})
