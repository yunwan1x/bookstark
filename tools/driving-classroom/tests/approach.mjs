// Follow the learner through the hold, mirror and near point. Check
// the *visible part of the scroll panel*, not just the document size.
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const before=!!process.env.BEFORE,gl=!!process.env.GL
await inspect(process.env.ROUND||'25/before',process.env.PAGE_PATH||'dist/',async(p,shot,dir)=>{
  p.setDefaultTimeout(24000)
  const {wait,ready,action,event,click,frame,seek,tab}=operate(p,{touch:true})
  await ready()
  const rows=[]
  async function save(name){
    await wait(3)
    const entry=await p.evaluate(()=>{
      const $=s=>document.querySelector(s),r=s=>$(s)?.getBoundingClientRect().toJSON()
      const wheel=$('#wheelToPoint')
      function lines(el){
        if(!el)return []
        const range=document.createRange(),walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT)
        const pieces=[]
        while(walker.nextNode()){
          const node=walker.currentNode
          for(let j=0;j<node.length;j++){
            range.setStart(node,j);range.setEnd(node,j+1)
            const {y}=range.getBoundingClientRect()
            if(!pieces.length||Math.abs(pieces.at(-1).y-y)>4)pieces.push({y,text:''})
            pieces.at(-1).text+=node.textContent[j]
          }
        }
        return pieces.map(q=>q.text)
      }
      const side=$('#side')
      return {frame:+$('#scrub').value,mode:$('#mode').innerText,panel:r('#side'),screen:r('#screenBox'),doc:[innerWidth,innerHeight,scrollY],
        overflow:side.scrollWidth-side.clientWidth,axle:r('#frontRow'),marks:r('.stages'),watch:r('[data-do=swing-peek]'),
        text:wheel?.innerText,lines:lines(wheel),msg:$('#frontGap')?.innerText,gap:$('#demoGap')?.innerText,
        choices:[...side.querySelectorAll('[data-do^="distance-"]')].map(e=>e.innerText),detail:r('.distance-choices'),chart:r('#gapPlot'),
        trace:$('#gapPlot')?.getAttribute('aria-label'),cc:$('#subtitles').innerText}
    })
    rows.push({name,...entry})
    writeFileSync(dir+'/observations.json',JSON.stringify(rows,null,2))
    await p.screenshot({path:dir+'/'+name+'.png'})
    console.log(name,entry.frame,entry.lines.join('/'),entry.watch?.bottom,entry.panel.bottom,entry.msg||entry.gap||'',entry.trace||'')
    if(!before){
      assert.ok(entry.overflow<=2,'panel overflow '+entry.overflow)
      if(entry.watch&&name!=='automatic'){
        assert.ok(entry.watch.bottom<=entry.panel.bottom+1&&entry.watch.top>=entry.panel.top-1)
        assert.ok(entry.axle.top>=entry.panel.top-1)
      }
      if(entry.text)assert.ok(entry.lines.some(v=>v.includes('237 cm')))
    }
    return entry
  }
  await event('turn')
  await action('turn-peak')
  await save('entry')
  await action('swing-peek')
  await p.setViewportSize({width:568,height:320})
  await action('swing-top')
  await save('units')
  await action('return')
  await p.setViewportSize({width:390,height:715})
  await action('return')
  await save('back')
  await p.setViewportSize({width:1400,height:885})
  await event('swing');await seek(465)
  const normal=await save('outside')
  await action('reveal')
  const near=await save('minimum')
  assert.equal(near.frame,494)
  if(before)return
  assert.ok(near.choices.length===3)
  assert.ok(near.chart.width>205&&near.chart.height>=56)
  assert.match(near.trace,/最近.*81/)
  await action('distance-first')
  const first=await save('before-sweep')
  assert.equal(first.frame,434)
  await action('distance-last')
  const last=await save('after-sweep')
  assert.equal(last.frame,554)
  await action('distance-near')
  assert.equal(await frame(),494)
  await action('play-approach')
  await p.waitForFunction(()=>+document.querySelector('#scrub').value>=466)
  await click('#play')
  const stop=await save('stopped')
  assert.ok(stop.frame>=466&&stop.frame<544)
  await click('#play')
  await p.waitForFunction(()=>document.querySelector('#play').getAttribute('aria-label')==='播放')
  assert.equal((await save('complete')).frame,last.frame)
  await action('return')
  assert.equal((await save('restored')).frame,normal.frame)
  await p.setViewportSize({width:320,height:568})
  await action('reveal')
  const small=await save('narrow')
  assert.ok(small.detail.top>=small.panel.top-1&&small.detail.bottom<=small.panel.bottom+1)
  await action('distance-first')
  await p.setViewportSize({width:568,height:320})
  await action('distance-last');await save('landscape')
  await action('return')
  await action('lastEvent')
  await p.setViewportSize({width:320,height:568})
  await action('turn-wound');await save('one')
  await action('turn-peak');await save('hold')
  await action('swing-peek');await save('found')
},{width:320,height:568,isMobile:true,hasTouch:true,flags:gl?[]:['--disable-webgl']})
