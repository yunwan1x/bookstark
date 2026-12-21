import {routeBook,guideResults,busTime} from './book.js'
import {byKey,LEN} from './route.js'
import {cue} from './drive.js'
import {signImages} from './signs.js'

export const cityModes={auto:'示范',assist:'循迹',manual:'手动'}

export function bindCity({root,sim,refresh,choose,syncMode,pause,exit,isPaused,closeMenus}){
  const $=s=>root.querySelector(s)
  const guide=$('#cityGuide')
  const descriptions={Auto:'自动驾驶，观察全程',Assist:'控制踏板和变道，自动转向',Manual:'自己控制转向和踏板'}
  for(const [key,description] of Object.entries(descriptions)){
    $('#hw'+key).innerHTML=cityModes[key.toLowerCase()]+'<small>'+description+'</small>'
  }
  $('.hwCruise').hidden=true
  $('.hwRoute').insertAdjacentHTML('beforeend','<button id="cityRate" title="切换示范速度" hidden>1×</button>')
  root.insertAdjacentHTML('beforeend',`
    <div id="cityToast" role="status" hidden></div>
    <section id="cityReady">
      <div><strong>下班接人</strong><small>6.4 公里 · 榆林巷 → 滨河街东门</small></div>
      <div><button id="cityGo">开始训练</button><button id="cityWatch">看示范</button><button id="cityInfo">路书</button></div>
    </section>
    <dialog id="cityBook" aria-labelledby="cityTitle">
      <div class="bookTop"><strong id="cityTitle"></strong><button data-return>返回驾驶</button></div>
      <div class="bookTabs" role="navigation" aria-label="训练记录"><button data-page="trip">路线</button><button data-page="guide">图鉴</button><button data-page="recap">复盘</button><button data-page="help">操作</button></div>
      <article tabindex="0"></article>
      <div class="bookBottom"><button id="cityBack">回退 8 秒</button><button id="cityReset">换一趟车流</button><button id="cityExit">退出训练</button></div>
    </dialog>
  `)
  const ready=$('#cityReady'),book=$('#cityBook'),body=$('#cityBook article'),toast=$('#cityToast'),rate=$('#cityRate')
  let art,autoResume=false,lastHint='',lastMode
  function start(mode){
    ready.hidden=true
    choose(mode);pause(false)
    if(mode==='assist'){sim.city.flashed='油门起步 · 左右键变道 · 点路名查看路书';sim.city.flashUntil=sim.time+4.1}
  }
  $('#cityGo').onclick=()=>start('assist')
  $('#cityWatch').onclick=()=>start('auto')
  $('#cityInfo').onclick=()=>open('trip')
  guide.onclick=()=>open('trip')
  rate.onclick=()=>{sim.rate=sim.rate===8?1:sim.rate*2;refresh()}
  function page(name,road=-1){
    if(name==='guide'&&!art){
      const atlas=document.querySelector('img[data-city="signs"]')
      art=signImages(atlas)
    }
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
  function open(name){
    if(book.open)return
    closeMenus()
    autoResume=!isPaused()
    pause(true)
    $('#cityTitle').textContent=sim.city.finish?'已到东门 · 接人完成':'下班接人'
    $('[data-return]').textContent=sim.city.finish?'再开一趟':'返回驾驶'
    $('#cityBack').disabled=sim.time<.5
    page(name)
    book.showModal()
  }
  function close(){
    book.close()
    if(autoResume)pause(false)
    refresh()
  }
  function retry(mark){
    pause(true)
    sim.retry(mark)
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
      if(lastMode!==sim.mode){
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
      const detail=timed?busTime(q):km
      const label=arrow+' '+road+' '+detail
      if(lastHint!==label){
        guide.classList.toggle('timed',timed)
        guide.innerHTML='<b>'+arrow+'</b><span>'+road+'</span><small>'+detail+'</small><i>路书</i>'
        guide.title=hint+' · 路书与复盘 (B)'
        lastHint=label
      }
      toast.hidden=q.flashUntil<=q.t||book.open||q.s>1&&q.flashed.startsWith('油门起步')
      if(!toast.hidden&&toast.textContent!==q.flashed)toast.textContent=q.flashed
      rate.hidden=!q.auto
      if(rate.textContent!==sim.rate+'×')rate.textContent=sim.rate+'×'
    },
    dispose(){if(book.open)book.close()}
  }
}
