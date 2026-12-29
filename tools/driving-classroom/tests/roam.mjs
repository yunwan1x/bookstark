// The free camera follows a continuous path under normal pointer control.
// Count only pixels exactly matching the room's exterior clear colour.
import assert from 'node:assert/strict'
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
import {PNG} from 'pngjs'
import fs from 'node:fs'
const prefix=process.env.ROUND||'09/orbit'
await inspect(prefix,process.env.PAGE_PATH||'dist/',async(p,shot,dir)=>{
  p.setDefaultTimeout(42000)
  const {ready,wait,view,seek,tab,frame}=operate(p)
  const observations=[]
  await ready()
  await tab('views');await view('orbit');await seek(461)
  const area=await p.locator('#screenBox').boundingBox()
  const save=async name=>{
    await wait()
    await shot(name)
    const im=PNG.sync.read(fs.readFileSync(dir+'/'+name+'.png'))
    let leaked=0,total=0
    for(let y=Math.ceil(area.y)+2;y<area.y+area.height-2;y++){
      for(let x=Math.ceil(area.x)+2;x<area.x+area.width-2;x++){
        const k=4*(x+y*im.width),d=im.data
        total++
        if(Math.abs(d[k]-139)+Math.abs(d[k+1]-146)+Math.abs(d[k+2]-154)<2)leaked++
      }
    }
    const eye=await p.evaluate(()=>window.lesson?.debug?.camera.position.toArray())
    const row={name,frame:await frame(),leaked,fraction:leaked/total,eye}
    console.log(JSON.stringify(row))
    observations.push(row)
  }
  let e=.235,az=2.42
  async function rotate(azimuth,elevation){
    const dx=(az-azimuth)/.009,dy=(elevation-e)/.007
    const x=area.x+area.width/2-dx/2,y=area.y+area.height/2-dy/2
    await p.mouse.move(x,y)
    await p.mouse.down()
    await p.mouse.move(x+dx,y+dy)
    await p.mouse.up()
    az=azimuth;e=elevation
    await wait()
  }
  await save('start')
  await rotate(4.50,.337);await save('waist')
  await rotate(4.50,.43);await save('pipe')
  await rotate(4.50,.61);await save('high')
  await rotate(4.50,1.36);await save('above')
  await rotate(4.50,.215);await save('drop')
  await rotate(3.16,.04);await save('forward')
  await rotate(.03,.175);await save('low')
  await p.mouse.wheel(0,1380)
  await wait(4);await save('wide')
  await p.mouse.wheel(0,-3030)
  await wait(4);await save('close')
  await seek(1050);await save('parked')
  await p.mouse.wheel(0,925)
  await wait(3);await save('behind')
  await rotate(Math.PI,0);await save('parked-front')
  await rotate(Math.PI/2,.12);await save('parked-side')
  await rotate(Math.PI/2,1.15);await save('parked-top')
  assert.equal(await frame(),1050)
  fs.writeFileSync(dir+'/roam.json',JSON.stringify(observations,null,2))
  if(process.env.STRICT)assert.ok(observations.every(r=>r.fraction<.001))
},{width:1440,height:960})
