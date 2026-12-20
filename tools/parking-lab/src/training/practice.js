import {canReuseForecast,stationaryForecast} from './stationary-forecast.js'
import {clampPitch} from '../camera/eye-pose.js'
import {practiceProp,propNames,sampleObject,predict,setObstacle,fits,challenge,warningRange} from './risk.js'
import {seatLimits} from '../controls/seat-limits.js'
import {nearest} from '../physics/motor.js'

const $=q=>document.querySelector(q)
export function setupPractice({cfg,api,save,refresh,notify,record,meter,view,reset}){
  const reach=['当前看不到','直视可见','镜中可见','后摄可见']
  const panes=['左镜','内镜','右镜','后摄','环视']
  const panel=$('#fieldControls'),angles=$('#lookRange'),eye=$('#eyeRange'),lean=$('#leanRange')
  const pauseFilm=()=>{const {film}=api();if(film){film.play=false;film.inspection=null}}
  const update=()=>{pauseFilm();save();refresh()}
  const setLook=n=>{pauseFilm();cfg.look=n*Math.PI/180;refresh()}
  const setHeight=n=>{cfg.height=n;update()}
  const setSide=n=>{cfg.side=n;update()}
  angles.oninput=()=>setLook(+angles.value)
  $('#tiltRange').oninput=e=>{pauseFilm();cfg.headPitch=+e.target.value*Math.PI/180;refresh()}
  $('#untilt').onclick=()=>{pauseFilm();cfg.headPitch=0;refresh()}
  lean.oninput=()=>setSide(+lean.value)
  eye.oninput=()=>setHeight(+eye.value)
  $('#straighten').onclick=()=>setLook(0)
  $('#eyeReset').onclick=()=>setHeight(0)
  $('#unlean').onclick=()=>setSide(0)
  $('#rearOption').onchange=e=>{cfg.camera=e.target.checked;update()}
  $('#coachOption').onchange=e=>{cfg.coach=e.target.checked;update()}
  $('#moreField').onclick=e=>{
    panel.classList.toggle('expanded')
    e.target.textContent=panel.classList.contains('expanded')?'收起':'更多'
    refresh()
  }
  const updateProp=prop=>{
    const {layout,s,car,film}=api()
    if(api().locked)return notify('此题不可编辑障碍物，请先退出题目')
    if(film||s.v!==0)return notify('请先停稳车辆并退出回放')
    if(prop&&!fits(layout,car,s,prop))return notify('请选择空地，避开车辆、立柱和墙面')
    api().assisted()
    setObstacle(layout,prop)
    s.prop=prop;s.hit=false;s.gap=nearest(s.pose,layout,car,null,s.wheel)
    record();refresh()
  }
  $('#clearProp').onclick=()=>updateProp(null)
  const buttons=[...document.querySelectorAll('#cuts button')]
  for(const btn of buttons)btn.onclick=()=>{
    pauseFilm();cfg.cut=+btn.dataset.h
    const {s,film}=api()
    if(s.prop&&cfg.cut&&!film&&!s.v)updateProp(practiceProp(s.prop.x,s.prop.z,cfg.cut,s.prop.yaw))
    refresh()
  }
  function run(mode){
    if(cfg.exam||api().locked)return notify('请先退出题目，再选择预设练习')
    const {car,standard}=api()
    const start=challenge(standard,car,mode)
    if(!start)return notify('当前车型在这里没有足够空间，请更换场景')
    reset();view(3)
    cfg.cut=start.prop.h
    const {s}=api()
    s.gear=start.gear
    s.wheel=start.wheel
    updateProp(start.prop)
    record(true)
  }
  $('#tailCase').onclick=()=>run('tail')
  $('#swingCase').onclick=()=>run('swing')
  $('#hazard').onclick=()=>{if(api().renderer.flat)return;const angle=cfg.look;view(3);cfg.look=angle}
  const preview=$('#directPreview')
  let origin
  preview.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0)return
    origin={x:e.clientX,y:e.clientY,look:cfg.look,tilt:cfg.headPitch}
    preview.setPointerCapture(e.pointerId)
  }
  preview.onpointermove=e=>{
    if(!preview.hasPointerCapture(e.pointerId))return
    cfg.headPitch=clampPitch(origin.tilt+(e.clientY-origin.y)*1.18/preview.clientHeight)
    setLook(Math.max(-180,Math.min(180,origin.look*180/Math.PI-180*(e.clientX-origin.x)/preview.clientWidth)))
  }
  $('#world').addEventListener('click',e=>{
    const {renderer,s,film}=api()
    if(cfg.view!==3||film)return
    if(!cfg.cut)return notify('先选择矮桩、锥桶或人形模型对应的高度')
    const r=e.currentTarget.getBoundingClientRect()
    const xy=renderer.pointAt((e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height)
    if(xy)updateProp(practiceProp(xy.x,xy.z,cfg.cut,s.pose.yaw))
  })
  const sign=n=>n<0?'左':n>0?'右':''
  const hazard=$('#hazard'),memo=stationaryForecast()
  return function sync(st,settings){
    const ctx=api(),{layout,car,film,renderer,panelType}=ctx
    const active=settings.view===3
    setObstacle(layout,st.prop)
    $('#app').classList.toggle('vision',active)
    $('#fieldLegend').hidden=panel.hidden=!active
    panel.classList.toggle('rewinding',!!film)
    const screen=$('#world')
    // The parking viewport is fixed for the remainder of this frame.
    // Share a single layout read with WebGL and the steering overlay.
    settings.viewportWidth=screen.clientWidth
    settings.viewportHeight=screen.clientHeight
    const ratio=settings.viewportWidth/Math.max(1,settings.viewportHeight)
    // Use the actual cockpit layout even in a different view. The old
    // 61%-of-width estimate cropped much of the portrait field of view.
    const driverFrame=$('#driverFrame')
    settings.displayAspect=settings.view!==0&&driverFrame?.clientHeight?
      driverFrame.clientWidth/driverFrame.clientHeight:ratio
    settings.currentGaze=true
    const reuse=canReuseForecast(st,layout,settings,ctx)
    if(!reuse)memo.clear()
    const analysis=predict(st,layout,car,settings,{field:active,liveWarning:!active&&!film,
      path:!!settings.assist&&!settings.measure&&!settings.showroom&&!renderer.flat,
      cast:reuse?memo.cast:undefined})
    const {see,report}=analysis
    if(active){
      preview.querySelector('span').textContent=settings.kerb?'右镜看路沿':panes[settings.expand]||'眼点视野'
      const {height,look,side,cut}=settings
      buttons.forEach(b=>b.classList.toggle('active',+b.dataset.h===cut))
      $('#fieldHeight').textContent=cut?'观察高度 '+Math.round(100*cut)+' cm':'观察地面'
      const limits=seatLimits(car);eye.min=limits.min;eye.max=limits.max
      meter($('#tiltRange'),cfg.headPitch*180/Math.PI)
      $('#untilt').textContent=(cfg.headPitch>0?'抬头':cfg.headPitch<0?'低头':'')+Math.round(Math.abs(cfg.headPitch)*180/Math.PI)+'°'
      meter(angles,look*180/Math.PI);meter(lean,side);meter(eye,height)
      $('#straighten').textContent=sign(look)+Math.round(Math.abs(look)*180/Math.PI)+'°'
      $('#unlean').textContent=sign(side)+Math.abs(side)+' cm'
      $('#eyeReset').textContent=Math.round((car.eye+height/100)*100)+' cm'
      $('#rearOption').checked=!!settings.camera
      $('#coachOption').checked=!!settings.coach
      $('#clearProp').disabled=!!film||!st.prop
      const name=propNames[cut]
      const prop=st.prop
      const current=prop?prop.name+' · '+reach[sampleObject(see,prop,prop)]+'　':''
      $('#placeHint').textContent=current+(film?'回放中，暂停可调视角。':!name?'颜色对应地面测点，环视不参与判定。':(prop?(prop.name===name?'停稳后点空地移动':'停稳后点空地替换为'):'停稳后点空地放置')+name+'。')
    }
    const show=!settings.quiz&&report&&(active||film||report.distance<warningRange)&&!st.hit&&st.gap>.00001&&(!panelType||panelType==='precision')
    hazard.hidden=!show
    if(show){
      const {distance,part,name,kind}=report
      hazard.classList.toggle('risk',!kind)
      const pane=panes[settings.expand]
      const detail=pane&&!kind?pane+'看不到':reach[kind]
      hazard.innerHTML='<div><strong>'+part+'可能碰到'+name+' · '+detail+'</strong><b>保持当前转角，'+(st.gear==='R'?'倒退':'前进')+' '+distance.toFixed(2)+' m 后接触</b></div>'
      const glancing=settings.view===0&&(Math.abs(settings.look)>.21||Math.abs(settings.headPitch)>.14)
      const compact=!active&&(!!pane||glancing&&window.innerWidth<=900)
      hazard.classList.toggle('mirrorRisk',compact)
      if(compact){
        hazard.title=Array.from(hazard.firstElementChild.children,e=>e.textContent).join('。')
        hazard.setAttribute('aria-label',hazard.title)
        const visibility=kind?'':(pane?pane+'未见':'当前未见')+' · '
        hazard.textContent=part+' · '+visibility+(st.gear==='R'?'倒退':'前进')+distance.toFixed(2)+' m 后可能接触'
      }else{
        hazard.removeAttribute('title')
        hazard.removeAttribute('aria-label')
      }
      if(!compact&&layout.narrowLane&&!$('#turnCoach').hidden){
        const hint=document.createElement('span')
        hint.textContent=$('#turnCoach').textContent
        hazard.firstElementChild.append(hint)
      }
    }
    return analysis
  }
}
