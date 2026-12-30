import {labels,studyReading,section,displayPosture} from './ui/study.js'
import {liveClock} from './ui/live-clock.js'
import {caption} from './ui/caption.js'
import {approach,markDistance,focusDistance,focusMeasure} from './ui/approach.js'
import {drawSwing,focusSwing} from './ui/swing.js'
import {nextUnambiguous,narratedStep} from './model/cadence.js'
import {returnMarks,windMarks,displayAxle,focusAxle} from './ui/turn.js'
import {fitLabels} from './ui/labels.js'
import {recognition,findClearFrame} from './model/recognition.js'
import {wheelAt,speedKmh} from './ui/readout.js'
import {credits,guidance} from './ui/credits.js'
import {warning,wheelName,clearance,endCondition,objectName,wheelToCorner,compareViewport} from './model/measures.js'
import {interval} from './ui/loop.js'
import {media,frameAt,soundTrack,movieTrack} from './ui/media.js'
import {courses,openCourse} from './courses/catalog.js'
import {directory,showTimeline} from './ui/catalog.js'
import {clamp,FPS,deg} from './model/vehicle.js'
import {glassOptions,mirrors} from './model/optics.js'
import {align} from './model/drive.js'
import {groundMask} from './model/visibility.js'
import {diagram} from './scene/diagram.js'
import {lensProjection,lensPick} from './scene/lens-pick.js'
import {recovery} from './ui/recovery.js'
import {assets,createView} from './scene/view.js'
import {viewOf,shotFor,names} from './scene/cameras.js'
import {icon,icons} from './ui/icons.js'
import {drawOverlay,clipDefs,money,pathColor} from './ui/overlays.js'
import {panel,stamp,pad,guideAt,referenceCorner} from './ui/panels.js'
const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s))
let audio,film,region,issues,savedExperiment=null
const box=$('#screenBox'),scrub=$('#scrub'),ink=$('#ink')
let canvas=$('#world')
let active=openCourse('bay')
let record=active.record
let loaded,web,lastResult,activeEvent,activeGuide,cornerCue,mask,lastPanelHTML
let tick=0,start=0,origin=0,timer,capturing,schedule=0,adaptive=false,lastAdvance=0
const s={tab:'lesson',i:0,playing:false,view:'film',speed:1,lock:false,config:{},orbit:{},checks:{},cc:true,mute:false,pure:false,
  align:'distance',solo:0,inspect:false,offset:.3,focus:'east',show:false,picked:false,picking:false,quiz:false,answer:'',origin:null,variants:null}
const f=()=>record.frames[s.i]
const adjusted=()=>Object.values(s.config).some(Boolean)
function findMoment(){
  const {look,turn}=record.eventIndex
  const preferred=record.study?.preferred??record.arrival?.preferred??turn
  const [start,end]=record.study?.lookRange??[look,turn]
  return findClearFrame(record,web.lens(record.study?.view||'right'),preferred,start,end)??preferred
}
const studyLens=()=>record.study?.view||'right'
const studyWheel=()=>record.study?.anchorWheel??3
const eventAt=()=>record.events.findLast(e=>record.eventIndex[e.id]<=s.i)
function notify(msg,ms=2700){
  clearTimeout(timer)
  const el=$('#notification')
  // In the mirror exercise the caption band is empty. Use it to keep
  // feedback clear of both junctions, even after a viewport rotation.
  if(msg&&(s.picking||s.picked))$('#subtitles').before(el)
  else if(el.parentElement!==box)$('#legend').before(el)
  el.textContent=msg;el.hidden=!msg
  if(msg)timer=setTimeout(()=>el.hidden=true,ms)
}
function bookmark(){
  return {i:s.i,view:s.view,nearHero:!!s.nearHero,tab:s.tab,panelScroll:$('#side').scrollTop,config:{...s.config},settings:!!s.settings,orbit:{...s.orbit},checks:{...s.checks},show:s.show,
    swingStudy:!!s.swingStudy,turnStudy:!!s.turnStudy,picked:s.picked,picking:s.picking,visible:s.visible,quiz:s.quiz,answer:s.answer,measureFront:s.measureFront,loop:s.loop,lock:s.lock}
}
function setOrigin(force=false){
  if(!s.origin||force)s.origin={...bookmark(),origin:s.origin}
}
function reset(){
  exitListening();pace.reset()
  s.nearHero=s.swingStudy=s.turnStudy=false
  s.measureFront=s.quiz=s.picking=s.picked=s.show=false;s.answer='';s.loop=null;s.variants=null
  s.checks={};s.tab='lesson';s.view='film';s.origin=s.resume=null;s.lock=false;pure(false)
}
function pure(on){
  if(on)leavePass()
  s.pure=on;audio?.update(s,true);document.body.classList.toggle('pure',on)
  $('#clean').setAttribute('aria-pressed',String(on))
  const clean=$('#clean')
  clean.title=on?'退出纯画面':'纯画面'
  clean.setAttribute('aria-label',clean.title)
  if(on)$('#mute').after(clean)
  else if(box.clientWidth<625)$('#help').before(clean)
  else $('#loading').before(clean)
  request()
}
function showChapter(){
  const row=$('#chapters')
  const current=row.querySelector('[aria-current="step"]')
  if(!current||!row.clientWidth||row.scrollWidth<=row.clientWidth)return
  const outer=row.getBoundingClientRect(),box=current.getBoundingClientRect()
  if(box.left<outer.left-1||box.right>outer.right+1){
    row.scrollLeft+=box.left-outer.left-(outer.width-box.width)/2
  }
}
function timelineReadout(){
  scrub.value=s.i
  $('#line').style.setProperty('--at',s.i/record.last*100+'%')
  $('#time').innerHTML=(s.variants?'<b>基准</b>':'')+stamp(f().t)+'.'+pad(Math.round((s.i%FPS)*100/FPS))+'<span> / '+stamp(record.duration)+'</span>'
}
// Thin triptychs have no spare space between the car, mirror and
// limiting object. Keep the coloured endpoints in the picture and
// place the numbers under the matching third of the frame.
let lastStrip=''
function branchStrip(enabled){
  const strip=$('#branchStrip')
  strip.hidden=!enabled
  if(!enabled){if(strip.firstChild)strip.replaceChildren();lastStrip='';return}
  const width=box.clientWidth+'px'
  if(strip.style.maxWidth!==width)strip.style.maxWidth=width
  const outcome=s.i===record.last&&record.study?.entryDistances
  const sceneTime=record.study?.sceneTime
  const title=objectName(record,s.focus)+(outcome?' · 首行是片尾净距或触及时的读数，第二行是各自汇入时的净距':
    sceneTime?' · 首行是当前净距，第二行是各栏自己的时间，触框后定格':' · 首行是当前净距，第二行是全程最小值或接触情况')
  if(strip.title!==title){strip.title=title;strip.setAttribute('aria-label',title)}
  const markup=s.variants.map((c,j)=>{
    const i=j?align(record,c,s.i,s.align):s.i
    const now=clearance(c,s.focus,i),near=clearance(c,s.focus),hit=c.frames[i].contact
    const entry=outcome&&c.study.entryDistances
    const label=outcome?(entry?'汇入时 '+money(entry[s.focus],s.focus):'触及'+hit.label+'，未汇入'):
      sceneTime?sceneTime(c,i):hit?warning(hit):(s.focus==='stopLine'?'最终 ':near.d<0?'':'最小 ')+money(near.d,s.focus)
    const which=s.focus==='gateR'?'右 ':s.focus==='gateL'?'左 ':''
    return '<div style="--key:'+pathColor(j)+'"><b>'+labels(record)[j]+'</b> '+which+money(now.d,s.focus)+
      '<small'+(hit?' class="hit"':'')+'>'+label+'</small></div>'
  }).join('')
  if(markup!==lastStrip){strip.innerHTML=markup;lastStrip=markup}
}
function compareReadings(){
  branchStrip(!!s.variants&&!s.solo&&!s.pure&&(box.clientWidth<820||record.study?.strip))
  const card=$('#compareOutcome')
  if(card)card.hidden=s.i!==record.last
  const slot=$('#difference')
  if(!slot||!s.variants)return
  const frames=s.variants.map((c,j)=>j===0?s.i:align(record,c,s.i,s.align))
  const distances=s.variants.map((c,j)=>clearance(c,s.focus,frames[j]).d)
  for(const el of $$('[data-current]')){
    const j=+el.dataset.current
    const title=s.focus==='edge'?wheelName(clearance(s.variants[j],s.focus,frames[j]).wheel)+' ':''
    const next=title+money(distances[j],s.focus)
    if(el.textContent!==next)el.textContent=next
  }
  const d=Math.max(...distances.map(x=>Math.abs(Math.round(x*100)-Math.round(distances[0]*100))))
  const hit=s.variants.some((c,j)=>c.contact&&frames[j]>=c.contact.i)
  const amount=s.focus==='backWall'?money(Math.max(...distances.map(x=>Math.abs(x-distances[0]))),'backWall'):record.study?.simultaneous&&d>=1000?(d/100).toFixed(1)+' m':d+' cm'
  const next=objectName(record,s.focus)+' · 当前与基准最大相差约 '+amount+(hit?'，触及后定格':'')
  if(slot.textContent!==next)slot.textContent=next
}
function sync(){
  region?.draw()
  const item=eventAt()
  const changed=item!==activeEvent,previousGuide=activeGuide
  activeEvent=item;activeGuide=guideAt(record,s.i);cornerCue=referenceCorner(s,record)
  const side=$('#side'),oldTab=side.dataset.tab
  const scroll=side.scrollTop,details=side.querySelector('details')?.open
  if(oldTab==='views'&&details!=null)s.settings=details
  s.diagram=!!web?.diagram
  const markup=panel(s,record,item)
  // Preserve the active button and the pointer's target while a quiz
  // plays through several lesson events with an unchanged question.
  if(lastPanelHTML!==markup){side.innerHTML=markup;lastPanelHTML=markup}
  side.dataset.tab=s.tab
  if(s.diagram){
    for(const b of $$('[data-view]'))b.disabled=!['film','top','wheel',...mirrors,...(record.study?.ruler?['side']:[]),...(record.diagram?.crest?['front']:[])].includes(b.dataset.view)
    for(const b of $$('[data-do="orbit"],[data-do="live"]'))b.disabled=true
  }
  side.scrollTop=oldTab===s.tab?scroll:0
  for(const b of $$('nav button'))b.classList.toggle('active',s.tab===b.dataset.tab)
  const timelineLabel=s.variants?'基准组':''
  $('#controls').classList.toggle('baseline',!!s.variants)
  scrub.setAttribute('aria-label',timelineLabel+'播放进度')
  $('#chapters').setAttribute('aria-label',timelineLabel+'章节')
  for(const b of $$('#chapters button')){
    const on=item.id===b.dataset.event
    b.classList.toggle('active',on)
    const tag=b.querySelector('b')
    if(on&&s.variants&&!tag){
      const t=document.createElement('b');t.textContent='基准';b.prepend(t)
    }else if(!on||!s.variants)tag?.remove()
    if(on)b.setAttribute('aria-current','step')
    else b.removeAttribute('aria-current')
  }
  if(changed)showChapter()
  if(s.tab==='lesson'&&side.clientHeight<420&&!s.quiz&&!s.picking&&!s.picked&&
      (activeGuide!==previousGuide||oldTab!=='lesson'||!s.playing)){
    if(activeGuide?.measure)requestAnimationFrame(focusMeasure)
    if(activeGuide?.sweep)requestAnimationFrame(focusSwing)
  }
  if(changed&&s.tab==='lesson'&&side.querySelector('.turn-marks')&&box.clientWidth<640)requestAnimationFrame(focusAxle)
  for(const key of ['cc','mute','repeat'])$('#'+key).setAttribute('aria-pressed',String(!!(key==='repeat'?s.loop:s[key])))
  $('#mute').innerHTML=icon(s.mute?'mute':'volume')
  $('#catch').className=s.view==='orbit'?'explore':s.picking?'seek':''
  if(!s.variants)branchStrip(false)
  if(s.variants){
    if(+scrub.value!==s.i)timelineReadout()
    // Never show the new minimum beside the previous frame's reading,
    // even while a slow graphics queue prepares the three projections.
    compareReadings()
    $('#subtitles').textContent=''
    const optics=record.objects.some(o=>o.kind==='mirror'||o.kind==='pier')
    const basis=record.study?.measureNote||('车身用外接框估算，'+(optics?'外镜只在设有镜壳检测的障碍处另计。':'未计外镜。')+
      (s.variants.some(c=>c.contact)?'首次触及后定格。':''))
    $('#result').innerHTML='<div class="eyebrow">'+(record.study?.outcomeTitle||'各方案最终结果')+'</div>'+s.variants.map((c,j)=>
      '<p class="fine"><b>'+labels(record)[j]+'</b>　'+endCondition(c,money)+'</p>').join('')+
      '<p class="fine">'+basis+'</p>'
  }
}
// The learner can keep the detailed camera, or listen at the same
// source frame using the matching movie or a light diagram. Neither
// option changes the trajectory, seat or mirrors.
let listening=null,explainSlow=false,slowTimer=0
function exitListening(){
  listening?.plan.dispose()
  listening=null
}
function liveNotice(){
  // Stop an early voice immediately. Offer an alternative only if the
  // delay persists. A single cold frame can be slow on a healthy GPU.
  if(!s.slowVoice){
    if(slowTimer)clearTimeout(slowTimer)
    slowTimer=0
    explainSlow=false
  }else if(!explainSlow&&!slowTimer&&s.playing&&!s.mute&&!s.pure){
    slowTimer=setTimeout(()=>{
      slowTimer=0
      if(!s.slowVoice||!s.playing)return
      explainSlow=true
      liveNotice()
    },620)
  }
  const node=$('#slowNotice')
  const show=!!listening||explainSlow&&s.slowVoice&&!s.mute&&!s.pass&&!s.pure
  node.hidden=!show
  if(!show)return
  const movie=!adjusted()&&film.available(s.i)
  const label=listening?'图解听讲 · 镜框细节已简化':
    '此机位渲染较慢，讲解已暂停。'+(s.cc?'仍可看字幕。':'')
  const text=node.querySelector('span')
  if(text.textContent!==label)text.textContent=label
  $('#slowLive').hidden=!listening
  $('#slowFilm').hidden=!!listening||!movie
  $('#slowPlan').hidden=!!listening||movie
}
const pace=liveClock(slow=>{
  s.slowVoice=slow
  if(s.playing&&!s.filmVoice&&audio){
    if(slow){
      s.warming=false
      audio.stop()
    }else{
      start=lastAdvance=performance.now()
      origin=s.i;adaptive=false
      audio.update(s,true)
    }
  }
  liveNotice()
})
function changePresentation(mode){
  const camera=listening?.camera??s.view
  stop()
  exitListening()
  pace.reset()
  if(mode==='plan')listening={plan:diagram($('#plan'),record,s.config),camera,record}
  setView(mode==='live'?camera:'film')
  liveNotice()
}
function paint(){
  schedule=0
  if(!web)return
  if(listening&&(web.diagram||s.view!=='film'||s.variants||s.pass||s.quiz||s.picking||s.picked||listening.record!==record))exitListening()
  const target=listening?.plan||web
  if(s.playing&&target.busy()&&!(s.view==='film'&&!adjusted()&&film.available(s.i))){request();return}
  const w=box.clientWidth,h=box.clientHeight
  if(w<2||h<2)return // Hidden iframe or transient zero-size viewport. ResizeObserver paints on return.
  const clean=$('#clean')
  const outside=w<625||s.variants&&!s.solo
  if(!s.pure&&outside&&clean.parentElement===box)$('#help').before(clean)
  if(!s.pure&&!outside&&clean.parentElement!==box)$('#loading').before(clean)
  target.size(w,h,Math.min(devicePixelRatio||1,1440/Math.max(1,w)))
  const solo=s.variants&&s.solo
  const pairedQuiz=s.quiz&&!s.variants&&record.study?.quizVariant
  const arr=pairedQuiz?[record,active.cache.read({variant:pairedQuiz})]:
    solo?[s.variants[solo-1]]:s.variants||[record]
  const n=arr.length
  const settings={...s.config,pure:s.pure,...(s.view==='orbit'?s.orbit:{}),cutaway:s.checks.cutaway&&!s.pure}
  const el=$('#badge')
  el.style.display=n>1?'none':''
  const fr=f()
  const previous=s.sight
  if(s.quiz||s.picking||s.picked||s.view===studyLens()||fr.t>=5.3&&fr.t<=13.1){
    s.sight=recognition(record,fr,web.lens(studyLens()))
    s.canSeeLine=s.sight==='full'
  }
  const sightChanged=previous!==s.sight
  const progress=arr.map((c,j)=>pairedQuiz||(solo?solo-1:j)===0?s.i:align(record,c,s.i,s.align))
  // Only the common scale and this panel's own tracking centre affect
  // its pixels. Other cars can keep moving while one view is stationary.
  let centers
  if(n>1&&!pairedQuiz){
    const {centers:positions,...layout}=compareViewport(arr.map((c,j)=>[c,c.frames[progress[j]]]),fr,s.focus,s.fullRange)
    centers=positions
    Object.assign(settings,layout)
  }
  settings.angleStrip=w<720
  const study=section(record,s.i,s.picked)
  settings.locate=s.show&&study?.mark!==false
  settings.solo=!!solo||!!(s.nearHero&&study?.entryDistances&&s.tab==='views'&&s.view==='top'&&!s.variants)
  settings.sideProfile=!!(pairedQuiz||s.variants&&study?.ruler&&s.fullRange&&!s.inspect&&s.focus==='backWall')
  if(s.variants&&(s.focus==='blocks'||s.focus==='inside'&&s.inspect)&&!s.pure)settings.cutaway=true
  // A marked exercise can stay on the original director's plate. A
  // changed seat, mirror, route or camera always uses a fresh rendering.
  // A momentary steering study rejoins the director on playback.
  // A manually locked camera stays put across every cut.
  if(s.playing&&s.turnStudy&&!s.lock&&s.view==='wheel'&&shotFor(fr)!=='wheel'){
    s.turnStudy=false;s.view='film'
  }
  const exercise=(s.picking||s.picked)&&s.view===studyLens()
  const onPlate=exercise&&film.clip?.cuts.findLast(([start])=>start<=s.i)?.[1]==='right'&&
    film.clip?.mirrorFrames?.[s.i]!==undefined
  const wheelStudy=s.turnStudy&&s.view==='wheel'&&film.clip?.cuts.findLast(([start])=>start<=s.i)?.[1]==='wheel'
  const allowFilm=(s.view==='film'||onPlate||wheelStudy)&&!s.variants&&!adjusted()
  s.silence=!!fr.contact
  const bundled=!!(allowFilm&&film.clip?.audio&&film.available(s.i))
  if(s.filmVoice!==bundled){
    s.filmVoice=bundled
    // Suspend the detached track before starting the native stream.
    // Returning to a free camera resumes exactly at this source frame.
    if(bundled)audio.stop()
    else audio.update(s,true)
  }
  const inVideo=allowFilm&&film.show(s)
  if(!allowFilm)film.hide()
  const movieVisible=!!inVideo&&!$('#movie').hidden
  canvas.hidden=!!target.diagram||movieVisible
  $('#plan').hidden=!target.diagram||movieVisible
  const drawingAt=performance.now()
  let html=clipDefs(n),angle=''
  if(s.checks.blind&&!mask)mask=groundMask(glassOptions(record,s.config),record.car,record.diagram?.crest?record.diagram:null)
  for(const [j,c] of arr.entries()){
    const branch=solo?solo-1:j
    const i=progress[j]
    if(settings.follow)settings.centerZ=centers?.[j]??c.frames[i].z+(c.car.rear-c.car.wb-c.car.front)*.5
    settings.detail=solo&&s.inspect?clearance(c,s.focus,i):null
    // solve() holds every physical state at first contact. The independent
    // comparison clocks and overlays still receive their own progress.
    const pose=n>1&&s.view==='top'?c.frames[i].contact?.i??i:i
    const ctx=inVideo?{shot:viewOf(fr,film.clip.cuts?.findLast(([i])=>i<=s.i)?.[1]??'film')}:target.draw(c.frames[pose],s.view,settings,j,n)
    if(onPlate&&inVideo){
      const g=web.lens('right')
      Object.assign(ctx,lensPick(c,c.frames[i],g,lensProjection('right',{},g),film.clip.mirrorFrames[i]))
    }
    if(!j){lastResult=ctx;angle=ctx.shot.treadDetail?'轮胎剖视':settings.detail?'最近点放大':ctx.shot.lifted?'环绕 · 自动避障':record.angleNames?.[ctx.shot.key]||names[ctx.shot.key]}
    if((!inVideo||onPlate&&movieVisible&&!$('#movie').seeking)&&!s.pure)html+=drawOverlay(ctx,c,i,{showTarget:settings.locate&&(!ctx.shot.glass||ctx.shot.glass===studyLens()&&s.canSeeLine),checks:s.checks,ruler:pairedQuiz?!!s.answer:!s.quiz&&(s.view!=='side'||s.checks.ruler),quizLabel:pairedQuiz?c.car.name:null,index:j,cols:n,branch,screenWidth:w,externalReadings:n>1&&(w<820||record.study?.strip),focus:s.variants?s.focus:s.measureFront?'opposite':study?.focus,detail:settings.detail,
      blindPolygons:s.checks.blind?mask(c.frames[i]):null})
  }
  if(!inVideo)target.submitted()
  if(!inVideo&&!target.diagram&&!s.variants&&!s.quiz&&!s.pass&&!s.picking&&!s.picked&&!bundled)
    pace.sampleDraw(target,s.view,lastResult,drawingAt,s.playing&&!s.warming)
  else pace.reset()
  liveNotice()
  ink.innerHTML=html
  $('#angle').textContent=solo?labels(record)[solo-1]+' · '+angle:angle
  $('#mode').textContent=inVideo?(film.positioning?'定位中':film.clip.width>=1280?'高清示范':'试渲片段'):lastResult.diagram||'实时三维'
  $('#mode').classList.toggle('hd',!!inVideo)
  el.classList.toggle('rack',!inVideo&&!!target.diagram&&lastResult.shot.key==='wheel'&&w<575)
  const angles=$('#rackAngles')
  angles.hidden=s.pure||inVideo||!target.diagram||!settings.angleStrip||lastResult.shot.key!=='wheel'
  if(!angles.hidden){
    const text=fr.front.map((theta,i)=>(i?'右':'左')+'前轮 '+
      (Math.abs(theta*deg)<.05?'0.0°':(theta>0?'右偏 ':'左偏 ')+Math.abs(theta*deg).toFixed(1)+'°'))
    angles.textContent=text.join('　·　')
  }
  const info=$('#telemetry')
  info.classList.toggle('steering',lastResult.shot.key==='wheel')
  const {position:wheelPosition,action,center}=wheelAt(record.frames,s.i)
  info.innerHTML=n===1&&(s.checks.angle||lastResult.shot.key==='wheel'||lastResult.shot.key==='driver'&&!center)?
    '<span class="travel"><b>'+fr.gear+'</b> '+speedKmh(fr.speed)+' km/h</span> <span class="wheel-position">方向盘 <b>'+wheelPosition+'</b></span> <span class="handwheel-motion">'+action+'</span>':''
  if(!s.variants&&fr.signal&&['driver','wheel'].includes(lastResult.shot.key))
    info.innerHTML='<span class="turn-light'+(fr.flash?' lit':'')+'">'+(fr.signal<0?'← 左灯':'右灯 →')+'</span>'+info.innerHTML
  if(s.tab==='lesson'&&s.view==='top'&&study?.posture?.events.includes(eventAt().id)&&!s.quiz&&!s.picking&&!s.picked&&!s.variants){
    const yaw=(fr.yaw-study.posture.bayHeading)*deg
    const heading=Math.abs(yaw)<.05?'接近平行':'车头偏'+(yaw>0?'右':'左')+' '+Math.abs(yaw).toFixed(1)+'°'
    info.innerHTML='<span>车身与车位线　<b>'+heading+'</b></span>'
  }
  if(solo){
    const c=arr[0],current=c.frames[progress[0]]
    const seconds=(current.contact?.i??current.i)/FPS
    const state=current.contact?warning(current.contact):'已行 '+current.s.toFixed(1)+' m'
    const branchLabel=labels(c)[solo-1]
    if(s.i===record.last&&record.study?.entryDistances){
      // When the selector scrolls the outcome card out of sight, keep the
      // two moments distinct in the caption attached to this viewport.
      const entry=c.study.entryDistances,who=objectName(c,s.focus)
      const now=money(clearance(c,s.focus,current.i).d,s.focus)
      info.textContent=entry?
        branchLabel+' · '+who+'片尾 '+now+' · 汇入时 '+money(entry[s.focus],s.focus):
        branchLabel+' '+seconds.toFixed(2)+' s · '+state+'，未汇入'
    }else info.textContent=branchLabel+' '+seconds.toFixed(2)+' s · '+current.gear+' 挡 · '+state
  }else if(!s.variants&&fr.contact)info.textContent=warning(fr.contact)+' · 停止推算'
  box.classList.toggle('comparison',!!s.variants)
  const leg=[]
  const branch=solo?solo-1:0
  if(s.checks.wheels){
    for(const [j,label] of ['左前','右前','左后','右后'].entries())leg.push([pathColor(branch,j),'solid',label])
  }else if(s.checks.past)leg.push([pathColor(branch,studyWheel()),'solid',wheelName(studyWheel())])
  if(s.checks.future||s.checks.wheels)leg.push([pathColor(branch,studyWheel()),'dashed','预测'])
  if(s.checks.sweep)leg.push(['#f9bb6d','dashed','车角扫掠'])
  if(s.checks.blind)leg.push(['#ee928b','solid','地面盲区'])
  $('#legend').innerHTML=n===1&&!settings.detail&&(lastResult.shot.key==='top'||lastResult.shot.key==='orbit'&&lastResult.shot.pos.y-lastResult.shot.at.y>lastResult.shot.pos.distanceTo(lastResult.shot.at)*.56)?leg.map(([col,kind,k])=>'<span><i style="border-top:3px '+kind+' '+col+'"></i>'+k+'</span>').join(''):''
  fitLabels(ink,box,n===1&&!s.pure&&html.includes('data-callout'))
  timelineReadout()
  audio.gate(s.silence||s.warming)
  const line=s.pass?.kind==='correction'&&s.cc?
    record.study.correctionPass.caption(s.i,s.diagram):
    s.pass?.kind==='approach'&&s.cc?
    '看车头和对面车辆之间的距离':
    s.pass?.kind==='swing'&&s.cc?
    '慢放 · 观察近处线角在右镜里的移动':
    s.pass?.kind==='arrival'&&s.cc?
    (s.canSeeLine?'慢放 · 找找白线拐向空位的内角':'慢放 · 等近处的折角露全'):
    s.cc&&!s.quiz&&!s.picking&&!s.picked&&!s.variants?(fr.contact?'接触后停止推算，请先停车确认。':s.voice.find(v=>fr.t>=v[0]&&fr.t<v[1])?.[2]||''):''
  const source=shotFor(fr)
  const mismatch=line&&!s.pass&&lastResult.shot.key!==source
  const subtitles=$('#subtitles')
  const subject=mismatch?record.subjects?.find(q=>q.start<=fr.t&&fr.t<q.end)?.subject:''
  const close=lastResult.shot.key==='tire'
  const tireChange=s.tread!==close
  s.tread=close
  const cue=!line&&close&&s.cc&&!s.variants&&!s.quiz&&!s.picking&&!s.picked&&!fr.contact?'近处是右后轮，远处是右前轮。':''
  const phrase=exercise&&record.study?(s.picked?'已选中。切到俯视对照同一个点。':!lastResult.mark?.visible?'这时目标不在视野内。':record.study.tip):exercise?(s.picked?'点中了。切到俯视，看看同一个拐角。':
    s.sight==='partial'?'还没露全，等白线的两段都看清。':
    !lastResult.mark?.visible?'这里看不到完整的折角。':
    referenceCorner(s,record)?'点近处白线拐向空位的内角。':'点右邻车旁白线拐向空位的内角。'):line||cue
  caption(subtitles,{line:phrase,subject,source:mismatch?(record.angleNames?.[source]||names[source]):'',
    canFollow:mismatch&&s.view!=='film'&&(!web.diagram||film.available(s.i)&&!adjusted()||['wheel','left','right','center','top'].includes(source))})
  const visible=!!lastResult?.mark?.visible
  const change=visible!==s.visible
  s.visible=visible
  const context=$('#studyStatus')
  const custom=s.pure&&(s.variants||adjusted())
  const fallback=s.pure&&target.diagram
  const status=listening?'图解听讲 · '+lastResult.diagram:fallback?(inVideo?'高清示范 · 其余机位使用示意图':'三维暂不可用 · '+lastResult.diagram):''
  context.hidden=!custom&&!fallback
  const extra=custom?(s.variants?(record.study?.heading||'时机对照'):'自定义路线')+(s.variants?
    (arr.some((c,j)=>c.frames[progress[j]].contact)?' · 接触后定格':''):fr.contact?' · 触及'+fr.contact.label+'后定格':''):''
  context.textContent=[status,extra].filter(Boolean).join(' ｜ ')
  if(s.swingStudy&&!guideAt(record,s.i)?.sweep)s.swingStudy=false
  const touchChanged=s.held!==!!fr.contact
  s.held=!!fr.contact
  if(touchChanged||tireChange||sightChanged||activeEvent!==eventAt()||activeGuide!==guideAt(record,s.i)||s.picking&&cornerCue!==referenceCorner(s,record)||change&&(s.picking||s.picked))sync()
  if(study?.posture&&s.tab==='lesson'&&study.posture.events.includes(activeEvent.id))
    displayPosture($('#side'),study.posture,record.eventIndex,s.i,lastResult.shot.key)
  const plot=$('#swingPlot')
  if(plot)drawSwing(plot,record,fr,!!s.swingStudy)
  const axle=$('#frontRow')
  if(axle)displayAxle(axle,fr,record,lastResult.shot.key,s.view==='film')
  if($('#demoGap')){
    const g=clearance(record,activeGuide.measure,s.i)
    const n=activeGuide.near
    const trend=Math.abs(n.i-s.i)<4?'最近':s.i<n.i?'靠近中':'已远离'
    $('#demoGap').textContent=money(g.d)+' · '+trend
  }
  if($('#frontGap')){
    const g=clearance(record,'opposite',s.i)
    $('#frontGap').innerHTML='<span class="distance">'+money(g.d)+'</span> · 全程最小 <span class="distance">'+money(record.min.opposite.d)+'</span>'
    markDistance(record,s.i)
  }
  if($('#studyReading'))$('#studyReading').innerHTML=studyReading(record,s.i,s.picked,s.config,web.lens(studyLens()))
  if($('#wheelToPoint')){
    $('#wheelToPoint').innerHTML=wheelName(studyWheel())+'中心至'+(record.goal.short||'线角')+' <span class="distance">'+money(wheelToCorner(record,fr,studyWheel()))+'</span>'
    const guide=s.checks.gap&&lastResult.shot.key==='top'&&lastResult?.mark?.visible
    const sight=recognition(record,fr,web.lens(studyLens()))
    const label=({left:'左镜',right:'右镜',center:'中央后视镜'})[studyLens()]
    $('#mirrorState').textContent=(sight==='full'?label+'中可见。':sight==='partial'?label+'里只有部分白线，折角难辨。':label+'中看不到。')+
      (guide?'白色点线连接轮心与观察点的投影，黄色线段标示障碍物净距。':'切到俯视并开启净距，可看连线。')
  }
  if($('#minGap'))$('#minGap').hidden=s.i<activeGuide.near.i
  if($('#restGap')){
    const wall=clearance(record,'wall',s.i),blocks=clearance(record,'blocks',s.i)
    $('#restGap').innerHTML='<span>车尾至后墙 '+money(wall.d)+'</span><span>轮胎至挡块 '+money(blocks.d)+'</span>'
  }
  if(s.variants){
    if(solo)$('#subtitles').textContent=info.textContent
    compareReadings()
  }
}
function request(){if(!schedule)schedule=requestAnimationFrame(paint)}
function seek(i){
  notify('')
  s.i=clamp(Math.round(i),0,record.last)
  origin=s.i;start=lastAdvance=performance.now();adaptive=false;film?.jump();audio?.update(s,true);request()
}
function transport(){
  $('#play').innerHTML=icon(s.playing?'pause':'play')
  $('#play').title=(s.playing?'暂停':'播放')+'（空格）'
  $('#play').setAttribute('aria-label',s.playing?'暂停':'播放')
}
function run(now){
  if(!s.playing)return
  const delivered=film.clock()
  if(delivered===null&&!listening&&web.busy()){
    tick=requestAnimationFrame(run);return
  }
  // Once the first *moving* pose is presented, start its narration at
  // that source time. Shader compilation can block the entire browser
  // thread, even when the previous paused frame was already available.
  if(s.warming){
    s.warming=false
    origin=s.i;start=lastAdvance=now
    audio.update(s,true)
  }
  let step,hearing=null
  if(delivered!==null){
    step=delivered;start=now;origin=step
  }else{
    step=frameAt(origin,now-start,s.speed,record.last)
    if(!adaptive){
      hearing=audio.frameClock(s)
      if(hearing!=null){
        step=narratedStep(s.i,hearing,now-lastAdvance,s.speed,record.last)
        // If narration stops or the learner mutes, continue from the last
        // heard sample, including its sub-frame remainder.
        origin=step
        start=now-1000*Math.max(0,hearing-step)/(s.speed*FPS)
      }
    }
    if(s.view==='film'&&!adjusted()&&film.clip&&s.i<film.clip.first&&step>=film.clip.first&&film.available(film.clip.first))step=film.clip.first
  }
  // On a 60 Hz display a late refresh can cross two 30 Hz ticks.
  // Use this refresh and the following one. Larger delays still catch up
  // directly, and an actual video frame always owns its presentation time.
  if(delivered===null&&hearing==null&&s.speed<=1&&step===s.i+2&&now-lastAdvance<57)step=s.i+1
  if(delivered===null&&s.slowVoice&&!s.pure&&!s.pass){
    // Don't skip whole spoken cues while the visual queue is backed up.
    const boundary=record.events.find(e=>record.eventIndex[e.id]>s.i)
    const limit=Math.min(s.i+Math.max(1,Math.round(6*s.speed)),boundary?record.eventIndex[boundary.id]:record.last)
    if(step>limit){origin=step=limit;start=now}
  }
  if(s.pass&&step>=s.pass.hold){
    const {hold,kind}=s.pass
    stop()
    if(kind==='arrival'){
      s.picking=true;s.picked=s.show=false
      s.view='right'
    }
    seek(hold);sync()
    if(kind==='arrival')revealExercise()
    return
  }
  const visibleTurn=['wheel','driver','film'].includes(s.view)
  const guarded=delivered===null&&visibleTurn&&step>s.i?nextUnambiguous(record.frames,s.i,step):step
  const limited=guarded!==step
  if(limited){origin=step=guarded;start=now}
  // A busy graphics queue must not leap over the real-time part of a
  // short loop. Bound the stride and present the last sample before wrapping.
  if(s.loop&&delivered===null&&step>s.i){
    const cap=clamp(Math.floor((s.loop[1]-s.loop[0])/9),1,Math.ceil(5*s.speed))
    const last=s.loop[1]-1
    if(s.i<last&&step>Math.min(s.i+cap,last)){
      step=Math.min(s.i+cap,last);origin=step;start=now
    }
  }
  if(s.loop&&step>=s.loop[1]){start=now;origin=step=s.loop[0];s.i=step;film.jump();audio.update(s,true);paint()}
  if(step>=record.last){stop();seek(record.last);return}
  if(s.i!==step){
    if(schedule)cancelAnimationFrame(schedule)
    const elapsed=Math.max(now-lastAdvance,1),progress=step-s.i
    lastAdvance=now
    s.i=step;paint()
    if(limited||adaptive)audio.adapt(s,limited?progress*1000/(elapsed*FPS):s.speed)
    if(delivered!==null||s.loop||limited||adaptive)audio.follow(s)
    adaptive=limited
  }
  tick=requestAnimationFrame(run)
}
function leavePass(){
  if(!s.pass)return
  s.speed=s.pass.originalRate
  $('#speed').value=s.speed+'×'
  s.pass=null
  sync()
}
function slowPass(kind,{start,rate,hold}){
  stop();clearExperiment();pure(false)
  s.pass={kind,originalRate:s.speed,hold}
  s.speed=rate;$('#speed').value=rate+'×'
  s.checks={};s.show=s.picked=s.picking=s.turnStudy=false
  s.swingStudy=kind==='swing'
  s.view=kind==='approach'?'top':'film'
  if(kind==='correction'){
    s.view=s.diagram?'wheel':'driver'
    s.lock=false;s.measureFront=false;s.checks.angle=true
    $('#side').scrollTop=0
  }
  if(kind==='approach'){s.measureFront=true;s.checks={gap:true,sweep:true}}
  seek(start);sync();play()
  if(kind==='swing')requestAnimationFrame(focusSwing)
  if(kind==='approach')requestAnimationFrame(focusDistance)
}
function stop(pausing=false){
  s.warming=false;s.playing=false;audio?.stop();$('#movie').pause();film?.jump()
  if(!pausing)leavePass()
  cancelAnimationFrame(tick);transport();request()
}
function play(){
  if(!web)return
  if(s.playing)return stop(true)
  if(s.i===record.last)seek(s.loop?.[0]||0)
  if(s.loop&&(s.i<s.loop[0]||s.i>=s.loop[1]))seek(s.loop[0])
  start=lastAdvance=performance.now();origin=s.i;adaptive=false
  pace.probe()
  s.playing=true
  s.warming=!!(!s.slowVoice&&!s.filmVoice&&!web.diagram&&!listening&&
    !s.mute&&!s.pure&&!s.pass&&!s.variants&&!s.picking&&!s.picked&&!s.quiz&&
    s.speed>=.5&&!s.loop&&s.i+1<record.last)
  audio.update(s,true)
  if(s.warming){
    // Only advance the one sample allowed by the 30 Hz clock tolerance.
    // Keep the sound element authorised by this very click, muted until
    // the outstanding pose clears the GPU fence.
    if(schedule)cancelAnimationFrame(schedule)
    s.i++
    paint()
  }else request()
  transport();liveNotice();tick=requestAnimationFrame(run)
}
function navigate(i){
  leavePass()
  if(s.loop&&(i<s.loop[0]||i>=s.loop[1])){
    s.loop=null
    region.draw()
  }
  seek(i)
}
function step(delta){stop();navigate(s.i+delta)}
function go(id){
  stop();s.loop=null
  if(!s.lock&&!s.variants&&s.tab!=='analysis'){
    s.view='film';s.checks={};s.origin=savedExperiment
  }
  s.swingStudy=s.measureFront=s.picked=s.picking=s.show=s.quiz=s.turnStudy=false
  seek(record.eventIndex[id]);sync()
  if(s.tab==='lesson'&&$('#side .revisit'))$('#side').scrollTop=0
  if(id==='turn'||id==='straight')requestAnimationFrame(focusAxle)
}
function clearExperiment(){s.variants=null;s.quiz=s.picking=false;s.loop=null}
function setView(key,opt={}){
  stop();notify('');s.nearHero=s.turnStudy=false
  if(key!=='film'&&s.view==='film')setOrigin(true)
  clearExperiment()
  if(s.tab==='views'){s.measureFront=s.picked=s.show=false;s.checks={}}
  s.view=key
  if(key==='side')s.checks={ruler:true}
  if(key==='orbit')s.orbit={...record.study?.orbit,...opt}
  if(key==='film'){s.checks={};s.show=false;s.origin=savedExperiment;s.lock=false}
  sync();request()
}
function prepareBranches(){
  const list=alternatives()
  if(record.study?.quizVariant)list.push({variant:record.study.quizVariant})
  active.cache.warm(list)
}
const alternatives=()=>record.study?[1,2].map(variant=>({...s.config,variant})):[-s.offset,s.offset].map(shift=>({...s.config,shift}))
function compare(){
  if(!s.variants){
    s.resume={...bookmark(),origin:s.origin}
    s.solo=box.clientWidth<540?1:0
    if(record.study?.sections)s.focus=section(record,s.i,s.picked).focus
    s.inspect=s.fullRange=false
  }
  stop();clearExperiment();pure(false)
  s.tab='compare';s.view='top';s.show=false
  s.variants=[record,...alternatives().map(active.cache.read)]
  s.checks={past:true,future:true,gap:true}
  const start=record.study?.comparisonStart??record.eventIndex.turn
  if(s.i<start)seek(start)
  sync();request()
}
function toBaseline(j,k){
  const v=s.variants[j]
  let best=Infinity,ii=0
  for(let i=0;i<=record.last;i++){
    const target=align(record,v,i,s.align)
    const d=Math.abs(target-k)+(k===v.contact?.i&&target<k?.5:0)
    if(d<best){best=d;ii=i}
  }
  return ii
}
function clarifyFrame(q){
  return q.detailFrame??clearance(record,q.focus).i
}
function widest(){
  const contact=s.variants.find(c=>c.contact?.id===s.focus)?.contact
  if(record.study?.simultaneous&&contact){
    stop();s.align='time';seek(contact.i);sync();return
  }
  let diff=-1,id=0
  for(let i=0;i<=record.last;i++){
    const [base,...test]=s.variants.map(c=>clearance(c,s.focus,align(record,c,i,s.align)).d)
    const d=Math.max(...test.map(x=>Math.abs(x-base)))
    if(d>diff+1e-7){diff=d;id=i}
  }
  stop();seek(id)
}
function revealExercise(){
  // A short phone can keep the player fixed and independently scroll
  // the lesson panel. Move only that panel to the new question.
  requestAnimationFrame(()=>{
    if(!(s.picking||s.picked||s.quiz)||s.tab!=='lesson')return
    const side=$('#side'),note=side.querySelector('.note')
    if(!note||side.scrollHeight<=side.clientHeight)return
    const panel=side.getBoundingClientRect()
    const top=note.getBoundingClientRect().top-panel.top
    side.scrollTop+=top-6
    const next=note.querySelector('[data-do="top"]')
    if(next){
      const extra=next.getBoundingClientRect().bottom-panel.bottom
      if(extra>-3)side.scrollTop+=extra+3
    }
  })
}
function action(k){
  const e=eventAt(),at=record.events.indexOf(e)
  if(k==='lastEvent'||k==='nextEvent')return go(record.events[clamp(at+(k==='lastEvent'?-1:1),0,record.events.length-1)].id)
  if((k.startsWith('distance-')||k==='play-approach')&&s.measureFront&&!adjusted()){
    const markers=approach(record)
    if(!markers)return
    if(k==='play-approach')return slowPass('approach',{start:markers.first,hold:markers.last,rate:1})
    const i=markers[k.slice('distance-'.length)]
    if(!Number.isInteger(i))return
    stop();s.view='top';s.loop=null;s.checks.gap=true
    seek(i);sync();requestAnimationFrame(focusDistance);return
  }
  if(k==='follow-voice'){
    setOrigin(true);stop();clearExperiment()
    if(s.tab==='analysis')s.tab='lesson'
    s.turnStudy=s.lock=s.show=s.measureFront=false
    s.view='film';s.checks={}
    sync();request();return
  }
  if(k==='near-hero'&&s.view==='top'&&record.study?.entryDistances&&s.tab==='views'){
    stop();s.nearHero=!s.nearHero;sync();request();return
  }
  if(k==='orbit-reset'&&s.view==='orbit'){
    stop();s.orbit={...record.study?.orbit};request();return
  }
  if(k==='tread-top'){
    setOrigin(true);stop();clearExperiment()
    s.measureFront=s.show=false;s.view='top';s.tab='analysis';$('#side').scrollTop=0
    s.checks={wheels:true,angle:true}
    sync();request();return
  }
  if(k==='swing-top')return action('top')
  if(k==='swing-watch'&&record.sweepPass&&!adjusted()){
    if(s.view!=='film')setOrigin(true)
    return slowPass('swing',record.sweepPass)
  }
  if((k==='swing-peek'||k==='swing-marker')&&record.sweepPass&&!adjusted()){
    if(k==='swing-peek'||s.view!=='film')setOrigin(true)
    stop();clearExperiment();pure(false)
    s.checks={};s.view='film';s.show=s.picked=s.turnStudy=false;s.swingStudy=k==='swing-marker'
    seek(record.sweepPass.marker);sync()
    requestAnimationFrame(focusSwing)
    return
  }
  if(k.startsWith('posture-')&&record.study?.posture){
    const key=k.slice(8),{moments,views}=record.study.posture
    const jump=moments.some(([id])=>id===key)
    if(!jump&&!views.some(([id])=>id===key))return
    if(!s.origin)setOrigin()
    stop();clearExperiment();s.lock=s.turnStudy=s.show=false
    s.picked=s.picking=s.quiz=false;s.measureFront=false
    // Keep the chosen view when alternating two moments. If the learner
    // starts from the film, expose the otherwise invisible body heading.
    if(!jump)s.view=key
    else if(!views.some(([id])=>id===s.view))s.view='top'
    s.checks={}
    if(jump)seek(record.eventIndex[key])
    sync();request()
    return
  }
  if(k.startsWith('turn-')){
    const points=['turn-pass','turn-center'].includes(k)?returnMarks(record):windMarks(record)
    if(!Number.isInteger(points?.[k.slice(5)]))return
    if(!s.turnStudy)setOrigin(true)
    stop();clearExperiment();s.turnStudy=true
    s.view='wheel';s.show=false;s.picked=false;s.checks={}
    seek(points[k.slice(5)]);sync();requestAnimationFrame(focusAxle);return
  }
  if(k==='quiz-mirror'){
    setOrigin(true);stop()
    s.view='right';s.show=s.canSeeLine
    sync();request();return
  }
  if(k.startsWith('check-')&&record.study?.shoulder){
    const key=k.slice(6)
    if(![studyLens(),'shoulder','driver','top'].includes(key))return
    stop();s.view=key
    s.show=s.picking=false
    s.checks=key==='top'?{gap:true,past:true,future:true}:{}
    sync();request();return
  }
  if(k==='study-correction'&&record.study?.correctionPass){
    // A second replay still returns to the frame that opened the exercise.
    if(s.origin?.returnFrom!=='correction'){
      setOrigin(true);s.origin.returnFrom='correction'
    }
    return slowPass('correction',record.study.correctionPass)
  }
  const pause=k==='study-along'?record.study?.alongside:k==='study-pause'?record.study?.pause:null
  if(pause){
    setOrigin(true);stop();clearExperiment()
    s.show=s.picked=false;s.tab='analysis';s.view=pause.view||'top';s.measureFront=false
    s.checks=s.view==='top'?{gap:true,past:true,future:true,angle:true}:s.view==='front'?{axles:true}:s.view==='side'?{ruler:true}:{}
    seek(pause.frame);sync();$('#side').scrollTop=0;request()
    return
  }
  if(k==='study-near'&&record.study){
    const q=section(record,s.i,s.picked||s.quiz)
    const proof=s.quiz?q.quizProof:q.proof
    if(proof){
      compare()
      s.align=proof.align||'event';s.focus=proof.focus
      if(q.ruler)s.fullRange=!!proof.event
      s.solo=proof.event?0:box.clientWidth<540?proof.variant+1:0
      seek(proof.event?record.eventIndex[proof.event]:toBaseline(proof.variant,clearance(s.variants[proof.variant],proof.focus).i))
      sync();request();return
    }
    setOrigin(true);stop();clearExperiment()
    s.show=s.picked=false;s.tab='analysis';s.view='top';s.measureFront=false
    s.checks={gap:true,past:true,future:true}
    seek(clarifyFrame(q));sync();request()
    return
  }
  if(k==='compare')return compare()
  if(k==='coverage'&&s.variants&&record.study?.paired){
    if(record.study.ruler){s.inspect=false;s.focus='backWall'}
    s.fullRange=!s.fullRange
  }
  if(k==='paired'&&s.variants&&record.study?.paired){
    stop();s.solo=0;s.align='event';s.loop=null;s.inspect=false
    if(record.study.ruler){s.fullRange=true;s.focus='backWall'}
    seek(record.eventIndex[record.study.paired.id]);sync();request();return
  }
  if(k==='delta')return widest()
  if(k==='finish'){
    stop();s.loop=null;s.inspect=false;s.align=record.study?.simultaneous?'time':'event'
    if(box.clientWidth>=540)s.solo=0
    seek(record.last)
    if(record.study?.entryDistances){
      sync();$('#side').scrollTop=0;return
    }
  }
  if(k==='live'){
    setView(lastResult?.shot.key||'driver')
    s.lock=true;sync();return
  }
  if(k.startsWith('single-')){s.solo=+k.slice(7);if(!s.solo)s.inspect=false}
  if(k==='inspect')s.inspect=!s.inspect
  if(k.startsWith('align-'))s.align=k.slice(6)
  if(k.startsWith('focus-')){
    s.focus=k.slice(6)
    if(record.study?.ruler)s.fullRange=false
  }
  if(k.startsWith('near-')){
    const j=Number(k.slice(5));stop()
    if(s.solo)s.solo=j+1
    const course=s.variants[j],at=clearance(course,s.focus).i
    let i=toBaseline(j,at),change=''
    // A shorter baseline may end before the other car's minimum.
    // It can also stand still while another road user is moving.
    if(s.align==='distance'&&Math.abs(align(record,course,i,s.align)-at)>1){
      s.align=record.study?.simultaneous?'time':'event'
      i=toBaseline(j,at)
      change=s.align==='time'?'相同时刻':'相同节点'
    }
    seek(i)
    if(change)notify('按路程无法定位这个最近点，已切换到'+change+'。')
  }
  if(k==='arrival'&&record.arrival&&!adjusted()){
    if(s.pass?.kind!=='arrival'&&!s.picking&&!s.picked)setOrigin(true)
    return slowPass('arrival',{...record.arrival,hold:findMoment()})
  }
  if(k==='find'){
    if(s.pass?.kind!=='arrival'&&!s.picking&&!s.picked)setOrigin(true)
    stop();clearExperiment();pure(false);s.picking=true;s.picked=s.show=false
    s.checks={};s.view=record.study?.view||'right';seek(findMoment());revealExercise()
  }
  if(k==='hint'){notify('');s.show=!s.show}
  if(k==='resetViewAndFind'){
    const previous=s.origin??{...bookmark(),origin:null}
    stop();s.config={};s.settings=false;rebuild()
    s.origin=previous;s.picking=true
    return action('find')
  }
  if(k==='top'||k==='reveal'){
    notify('')
    if(s.view!=='top'&&s.view!=='orbit')setOrigin(true)
    stop();s.variants=null;s.picking=false;s.show=true;s.view='top'
    s.checks=section(record,s.i,s.picked)?.wheels?
      {gap:true,wheels:true,cutaway:true}:{past:true,future:true,gap:true,sweep:true,angle:true}
    if(k==='reveal'){
      s.loop=null;s.tab='analysis';s.measureFront=true;s.show=false
      s.checks={sweep:true,gap:true};seek(record.min.opposite.i)
      requestAnimationFrame(focusDistance)
    }else {s.measureFront=false;s.tab='analysis';$('#side').scrollTop=0}
  }
  if(k==='orbit')return setView('orbit',{elevation:.32,azimuth:2.6-f().yaw,distance:5.7,...record.study?.orbit})
  if(k==='return'){
    const target=s.variants?s.resume:s.origin
    stop();reset()
    if(target){
      if(target.config&&JSON.stringify(target.config)!==JSON.stringify(s.config)){
        s.config={...target.config};rebuild()
      }
      const {panelScroll,returnFrom,...state}=target
      Object.assign(s,state)
      seek(target.i)
      // Recreate the card before restoring its scroll. After rotation,
      // keep the axle diagram and its observations inside the new bounds.
      requestAnimationFrame(()=>{
        if(s.i!==target.i||s.tab!==target.tab||s.playing)return
        if(panelScroll!=null)$('#side').scrollTop=panelScroll
        if(s.tab==='lesson'&&!s.picked&&!s.picking)focusAxle()
      })
      if(guideAt(record,s.i)?.sweep)requestAnimationFrame(focusSwing)
      if(guideAt(record,s.i)?.measure)requestAnimationFrame(focusMeasure)
      if(s.picking||s.picked)revealExercise()
    }
  }
  if(k==='clear'){if(s.pass?.kind==='approach')stop();s.measureFront=false;s.checks={};s.show=false}
  if(k==='quiz'){
    setOrigin(true);stop();clearExperiment();pure(false)
    if(record.study?.fixedQuiz&&adjusted()){
      const previous=s.origin
      s.config={};rebuild();s.origin=previous
      notify('这道题使用示范坐姿和镜面。返回后恢复你的设置。',3540)
    }
    s.quiz=true;s.answer='';s.show=s.picked=false;s.view='film';s.checks={}
    s.loop=record.study?.loop.slice()||[238,434];seek(s.loop[0]);play();revealExercise()
  }
  if(k.startsWith('answer-')){stop();s.answer=k.slice(7)}
  if(k==='cleanfilm'){
    // The chapter-end demonstration is always the calibrated drive.
    // The eye toggle retains experiments, the full pass may not silently
    // present a stopped error branch as a valid parking example.
    // Repeated baseline passes, chapter jumps and intermediate camera
    // bookmarks must not consume the parking experiment.
    const custom=adjusted()
    const previous=custom?{...bookmark(),origin:s.origin}:savedExperiment
    stop();reset();region.clear(true)
    if(custom){s.config={};rebuild()}
    s.origin=savedExperiment=previous
    pure(true);seek(0);play()
  }
  if(k==='defaults'){stop();s.config={};s.settings=true;rebuild()}
  sync();request()
}
function pick(ev){
  if(!s.picking||s.pure){play();return}
  if(!$('#movie').hidden&&$('#movie').seeking){notify('正在定位镜头，请稍后点选。');return}
  const b=box.getBoundingClientRect(),m=lastResult?.mark
  if(!m?.visible){notify(record.study?'这个角度看不到目标。可以回到观察点。':adjusted()?'这个角度看不到线角。可以恢复基准后再找。':'这个时刻看不到完整线角，请回到观察段。');return}
  if(s.sight==='partial'){notify('只露出一小段白线，先换到能辨认折角的时刻。');return}
  const dist=Math.hypot(ev.clientX-b.left-m.x*b.width,ev.clientY-b.top-m.y*b.height)
  const radius=ev.pointerType==='touch'?Math.min(17,b.width*.026):clamp(b.width*.014,7,18)
  if(!record.goal.intersect&&dist>radius||!lastResult.canPick((ev.clientX-b.left)/b.width,(ev.clientY-b.top)/b.height)){
    const dx=ev.clientX-b.left-m.x*b.width,dy=ev.clientY-b.top-m.y*b.height
    const direction=Math.abs(dx)>Math.abs(dy)?(dx<0?'右':'左'):(dy<0?'下':'上')
    const retry=dist<=radius?'请点在可见的镜面内。':'点偏了，往'+direction+'找'+record.goal.short+'。'
    notify(record.study?retry:referenceCorner(s,record)?'再看白线转折处，找靠近柱脚、离你更近的那个角。':'找靠右邻车这一侧的白线，点它朝空位转折的一角。');return
  }
  s.picked=s.show=true;s.picking=false
  notify(record.study?'已找到'+record.goal.short+'，切到俯视对照。':'已找到线角。切到俯视，同一个点会保留。')
  sync();request();revealExercise()
}
function interactions(){
  $('#play').onclick=play;$('#prev').onclick=()=>step(-1);$('#next').onclick=()=>step(1)
  $('#back').onclick=()=>step(-5*FPS)
  let smallTouch=null
  scrub.onpointerdown=ev=>{
    if(!ev.isPrimary)return
    capturing=s.playing;stop()
    if(ev.pointerType==='touch'){
      const r=$('#rail').getBoundingClientRect(),i=+scrub.value
      const offset=ev.clientX-r.left-i*r.width/record.last
      smallTouch=Math.abs(offset)<10?{id:ev.pointerId,x:ev.clientX,width:r.width,i}:null
    }
  }
  scrub.oninput=()=>{smallTouch=null;navigate(+scrub.value)}
  scrub.onpointerup=ev=>{
    // A short horizontal finger movement on the thumb is sometimes
    // consumed as a tap by the native slider. Native input always wins.
    const drag=smallTouch
    if(!drag||drag.id!==ev.pointerId)return
    smallTouch=null
    const dx=ev.clientX-drag.x
    if(Math.abs(dx)<2.5||drag.width<2)return
    scrub.value=String(Math.round(drag.i+dx*record.last/drag.width))
    if(+scrub.value!==drag.i)scrub.dispatchEvent(new Event('input',{bubbles:true}))
  }
  const endDrag=()=>{smallTouch=null;if(capturing&&!s.playing)play();capturing=false}
  scrub.onchange=endDrag
  scrub.onpointercancel=endDrag
  scrub.onlostpointercapture=endDrag
  $('#speed').onchange=e=>{
    const rate=parseFloat(e.target.value)
    leavePass();s.speed=rate;e.target.value=rate+'×'
    seek(s.i)
  }
  $('#slowFilm').onclick=()=>changePresentation('film')
  $('#slowPlan').onclick=()=>changePresentation('plan')
  $('#slowLive').onclick=()=>changePresentation('live')
  $('#clean').onclick=()=>pure(!s.pure)
  $('#cc').onclick=()=>{s.cc=!s.cc;sync();request()}
  $('#mute').onclick=()=>{s.mute=!s.mute;audio.update(s,true);sync();request()}
  $('#repeat').onclick=()=>{
    leavePass()
    if(s.loop)s.loop=null
    else{
      const e=eventAt(),j=record.events.indexOf(e)
      s.loop=[record.eventIndex[e.id],record.eventIndex[record.events[j+1]?.id]||record.last]
      seek(s.loop[0]);if(!s.playing)play()
    }
    sync()
  }
  document.addEventListener('click',ev=>{
    const b=ev.target.closest('button');if(!b)return
    const data=b.dataset
    if(data.course)return chooseCourse(data.course)
    if(b.id==='replayCourse')return chooseCourse(record.id,true)
    // A tablet or short embedded portrait can still use document
    // scrolling. Bring an explicit change of view back into sight in
    // that layout only. Never move the page on playback or range input.
    if(data.do||data.view||data.event||['analysis','compare'].includes(data.tab)){
      requestAnimationFrame(()=>{
        const r=box.getBoundingClientRect()
        if(r.top<-1||r.bottom>innerHeight+1)window.scrollBy({top:r.top-6,behavior:'instant'})
      })
    }
    if(data.do)action(data.do)
    if(data.event)go(data.event)
    if(data.view)setView(data.view)
    if(data.tab){
      if(data.tab==='compare')return compare()
      if(s.variants)action('return')
      if(data.tab==='analysis'&&s.view!=='top'&&s.view!=='orbit')return action('top')
      s.tab=data.tab
      sync();request()
    }
  })
  $('#side').onchange=ev=>{
    const el=ev.target,{check:k,value:v,ratio}=el.dataset
    if(k){
      if(k==='lock'){
        if(s.pass)stop()
        s.lock=el.checked
        if(s.lock&&s.view==='film'){s.view=lastResult.shot.key;sync()}
      }
      else s.checks[k]=el.checked
      request()
    }
    if(v){
      if(v==='shift'){s.offset=+el.value/100;compare();return}
      stop();s.config[v]=+el.value/+ratio;s.settings=true;rebuild();sync()
    }
  }
  $('#side').oninput=ev=>{
    const el=ev.target
    if(el.dataset.value)el.previousElementSibling.textContent=el.value+el.dataset.unit
  }
  const c=$('#catch'),pointers=new Map()
  let drag,d0
  c.onpointerdown=e=>{
    c.setPointerCapture(e.pointerId);pointers.set(e.pointerId,[e.clientX,e.clientY])
    drag={x:e.clientX,y:e.clientY,moved:false,o:{...s.orbit}}
    if(pointers.size===2){const [a,b]=pointers.values();d0=Math.hypot(a[0]-b[0],a[1]-b[1]);drag.moved=true}
  }
  c.onpointermove=e=>{
    if(!drag||!pointers.has(e.pointerId))return
    pointers.set(e.pointerId,[e.clientX,e.clientY])
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y
    const fine=e.pointerType==='mouse'&&(s.view==='top'||s.view==='orbit')&&!s.variants
    if(Math.hypot(dx,dy)>=(fine?1.75:5.5))drag.moved=true
    if(web?.diagram||!drag.moved||!['orbit','top'].includes(s.view)||s.variants)return
    if(s.view==='top'){s.view='orbit';drag.o={elevation:1.36,azimuth:0,distance:9};sync()}
    const o=drag.o
    if(pointers.size===2){
      const [a,b]=pointers.values()
      s.orbit.distance=clamp((o.distance??6)*d0/Math.hypot(a[0]-b[0],a[1]-b[1]),2.4,15)
    }else{
      s.orbit.azimuth=(o.azimuth??2.42)-dx*.009
      s.orbit.elevation=clamp((o.elevation??.235)+dy*.007,-.033,1.53)
    }
    request()
  }
  c.onpointerup=e=>{
    pointers.delete(e.pointerId)
    if(!drag?.moved&&drag)pick(e)
    drag=null
  }
  c.onpointercancel=()=>{pointers.clear();drag=null}
  c.onwheel=e=>{
    if(s.view!=='orbit')return
    e.preventDefault();s.orbit.distance=clamp((s.orbit.distance??6)*Math.exp(e.deltaY*.001),2.4,15);request()
  }
  document.addEventListener('keydown',ev=>{
    if(ev.altKey||ev.metaKey||ev.ctrlKey||$('#popup').open||ev.target!==scrub&&['INPUT','SELECT','TEXTAREA'].includes(ev.target.tagName))return
    if(ev.code==='KeyI'||ev.code==='KeyO'){ev.preventDefault();region.mark(ev.code==='KeyI')}
    if(ev.code==='Space'){ev.preventDefault();play()}
    if(ev.key==='ArrowRight'){ev.preventDefault();step(ev.shiftKey?FPS*5:1)}
    if(ev.key==='ArrowLeft'){ev.preventDefault();step(ev.shiftKey?-FPS*5:-1)}
    if(ev.key==='Escape'&&s.pure)pure(false)
  })
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop(true)})
  window.addEventListener('resize',request)
  new ResizeObserver(request).observe(box)
  new ResizeObserver(()=>{
    if(s.turnStudy||!s.playing&&$('#frontRow'))focusAxle()
    if(s.picked&&s.tab==='lesson')revealExercise()
    if($('#swingPlot')&&!s.playing)focusSwing()
    if(s.measureFront&&!s.playing)focusDistance()
    else if(!s.playing&&activeGuide?.measure)focusMeasure()
  }).observe($('#side'))
  // Keep manual horizontal swipes until a new chapter begins or the
  // available space changes. Never scroll the containing page.
  new ResizeObserver(showChapter).observe($('#chapters'))
}
function rebuild(){
  exitListening();pace.reset()
  savedExperiment=null
  if(web){
    record=active.cache.read(s.config)
    prepareBranches()
    if(s.adjusted!==adjusted())voiceTrack()
    s.sight=s.canSeeLine=undefined
    s.picked=s.show=s.picking=false;s.origin=s.resume=null
    web.configure(record,s.config)
  }else web=createView(canvas,loaded,record,s.config)
  mask=null;request()
}
function dialog(title,contents){
  stop()
  $('#sheet').innerHTML='<h2>'+title+'</h2>'+contents
  $('#popup').showModal()
}
function voiceTrack(){
  audio?.destroy()
  issues.clear('sound')
  s.adjusted=adjusted()
  s.voice=s.adjusted&&active.entry.adjustedVoice?active.entry.adjustedVoice:active.entry.voice
  audio=soundTrack(record.id+(s.adjusted&&active.entry.adjustedVoice?'-adjusted':''),text=>issues.warn('sound',text,voiceTrack),notify)
}
function configureFilm(){
  film?.destroy()
  film=movieTrack($('#movie'),record.id==='bay'?__CLIP__:__REELS__[record.id],text=>issues.warn('movie',text,configureFilm),request)
}
// In the installed offline reader, package fetches are messages to the
// host. Let it deliver the local bytes before synchronous WebGL startup
// can stall the message queue, especially between two indoor lessons
// which share every model and otherwise never yield to an asset load.
function receiveOfflineMedia(){
  if(navigator.onLine===false)return Promise.all([audio.sourceReady,film.sourceReady])
}
function useDiagram(text){
  web?.dispose()
  web=diagram($('#plan'),record,s.config)
  canvas.hidden=true
  issues.warn('scene',text+' 示意图按车身轮廓估算，未计镜框细节。',loadScene)
  sync();request()
}
function resetCanvas(){
  // A lost context and its attached listeners must not service future frames.
  const fresh=canvas.cloneNode(false)
  fresh.width=300;fresh.height=150
  fresh.style.transform=''
  canvas.replaceWith(fresh)
  canvas=fresh
}
async function loadScene(){
  let timer
  try{
    if(!loaded||loaded.missing.length||record.outdoor)loaded=await Promise.race([
      assets(media,record,loaded),
      new Promise((_,reject)=>timer=setTimeout(()=>reject(Error('三维资源载入超时')),18000))
    ])
    if(web&&!web.diagram)web.dispose()
    if(web)resetCanvas()
    web=createView(canvas,loaded,record,s.config)
    canvas.addEventListener('webglcontextlost',event=>{
      event.preventDefault()
      if(event.target!==canvas||web?.diagram)return
      stop()
      useDiagram('三维画面已中断。')
    })
    if(loaded.missing.length)issues.warn('scene','部分材质缺失，正在使用基础颜色。',loadScene)
    else issues.clear('scene')
    sync();request()
  }catch(e){
    console.warn('3D',e.message)
    useDiagram(loaded?'设备暂时无法显示三维。':'三维资源未能载入。')
  }finally{clearTimeout(timer)}
}
async function prepareProjection(){
  if(!web||web.diagram||box.clientWidth<2||box.clientHeight<2)return
  // Run both projection paths behind the loading screen. The very first
  // material link and the mirror pass otherwise block the first cut.
  $('#loadingText').textContent='正在准备车内镜面和俯视机位'
  const target=web
  const w=box.clientWidth,h=box.clientHeight
  const ratio=Math.min(devicePixelRatio||1,1440/w)
  target.size(w,h,Math.min(ratio,320/w))
  target.draw(f(),'driver',s.config)
  if(record.study){
    // Warm the narrow-FOV reflection and instrument passes and their
    // separate render targets before the first live cut.
    const pose=record.frames[record.study.preferred]||f()
    target.draw(pose,record.study.view||'right',s.config)
    target.draw(pose,'wheel',s.config)
  }
  // Prime the materials visible straight after a partial movie. The
  // wheel, close exterior and orthographic shaders have different inputs.
  const end=film?.clip?.last
  if(end!=null&&end<record.last){
    for(const i of [end+1,Math.min(end+40,record.last)])target.draw(record.frames[i],'film',s.config)
  }
  target.size(w,h,ratio)
  target.draw(f(),'top',s.config)
  // Complete the initial full-size perspective pass as part of opening.
  // The first frame behind the loading mask is now the one being resumed.
  target.draw(f(),'film',{...s.config,pure:false,cutaway:false,
    angleStrip:w<720,locate:false,solo:false,detail:null})
  target.submitted()
  // Give the graphics queue a chance to finish without a synchronous
  // GPU readback. Hidden tabs and lost contexts must never block opening.
  const until=performance.now()+2100
  while(target===web&&!document.hidden&&performance.now()<until&&target.busy())
    await new Promise(resolve=>setTimeout(resolve,16))
}
const historyByCourse=new Map()
let changingCourse=false
async function chooseCourse(id,restart=false){
  if(changingCourse)return
  const same=id===record.id
  if(same&&!restart){$('#popup').close();return}
  const entry=courses.find(c=>c.id===id)
  if(!entry)return
  changingCourse=true
  try{
    stop()
    historyByCourse.set(record.id,{i:s.i,config:{...s.config}})
    const resume=restart?null:historyByCourse.get(id)
    const config=resume?.config??{}
    const next=openCourse(id,config)
    $('#popup').close()
    $('#app').inert=true
    $('#loadingText').textContent='正在准备'+entry.name
    $('#loading').hidden=false
    notify('');reset();region.clear(true)
    savedExperiment=null
    if(schedule)cancelAnimationFrame(schedule)
    schedule=0
    if(!same){
      // Retire this canvas before losing its context, so callbacks from
      // the old renderer cannot affect the new lesson's recovery state.
      const old=web
      web=null;resetCanvas()
      old?.dispose(true)
    }
    activeGuide=activeEvent=lastResult=lastPanelHTML=mask=null
    active.cache.clear()
    active=next
    record=next.record
    Object.assign(s,{config,i:Math.min(resume?.i||0,record.last),sight:undefined,canSeeLine:undefined,
      tab:'lesson',view:'film',focus:entry.focus,orbit:{},settings:false,offset:.3,align:entry.simultaneous?'time':'distance',
      solo:0,inspect:false,silence:false,held:false,tread:false,swingStudy:false})
    origin=s.i;adaptive=false
    showTimeline(record)
    $('#side').scrollTop=0
    if(!same)issues.reset()
    issues.clear('movie')
    voiceTrack();configureFilm()
    await receiveOfflineMedia()
    prepareBranches()
    if(!web)await loadScene()
    else web.configure(record,config)
    if(schedule)cancelAnimationFrame(schedule)
    schedule=0
    if(!same)await prepareProjection().catch(error=>console.warn('准备机位',error.message))
    sync();paint()
    requestAnimationFrame(showChapter)
  }catch(error){
    console.error('课程切换',error)
    if($('#popup').open)$('#popup').close()
    notify('这节课暂时无法打开，请重试。')
  }finally{
    changingCourse=false
    $('#app').inert=false
    $('#loading').hidden=true
  }
}
async function startUp(){
  icons()
  ink.setAttribute('viewBox','0 0 1280 720')
  showTimeline(record)
  $('#screen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{notify('此窗口不允许全屏。可横屏观看。')}}
  $('#help').onclick=()=>dialog('使用说明','<p>空格播放或暂停，左右方向键逐帧，按住 Shift 可前后跳 5 秒。点选机位可在同一时刻切换，俯视图可直接拖动。按 I 记录起点，按 O 记录终点，点“循环播放”重看这一区间。</p><h3>车身与视野</h3><p>示例车长 4.61 米、宽 1.76 米、轴距 2.70 米。车身余量按外接矩形计算。左右相邻的外镜另按镜壳轮廓估算。镜面、传动比、坐姿均为估计。换车或调整坐姿后请重新判断。</p><p>挡轮器的距离由胎肩、挡块倒角和反光条的同高截面估算。两轮沿行驶方向相差不超过一毫米时合并提示。实际胎压、载荷和地面坡度会改变接触位置。预测在接触处停止。相同路程对照中，已接触的车保留最后一帧。</p>'+guidance()+credits())
  $('#courseSwitch').onclick=()=>dialog('课程目录',directory(courses,record,s.i,historyByCourse))
  $('#close').onclick=()=>$('#popup').close()
  region=interval(s,()=>record,notify,stop,seek,play)
  sync()
  $('#app').inert=true
  issues=recovery($('#recovery'),$('#retry'),stop,request)
  voiceTrack()
  configureFilm()
  await receiveOfflineMedia()
  prepareBranches()
  await loadScene()
  cancelAnimationFrame(schedule)
  schedule=0
  try{await prepareProjection()}catch(e){console.warn('准备机位',e.message)}
  paint()
  interactions()
  $('#app').inert=false
  $('#loading').hidden=true
  performance.mark('driving-ready')
  if(__DEBUG__)window.lesson={s,f,get render(){return __SIGNATURES__[record.id]},get record(){return record},get audio(){return audio},get film(){return film},get scene(){return web},get debug(){return lastResult}}
}
startUp().catch(e=>{
  console.error(e)
  $('#app').inert=false
  $('#loading').innerHTML='<span>三维资源载入失败，请确认工具包完整。</span><button class="alt" onclick="location.reload()">重新载入</button>'
})
