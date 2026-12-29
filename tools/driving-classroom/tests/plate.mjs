// Exercise the actual rendered mirror. Use the projections recorded
// in the immutable Cycles take as a separate check on browser picking.
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
import {production} from '../scripts/dirs.mjs'
import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const ref=JSON.parse(readFileSync(production+'/bay/frames.json')).frames
const gl=!!process.env.GL
await inspect(process.env.ROUND||'19/plate',process.env.PAGE_PATH||'dist/',async(p,shot,dir)=>{
  p.setDefaultTimeout(40000)
  const {ready,frame,seek,wait,click,tab,view,action,event}=operate(p,{touch:true})
  await ready()
  const ring=p.locator('#ink circle[stroke="#ffd96f"]')
  const el=p.locator('#screenBox')
  const data=[]
  const shotVisible=async name=>p.screenshot({path:dir+'/'+name+'.png'})
  async function settled(){
    await p.waitForFunction(()=>{
      const v=document.querySelector('#movie')
      return v&&!v.hidden&&!v.seeking&&v.readyState>=2
    })
    await wait(3)
  }
  const mark=async id=>{
    const i=await frame(),b=await el.boundingBox(),q=await ring.boundingBox()
    const [u,v]=ref[i].vis.right.crop
    assert.ok(q)
    const x=(q.x+.5*q.width-b.x)/b.width,y=(q.y+.5*q.height-b.y)/b.height
    const deltaPixels=Math.hypot((x-u)*b.width,(y-v)*b.height)
    data.push({id,i,x,y,u,v,deltaPixels})
    assert.ok(deltaPixels<.52,'subpixel correspondence')
    console.log(id,i,'delta px',deltaPixels.toFixed(4))
    writeFileSync(dir+'/hits.json',JSON.stringify(data,null,2))
    await shotVisible(id)
    return {x:b.x+b.width*x,y:b.y+b.height*y}
  }
  await action('find');await settled()
  const q=await p.locator('.note h3').boundingBox(),side=await p.locator('#side').boundingBox()
  assert.ok(q.y>=side.y&&q.y+q.height<side.y+side.height)
  await shotVisible('enter')
  await action('hint')
  const goal=await mark('hint')
  const b=await el.boundingBox()
  await p.touchscreen.tap(b.x+b.width*.554,b.y+b.height*.283)
  await p.locator('#notification').waitFor()
  assert.doesNotMatch(await p.textContent('.note h3'),/找到了/)
  await shotVisible('far')
  await p.touchscreen.tap(goal.x,goal.y);await wait(3)
  assert.match(await p.textContent('.note h3'),/找到了/)
  await shotVisible('hit')
  await action('top')
  assert.equal(await frame(),264)
  await shotVisible('top')
  await action('return');await settled();await mark('back')
  await click('#prev');await settled();await mark('prev')
  await p.setViewportSize({width:844,height:390});await wait(4)
  for(const i of [270,249,228,244,264]){
    await seek(i);await settled()
    if(i===228){assert.equal(await ring.count(),0);await shotVisible('partial');continue}
    await mark('at-'+i)
  }
  await tab('views');await view('right')
  assert.equal(await p.isVisible('#movie'),false)
  await shotVisible('manual')
  await p.setViewportSize({width:320,height:440})
  await tab('lesson');await event('turn');await settled()
  assert.equal(await p.textContent('#angle'),'方向盘')
  await shotVisible('on-cut')
  await tab('views');await view('wheel')
  await shotVisible('wheel')
  if(!gl){
    const frame=await el.boundingBox(),badge=await p.locator('#badge').boundingBox()
    assert.ok(badge.x>frame.x+.51*frame.width)
  }
},{width:320,height:568,hasTouch:true,isMobile:true,flags:gl?[]:['--disable-webgl']})
