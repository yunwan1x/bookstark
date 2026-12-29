import {inspect} from './session.mjs'
const run=process.env.ROUND||'01/browser-a'
await inspect(run,'dist/',async(p,shot)=>{
 await p.waitForFunction(()=>window.lesson||document.querySelector('#loading button'))
 const debug=async()=>{
  console.log(await p.evaluate(()=>{const d=window.lesson;return d&&[d.f().i,d.s.view,d.debug?.mark,d.debug?.triangles,d.debug?.calls,innerWidth,document.body.scrollHeight]}))
 }
 const wait=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
 const click=async q=>{await p.locator(q).first().click();await wait()}
 await wait();await shot('01-intro');await debug()
 if(!await p.evaluate(()=>!!window.lesson))throw Error('Renderer did not initialize')
 await click('#play');await p.waitForTimeout(550);await click('#play')
 await debug()
 await click('[data-do=find]');await shot('02-mirror');await debug()
 const a=await p.locator('#catch').boundingBox()
 const pick=await p.evaluate(()=>window.lesson.debug.mark)
 if(pick?.visible){await p.mouse.click(a.x+a.width*pick.x,a.y+a.height*pick.y);await wait()}
 await shot('03-hit')
 await click('[data-do=top]');await shot('04-top');await debug()
 await click('[data-do=orbit]');await shot('05-orbit');await debug()
 await click('[data-tab=views]');await click('[data-view=wheel]');await shot('06-wheel');await debug()
 await click('[data-view=driver]');await shot('07-driver')
 await click('[data-view=tire]');await shot('08-tire')
 await click('[data-tab=compare]');await click('[data-do=delta]');await shot('09-compare');await debug()
 await click('[data-do=return]');await shot('10-return')
},{width:1440,height:900})
