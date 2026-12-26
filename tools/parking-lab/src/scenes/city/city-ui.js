import {routeBook,guideResults,busTime} from './book.js'
import {byKey,LEN} from './route.js'
import {cue} from './drive.js'
import {signImages} from './signs.js'
import {coachCard,drawPlate} from './coach-card.js'
import {coachVoice} from './coach-voice.js'

export const cityModes={auto:'示范',assist:'循迹',manual:'手动'}

export function bindCity({root,sim,refresh,choose,syncMode,pause,exit,cfg,save,notify,isPaused,closeMenus}){
  const $=s=>root.querySelector(s)
  const guide=$('#cityGuide')
  const descriptions={Auto:'自动驾驶，观察全程',Assist:'控制踏板和变道，自动转向',Manual:'自己控制转向和踏板'}
  for(const [key,description] of Object.entries(descriptions)){
    $('#hw'+key).innerHTML=cityModes[key.toLowerCase()]+'<small>'+description+'</small>'
  }
  $('.hwCruise').hidden=true
  $('.hwRoute').insertAdjacentHTML('beforeend','<button id="cityRate" title="切换示范速度" hidden>1×</button>')
  const voiceButton='<button class="coachSwitch" aria-label="教练语音" aria-pressed="true"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9h4l5-4v14l-5-4H3z"/><path class="soundOn" d="M16 9q3 3 0 6m3-9q6 6 0 12"/><path class="soundOff" d="M16 9l6 6m0-6-6 6"/></svg><span>教练语音</span></button>'
  $('#hwTray').insertAdjacentHTML('beforeend',voiceButton)
  root.insertAdjacentHTML('beforeend',`
    <div id="cityToast" role="status" aria-atomic="true" hidden></div>
    <section id="cityReady">
      <div class="cityName"><strong>下班接人</strong><small>6.4 公里 · 榆林巷 → 滨河街东门</small></div>
      <div class="cityActs">
        <button id="cityGo">开始训练<small>提前提醒</small></button>
        <button id="cityExam">开始考核<small>只报失误</small></button>
        <button id="cityWatch">看示范</button><button id="cityInfo">路书</button>
      </div>
      ${voiceButton}
    </section>
    <dialog id="cityBook" aria-labelledby="cityTitle">
      <div class="bookTop"><strong id="cityTitle"></strong>${voiceButton}<button data-return>返回驾驶</button></div>
      <div class="bookTabs" role="navigation" aria-label="训练记录"><button data-page="trip">路线</button><button data-page="guide">图鉴</button><button data-page="recap">复盘</button><button data-page="help">操作</button></div>
      <article tabindex="0"></article>
      <div class="bookBottom"><button id="cityBack">回退 8 秒</button><button id="cityReset">换一趟车流</button><button id="cityExit">退出训练</button></div>
    </dialog>
  `)
  const ready=$('#cityReady'),book=$('#cityBook'),body=$('#cityBook article'),toast=$('#cityToast'),rate=$('#cityRate')
  const atlas=document.querySelector('img[data-city="signs"]')
  let art,autoResume=false,lastHint='',lastMode,lastExam,lastCard
  const voice=coachVoice({enabled:cfg.coachVoice!==false,unavailable(){
    syncVoice()
    notify?.('教练语音暂不可用，图文提示已保留')
  }})
  const switches=root.querySelectorAll('.coachSwitch')
  function syncVoice(){
    for(const b of switches){
      b.setAttribute('aria-pressed',String(voice.enabled))
      b.title=voice.enabled?'关闭教练语音':'开启教练语音'
      b.querySelector('span').textContent='教练语音 · '+(voice.enabled?'开':'关')
    }
  }
  for(const b of switches)b.onclick=()=>{
    voice.toggle()
    cfg.coachVoice=voice.enabled
    syncVoice()
    save?.()
  }
  syncVoice()
  // The keyboard or pedals may also start a lesson directly.
  function unlock(e){
    if(book.open||isPaused())return
    if(e.type==='keydown'&&!['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(e.key.toLowerCase()))return
    if(e.type==='pointerdown'&&!e.target.closest('.hwDrive'))return
    voice.unlock()
  }
  root.addEventListener('pointerdown',unlock)
  window.addEventListener('keydown',unlock)
  function start(mode,exam=false){
    ready.hidden=true
    sim.begin(exam)
    choose(mode);pause(false)
    if(mode==='assist'){
      voice.play(exam?'exam':'train')
      if(!exam){sim.city.flashed='油门起步 · 左右键变道 · 点路名查看路书';sim.city.flashUntil=sim.time+4.1}
    }
  }
  $('#cityGo').onclick=()=>start('assist')
  $('#cityExam').onclick=()=>start('assist',true)
  $('#cityWatch').onclick=()=>start('auto')
  $('#cityInfo').onclick=()=>open('trip')
  guide.onclick=()=>open('trip')
  rate.onclick=()=>{sim.rate=sim.rate===8?1:sim.rate*2;refresh()}
  function page(name,road=-1){
    if(name==='guide'&&!art)art=signImages(atlas)
    for(const b of book.querySelectorAll('[data-page]'))b.setAttribute('aria-pressed',String(b.dataset.page===name))
    body.innerHTML=routeBook(name,sim.city,art,ready.hidden?'drive':'intro',road)
    body.scrollTop=0
  }
  // Keep the active controls in place, including focus and the IME composition.
  body.oninput=e=>{
    if(e.isComposing||!e.target.closest('.cityIndex'))return
    $('#cityResults').innerHTML=guideResults(sim.city,art,{
      term:$('#citySearch').value,type:$('#cityType').value,road:Number($('#cityRoad').value)
    })
    body.scrollTop=0
  }
  body.oncompositionend=body.oninput
  body.addEventListener('toggle',e=>{
    if(!e.target.open||!e.target.matches('.cityLearn'))return
    drawPlate(e.target.querySelector('canvas'),atlas)
    e.target.scrollIntoView({block:'nearest'})
  },true)
  function open(name){
    if(book.open)return
    closeMenus()
    autoResume=!isPaused()
    pause(true)
    const q=sim.city,locked=q.exam&&!q.finish
    $('#cityTitle').textContent=q.finish?'已到东门 · 接人完成':q.exam?'下班接人 · 考核':'下班接人'
    $('[data-return]').textContent=q.finish?'再开一趟':'返回驾驶'
    $('#cityBack').disabled=locked||sim.time<.5
    $('#cityBack').textContent=locked?'考核中':q.exam?'转为复练':'回退 8 秒'
    page(name)
    book.showModal()
  }
  function close(){
    book.close()
    if(autoResume)pause(false)
    refresh()
  }
  function retry(mark){
    if(sim.city.exam&&!sim.city.finish){
      notify?.('考核结束后可选择失误地点重练')
      return
    }
    pause(true)
    sim.retry(mark)
    voice.unlock()
    choose('assist');ready.hidden=true
    autoResume=true;close()
  }
  function restart(seed){
    sim.reset(seed)
    ready.hidden=false
    syncMode();autoResume=true;close()
  }
  book.oncancel=e=>{e.preventDefault();if(!sim.city.finish)close()}
  book.onclick=e=>{
    const el=e.target.closest('button')
    if(!el)return
    const d=el.dataset
    if(d.page)page(d.page)
    if('road' in d)page('guide',Number(d.road))
    if(d.replay)retry({t:Number(d.replay)})
    if(d.marker)retry({s:byKey[d.marker].s})
    if('return' in d)sim.city.finish?restart(sim.city.seed):close()
  }
  $('#cityBack').onclick=()=>retry()
  $('#cityReset').onclick=()=>restart(sim.city.seed+1)
  $('#cityExit').onclick=exit
  return {
    key(e,k){
      if(book.open){
        if(e.target.closest?.('.cityIndex')){
          if(k==='escape'&&e.target.value&&e.target.type==='search'&&!e.isComposing){
            e.preventDefault()
            e.target.value=''
            body.oninput(e)
          }
          return true
        }
        if((k==='b'||k==='escape')&&!e.repeat&&!sim.city.finish){e.preventDefault();close()}
        return true
      }
      if(k!=='b'&&k!=='r')return false
      e.preventDefault()
      if(!e.repeat){
        if(k==='b')open('trip')
        else if(sim.time>.5)retry()
      }
      return true
    },
    step(){
      syncMode()
      if(sim.city.finish&&!book.open)open('recap')
    },
    draw(){
      const q=sim.city
      if(!ready.hidden&&(q.s>.02||q.auto||q.manual))ready.hidden=true
      if(lastExam!==q.exam){
        lastExam=q.exam
        root.classList.toggle('cityExam',q.exam)
        $('#hwAuto').disabled=q.exam
        $('#hwAuto small').textContent=q.exam?'考核结束后可看示范':descriptions.Auto
      }
      if(lastMode!==sim.mode){
        if(q.auto)voice.stop()
        lastMode=sim.mode
        for(const [key,dir] of [['Left','左'],['Right','右']]){
          const b=$('#hw'+key)
          b.title=dir+(q.manual?'转向':'变道')+(key==='Left'?' (A)':' (D)')
          b.setAttribute('aria-label',b.title)
        }
      }
      const [,arrow,road,hint]=cue(q.s)
      const distance=Math.max(0,LEN-q.s)
      const km=distance>1000?(distance/1000).toFixed(1)+' km':Math.round(distance)+' m'
      const timed=q.s>=850&&q.s<1338
      const detail=timed?busTime(q):'剩余 '+km
      const label=arrow+' '+road+' '+detail+' '+q.exam
      if(lastHint!==label){
        guide.classList.toggle('timed',timed)
        guide.innerHTML='<b>'+arrow+'</b><span>'+road+'</span><small>'+detail+'</small><i>路书</i>'
        guide.title=(q.exam?road:hint)+' · 路书与复盘 (B)'
        lastHint=label
      }
      const card=q.feedback
      const simple=q.flashUntil>q.t&&!(q.s>1&&q.flashed.startsWith('油门起步'))
      toast.hidden=book.open||q.auto||!card&&!simple
      if(lastCard!==card){
        lastCard=card
        if(card){
          toast.dataset.level=card.level
          toast.innerHTML=coachCard(card)
          drawPlate(toast.querySelector('canvas'),atlas)
          if(!book.open&&!isPaused())voice.play(card.voice)
        }else{
          delete toast.dataset.level
          toast.textContent=''
        }
      }
      if(!card&&!toast.hidden&&toast.textContent!==q.flashed)toast.textContent=q.flashed
      if(card?.distance){
        const remaining=toast.querySelector('em')
        const distance=Math.ceil(card.target-q.s)
        const label=distance>0?distance+' m':'当前'
        if(remaining.textContent!==label)remaining.textContent=label
      }
      rate.hidden=!q.auto
      if(rate.textContent!==sim.rate+'×')rate.textContent=sim.rate+'×'
    },
    silence:voice.stop,
    dispose(){
      voice.dispose()
      root.removeEventListener('pointerdown',unlock)
      window.removeEventListener('keydown',unlock)
      if(book.open)book.close()
    }
  }
}
