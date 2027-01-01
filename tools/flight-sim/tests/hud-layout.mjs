// Fast layout regression for real flight states. Does not render the 3D scene.
// Run together with arrival-browser and touch-deck-browser on the built app.
import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {build} from 'esbuild'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {resolve} from 'node:path'

const base=fileURLToPath(new URL('..',import.meta.url))
const src=process.env.SIM_ROOT||base
const out=process.env.REVIEW_DIR||resolve(base,'../../artifacts/flight-sim/review/hud')
const bundle=await build({
  bundle:true,write:false,loader:{'.bin':'binary','.webp':'dataurl'},
  alias:{three:resolve(base,'../../static/vendor/three/0.185.1/three.module.min.js')},
  stdin:{resolveDir:src,contents:`
  import {createFlight,step} from './src/sim/flight.js'
  import {groundCommand} from './src/sim/journey.js'
  import {command} from './src/sim/systems.js'
  import {cues,landingHUD} from './src/ui/landing.js'
  import * as departure from './src/ui/departure.js'
  const {departureCue,departureHUD,journeyHUD}=departure
  const $=id=>document.getElementById(id)
  const app=$('app')
  for(const el of document.querySelectorAll('.page,header,#loading,#landing'))el.hidden=true
  $('scene').hidden=$('flight').hidden=false
  app.dataset.page='flight'
  const a=createFlight('final',{model:'a380',auto:true,wet:true})
  const states={start:createFlight('takeoff'),parked:createFlight('takeoff',{model:'a380',wet:true}),short:structuredClone(a)}
  if(!states.parked.system.parking)command(states.parked,'parking')
  states.gate=createFlight('circuit')
  command(states.gate,'battery')
  command(states.gate,'apu')
  for(let i=0;i<120;i++)step(states.gate)
  const trimMessage=command(createFlight('takeoff'),'control','touch')
  for(let i=0;i<120*60&&!a.touch;i++)step(a)
  for(let i=0;i<120;i++)step(a)
  if(!a.touch||groundCommand(a,'exitTaxi')||!a.ground.exitArmed)throw Error('No automatic exit')
  states.roll=structuredClone(a)
  for(let i=0;i<120*100&&(!a.ground.afterLanding||a.yaw<1.4);i++)step(a)
  if(!a.ground.afterLanding||!a.ground.guide)throw Error('No taxi clearance')
  states.link=a
  window.arrange=(phase,view,touch)=>{
    const flight=states[phase],external=view==='tail'||view==='side'
    app.dataset.seat=external||view==='trim'?'pilot':view
    const camera=$('scene').dataset.camera=external?view:'cockpit'
    $('flight').classList.toggle('guidanceRight',!!departure.guidanceOnRight?.(camera,app.dataset.seat,flight.region))
    app.classList.toggle('touchDeck',touch&&!external)
    $('camera').textContent=external?(view==='tail'?'机尾低机位':'跑道侧拍'):'机长视角'
    $('perspective').textContent=external?'第三人称':'第一人称'
    $('seats').hidden=external
    $('touch').hidden=!touch
    $('readout').innerHTML='<span>油门 <b>100%</b></span><span>IAS <b>145 kt</b></span><span>ALT <b>765 ft</b></span><span>HDG <b>337°</b></span><span>俯仰 <b>15°</b></span>'
    $('leave').hidden=phase==='roll'||phase==='link'
    $('leave').textContent=flight.grounded?'停机离座':'起身去客舱'
    $('trimBar').hidden=view!=='trim'
    $('trimAngle').textContent='配平 -3.5°'
    $('flaps').textContent='襟翼 '+flight.flaps+'°'
    landingHUD(flight,false,false)
    departureHUD(flight,false)
    journeyHUD(flight,false)
    const cue=$('cueLine')||$('advice')
    cue.hidden=false
    const text=flight.ground.guide?'沿黄线滑往机位 P1 · 余 '+Math.round(flight.ground.remaining)+' m':
      departureCue(flight,touch)||cues(flight,touch)
    if(departure.setCueLine)departure.setCueLine(cue,text)
    else cue.textContent=text
    const message=$('notice')
    message.hidden=!(view==='trim'&&touch&&phase==='start')
    if(!message.hidden){
      message.textContent=trimMessage
      if($('cueLine'))$('advice').append(message)
    }
  }
  `}
})
const html=(await readFile(resolve(src,'index.html'),'utf8')).replace('/* bundle */',
  await readFile(resolve(src,'style.css'),'utf8'))
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']})
const sizes=[[320,568],[320,690],[360,640],[390,844],[430,932],[568,320],[640,360],[690,320],[768,1024],
  [844,390],[916,484],[960,540],[961,540],[1000,563],[1024,768],[1120,630],[1220,686],[1280,720],[1366,768],[1440,810],[1920,1080]]
const results=[],errors=[]
try{
  const page=await browser.newPage({offline:true})
  page.on('pageerror',e=>errors.push(e.message))
  await page.setContent(html)
  await page.addScriptTag({content:bundle.outputFiles[0].text})
  for(const [width,height] of sizes){
    await page.setViewportSize({width,height})
    const samples=await page.evaluate(()=>{
      const $=id=>document.getElementById(id)
      const rows=[]
      const overlap=(a,b)=>Math.min(a[2],b[2])-Math.max(a[0],b[0])>.5&&Math.min(a[3],b[3])-Math.max(a[1],b[1])>.5
      const frame=e=>{
        const b=e.getBoundingClientRect()
        return [b.left,b.top,b.right,b.bottom].map(v=>+v.toFixed(2))
      }
      const touch=innerWidth<900
      for(const phase of ['start','parked','short','roll','link','gate'])for(const view of ['pilot','wide','tail','trim','side']){
        if(phase==='gate'&&(!['pilot','tail'].includes(view)||touch))continue
        window.arrange(phase,view,touch)
        const issues=[],bounds={},row={phase,view,w:innerWidth,h:innerHeight,bounds,issues}
        rows.push(row)
        if(phase==='gate'&&(!$('push').offsetHeight||!$('engineControls').offsetHeight))issues.push('missing cold-start controls')
        const scene=$('scene').clientHeight
        const dual=view==='wide'&&innerWidth>innerHeight
        // In the wide deck the principal point is offset towards the
        // captain. Use the normal 1672-pixel projection and 305px shift.
        const axis=dual?[.289*innerWidth,.162*scene,.346*innerWidth,.35*scene]:
          [.46*innerWidth,scene*(view==='tail'||view==='side'?.39:.42),.54*innerWidth,scene*.62]
        const cue=$('cueLine')
        if(cue?.offsetWidth&&cue.textContent.includes('油门＋')){
          const range=document.createRange(),label=cue.querySelector('kbd')||cue
          const offset=label.textContent.indexOf('油门＋')
          range.setStart(label.firstChild,offset)
          range.setEnd(label.firstChild,offset+3)
          row.throttle=frame(range)
          if(range.getClientRects().length!==1)issues.push('throttle name split over lines')
        }
        const speeds=$('groundData')
        if(phase==='start'||phase==='parked'){
          const text=document.createRange()
          text.selectNodeContents(speeds)
          row.reference={width:speeds.clientWidth,needed:speeds.scrollWidth,line:frame(text),
            stage:frame($('groundPhase')),speed:frame($('groundSpeed'))}
          if(overlap(row.reference.line,row.reference.speed.map((v,i)=>i===2?v+2:v)))
            issues.push('V speeds crowd GS')
          if(text.getBoundingClientRect().height>1.5*parseFloat(getComputedStyle(speeds).lineHeight))
            issues.push('V speeds on separate lines')
          if(speeds.scrollWidth>speeds.clientWidth+1)issues.push('V speeds overflow')
          const mode=frame($('groundMode'))
          if(overlap(row.reference.line,mode))issues.push('V speeds on mode label')
          // Check clearance of both projected overhead plates, then verify
          // actual button reachability with wiper-browser.
          if(dual&&innerWidth>=808&&innerHeight>=372){
            const scale=Math.min(innerWidth/1672,scene/940)
            const left=innerWidth*.5+295*scale,right=innerWidth*.5+451*scale
            for(const rect of [[left,right],[innerWidth-right,innerWidth-left]]){
              const area=[rect[0],scene-795*scale,rect[1],scene-708*scale]
              for(const id of ['advice','departurePanel'])if(overlap(area,frame($(id))))
                issues.push(id+' on overhead wiper plate')
            }
          }
        }
        for(const id of ['controls','actions','advice','landingCoach','departurePanel','journeyPanel','modeLine','readout','seats','trimBar','notice']){
          const el=$(id)
          if(id==='notice'&&$('advice').contains(el))continue
          if(!el.getClientRects().length)continue
          const box=frame(el)
          if(box[0]<-.5||box[2]>innerWidth+.5||box[3]>innerHeight+.5||box[1]<-.5)issues.push(id+' clipped')
          if(el.scrollWidth-el.clientWidth>2&&id!=='seats')issues.push(id+' wraps outside')
          if(overlap(box,axis))issues.push(id+' on axis')
          // At 960 × 540 the sightline on the ground is around y=113.
          // Keep the forward pilot's far centreline clear as well as the near runway.
          if(view==='pilot'&&['roll','link'].includes(phase)&&innerWidth>=916&&
            overlap(box,[.46*innerWidth,.19*scene,.54*innerWidth,.24*scene]))issues.push(id+' on horizon')
          // Actual A380 full-deck displays begin at 136.5 in a 296px
          // canvas. Reserve a small margin for the moving camera.
          if(dual&&touch&&['landingCoach','departurePanel'].includes(id)&&box[3]>.45*scene)
            issues.push(id+' on display row')
          for(const [other,obstacle] of Object.entries(bounds)){
            if(overlap(box,obstacle))issues.push(other+' + '+id)
          }
          bounds[id]=box
        }
        for(const id of ['landingCoach','departurePanel','trimBar','controls','actions','journeyPanel'])if(bounds[id]){
          const parent=$(id)
          for(const el of parent.querySelectorAll('button,input')){
            if(!el.getClientRects().length)continue
            const [l,t,r,b]=frame(el)
            const control=el.id||el.dataset.ground||el.dataset.code
            if(t<bounds[id][1]-.5||b>bounds[id][3]+.5)issues.push(control+' needs scrolling')
            const hit=document.elementFromPoint((l+r)/2,(t+b)/2)
            if(!el.contains(hit))issues.push(control+' blocked')
          }
        }
        if(touch){
          const visible=$('touch').querySelectorAll('button')
          for(const el of visible){
            const b=frame(el),key=el.dataset.code
            if(b[2]-b[0]<35||b[3]-b[1]<35)issues.push(key+' too small')
            if(document.elementFromPoint((b[0]+b[2])/2,(b[1]+b[3])/2)!==el)issues.push(key+' blocked')
            for(const [name,box] of Object.entries(bounds))if(overlap(box,b))issues.push(name+' + '+key)
            // Include the extremities of the two airliners in side view.
            if(view==='side'&&overlap(b,[.04*innerWidth,.38*scene,.96*innerWidth,.79*scene]))issues.push(key+' on aircraft')
            bounds[key]=b
          }
        }
      }
      return rows
    })
    results.push(...samples)
  }
}finally{
  await browser.close()
  await mkdir(out,{recursive:true})
  await writeFile(resolve(out,'layout.json'),JSON.stringify({results,errors},null,2))
}
const bad=results.filter(r=>r.issues.length)
console.log(results.length,'samples',bad.length,'with conflicts',errors)
for(const [w] of sizes){
  const group=bad.filter(r=>r.w===w)
  if(group.length)console.log(w,group.length,[...new Set(group.flatMap(r=>r.issues))].join(', '))
}
assert.deepEqual(errors,[])
if(process.env.DIAGNOSE!=='1')assert.equal(bad.length,0)
