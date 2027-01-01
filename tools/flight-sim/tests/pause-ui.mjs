// Probe before Playwright's actions can auto-scroll a hidden footer into view.
import assert from 'node:assert/strict'

export async function checkPause(page,{open=false,walk=false,ended=false}={}){
  const sample=await page.evaluate(()=>{
    const el=id=>document.getElementById(id),modal=el('overlay')
    const shown=[...modal.querySelectorAll('button:not([hidden])')].map(button=>{
      const {left,top,width,height,right,bottom}=button.getBoundingClientRect()
      const cx=left+width/2,cy=top+height/2
      return {id:button.id,left,top,width,height,inside:left>=0&&top>=0&&right<=innerWidth&&bottom<=innerHeight,
        hit:document.elementFromPoint(cx,cy)===button,clip:button.scrollWidth>button.clientWidth+1}
    })
    const panel=el('pauseBody')
    return {modal:modal.matches(':modal'),focus:modal.contains(document.activeElement),shown,
      walk:!el('walkHelp').hidden,open:el('keys').open,instructions:!el('keys').hidden,
      body:[panel.clientWidth,panel.clientHeight],overflow:panel.scrollWidth-panel.clientWidth,
      resume:el('resume').textContent,scroll:panel.scrollTop}
  })
  assert.ok(sample.modal&&sample.focus,JSON.stringify(sample))
  assert.equal(sample.walk,walk)
  assert.equal(sample.open,open)
  assert.equal(sample.instructions,!walk&&!ended)
  assert.equal(sample.shown.some(b=>b.id==='resume'),!ended)
  assert.ok(sample.shown.some(b=>b.id==='quit'))
  if(!ended)assert.equal(sample.resume,walk?'继续步行':'继续飞行')
  for(const b of sample.shown){
    assert.ok(b.inside&&b.hit&&!b.clip&&b.width>=64&&b.height>=38,JSON.stringify(sample))
  }
  assert.ok(sample.overflow<=1,JSON.stringify(sample))
  return sample
}
