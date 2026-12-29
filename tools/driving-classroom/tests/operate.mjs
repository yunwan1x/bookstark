import assert from 'node:assert/strict'

export function operate(p,{touch=false}={}){
  const wait=(count=2)=>p.evaluate(n=>new Promise(done=>{
    function frame(){if(--n<=0)done();else requestAnimationFrame(frame)}
    requestAnimationFrame(frame)
  }),count)
  const click=async selector=>{
    const item=p.locator(selector).first()
    await (touch?item.tap():item.click())
    await wait()
  }
  const tab=k=>click('[data-tab="'+k+'"]')
  const view=k=>click('[data-view="'+k+'"]')
  const action=k=>click('[data-do="'+k+'"]')
  const event=k=>click('[data-event="'+k+'"]')
  const frame=async()=>+(await p.inputValue('#scrub'))
  const seek=async(i,accurate=true)=>{
    const r=await p.locator('#rail').boundingBox()
    const last=Number(await p.locator('#scrub').getAttribute('max'))
    const before=await frame()
    const point=[r.x+r.width*i/last,r.y+1]
    if(touch)await p.touchscreen.tap(...point)
    else await p.mouse.click(...point)
    await wait()
    // A tap in the thumb's hit area grabs it without changing its value.
    // Step through nearby frames with the actual buttons.
    const after=await frame()
    const off=i-after
    if(accurate){
      assert.ok(Math.abs(off)<=Math.ceil(last/r.width*(after===before?(touch?24:9):1))+2,'unexpected scrub offset '+off)
      for(let j=0;j<Math.abs(off);j++)await click(off>0?'#next':'#prev')
      assert.equal(await frame(),i)
    }
  }
  const ready=async()=>{
    await p.locator('#loading').waitFor({state:'hidden',timeout:30000})
    await wait()
    if(process.env.CLASSROOM_WIN11&&!process.env.ACCEPT_PLAN&&await p.isVisible('#plan')){
      console.log('Windows initial fallback:',await p.innerText('#recovery'))
      await click('#retry')
      await p.locator('#loading').waitFor({state:'hidden',timeout:20000})
      await wait(5)
      if(await p.isVisible('#plan'))throw Error('Three.js unavailable after real recovery button')
    }
  }
  return {wait,click,tab,view,action,event,frame,seek,ready}
}
