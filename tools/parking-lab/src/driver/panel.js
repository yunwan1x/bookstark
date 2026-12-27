import {driverMotion} from './motion.js'
import {tripState} from './trip.js'
import {svg} from '../ui/icons.js'

const views={driver:'主驾',side:'副驾',hands:'仪表',feet:'踏板'}
const card=`
  <div class="rideTitle"><strong>驾驶员</strong><button data-ride="close" aria-label="关闭驾驶员面板">${svg('close')}</button></div>
  <div class="rideRow" role="group" aria-label="驾驶员机位">${Object.entries(views).map(([v,k])=>'<button data-ride-view="'+v+'">'+k+'</button>').join('')}</div>
  <div class="rideRow" role="group" aria-label="人物">
    <button data-style="jacket">灰夹克</button><button data-style="knit">针织衫</button><button data-ride="model">隐藏人物</button>
  </div>
  <div class="rideRow" role="group" aria-label="驾驶室设备">
    <button data-ride="window">降车窗</button><button data-ride="climate">空调</button>
    <button data-ride="cool" aria-label="降低温度">−</button><output></output><button data-ride="warm" aria-label="升高温度">＋</button>
  </div>
  <button class="rideGo" data-ride="pickup">完整出行 · 从 B2 电梯厅取车</button>
  <small>按 5 打开或收起，按 6 切换机位</small>`
const steps={
  belt:['上车准备','车门已关 · 拉过肩带，扣紧锁扣','系安全带'],
  adjust:['校准驾驶位','可直接沿用当前坐姿和镜面角度','座椅调镜','沿用设置'],
  brake:['准备启动','按住 S 或点右侧按钮保持制动','踩住刹车'],
  power:['启动前检查','P 挡 · 电子手刹已拉起','启动车辆'],
  release:['车辆已就绪','保持制动，解除驻车','松手刹'],
  gear:['选择挡位','保持制动，点 D 挡或按 F','挂 D 挡'],
  road:['移车至 026','W 起步 · S 制动 · 停稳后挂 P 挡','挂 P 挡'],
  handbrake:['车辆已停稳','P 挡 · 固定车辆','拉手刹'],
  off:['已驻车','电子手刹已拉起','关闭电源'],
  unbuckle:['准备离车','已熄火，解除约束','解安全带'],
  look:['开门前观察','查看左后方和车门旁的空间','回头观察'],
  exit:['可以离车','沿车身查看车距，取包后锁车','开门下车','调整车位']
}
const labels={belt:'系安全带',release:'松开锁扣',start:'操作电源',brake:'操作手刹',check:'观察后方',gear:'换挡'}
const text=(el,value)=>{if(el.textContent!==value)el.textContent=value}
const press=(el,on)=>{if(el.getAttribute('aria-pressed')!==String(on))el.setAttribute('aria-pressed',String(on))}

export function driverPanel({air=()=>null,app,cfg,refresh,notify,available,front,launch,walk,adjust,brake,shift,held,read,position,highway}){
  const panel=document.createElement('section'),bar=document.createElement('section'),back=document.createElement('button')
  panel.id='driverPanel';panel.setAttribute('aria-label','驾驶员与座舱');panel.innerHTML=card
  bar.id='rideTask'
  bar.innerHTML='<div aria-live="polite"><strong></strong><small></small></div><button id="rideNext"></button><button id="rideAlt"></button>'
  back.id='driverReturn';back.className='pill';back.title='返回主驾 (6)'
  panel.hidden=bar.hidden=back.hidden=true
  app.append(panel,bar,back)
  const $=s=>app.querySelector(s),button=name=>panel.querySelector('[data-ride="'+name+'"]')
  const next=$('#rideNext'),alt=$('#rideAlt'),title=bar.querySelector('strong'),hint=bar.querySelector('small')
  const motion=driverMotion(),trip=tripState()
  const opt=cfg.occupant={key:walk.style,show:true,pose:motion.p,view:'driver',power:true,glass:0,ac:false,temperature:23}
  let busy='',lower=false,pressing=false,follow='driver',lastView
  try{opt.show=localStorage.getItem('parkingBody')!=='off'}catch{}
  function toggle(show=panel.hidden){
    if(show&&!available())return
    panel.hidden=!show
    for(const b of app.querySelectorAll('[data-driver-panel],#hwDriver'))b.setAttribute('aria-expanded',String(show))
    update()
  }
  function enable(show){
    opt.show=show
    if(!show)opt.view='driver'
    try{localStorage.setItem('parkingBody',show?'on':'off')}catch{}
  }
  function camera(view,automatic=false){
    if(!views[view])return
    if(view!=='driver')opt.show=true
    if(!automatic)follow=view
    front()
    opt.view=view
    refresh();update()
  }
  function flag(el,key,value){if(el[key]!==value)el[key]=value}
  function update(){
    const phase=trip.phase,row=steps[phase]
    const observe=opt.view!=='driver'&&cfg.view===0&&cfg.expand<0
    flag(back,'hidden',!(observe&&panel.hidden&&available()))
    if(!back.hidden&&lastView!==opt.view){
      lastView=opt.view
      text(back,views[opt.view]+' · 返回主驾')
    }
    if(!panel.hidden){
      for(const b of panel.querySelectorAll('[data-ride-view]'))press(b,b.dataset.rideView===opt.view&&!cfg.view)
      for(const b of panel.querySelectorAll('[data-style]'))press(b,b.dataset.style===opt.key&&opt.show)
      text(button('window'),(air()?.target??lower)?'升车窗':'降车窗')
      text(button('model'),opt.show?'隐藏人物':'显示人物')
      flag(button('model'),'disabled',!!phase)
      flag(button('pickup'),'hidden',!!highway())
      text(button('pickup'),phase?'结束完整出行 · 恢复普通练习':'完整出行 · 从 B2 电梯厅取车')
      press(button('climate'),air()?.ac??opt.ac)
      text(panel.querySelector('output'),(air()?.temperature??opt.temperature)+'°')
      for(const name of ['window','climate','warm','cool'])flag(button(name),'disabled',!opt.power||!!busy)
    }
    flag(bar,'hidden',!row||!panel.hidden||!available())
    if(!bar.hidden){
      if(bar.dataset.view!==opt.view)bar.dataset.view=opt.view
      const moving=phase==='road'&&(Math.abs(read().v)>.001||!trip.moved)
      const needsBrake=['power','release','gear'].includes(phase)&&!held()
      const {left,inside}=phase==='road'||phase==='handbrake'?position():{}
      text(title,phase==='road'?'026 · '+(inside?'车身已入位':Math.abs(left)<.18?'调整方向和横距':(left>=0?'向前 ':'向后 ')+Math.abs(left).toFixed(1)+' 米'):row[0])
      text(hint,phase==='handbrake'&&!inside?'未停入 026 · 可踩刹车挂 D 或 R 再调整':row[1])
      text(next,busy?labels[busy]+'…':needsBrake?'踩住刹车':row[2])
      flag(next,'hidden',moving);flag(next,'disabled',!!busy)
      flag(alt,'hidden',!row[3])
      if(row[3])text(alt,row[3])
    }
    app.classList.toggle('rideObserver',observe)
    app.classList.toggle('rideGuide',!!row)
  }
  function hold(on){
    if(pressing===on&&(!on||held()))return
    pressing=on;brake(on)
  }
  function reset(){
    busy='';lower=false;pressing=false
    trip.reset();motion.reset()
    Object.assign(opt,{view:'driver',power:true,glass:0})
    follow='driver';toggle(false)
  }
  function begin(){
    reset()
    opt.show=true;opt.power=false
    trip.start()
    depart(true)
  }
  function depart(pickup){
    const ok=walk.start($('#driverToggle'),{pickup,stowed:trip.stowed,finish(result){
      opt.key=walk.style
      if(pickup){
        if(result?.cancel){launch(false);return}
        trip.bag(!!result?.stowed)
        trip.step('board')
        motion.reset(false)
        camera('side',true)
      }else if(result?.adjust){
        trip.reposition();motion.reset(false)
        opt.power=false
        camera('side',true)
        notify('行李保留在车内 · 重新上车调整停车位置')
      }else if(result?.complete){
        trip.step('finish')
        launch(false)
        notify('本次出行完成 · 行李已取回，车辆已锁好',3600)
      }else{
        launch(false)
        notify('已返回驾驶位，继续自由练习')
      }
      refresh();update()
    }})
    if(!ok){
      if(pickup)launch(false)
      return
    }
    if(!pickup)trip.step('leave')
    toggle(false)
  }
  function action(gesture,view){
    busy=gesture
    camera(view,true)
    motion.play(gesture,true)
    update()
  }
  function advance(alternate=false){
    if(busy)return
    const phase=trip.phase
    if(['power','release','gear'].includes(phase)&&!held()){
      hold(true);camera('feet',true);return
    }
    if(phase==='belt')action('belt','side')
    if(phase==='adjust'){
      camera('driver',true)
      if(alternate)applied(true)
      else adjust()
    }
    if(phase==='brake'){
      camera('feet',true);hold(true)
      if(held())trip.step('press')
    }
    if(phase==='power')action('start','side')
    if(phase==='release')action('brake','side')
    if(phase==='gear')shift('D')
    if(phase==='road'){
      if(!trip.moved)return notify('先驶离起点，再停车')
      if(read().gear!=='P')shift('P')
      else trip.park()
    }
    if((phase==='handbrake'||phase==='off')&&read().gear!=='P')return notify('请先挂 P 挡')
    if(phase==='handbrake')action('brake','side')
    if(phase==='off')action('start','side')
    if(phase==='unbuckle')action('release','side')
    if(phase==='look')action('check','side')
    if(phase==='exit'){
      if(alternate){trip.reposition();camera('side',true)}
      else depart(false)
    }
    refresh();update()
  }
  function finishAction(){
    const phase=trip.phase
    busy=''
    if(phase==='belt'){trip.step('buckle');camera('driver',true)}
    if(phase==='power'){trip.step('start');opt.power=true}
    if(phase==='release')trip.step('release')
    if(phase==='handbrake')trip.step('apply')
    if(phase==='off'){opt.power=false;opt.ac=false;trip.step('off')}
    if(phase==='unbuckle')trip.step('unbuckle')
    if(phase==='look')trip.step('check')
  }
  function step(dt,s){
    if(!s)return
    if(!opt.show&&!trip.phase&&panel.hidden&&back.hidden&&opt.glass===+lower)return
    opt.key=walk.style
    const active=motion.advance(dt,s,cfg)
    if(busy&&!opt.pose.gesture)finishAction()
    if(opt.glass!==+lower&&(opt.pose.gesture!=='window'||opt.pose.phase>.32)){
      opt.glass=taper(opt.glass,+lower,dt*.86)
      refresh()
    }
    if(trip.phase==='brake'&&held())trip.step('press')
    if(trip.phase==='road'&&Math.abs(s.v)>.03)trip.markMoving()
    if(active&&cfg.view===0&&cfg.expand<0)refresh()
    update()
  }
  function applied(confirmed){
    if(confirmed&&trip.step('ready'))camera('feet',true)
  }
  function shifted(to){
    const before=trip.phase
    trip.shift(to)
    if(before==='gear'&&trip.phase==='road'){
      hold(false);camera(follow,true)
    }
    if(before==='handbrake'&&trip.phase==='road')camera(follow,true)
    if(before==='road'&&trip.phase==='handbrake')camera('side',true)
    update()
  }
  function key(e){
    if(e.altKey||e.ctrlKey||e.metaKey||e.defaultPrevented||e.target?.closest?.('input,textarea,select,[contenteditable]'))return false
    const k=e.key.toLowerCase()
    if(k==='escape'&&!panel.hidden){toggle(false);return true}
    if(!available())return false
    if(k==='5'){if(!e.repeat)toggle();return true}
    if(k==='6'){
      if(!e.repeat){
        const keys=Object.keys(views)
        camera(keys[(keys.indexOf(opt.view)+1)%keys.length])
      }
      return true
    }
    if(trip.phase&&k==='t'){
      if(!e.repeat){toggle(false);advance()}
      return true
    }
    return false
  }
  function toggleFromUI(){
    if(panel.hidden&&!available())return
    toggle()
  }
  app.addEventListener('pointerdown',e=>{
    if(!panel.hidden&&!panel.contains(e.target)&&!e.target.closest('[data-driver-panel],#hwDriver'))toggle(false)
  },true)
  panel.addEventListener('click',e=>{
    const b=e.target.closest('button')
    if(!b||b.disabled)return
    const {ride,rideView:view,style}=b.dataset
    if(view)camera(view)
    if(style){walk.choose(style);opt.key=style;enable(true)}
    if(ride==='model')enable(!opt.show)
    if(ride==='close'||view)toggle(false)
    if(ride==='pickup'){
      if(read().v||!read().hold&&trip.phase)return notify('请先停稳车辆')
      toggle(false);launch(!trip.phase)
      return
    }
    const cabin=air()
    if(ride==='window'){
      if(cabin)cabin.target=cabin.target?0:1
      else lower=!lower
      if(opt.show)motion.play('window')
    }
    if(['climate','cool','warm'].includes(ride)){
      const ventilation=cabin||opt
      ventilation.ac=ride==='climate'?!ventilation.ac:true
      ventilation.temperature=Math.min(30,Math.max(16,ventilation.temperature+(ride==='warm'?1:ride==='cool'?-1:0)))
      if(opt.show)motion.play(ride)
    }
    refresh();update()
  })
  next.title='下一步 (T)'
  next.onclick=()=>advance()
  alt.onclick=()=>advance(true)
  back.onclick=()=>camera('driver')
  $('#world').addEventListener('driverready',e=>{
    if(!e.detail)notify('驾驶员暂时无法载入，可重新选择人物')
    refresh()
  })
  return {reset,begin,step,shifted,key,toggle:toggleFromUI,applied,
    close(){toggle(false)},
    adjustView(){if(opt.view!=='driver'){opt.view='driver';update()}},
    canShift:to=>!busy&&trip.canShift(to),
    get observing(){return opt.view!=='driver'&&cfg.view===0&&cfg.expand<0},
    get active(){return !!trip.phase},
    get phase(){return trip.phase},
    leave(){
      toggle(false)
      if(trip.phase==='exit')advance()
      else notify('请按出行提示完成驻车、熄火和开门前观察')
    },
    play:name=>motion.play(name)}
}
function taper(x,target,step){
  return x<target?Math.min(target,x+step):Math.max(target,x-step)
}
