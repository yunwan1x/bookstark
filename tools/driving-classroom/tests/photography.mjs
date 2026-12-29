// Fixed focal length pairs, with one driver and one orbit sample outside
// the shot list. No direct mutation of the lesson model.
import {inspect} from './session.mjs'
import {operate} from './operate.mjs'
const round=process.env.ROUND||'05/web'
const src=process.env.PAGE_PATH||'dist/'
await inspect(round,src,async(p,shot,dir)=>{
  const {click,wait,seek,view,ready,tab}=operate(p)
  await ready()
  const snap=async(name)=>{
    await wait()
    await shot(name)
    console.log(name,await p.evaluate(()=>[+document.querySelector('#scrub').value,
      document.querySelector('#angle').textContent,document.querySelector('#mode').textContent,
      window.lesson?.debug?.triangles,window.lesson?.debug?.calls]))
  }
  await snap('start')
  await tab('views')
  for(const [key,i] of [
    ['driver',78],['driver',475],['driver',660],['wheel',297],['wheel',322],['wheel',475],
    ['wheel',745],['left',660],['right',264],['front',440],['front',468],['tire',623],
    ['tire',660],['top',495],['backup',928],['orbit',521]
  ]){
    await view(key);await seek(i)
    await snap(key+'-'+String(i).padStart(4,'0'))
  }
  await p.mouse.move(531,385);await p.mouse.down();await p.mouse.move(689,403);await p.mouse.up()
  await snap('side-free')
  await click('#clean');await snap('clean')
  await click('#clean')
  await tab('lesson')
  await click('[data-do=find]')
  await p.mouse.click(691,325)
  await snap('mark')
  if(!/找到了/.test(await p.textContent('.note h3')))throw Error('changed mirror pick')
})
