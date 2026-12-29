// Reproduce the same interior / exterior observations with the published controls.
// The orbit is held out from the shots used to balance the two glass surfaces.
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const trial=!!process.env.STUDY
await inspect(process.env.ROUND||'22/before',process.env.PAGE_PATH||'dist/',async(p,shot,dir)=>{
  const {click,seek,frame,ready,wait,view,tab,event}=operate(p)
  p.setDefaultTimeout(35000)
  await ready()
  const metrics=[]
  const snap=async(label,i)=>{
    await wait()
    assert.equal(await frame(),i)
    assert.equal(await p.innerText('#mode'),'实时三维')
    const name=label+'-'+i
    await shot(name)
    const data=await p.evaluate(()=>({frame:+document.querySelector('#scrub').value,
      camera:document.querySelector('#angle').innerText,mode:document.querySelector('#mode').innerText,
      resolution:[document.querySelector('#world').width,document.querySelector('#world').height],
      viewport:document.querySelector('#world').getBoundingClientRect().toJSON()}))
    metrics.push({name,...data})
    writeFileSync(dir+'/inspection.json',JSON.stringify(metrics,null,2))
    console.log(name,data.camera,data.resolution)
  }
  await snap('street',0)
  await tab('views')
  await view('front')
  for(const i of (trial?[441,485,564]:[441,485,486,487,488,489,490,491,492,493,494,495,564])){
    if(i>485&&i<=495)await click('#next')
    else await seek(i)
    await snap('front',i)
  }
  await seek(264)
  for(const label of ['right','driver']){
    await view(label);await snap(label,264)
  }
  await view('orbit')
  await seek(521)
  await snap('orbit',521)
  const r=await p.locator('#world').boundingBox()
  for(const [j,x] of (trial?[.17]:[.17,.24,.127]).entries()){
    await p.mouse.move(r.x+r.width*.35,r.y+r.height*.5)
    await p.mouse.down();await p.mouse.move(r.x+r.width*(.35+x),r.y+r.height*(j===1?.423:.5));await p.mouse.up()
    await snap('side'+j,521)
  }
  if(!trial){
    await tab('lesson');await event('swing');await seek(440)
    await p.locator('#play').click();await p.waitForFunction(()=>+document.querySelector('#scrub').value>=483)
    await click('#play')
    await snap('live',await frame())
    await seek(441)
    await snap('returned',441)
  }
},{width:1440,height:900})
