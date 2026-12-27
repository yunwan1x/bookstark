import {dialPoint,startWheelDrag,wheelSkin,wheelImage} from './wheel-input.js'

const $=q=>document.querySelector(q)
const clamp=(v,min,max)=>Math.min(max,Math.max(min,v))

// Input times and requestAnimationFrame times share the performance time
// origin. Integrate up to each edge with the OLD controls still active.
// A frame's timestamp can precede a pointer sample already delivered to JS.
export function driveClock(advance){
  let previous
  const until=(time=performance.now())=>{
    if(!Number.isFinite(time)||(previous!==undefined&&time<=previous))return
    const dt=previous===undefined?0:Math.min(.28,(time-previous)/1000)
    previous=time
    if(dt>0)advance(dt)
  }
  until.reset=time=>{previous=time}
  return until
}

// A held service brake is required when leaving Park. A second finger has
// no guaranteed synthetic click. For a single pointer, keep pedal capture
// while it drags to the selected gear and shift *before* releasing the pedal.
export function bindGearPedals(gears,pedals,{gear,brakeHeld,change,input,cancel,hit}){
  const active=new Set()
  let generation=0
  for(const b of gears){
    let secondary=null,lastSecondary=-Infinity,pressed
    b.onclick=e=>{
      // Some engines also deliver compatibility clicks for this touch.
      // Keep keyboard activation (detail zero), but never repeat a
      // completed or canceled second-touch request.
      if(e.detail>0&&e.timeStamp-lastSecondary<800)return
      change(b.textContent,e.timeStamp)
    }
    b.onpointerdown=e=>{
      if(e.button===0&&!e.isPrimary&&gear()==='P'&&brakeHeld()){
        e.preventDefault();secondary=e.pointerId;lastSecondary=e.timeStamp;pressed=generation
        b.setPointerCapture(e.pointerId)
      }
    }
    b.onpointerup=e=>{
      if(e.pointerId!==secondary)return
      secondary=null;lastSecondary=e.timeStamp
      if(pressed===generation&&gear()==='P'&&brakeHeld()&&hit(e.clientX,e.clientY)?.closest('#gears button')===b)
        change(b.textContent,e.timeStamp)
    }
    b.onpointercancel=b.onlostpointercapture=e=>{
      if(e.pointerId===secondary){secondary=null;lastSecondary=e.timeStamp}
    }
  }
  for(const el of pedals){
    const key=el.dataset.action,id=e=>'p'+e.pointerId
    el.onpointerdown=e=>{
      if(e.button!==0)return
      el.setPointerCapture(e.pointerId);active.add(e.pointerId);input(key,true,id(e),e.timeStamp)
    }
    el.onpointerup=el.onlostpointercapture=e=>{
      if(!active.delete(e.pointerId))return
      if(e.type!=='lostpointercapture'&&key==='brake'&&gear()==='P'&&brakeHeld(id(e))){
        const target=hit(e.clientX,e.clientY)?.closest('#gears button')
        if(gears.includes(target))change(target.textContent,e.timeStamp)
      }
      input(key,false,id(e),e.timeStamp)
      if(key==='brake'&&!brakeHeld())generation++
    }
    el.onpointercancel=e=>{if(active.delete(e.pointerId))cancel()}
  }
  // A late pointerup from the old scene must not borrow the next brake press.
  return ()=>{active.clear();generation++}
}

export function bindDriving({cfg,renderer,canDrive,canLook,target,limit,grip,aim,releaseWheel,refresh,pauseFilm,editMirror,front,stop,vehicle,coachButton}){
  const world=$('#world'),mini=$('#miniWheel')
  let hold
  function free(){
    if(!hold)return
    const {el,id,steer}=hold
    hold=null
    if(steer)releaseWheel?.()
    if(el.hasPointerCapture(id))el.releasePointerCapture(id)
    el.classList.remove('turning')
  }
  function wire(el){
    const dial=el!==world
    el.onpointerdown=e=>{
      if(e.button!==0||hold||e.defaultPrevented)return
      const r=el.getBoundingClientRect()
      const u=p=>(p.clientX-r.left)/r.width,v=p=>(p.clientY-r.top)/r.height
      const driver=!dial&&cfg.view===0&&cfg.expand<0&&(!cfg.occupant||cfg.occupant.view==='driver'||cfg.occupant.view==='hands')
      const bus=['citybus','coach','stake'].includes(vehicle?.()?.id)
      const sight=bus?renderer.coachSight:renderer.sight
      if(driver&&bus&&canDrive()){
        const cmd=sight?.button(u(e),v(e))
        if(cmd){e.preventDefault();coachButton(cmd);return}
      }
      const steer=canDrive()&&(dial||driver&&sight?.wheelHit(u(e),v(e),r.width,r.height))
      if(!steer&&(dial||!canLook()||(!driver&&cfg.view!==2)))return
      e.preventDefault()
      const plane=steer&&!dial?sight.gripPlane():null
      const point=dial?p=>dialPoint(p.clientX,p.clientY,r):p=>plane(u(p),v(p))
      const first=steer?point(e):null
      if(steer&&!dial&&bus&&first&&Math.hypot(first.x,first.y)<.375){
        coachButton('horn');return
      }
      if(steer&&dial&&(!first||Math.hypot(first.x,first.y)>1.1))return
      if(driver&&!steer)pauseFilm()
      el.setPointerCapture(e.pointerId)
      el.classList.add('turning')
      const start={look:cfg.look,pitch:cfg.headPitch,orbit:cfg.orbit,view:cfg.view}
      if(steer)grip(e.timeStamp)
      const turn=steer?startWheelDrag(first,target(),limit()):null
      hold={el,id:e.pointerId,steer,move(p){
        if(steer){
          if(canDrive())aim(turn(point(p)),p.timeStamp)
          else free()
          return
        }
        if(!canLook()||cfg.view!==start.view)return free()
        const dx=u(p)-u(e),dy=v(p)-v(e)
        if(driver){
          cfg.look=clamp(start.look-dx*5,-Math.PI,Math.PI)
          cfg.headPitch=clamp(start.pitch+dy*1.18,-40*Math.PI/180,35*Math.PI/180)
        }else{
          if(cfg.closeCar){
            if(Math.abs(dx)<.01)return
            cfg.closeCar=false
          }
          cfg.orbit=start.orbit-dx*5
        }
        refresh()
      }}
    }
    el.onpointermove=e=>{
      if(hold?.el!==el||hold.id!==e.pointerId)return
      const samples=e.getCoalescedEvents?.()
      if(samples?.length)for(const p of samples)hold?.move(p)
      else hold.move(e)
    }
    el.onpointerup=el.onpointercancel=el.onlostpointercapture=e=>{
      if(hold?.id!==e.pointerId||hold.el!==el)return
      if(e.type==='pointerup')hold.move(e)
      free()
      if(e.type!=='pointerup')stop()
    }
  }
  wire(world)
  wire(mini)
  $('#viewport').addEventListener('pointerdown',e=>{
    if(e.button===0&&!hold&&e.target===world&&cfg.expand>=0&&cfg.expand<3&&canDrive()&&!$('#mirrorAdjust').hidden)
      editMirror(cfg.expand,world.getBoundingClientRect())
  },true)
  world.ondblclick=e=>{
    if(!canLook()||cfg.view!==0||cfg.expand!==-1)return
    const r=world.getBoundingClientRect()
    if(!renderer.sight?.wheelHit((e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height,r.width,r.height))front()
  }
  let miniSkin
  function dial(el){
    const skin=wheelSkin(vehicle?.())
    const img=wheelImage(skin).cloneNode()
    img.removeAttribute('data-practice')
    if(el===mini)miniSkin=skin
    img.removeAttribute('id');img.removeAttribute('style')
    img.alt='';img.hidden=false
    const ring=document.createElement('div')
    ring.className='wheelFace'
    ring.append(img);el.replaceChildren(ring)
    if(el!==mini)wire(el)
  }
  dial(mini)
  function sync(st,width=world.clientWidth,height=world.clientHeight){
    if(miniSkin!==wheelSkin(vehicle?.()))dial(mini)
    const b=cfg.view===0&&cfg.expand===-1?renderer.sight?.wheelBounds:null
    const glance=cfg.view===0&&cfg.expand<0&&(Math.abs(cfg.look)>.12||Math.abs(cfg.headPitch)>.12)
    const small=['citybus','coach','stake'].includes(vehicle?.()?.id)?cfg.view!==0:(!glance||cfg.miniOnLook!==false)&&(!b||b.h*height<98||b.w*width<122||b.cx<.2||b.cx>.8)
    mini.hidden=!small
    $('#app').classList.toggle('mini',small)
    mini.firstElementChild.style.transform='rotate('+st.wheel+'deg)'
    $('#centerWheel').hidden=Math.abs(st.wheel)<.5&&Math.abs(target())<.5
  }
  return {sync,dial,cancel:free,gripping:()=>!!hold?.steer}
}

export function menus({head,stop,clearPanel,refresh}){
  const shade=$('#menuShade')
  let open=null
  function close(){
    if(!open)return
    const was=open
    open=null
    $('#'+was+'Menu').hidden=shade.hidden=true
    $('#'+was+'Toggle').setAttribute('aria-expanded','false')
    head.close();refresh()
  }
  function show(name){
    if(open===name)return close()
    close()
    clearPanel()
    stop()
    open=name
    $('#'+name+'Menu').hidden=shade.hidden=false
    $('#'+name+'Toggle').setAttribute('aria-expanded','true')
  }
  for(const name of ['view','more']){
    $('#'+name+'Toggle').onclick=()=>show(name)
    $('#'+name+'Menu').addEventListener('click',e=>{
      if(e.target.closest('#tools button:not([data-size]),[data-view],[data-focus-mirror],#headOK'))close()
    },true)
  }
  shade.onclick=close
  $('header').addEventListener('click',e=>{
    if(!e.target.closest('#moreToggle,#viewToggle'))close()
  },true)
  return {close,show,active:()=>open}
}

// Capture on the persistent viewport. The thumbnail disappears as soon
// as the inspection view is open, but the finger must keep its capture.
export function bindGlance({cfg,refresh,driving}){
  const area=$('#viewport')
  let gesture=null
  function expand(i){
    driving.cancel()
    cfg.expand=i;refresh()
  }
  function finish(e){
    if(!gesture||e&&e.pointerId!==gesture.id)return
    const {id,time,i}=gesture
    gesture=null
    if((!e||e.type!=='pointerup'||e.timeStamp-time>=330)&&cfg.expand===i)expand(-1)
    if(area.hasPointerCapture(id))area.releasePointerCapture(id)
  }
  for(const b of document.querySelectorAll('[data-peek]')){
    const i=Number(b.dataset.peek)
    b.onpointerdown=e=>{
      if(gesture||e.button!==0||cfg.expand!==-1)return
      e.preventDefault()
      area.setPointerCapture(e.pointerId)
      gesture={id:e.pointerId,time:e.timeStamp,i}
      expand(i)
    }
    b.onclick=e=>{if(!e.detail&&!gesture&&!$('#glance').hidden)expand(i)}
    b.oncontextmenu=e=>e.preventDefault()
  }
  for(const event of ['pointerup','pointercancel','lostpointercapture'])area.addEventListener(event,finish)
  window.addEventListener('blur',()=>finish())
}
