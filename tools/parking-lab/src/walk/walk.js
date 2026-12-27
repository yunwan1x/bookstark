import {pickupTask} from './pickup.js'
import {explore,stops,nearService} from './service-tour.js'
import {inspection} from './inspection.js'
import {svg} from '../ui/icons.js'
import {walkInput} from './input.js'
import {walkMotion} from './motion.js'
import {walkSpace,distance} from './space.js'
import {loadDriver} from './asset.js'

const modes={follow:'人物跟随',eyes:'第一人称',free:'自由镜头',orbit:'自动环车'}
const keys=Object.keys(modes)
const markup=`
  <div class="walkBar">
    <div class="walkPod walkCar">
      <button id="walkBoard" data-do="board" title="走回车旁上车 (Y) · Esc 快速返回">${svg('car')}<span>上车</span><kbd>Y</kbd></button>
      <button id="walkFind" data-do="find" title="朝向车辆 (F)"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2 21 21 12 17 3 21Z"/></svg><span></span></button>
    </div>
    <div class="walkPod walkLens" role="group" aria-label="视角 (V)">
      ${keys.map(k=>'<button data-do="'+k+'">'+modes[k]+'</button>').join('')}
    </div>
    <div class="walkPod walkOptions">
      <button id="walkDriver" data-do="driver" title="切换驾驶员 (C)" aria-label="切换驾驶员">${svg('swap')}<span>换人</span></button>
      <button id="walkHide" data-do="hide" title="精简界面 (G)" aria-label="精简界面">${svg('hideUI')}</button>
    </div>
  </div>
  <div id="walkTask" class="walkPod" hidden>
    <div><strong></strong><small></small></div>
    <button data-do="task" title="执行当前操作 (T)"></button>
    <button data-do="alternate" title="其他操作 (I)"></button>
  </div>
  <div id="walkStatus" role="status" hidden></div>
  <div id="walkStick" aria-label="移动摇杆"><div></div></div>
  <div id="walkLift" class="walkPod" hidden>
    <button data-hold="e" title="上升 (E)">↑</button>
    <button data-hold="q" title="下降 (Q)">↓</button>
  </div>
  <div class="walkBottom">
    <div id="walkGuide" class="walkPod"></div>
    <div id="walkActions" class="walkPod">
      <button id="walkCoach" data-do="coach" hidden>公交接班 J</button>
      <button id="walkFast" data-hold="shift" title="按住加速 (Shift)">快走</button>
      <button id="walkExplore" data-do="tour" title="服务区步行导览 (M)" aria-controls="walkPlaces" aria-expanded="false" hidden>导览</button>
      <button id="walkAuto" data-do="auto" aria-pressed="false" title="自动前进 (R)"></button>
    </div>
  </div>
  <div id="walkPlaces" class="walkPod" role="group" aria-label="选择步行目的地" hidden>
    ${stops.map(([name],i)=>'<button data-do="place'+i+'">'+name+'</button>').join('')}
  </div>
  <div class="walkCurtain"></div>`
const guides={
  follow:'WASD 移动　拖动转头　滚轮拉近　Shift 快走',
  eyes:'WASD 移动　拖动转头　Shift 快走',
  free:'WASD 移动　Q 降低　E 升高　拖动转头',
  orbit:'拖动调整角度　滚轮缩放　V 切换视角'
}
const text=(el,s)=>{if(el.textContent!==s)el.textContent=s}
const pressed=(el,v)=>{
  if(el.getAttribute('aria-pressed')!==String(v))el.setAttribute('aria-pressed',String(v))
}

export function bindWalk({app,renderer,cfg,prepare,notify,refresh}){
  const root=document.createElement('section')
  root.id='walkPanel'
  root.hidden=true;root.tabIndex=-1;root.setAttribute('aria-label','下车观察')
  root.innerHTML=markup
  app.append(root)
  const $=s=>root.querySelector(s)
  const buttons=[...root.querySelectorAll('.walkLens button')]
  const status=$('#walkStatus'),board=$('#walkBoard span'),find=$('#walkFind')
  const arrow=find.querySelector('svg'),range=find.querySelector('span')
  const auto=$('#walkAuto'),driver=$('#walkDriver'),guide=$('#walkGuide')
  const lift=$('#walkLift'),fast=$('#walkFast'),curtain=$('.walkCurtain')
  const tour=$('#walkExplore'),places=$('#walkPlaces')
  function menu(open){
    places.hidden=!open
    tour.setAttribute('aria-expanded',String(open))
  }
  const toggle=$('#walkHide'),task=$('#walkTask')
  const taskName=task.querySelector('strong'),taskHint=task.querySelector('small')
  const primary=$('[data-do="task"]'),other=$('[data-do="alternate"]')
  let session,loading,until=0,style='jacket',returnHint=false,idleTime=0
  try{if(localStorage.getItem('parkingDriver')==='knit')style='knit'}catch{}
  function flash(msg,seconds=2.75){
    returnHint=false
    until=(session?.q.time||0)+seconds
    status.textContent=msg;status.hidden=false
  }
  function minimal(hide){
    root.classList.toggle('minimal',hide)
    toggle.innerHTML=svg(hide?'showUI':'hideUI')
    toggle.setAttribute('aria-label',hide?'恢复界面':'精简界面')
    pressed(toggle,hide)
    if(session?.q.task)session.q.task.hide=hide
  }
  function end(error){
    loading?.abort();loading=null
    const previous=session
    if(!previous)return
    session=null
    input.release()
    const result=previous.q.task?.result
    const board=cfg.occupant?.show&&!previous.ctx.site?.refuge&&
      (!previous.journey||result?.stowed||result?.adjust)
    if(board&&previous.driver)cfg.occupant.key=previous.driver.key
    if(!renderer.releaseWalk(board?previous.driver:null))previous.driver?.dispose()
    root.hidden=true;app.classList.remove('walking')
    previous.ctx.resume()
    previous.journey?.finish(result??{cancel:true})
    if(!previous.journey)previous.button?.focus?.({preventScroll:true})
    refresh()
    if(error)notify(error)
  }
  async function change(key){
    if(loading||!session)return
    const token=loading=new AbortController()
    driver.disabled=true
    try{
      const next=await loadDriver(key,token.signal,session.ctx.site?.refuge)
      if(!next||token.signal.aborted)return
      const prev=session.driver
      session.driver=next
      style=key
      try{localStorage.setItem('parkingDriver',key)}catch{}
      if(prev){
        prev.model.removeFromParent()
        prev.dispose()
        flash(key==='jacket'?'已换成灰夹克驾驶员':'已换成针织衫驾驶员',1.6)
      }
    }catch(error){
      if(token.signal.aborted)return
      console.warn('驾驶员载入失败',error)
      if(session.driver)flash('换人失败，已保留当前驾驶员')
      else end('驾驶员模型暂时无法载入，请重试')
    }finally{
      if(loading===token){loading=null;driver.disabled=false}
    }
  }
  function action(k){
    if(!session||!k)return
    const {q}=session
    if(k==='sound'){
      if(session.ctx.toggleSound){session.ctx.toggleSound();return}
      k='tour'
    }
    if(k==='coach'){
      if(q.phase!=='walk'||q.mode==='free')return
      if(session.ctx.heavy){
        flash(session.ctx.lock())
        update()
        return
      }
      if(q.task)return
      const ctx=session.ctx,coach=ctx.coach?.(q.person)
      if(!coach)return flash('在停稳的公交前门旁接车')
      end()
      ctx.coachChange(coach)
      return
    }
    if(q.rest&&(k==='board'||k==='return'&&places.hidden||k.startsWith('place')&&!places.hidden)){
      q.rest.stand(()=>action(k))
      return
    }
    if(k==='tour'){
      if(tour.hidden||q.task?.animation)return
      input.release()
      minimal(false)
      menu(places.hidden)
      return
    }
    if(!places.hidden){
      menu(false)
      if(k==='return')return
      if(k.startsWith('place')&&q.phase==='walk'&&session.ctx.site?.kind==='service'){
        input.release()
        q.stop()
        if(!explore(q,session.ctx.site,Number(k.slice(5))))flash('前方通道受阻，走到过道后再试')
        update()
        return
      }
    }
    if(k==='hide'){minimal(!root.classList.contains('minimal'));return}
    if(k==='return'||k==='board'){
      if(session.ctx.heavy?.locked){
        if(k==='board')return flash('车辆已上锁 · 按 J 解锁')
        session.ctx.lock()
      }
      if(session.driver&&q.task?.trip){
        input.release()
        if(k==='return')q.task.cancel()
        else q.task.board()
        update();return
      }
      if(!session.driver){end();return}
      input.release()
      q.back(k==='return'||q.task?.emergency)
      if(q.trail){
        flash('正在走回车旁　移动可取消，Esc 快速上车')
        returnHint=true
      }
      update()
      return
    }
    if(q.phase!=='walk')return
    if(q.task?.animation)return
    if(q.task?.stage==='arrive'){
      if(k==='find')return
      if(k==='orbit'||k==='view'&&q.mode==='free')k='follow'
    }
    if(q.task&&(k==='task'||k==='alternate')){
      if(k==='alternate'&&other.hidden)return
      input.release()
      if(q.rest)q.rest.stand()
      else if(!tour.hidden&&!q.destination&&distance(q.person,q.space.anchor)>8){
        q.stop()
        const nearby=nearService(q,session.ctx.site),closer=k==='task'&&nearby&&!nearby.close
        if(!explore(q,session.ctx.site,closer?nearby.index:stops.length-1,!!closer))
          flash('通道暂时受阻，可通过导览返回')
      }else q.task.act(k==='alternate')
      update()
      return
    }
    if(k==='auto')q.trail?q.stop():q.autoMove()
    if(k==='stop'){input.release();q.stop()}
    if(k==='driver')change(style==='jacket'?'knit':'jacket')
    if(k==='view')k=keys[(keys.indexOf(q.mode)+1)%keys.length]
    if(keys.includes(k)){
      input.release()
      q.modeTo(k)
      if(k==='free')flash('驾驶员留在原地，可升降镜头',2.2)
      else status.hidden=true
    }
    if(k==='find'){
      input.release()
      if(q.mode==='orbit')q.modeTo('follow')
      q.turn(0,0)
      const p=q.fly&&q.mode==='free'?q.fly:q.person
      q.azimuth=Math.atan2(q.space.anchor.x-p.x,p.z-q.space.anchor.z)
      const rise=p.y-(q.space.anchor.y||0)
      q.pitch=-Math.atan2(rise+(q.mode==='free'?-.81:.568),Math.max(1,distance(p,q.space.anchor)))
      q.stop()
    }
    update()
  }
  const input=walkInput(root,()=>session?.q,action)
  function release(){
    input.release();session?.q.stop()
  }
  function start(button,journey=null,fromLift=false){
    if(session||renderer.flat)return
    const ctx=prepare()
    if(!ctx)return
    const {car,state,layout}=ctx
    const space=walkSpace({car,state,layout,world:renderer.world})
    const out=space.exit()
    if(!out){notify('两侧开门空间不足，等来车通过或挪到宽一些的位置');return}
    ctx.park()
    const q=walkMotion(space,out,car)
    if(fromLift&&layout.freeDrive){
      q.task=pickupTask(q,car,layout.deck,{pickup:true,drive:true})
      q.person.y=space.height(q.person.x,q.person.z)
      q.azimuth=q.person.yaw
    }
    if(ctx.site||ctx.heavy)q.task=inspection(q,car,ctx.site||{},ctx.heavy)
    if(journey)q.task=pickupTask(q,car,layout,journey)
    session={ctx,q,button,driver:null,journey}
    menu(false)
    root.hidden=false;root.dataset.phase='out';curtain.style.opacity='0'
    app.classList.add('walking')
    minimal(false)
    root.focus({preventScroll:true})
    if(fromLift)flash('B2 · T 解锁 026 号车，Y 步行上车',4)
    else if(ctx.heavy)flash('正在下车 · T 绕车检查 · J 锁车 · Y 回驾驶位',3.8)
    else if(!journey?.pickup)flash(ctx.site?.refuge?'从右侧下车，携带警示牌':out.side===1?'左侧空间不足，从右侧下车':'正在下车',2)
    update()
    change(style)
    // Streaming props may still have been loading at the starting line.
    const pending=renderer.world?.userData.modelsReady
    if(pending&&!renderer.world.userData.propsReady)pending.then(()=>{if(session?.q===q)space.rebuild()})
    return true
  }
  function update(){
    const {q,driver:actor}=session
    const {phase,mode,person,space}=q,live=phase==='walk',fly=mode==='free'
    if(q.notice){flash(q.notice);q.notice=''}
    if(!status.hidden&&(q.time>=until||returnHint&&!q.trail||(!live&&phase!=='out')))status.hidden=true
    if(root.dataset.phase!==phase)root.dataset.phase=phase
    if(root.dataset.mode!==mode)root.dataset.mode=mode
    const p=fly?q.fly:person
    text(board,q.task?.trip&&actor?(q.task.stage==='board'?'上车':q.task.stage==='arrive'?'完成':'下一步'):!actor||phase==='out'?'取消':q.task?.emergency?'结束演练':q.trail&&!q.arrive?'快速上车':'上车')
    const pickup=live&&!q.task&&!fly&&session.ctx.coach?.(person)
    const remote=live&&!fly&&session.ctx.heavy
    $('#walkCoach').hidden=!pickup&&!remote
    if(remote)text($('#walkCoach'),remote.locked?'解锁 J':'锁车 J')
    if(pickup)text($('#walkCoach'),pickup.heavy?'驾驶'+pickup.name+' J':'公交接班 J')
    tour.hidden=!(live&&session.ctx.site?.kind==='service')
    if(tour.hidden&&!places.hidden)menu(false)
    task.hidden=!(q.task&&live)
    if(!task.hidden){
      const touring=q.destination,away=!tour.hidden&&distance(person,space.anchor)>8
      const [name,hint,label,alt]=touring?[touring.name==='返回车旁'?'正在返回车旁':'步行至'+touring.name,'直线距离 '+touring.metres().toFixed(1)+' m','停止引导']:
        away?(q.rest?.message??nearService(q,session.ctx.site)?.card??['云栖服务区','自由步行 · 按导览选地点','回到车旁']):q.task.prompt()
      text(taskName,name);text(taskHint,hint)
      primary.hidden=!label;other.hidden=!alt
      if(label)text(primary,label)
      if(alt)text(other,alt)
    }
    root.classList.toggle('walkMission',!!q.task)
    const arrived=q.task?.stage==='arrive'
    find.hidden=arrived||q.task?.stage==='lift'&&!!q.task.animation
    $('[data-do="orbit"]').hidden=arrived
    const from=q.task?.emergency?(fly?'镜头距车 ':'人距车 '):''
    text(range,from+distance(p,space.anchor).toFixed(1)+' m')
    arrow.style.transform='rotate('+(Math.atan2(space.anchor.x-p.x,p.z-space.anchor.z)-q.azimuth)+'rad)'
    for(const b of buttons)pressed(b,b.dataset.do===mode)
    pressed(auto,!!(q.auto||q.trail))
    text(auto,q.arrive?'停止引导':q.trail?'取消返回':q.auto?'停止前进':'自动前进')
    text(guide,!tour.hidden?'WASD 移动　M 导览　T 操作　V 视角':q.task?'WASD 移动　T 按提示操作　V 视角':guides[mode])
    text(fast,fly?'加速':'快走')
    if(lift.hidden===fly)lift.hidden=!fly
    // Boarding runs the exit pose backwards. Fade only after the driver
    // is seated, as the door closes and the driving camera takes over.
    const fade=phase==='return'?q.progress:phase==='in'?Math.max(0,1-q.progress*6):0
    curtain.style.opacity=String(fade)
  }
  function tick(dt){
    if(!session||document.hidden)return
    const {q,driver,ctx}=session
    if(!driver)return
    q.advance(dt,q.task?.animation?{}:input.values())
    q.task?.tick()
    if(q.phase==='done'){end();return}
    ctx.observe?.(dt,q)
    // A stationary inspection still has breathing and passing traffic.
    // Render those at a reduced cadence without slowing the simulation.
    if(q.still>.5&&dt>0&&!ctx.layout.freeDrive){
      const period=1/(ctx.layout.city?30:24)
      idleTime+=dt
      if(idleTime+1e-7<period)return
      idleTime=Math.max(0,idleTime-period)%period
    }else idleTime=0
    update()
    renderer.draw(ctx.state,{...cfg,view:2,expand:-1,assist:false,coach:false,xray:false,camera:false,look:0,headPitch:0,
      highway:!!ctx.layout.highway,walk:session},ctx.layout,ctx.car)
  }
  return {get active(){return !!session},get style(){return style},start,tick,release,
    choose(key){
      if(session||!['jacket','knit'].includes(key))return
      style=key
      try{localStorage.setItem('parkingDriver',style)}catch{}
    }}
}
