import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
const prefix=process.env.ROUND||'09/overhead'
await inspect(prefix,process.env.PAGE_PATH||'dist/',async(p,shot,dir)=>{
  p.setDefaultTimeout(45000)
  const {action,ready,frame,wait,tab,view,seek,click}=operate(p)
  const saved={}
  await ready()
  const take=async(name,shouldCache=true)=>{
    await wait()
    const box=await p.locator('#screenBox').boundingBox()
    const data=await p.evaluate(()=>{
      const get=id=>document.querySelector(id)
      const debug=window.lesson?.debug
      return {frame:get('#scrub').value,readout:get('#angle').textContent,
        pixels:[get('#world').width,get('#world').height],
        cam:debug?.camera?.position.toArray(),mark:debug?.mark,triangles:debug?.triangles,calls:debug?.calls,cache:debug?.cachedRoom,
        labels:get('#ink').textContent}
    })
    console.log(name,JSON.stringify(data));saved[name]={data,box}
    await p.locator('#screenBox').screenshot({path:dir+'/'+name+'.png'})
    if(process.env.STRICT)assert.equal(!!data.cache,shouldCache,name)
  }
  await tab('views')
  await view('top')
  await take('intro')
  await seek(264);await take('corner')
  await seek(495);await take('turn')
  await click('#next');await take('next')
  await click('#prev');await take('same')
  await tab('analysis')
  await click('[data-check="cutaway"]');await take('transparent')
  await tab('compare')
  await take('three')
  await seek(700);await take('three-b')
  await action('finish');await take('three-last')
  await action('single-2');await take('early')
  await action('inspect');await take('close',false)
  await action('inspect');await take('early-back')
  await action('return');assert.equal(await frame(),495)
  await tab('views');await view('orbit');await take('orbit',false)
  await view('right');await seek(264);await take('right',false)
  await view('top');await take('returned')
  writeFileSync(dir+'/data.json',JSON.stringify(saved,null,2))
},{width:1260,height:852})
