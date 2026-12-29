import assert from 'node:assert/strict'
import {inspect} from './session.mjs'
const src=process.env.PAGE_PATH||'dist/'
await inspect(process.env.ROUND||'03/web',src,async(p,shot)=>{
  const errors=[]
  p.on('console',m=>{if(/INVALID_OPERATION|INVALID_FRAMEBUFFER|WebGL:.*error/i.test(m.text()))errors.push(m.text())})
  await p.locator('#loading').waitFor({state:'hidden'})
  const wait=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
  const click=async target=>{await p.locator(target).first().click();await wait()}
  const view=k=>click('[data-view='+k+']')
  const tab=k=>click('[data-tab='+k+']')
  const seek=async i=>{
    const r=await p.locator('#rail').boundingBox()
    const last=Number(await p.locator('#scrub').getAttribute('max'))
    await p.mouse.click(r.x+r.width*i/last,r.y+1)
    await wait()
    const off=i-(+await p.inputValue('#scrub'))
    assert.ok(Math.abs(off)<=3)
    for(let j=0;j<Math.abs(off);j++)await click(off>0?'#next':'#prev')
  }
  const snap=async name=>{
    await wait();await shot(name)
    console.log(name,await p.evaluate(()=>{
      const s=window.lesson
      return [+document.querySelector('#scrub').value,document.querySelector('#angle').textContent,
        document.querySelector('#mode').textContent,s?.debug?.triangles,s?.debug?.calls,s?.debug?.mark]
    }))
  }
  await tab('views')
  for(const [k,i] of [['driver',78],['right',264],['wheel',322],['front',440],['front',494],['tire',623],['top',495],['wheel',745],['left',648],['center',343],['backup',928],['orbit',507]]){
    await view(k);await seek(i);await snap(k+'-'+String(i).padStart(4,'0'))
  }
  await tab('lesson')
  await click('[data-event=look]');await snap('watch')
  await click('[data-event=turn]');await snap('turn')
  await tab('views');await view('right')
  for(const [adj,key] of [['Home','in'],['End','out']]){
    if(!await p.locator('details').evaluate(el=>el.open))await click('summary')
    await p.locator('[data-value=mirrorYaw]').press(adj)
    await wait()
    await tab('lesson')
    await click('[data-do=find]');await snap('mirror-'+key)
    if(key==='in'){
      assert.ok(await p.locator('[data-do=resetViewAndFind]').isVisible())
      await click('[data-do=resetViewAndFind]')
      await snap('reset')
      await p.mouse.click(693,327);await wait()
      assert.match(await p.locator('.note h3').textContent(),/找到了/)
    }else{
      await p.mouse.click(693,327);await wait()
      assert.doesNotMatch(await p.locator('.note h3').textContent(),/找到了/)
      await p.mouse.click(463,335);await wait()
      await snap('out-selected')
      assert.match(await p.locator('.note h3').textContent(),/找到了/)
    }
    await tab('views')
  }
  assert.deepEqual(errors,[])
})
