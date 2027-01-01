import {chromium} from 'playwright-core'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'

const read=file=>readFile(new URL('../'+file,import.meta.url),'utf8')
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']})
try{
  const p=await browser.newPage({hasTouch:true})
  p.setDefaultTimeout(4000)
  await p.context().setOffline(true)
  const errors=[]
  p.on('pageerror',error=>errors.push(error.message))
  const html=await read('index.html'),css=await read('style.css')
  await p.setContent('<style>'+css+'</style><main id="app" class="walking" data-page="flight"><section id="flight">'+
    html.slice(html.indexOf('<section id="walkPanel"'),html.indexOf('<section id="worldPanel"'))+'</section></main>')
  await p.addScriptTag({content:(await read('src/ui/walk-tools.js')).replace('export function','function')})
  await p.evaluate(()=>{
    const $=id=>document.getElementById(id)
    $('walkPanel').hidden=$('terminalMap').hidden=$('followGuest').hidden=$('reboard').hidden=false
    $('ownTurn').hidden=$('spotter').hidden=false
    $('ownTurn').textContent='本机接机演练'
    $('followGuest').onclick=function(){
      this.textContent=this.classList.toggle('current')?'返回步行':'跟拍旅客'
    }
    $('terminalMap').onclick=()=>$('terminalGuide').showModal()
    $('where').textContent='上层商务舱'
    $('meters').textContent='驾驶舱 48 m'
    window.tools=walkTools($)
  })
  const toggle=p.locator('#walkMore')
  const settled=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
  async function whole(expected){
    await settled()
    const state=await p.evaluate(()=>{
      const box=walkChoices.getBoundingClientRect(),visible=[],bad=[]
      for(const button of walkRow.children){
        const b=button.getBoundingClientRect(),name=button.id||button.dataset.place
        if(Math.min(b.right,box.right)-Math.max(b.left,box.left)<.75)continue
        const text=document.createRange()
        text.selectNodeContents(button)
        const rect=text.getBoundingClientRect()
        if(b.left<box.left-.75||b.right>box.right+.75||rect.left<b.left||rect.right>b.right||
          document.elementFromPoint(b.left+b.width/2,b.top+b.height/2)!==button)bad.push({
          name,bounds:[b.left,b.right],text:[rect.left,rect.right],viewport:[box.left,box.right],
          hit:document.elementFromPoint(b.left+b.width/2,b.top+b.height/2)?.outerHTML
        })
        visible.push(name)
      }
      return {visible,bad,left:walkChoices.scrollLeft,width:innerWidth}
    })
    assert.deepEqual(state.bad,[],JSON.stringify(state))
    assert.ok(state.visible.length&&(!expected||state.visible.includes(expected)),JSON.stringify(state))
    return state
  }
  for(const [width,height] of [[320,568],[390,844],[844,390],[576,324],[741,410],[1024,768],[1280,720],[1440,900],[1920,1080]]){
    await p.setViewportSize({width,height})
    const first=await whole('terminalMap')
    assert.ok(first.visible.length>=(width===320?4:5),JSON.stringify(first))
    const layout=await p.evaluate(()=>{
      const bar=document.querySelector('#walkTools').getBoundingClientRect()
      const info=document.querySelector('#walkInfo').getBoundingClientRect()
      return {fits:bar.bottom<=info.top||bar.right<=info.left,overflow:walkChoices.scrollWidth>walkChoices.clientWidth}
    })
    assert.ok(layout.fits)
    assert.equal(await toggle.isVisible(),layout.overflow)
    if(!layout.overflow)continue
    await p.evaluate(()=>tools.location('cabin'))
    await toggle.tap()
    assert.ok(await p.locator('[data-place=cabin][aria-current=location]').isVisible())
    await p.evaluate(()=>tools.location('upper'))
    assert.equal(await p.locator('[aria-current=location]').count(),1)
    assert.equal(await toggle.getAttribute('aria-expanded'),'true')
    assert.ok(await p.evaluate(()=>walkChoices.scrollWidth<=walkChoices.clientWidth&&
      document.querySelector('#walkTools').getBoundingClientRect().bottom<=innerHeight))
    await p.locator('[data-place=captain]').tap()
    assert.equal(await toggle.getAttribute('aria-expanded'),'false')
    console.log(width,height,'touch selection OK')
  }
  await p.setViewportSize({width:390,height:844})
  await whole('terminalMap')
  const touch=await p.context().newCDPSession(p)
  const box=await p.locator('#walkChoices').boundingBox()
  const send=(type,u)=>touch.send('Input.dispatchTouchEvent',{type:'touch'+type,
    touchPoints:u?[{x:box.x+box.width*u,y:box.y+box.height/2,id:1}]:[]})
  await p.evaluate(()=>{
    window.snapped=false
    walkChoices.addEventListener('scrollend',()=>window.snapped=true,{once:true})
  })
  await send('Start',.9)
  for(const x of [.78,.62,.44,.27,.12]){
    await send('Move',x)
    await settled()
  }
  await send('End')
  await p.waitForFunction(()=>window.snapped&&walkChoices.scrollLeft>0)
  await touch.detach()
  assert.ok((await whole()).left>0)
  await p.locator('[data-place=windsock]').focus()
  await p.keyboard.press('Tab')
  await whole('captain')
  await p.setViewportSize({width:844,height:390})
  await whole('captain')
  await p.locator('#terminalMap').focus()
  await whole('terminalMap')
  await p.keyboard.press('Enter')
  assert.ok(await p.locator('#terminalGuide').isVisible())
  await p.keyboard.press('Escape')
  await p.locator('#terminalGuide').waitFor({state:'hidden'})
  await toggle.tap()
  await p.locator('#followGuest').tap()
  await whole('followGuest')
  assert.equal(await p.locator('#followGuest.current').textContent(),'返回步行')
  await p.setViewportSize({width:390,height:844})
  await whole('followGuest')
  await p.locator('#followGuest').tap()
  await p.evaluate(()=>{
    walkRow.classList.add('turning')
    turnView.hidden=turnPause.hidden=false
  })
  assert.deepEqual((await whole()).visible,['turnView','turnPause'])
  assert.ok(!await toggle.isVisible())
  await p.setViewportSize({width:320,height:568})
  await p.evaluate(()=>{
    walkRow.classList.remove('turning')
    turnView.hidden=turnPause.hidden=spotter.hidden=ownTurn.hidden=true
    app.classList.add('onboard')
    terminalMap.hidden=followGuest.hidden=reboard.hidden=true
    returnSeat.hidden=walkCabin.hidden=false
    tools.reset()
  })
  await toggle.tap()
  assert.deepEqual(await p.locator('[data-place]:visible').evaluateAll(els=>els.map(e=>e.dataset.place)),['cabin','first','landing','upper'])
  await p.touchscreen.tap(220,520)
  assert.equal(await toggle.getAttribute('aria-expanded'),'false')
  assert.deepEqual(errors,[])
}finally{await browser.close()}
