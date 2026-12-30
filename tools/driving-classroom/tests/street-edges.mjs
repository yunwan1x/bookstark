// Sample the actual unannotated 3D framebuffer, bypassing only the HTML
// layer when counting pixels. Navigate and select all cameras via the UI.
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
const {PAGE_PATH,ROUND,BEFORE,DETAIL}=process.env
const targets=process.env.STREETS||'encounter:0,56,148,195,348,378,790,1257,1560'
const [width,height]=(process.env.SCREEN||'1920x1080').split('x').map(Number)
async function capture(canvas){
  const g=canvas.getContext('webgl2'),w=canvas.width,h=canvas.height
  const px=new Uint8Array(w*h*4)
  g.readPixels(0,0,w,h,g.RGBA,g.UNSIGNED_BYTE,px)
  let suspect=0,edge=0,longest=0
  for(let y=0;y<h;y++){
    let run=0
    for(let x=0;x<w;x++){
      const j=(y*w+x)*4
      const sky=px[j]===212&&px[j+1]===223&&px[j+2]===234
      if(sky){
        suspect++
        if(x===0||x===w-1||y===0||y===h-1)edge++
        longest=Math.max(longest,++run)
      }else run=0
    }
  }
  return {w,h,suspect,edge,longest,area:suspect/(w*h),file:canvas.toDataURL().split(',')[1]}
}
await inspect(ROUND,PAGE_PATH,async(p,shot,dir)=>{
  const {ready,click,tab,view,seek,frame,wait,action}=operate(p)
  p.setDefaultTimeout(46000)
  await ready()
  const rows=[]
  for(const unit of targets.split('/')){
    const [key,frames]=unit.split(':')
    await click('#courseSwitch');await click('[data-course="'+key+'"]');await ready()
    await tab('views');await view('top')
    assert.ok(await p.isVisible('#world'))
    for(const i of frames.split(',').map(Number)){
      if(await frame()!==i)await seek(i)
      await wait(2)
      const {file,...row}=await p.locator('#world').evaluate(capture)
      row.key=key;row.i=i
      writeFileSync(dir+'/'+key+'-top-'+i+'.png',Buffer.from(file,'base64'))
      rows.push(row)
      console.log(key,i,row.suspect,'#d4dfea pixels, longest run',row.longest)
      writeFileSync(dir+'/edges.json',JSON.stringify(rows,null,2))
      if(DETAIL&&i===148)await shot('page-'+key)
    }
    if(DETAIL){
      await seek(148);await view('driver');await shot(key+'-driver')
      await view('orbit');await shot(key+'-orbit')
      await tab('lesson');await action('find');await action('hint')
      await shot(key+'-glass')
      await action('top');await shot(key+'-goal')
      await action('compare');await shot(key+'-compare')
    }
  }
  if(!BEFORE)assert.deepEqual(rows.filter(q=>q.longest>4||q.suspect>20),[])
},{width,height})
