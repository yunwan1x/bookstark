// Check the manual full/close switch without driving the comparison UI.
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
import {strict as assert} from 'node:assert'
import {writeFileSync} from 'node:fs'
const {PAGE_PATH,ROUND,PLAN,TOUCH}=process.env
const [width,height]=TOUCH?[390,844]:[1500,910]
await inspect(ROUND,PAGE_PATH,async(p,shot,dir)=>{
  const {ready,tab,view,click,action,seek,frame,wait}=operate(p,{touch:!!TOUCH})
  await ready()
  await click('#courseSwitch')
  await click('[data-course="merge"]')
  await ready()
  await seek(955)
  await tab('views');await view('top')
  const entries={}
  async function snap(id,i){
    assert.equal(await frame(),i)
    await wait(3)
    const s=await p.evaluate(()=>{
      const el=document.querySelector('#plan').hidden?'#world':'#plan'
      const canvas=document.querySelector(el)
      const data=canvas.toDataURL()
      let code=0
      for(let i=0;i<data.length;i++)code=(code*31+data.charCodeAt(i))|0
      return {code,mode:document.querySelector('#mode').innerText,
        action:document.querySelector('[data-do="near-hero"]').textContent,
        size:[canvas.width,canvas.height]}
    })
    entries[id]={i,...s}
    await shot(id)
    console.log(id,entries[id])
    return s
  }
  const orig=await snap('wide',955)
  assert.equal(orig.action,'近看本车')
  await action('near-hero')
  const car=await snap('near',955)
  assert.notEqual(car.code,orig.code)
  assert.equal(car.action,'看完整间距')
  await click('#prev');await snap('back-one',954)
  await click('#next');assert.equal((await snap('again',955)).code,car.code)
  await action('near-hero')
  assert.equal((await snap('back-wide',955)).code,orig.code)
  await seek(260);await action('near-hero');await snap('near-white',260)
  await view('film');assert.equal(await frame(),260)
  await view('top');assert.equal((await snap('wide-white',260)).action,'近看本车')
  writeFileSync(dir+'/manual.json',JSON.stringify(entries,null,2))
},{width,height,isMobile:!!TOUCH,hasTouch:!!TOUCH,flags:PLAN?['--disable-webgl']:[]})
