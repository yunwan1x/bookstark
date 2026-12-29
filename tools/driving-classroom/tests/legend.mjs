import assert from 'node:assert/strict'
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
const round=process.env.ROUND||'08/legend'
await inspect(round,process.env.PAGE_PATH||'dist/',async(p,shot)=>{
  p.setDefaultTimeout(40000)
  const {ready,wait,tab,action,seek,frame}=operate(p)
  await ready()
  await tab('compare')
  await p.locator('[data-value="shift"]').fill('54')
  await wait()
  await action('single-3')
  await seek(775)
  for(const j of [3,1,2]){
    if(j!==3)await action('single-'+j)
    await shot('path-'+j)
    const data=await p.evaluate(()=>{
      const countables=document.querySelectorAll('#legend i')
      const lines=[...document.querySelectorAll('#ink polyline[stroke-width="4.1"]')]
      return {legend:[...countables].map(el=>getComputedStyle(el).borderTopColor),
        real:lines.map(el=>getComputedStyle(el).stroke),kinds:lines.map(el=>el.getAttribute('stroke-dasharray'))}
    })
    console.log('path',j,await frame(),data)
    assert.equal(data.real.length,2)
    assert.deepEqual(data.kinds,['','11 8'])
    assert.deepEqual(data.legend,data.real)
  }
  await action('focus-mirrors')
  await action('finish')
  await action('single-2')
  await action('inspect')
  await shot('contact')
  const ring=p.locator('#ink circle[stroke="#ff9162"]')
  assert.ok(await ring.count()>=1)
  assert.match(await p.textContent('#ink'),/外镜\s+0 cm/)
  console.log('contact',await frame(),await ring.first().boundingBox(),await p.textContent('#ink'))
  await action('return')
  assert.equal(await frame(),0)
},{width:1440,height:960})
