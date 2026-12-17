import {sceneTitle} from './scene-picker.js'
import {mirrorRadius,mirrorRow} from '../mirrors/mirror-fit.js'
import {landmarkFrame} from '../cockpit/display.js'
import {humanSettings} from '../controls/human-profile.js'
import {changes,courseProblem,landmark,targets} from '../training/landmark.js'
import {scenes} from '../scenes/garage/layout.js'

const key='parking-lab.landmarks.1'
const el=id=>document.getElementById(id)
const clone=data=>JSON.parse(JSON.stringify(data))
const driving={view:0,expand:-1}
const straight={look:0,headPitch:0}
const viewRatio=()=>el('world').width/el('world').height
const names=['左后视镜','内后视镜','右后视镜']
// Mirror points store aperture UVs. Their screen positions follow the
// physical mirrors as the driver looks around. Direct-view points store
// rays in the recorded camera frame, so require the original head angles.
export function markProblem(m,api){
  const issue=courseProblem(m,api)
  if(issue)return issue
  const {i,u,v}=m.frame
  if(![-1,0,1,2].includes(i)||!Number.isFinite(u)||!Number.isFinite(v)||u<0||u>1||i>=0&&(v<0||v>1))return '点位坐标无效，请重新取点。'
  if(!m.axisFov&&m.driver.neck&&Math.abs(m.driver.look)>75*Math.PI/180)return '旧版侧后方转头记录没有躯干位移。保留记录供对照，请重新取点。'
  if(!m.inCabin&&i===1)return '旧版内后视镜安装位置已改变。保留记录供对照，请重新取点。'
  return ''
}
export function markHeading(m,api){
  // Until 4.3, mirror hits were taken in a permanently inset slot.
  if(!m.inCabin&&m.frame.i>=0)return api.lookAtMirror(m.frame.i)
  return {look:m.driver.look||0,headPitch:m.driver.headPitch||0}
}
export function markPosition(m,api){
  if(markProblem(m,api))return null
  const diffs=changes(m,api)
  if(diffs.some(d=>d!=='转头角度'||m.frame.i<0||m.driver.neck))return null
  const frame=landmarkFrame(m)
  return frame?api.sight.project(frame):null
}
let saved=[], selected, pin, picker, live
try {
  if(typeof document!=='undefined')saved=JSON.parse(localStorage.getItem(key)||'[]').filter(m=>m?.driver&&m.s?.pose&&m.point&&scenes[m.course])
} catch { saved=[] }
function persist(){
  try {localStorage.setItem(key,JSON.stringify(saved));return true} catch {return false}
}
function node(parent,tag,cls,text){
  const child=document.createElement(tag)
  child.className=cls
  if(text!=null)child.textContent=text
  parent.append(child)
  return child
}
function action(parent,name,fn,cls=''){
  const btn=node(parent,'button',cls,name)
  btn.onclick=fn
  return btn
}

export function updateMarks(api){
  live=api
  if(!selected&&!pin)return
  const {view,expand,coach,exam}=api.config
  const visible=selected&&!api.flat&&!picker&&view===0&&expand===-1&&!exam&&(coach||api.film)
  const point=visible&&markPosition(selected,api)
  if(!point){
    if(pin){pin.hidden=true;pin.firstChild.textContent=''}
    return
  }
  if(!pin){
    pin=node(el('viewport'),'div','mark-pin')
    node(pin,'span','mark-caption')
  }
  const {x,y}=point
  pin.hidden=false
  pin.style.left=x*100+'%'
  pin.style.top=y*100+'%'
  const {pose}=api.s,reference=selected.s.pose
  const distance=Math.hypot(pose.x-reference.x,pose.z-reference.z)
  const delta=pose.yaw-reference.yaw
  const angle=Math.abs(Math.atan2(Math.sin(delta),Math.cos(delta)))*180/Math.PI
  pin.firstChild.textContent=selected.name
  const diff=node(pin.firstChild,'small','',distance<.025&&angle<.5?'车身姿态与记录吻合':'距记录 '+distance.toFixed(2)+' m · 差 '+angle.toFixed(1)+'°')
  diff.style.display='block'
  pin.firstChild.style.transform='translateX('+(x<.28?0:x>.72?-100:-50)+'%)'
  pin.firstChild.style.top=y>.73?'auto':''
  pin.firstChild.style.bottom=y>.73?'33px':''
}
function snapshot(canvas,x,y){
  // Crop around the chosen sight line, keeping the point on the correct side.
  const thumb=document.createElement('canvas'),ctx=thumb.getContext('2d')
  thumb.width=400; thumb.height=176
  const w=.48*canvas.width, h=Math.min(canvas.height,w*thumb.height/thumb.width)
  const left=Math.min(canvas.width-w,Math.max(0,canvas.width*x-w/2))
  const top=Math.min(canvas.height-h,Math.max(0,canvas.height*y-h/2))
  ctx.drawImage(canvas,left,top,w,h,0,0,400,176)
  ctx.translate(400*(x*canvas.width-left)/w,176*(y*canvas.height-top)/h)
  ctx.beginPath();ctx.arc(0,0,14,0,7)
  for(let i=0;i<4;i++){ctx.moveTo(0,7);ctx.lineTo(0,24);ctx.rotate(Math.PI/2)}
  ctx.lineWidth=6;ctx.strokeStyle='#102328';ctx.stroke()
  ctx.lineWidth=3;ctx.strokeStyle='#89ffda';ctx.stroke()
  return thumb.toDataURL('image/jpeg',.8)
}
function pick(api,name,target){
  api.pause()
  const {view,expand,look,headPitch}=api.config
  Object.assign(api.config,driving)
  api.close()
  el('app').classList.add('mark-mode')
  picker=node(el('app'),'div','mark-pick')
  picker.setAttribute('role','dialog')
  picker.setAttribute('aria-modal','true')
  picker.setAttribute('aria-label','选取参照点')
  const bar=node(picker,'div','mark-bar')
  const text='点车窗或镜面 · 对照'+target.name
  const hint=node(bar,'span','',text)
  for(const [i,title] of ['正视','左镜','内镜','右镜'].entries()){
    const btn=action(bar,title,()=>{
      Object.assign(api.config,i===0?straight:api.lookAtMirror(i-1))
      hint.textContent=text
      api.refresh()
    })
    btn.dataset.markView=i-1
  }
  const end=(committed=false)=>{
    if(!committed)Object.assign(api.config,{view,expand,look,headPitch})
    picker.remove()
    picker=null
    el('app').classList.remove('mark-mode')
    window.removeEventListener('keydown',onKey,true)
    live.refresh()
  }
  const cancel=action(bar,'取消',()=>end())
  const onKey=e=>{
    e.stopImmediatePropagation()
    if(e.key==='Escape')end()
    else if(e.key==='Tab'){
      const buttons=Array.from(bar.querySelectorAll('button'))
      buttons[(buttons.indexOf(document.activeElement)+(e.shiftKey?-1:1)+buttons.length)%buttons.length].focus()
    }
    else if((e.key==='Enter'||e.key===' ')&&bar.contains(e.target))return
    e.preventDefault()
  }
  window.addEventListener('keydown',onKey,true)
  cancel.focus({preventScroll:true})
  api.refresh()
  picker.onclick=e=>{
    if(e.target!==picker)return
    const rect=el('viewport').getBoundingClientRect()
    const x=(e.clientX-rect.left)/rect.width,y=(e.clientY-rect.top)/rect.height
    if(x<0||x>1||y<0||y>1)return
    // A resize or a preset may still be waiting for its animation frame.
    // Draw in the current viewport before intersecting the physical glass.
    const canvas=api.capture(),ratio=viewRatio(),frame=api.sight.pick(x,y)
    if(!frame){
      hint.textContent='请避开车内饰板、镜框和立柱，点车窗或镜面'
      return
    }
    const windowName=names[frame.i]||'直视'
    let thumb=''
    try{thumb=snapshot(canvas,x,y)}catch{}
    selected={...landmark(live,{x,y},frame,target),inCabin:true,name:name||windowName+' · '+(saved.length+1),
      window:windowName,ratio,thumb}
    saved.unshift(selected)
    const ok=persist()
    end(true)
    live.notify(ok?'已保存「'+selected.name+'」'+(live.config.coach?' · 可从参照点重练':' · 打开练习提示后显示标记'):'已记录，当前页面关闭后可能丢失')
  }
}

function card(root,m,api){
  const row=node(root,'section','mark-row')
  const title=node(row,'div','mark-title')
  node(title,'strong','',m.name)
  const del=action(title,'删除',()=>{
    if(del.textContent==='删除'){ del.textContent='确认删除';return }
    if(selected===m)selected=null
    saved.splice(saved.indexOf(m),1)
    if(!persist())api.notify('本次删除仅在当前页面生效')
    openMarks(api);api.refresh()
  })
  if(m.thumb?.startsWith('data:image/jpeg;base64,')){
    const photo=node(row,'img','mark-shot')
    photo.src=m.thumb
    photo.alt=m.window+'参照点局部'
  }
  const {wheel,gap,gear}=m.s
  const {height,seat,side,fov}=m.driver
  const direction=wheel>0?'右':wheel<0?'左':''
  const angle=direction+Math.round(Math.abs(wheel))+'°'
  node(row,'small','',sceneTitle(m.course)+' · '+m.vehicle+' · '+m.window)
  node(row,'div','mark-state',gear+' 挡　方向盘 '+angle+'　最近 '+Math.round(gap*100)+' cm')
  const ref=m.reference
  if(ref){
    const cm=v=>Math.round(Math.abs(v)*100)+' cm'
    const side=(v,a,b)=>Math.abs(v)<.005?'居中':(v<0?a:b)+cm(v)
    const gap=ref.gap==null?'':' · 净距 '+cm(ref.gap)
    node(row,'div','mark-ref','对照 '+ref.name+gap)
    node(row,'small','','相对车心 · '+side(ref.right,'左','右')+'，'+side(ref.forward,'后','前'))
    node(row,'small','',(ref.bay==='出库'?'出库达标区':ref.bay+' 号位')+' · 横向'+side(ref.lateral,'偏左','偏右')+' · 偏角 '+Math.abs(ref.angle).toFixed(1)+'°')
    if(m.frame?.i>=0)node(row,'small','','镜内位置 · 距左 '+Math.round(m.frame.u*100)+'% · 距上 '+Math.round(m.frame.v*100)+'%')
  }
  const details=node(row,'details','mark-calibration')
  const sign=n=>n>0?'+'+n:n
  node(details,'summary','','坐高 '+sign(height)+' cm · 视场 '+fov+'°')
  node(details,'div','','车长 / 宽 / 高 / 眼高 / 轴距 / 后悬 / 前轮距 / 后轮距 / 转向比 / 限位')
  node(details,'div','',(m.geometry||'').split('/').join(' · '))
  node(details,'div','','座椅前移 '+sign(seat)+' cm，右移 '+sign(side)+' cm')
  node(details,'div','',m.driver.convex?'左右镜曲率半径 '+[0,2].map(i=>Math.round(mirrorRadius(m.driver,i)*1000)).join(' / ')+' mm':'平面外镜')
  if(m.driver.mirrorFit)for(let i=0;i<3;i++){
    const shift=mirrorRow(m.driver,i).slice(0,3)
    if(shift.some(Boolean))node(details,'div','',names[i]+'中心修正（右、上、后） '+shift.map(sign).join(' / ')+' mm')
  }
  node(details,'div','','镜面横向 / 纵向偏角')
  m.driver.mirror.forEach(([yaw,pitch],i)=>node(details,'div','',['左镜','内镜','右镜'][i]+'　'+sign(yaw)+'° / '+sign(pitch)+'°'))
  if(m.layoutKey){
    node(details,'div','','转头 '+Math.round(m.driver.look*180/Math.PI)+'° · 俯仰 '+Math.round((m.driver.headPitch||0)*180/Math.PI)+'° · 邻车仅用 MOD '+(m.modsOnly?'开':'关'))
    node(details,'div','','本地车模 · '+(m.models?.join('、')||'无'))
    if(m.steeringMap){
      for(const k of ['left','right']){
        const values=m.steeringMap[k].map(([angle,r])=>angle+'° / '+r+' m')
        node(details,'div','',(k==='left'?'左转':'右转')+'后轴半径 · '+values.join('，'))
      }
    }
    if(m.s.prop)node(details,'div','','障碍坐标 X '+m.s.prop.x.toFixed(2)+' m · Z '+m.s.prop.z.toFixed(2)+' m')
  }
  const reason=markProblem(m,api)
  if(reason){
    node(row,'small','mark-note',reason)
    return
  }
  if(!m.inCabin)node(row,'small','mark-note',m.frame.i<0?'旧版直视点位，重练时请核对当前车窗遮挡。':'旧版外镜点位，重练时自动转向该镜。')
  const changed=changes(m,api).filter(d=>d!=='转头角度'||m.driver.neck)
  if(changed.length)node(row,'small','mark-note',changed.join('、')+'有变化，已隐藏标记。')
  const prop=m.s.prop?'放回'+m.s.prop.name:api.s.prop?'清除'+api.s.prop.name:'无临时障碍'
  const heightText=m.driver.cut?'观察高度 '+Math.round(m.driver.cut*100)+' cm':'观察地面'
  node(row,'small','','重练将恢复记录视角并固定视场 · '+prop+' · '+heightText+' · 后摄'+(m.driver.camera?'开':'关'))
  if(api.config.exam)node(row,'small','mark-note','独立练习中隐藏标记。选择重练将进入分段练习。')
  else if(!api.config.coach)node(row,'small','mark-note','打开练习提示后显示标记。')
  else if(selected===m&&!changed.length&&api.config.view===0&&!markPosition(m,api))node(row,'small','mark-note','点位已离开视野或被遮挡，回到记录视角后再核对。')
  const buttons=node(row,'div','mark-actions')
  action(buttons,'从这里重练',()=>{
    if(markProblem(m,api))return openMarks(api)
    Object.assign(api.config,driving,humanSettings(m.driver),clone(m.driver),{autoFov:false})
    Object.assign(api.config,markHeading(m,api))
    selected=m
    api.restore(clone(m.s))
    api.refresh()
  },'primary')
  const canShow=!changed.length&&api.config.coach&&!api.config.exam
  if(selected===m||canShow){
    const show=()=>{
      selected=m
      Object.assign(api.config,driving,markHeading(m,api))
      api.close()
      api.refresh()
    }
    if(selected!==m)action(buttons,'显示标记',show)
    else{
      if(canShow)action(buttons,'看记录视角',show)
      action(buttons,canShow?'隐藏标记':'取消选中',()=>{
        selected=null
        api.close()
        api.refresh()
      })
    }
  }
}

export function openMarks(api){
  api.onAssist?.()
  live=api
  const root=el('options')
  root.replaceChildren()
  const intro=node(root,'p','','先选车外目标，再点「取点」。可保留当前朝向，或转向任意后视镜。点车窗或镜面记录相对位置。换车或调坐姿后，请重新校准。')
  const tips=node(root,'details','mark-tips')
  node(tips,'summary','','怎样找参照物？')
  const lessons=[
    ['侧镜','比较车身边缘与白线间距的变化，留意库角在镜框下沿的移动。'],
    ['前挡','看 A 柱边的立柱或邻车，观察转向时车头怎样向外摆。'],
    ['车尾','对照后墙与车位末端线，切到俯视核对车尾余量。'],
    ['侧方','看邻车车尾在侧窗或后视镜中的位置，再核对车头与车尾的间隙。']
  ]
  if(api.index===2||api.layout.narrowLane)lessons.unshift(lessons.pop())
  if(api.layout.kind&&api.layout.kind!=='normal')lessons.unshift(['库口','先选柱角或墙角。左右以车停正后面朝车道的方向为准。相对位置取靠近车位的入口角，净距按车身、轮胎和镜壳到整根柱或整面墙计算。'])
  if(api.layout.exit)lessons.unshift(['出库','留意前车左后角与本车右前角的相对位置，交替看左镜里的对排车辆和右镜里的车位线。'])
  for(const [topic,desc] of lessons){
    const p=node(tips,'p','')
    node(p,'b','',topic+'　')
    p.append(desc)
  }
  node(tips,'p','','一个点无法判断全部间距。交替观察两侧，切换俯视验证，别把某个重合位置当成固定打方向的时机。')
  if(api.flat){
    intro.textContent='当前仅支持俯视练习。取点需要支持 WebGL 2 的驾驶位画面。'
    return
  }
  const choices=targets(api)
  const label=node(root,'label','mark-target','车外对照')
  const select=node(label,'select','')
  choices.forEach((t,i)=>node(select,'option','',t.name).value=i)
  const form=node(root,'form','mark-form')
  const input=node(form,'input','')
  input.placeholder='命名，如「右镜看到库角」'
  input.maxLength=16
  input.onkeydown=e=>{if(e.key!=='Escape')e.stopPropagation()}
  input.setAttribute('aria-label','参照点名称，可选')
  node(form,'button','primary','取点')
  form.onsubmit=e=>{e.preventDefault();input.blur();pick(api,input.value.trim(),choices[select.value])}
  const own=[],other=[]
  for(const m of saved)(markProblem(m,api)?other:own).push(m)
  node(root,'h3','','当前练习 · '+own.length)
  if(!own.length)node(root,'p','','在想记住的位置停下，点「取点」后轻触车窗或任意后视镜。')
  own.forEach(m=>card(root,m,api))
  if(other.length){
    const rest=node(root,'details','mark-tips')
    node(rest,'summary','','其他练习与旧版记录 · '+other.length)
    if(other.some(m=>m.course===api.index&&m.vehicle===api.car.name)){
      rest.open=true
      node(rest,'p','','下列记录仅供对照，距离为取点时的读数。')
    }
    other.forEach(m=>card(rest,m,api))
  }
}
