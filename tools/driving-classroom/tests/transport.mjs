// Measure the actual pointer targets in narrow embeds and after resizing.
// Read the visible HTML, hit pointer centres, and restore preferences.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
const before=!!process.env.BEFORE
const list=process.env.SIZES||'800x680,760x680,730x680,742x680,820x680,840x680,859x680,880x680,950x685,990x740,1024x740,1120x730,854x600,844x390,720x534,667x375,568x320,390x844,360x750,320x690'
await inspect(process.env.ROUND||'13/transport',process.env.PAGE_PATH||'dist/',async(p,shot,dir)=>{
  p.setDefaultTimeout(45000)
  const {ready,wait,frame,event,action,click}=operate(p)
  const log=[]
  const exercise=async(w,h,mode='lesson')=>{
    await p.setViewportSize({width:w,height:h})
    await wait(3)
    const row=await p.evaluate(()=>{
      const area=document.querySelector('#player').getBoundingClientRect()
      const details={}
      const items=[...document.querySelectorAll('.transport button,#speed,#clean,#time')]
      for(const el of items){
        const b=el.getBoundingClientRect()
        if(!b.width||!b.height)continue
        let fit=0,test=0
        for(const u of [.15,.5,.85])for(const v of [.21,.5,.79]){
          const target=document.elementFromPoint(b.x+u*b.width,b.y+v*b.height)
          if(target&&el.contains(target))fit++
          test++
        }
        const pt=[b.x+b.width/2,b.y+b.height/2]
        const top=document.elementFromPoint(...pt)
        details[el.id]={y:b.y,w:b.width,pt:pt.map(n=>+n.toFixed(1)),fit,test,center:!!top&&el.contains(top),above:top?.id||top?.tagName}
      }
      const list=document.querySelector('#chapters').getBoundingClientRect()
      const step=document.querySelector('#chapters .active')?.getBoundingClientRect()
      const offscreen=!!list.width&&(!step||step.left<list.left-1||step.right>list.right+1)
      return {details,overflow:document.documentElement.scrollWidth-innerWidth,player:area.width,offscreen}
    })
    const id=mode+'-'+w+'x'+h
    const failed=Object.entries(row.details).filter(([,r])=>!r.center||r.fit<7).map(([s])=>s)
    const states={}
    if(mode==='lesson'&&(before||[800,760,844,320,568,820,859,950].includes(w))){
      for(const key of ['cc','mute']){
        const status=()=>p.getAttribute('#'+key,'aria-pressed')
        const at=await status(),b=row.details[key]
        await p.mouse.click(...b.pt);await wait(1)
        states[key]=(await status())!==at
        if(states[key]){await p.mouse.click(...b.pt);await wait(1)}
      }
    }
    if(failed.length||[760,800,844,568,320,390].includes(w))await shot(id)
    log.push({id,row,failed,states})
    console.log(id,row.player,failed,states)
    fs.writeFileSync(dir+'/centres.json',JSON.stringify(log,null,1))
  }
  await ready();await event('straight');await action('turn-center')
  for(const dim of list.split(','))await exercise(...dim.split('x').map(Number))
  if(!before){
    await p.setViewportSize({width:800,height:680})
    await wait()
    await click('#clean');await exercise(800,680,'pure')
    await click('#clean');await wait()
    assert.equal(await frame(),795)
    assert.deepEqual(log.filter(o=>o.row.offscreen||o.row.overflow>1||o.failed.length||Object.values(o.states).includes(false)).map(o=>o.id),[])
  }else assert.ok(log.some(o=>!o.states.mute))
},{width:800,height:680})
