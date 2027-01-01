import {describeControl,describeDisplay} from './explain.js'
import {panelInfo} from '../sim/panel.js'
import {fmcField} from '../sim/fmc.js'
import {cockpitText} from '../sim/systems.js'
import {clamp} from '../sim/aero.js'
import {captainOffset} from '../render/deck-framing.js'

const views={
  pilot:'机长前视，查看跑道、主飞行仪表和自动驾驶面板。',
  wide:'双座驾驶舱全景。可操作飞行操纵器、顶板、油门杆和飞管。',
  modes:'放大自动驾驶面板，调整空速、航向、高度及升降率。',
  power:'放大中央操纵台，控制推力、扰流板、襟翼和制动。',
  ceiling:'抬头查看顶板。上部控制供电、引气、空调和增压，下部操作液压、供油、灯光、左右雨刷与客舱信号。',
  fmc:'放大飞管计算机，输入目标数值或查看航程。',
  radios:'放大双无线电、音频、内话与通讯测试面板。',
  left:'放大机长侧仪表、照明、通风、温控与雨刷。',
  right:'放大副驾驶侧的设备与操纵面板。',
  passenger:'查看主舱、头等舱及上层客舱。区分驾驶舱信号和乘务员的分区控制。'
}
const shortcuts={
  inspectDeck:['驾驶舱只读说明','开启后，点击立体按钮只查看说明。再按一次恢复操作。'],
  foldService:['收起或展开面板','收起后拖动场景，环顾本舱座位和过道。'],
  hideDetails:['关闭气动分析','隐藏气动分析并返回外部跟随机位。'],
  pause:['暂停','暂停当前模拟，查看飞行操作或继续。','P'],
  camera:['切换机位','依次查看驾驶舱、机外、机翼、发动机及机场等角度。','C'],
  speed:['模拟时间倍率','跨场辅助最高 128 倍，接近羽田时降至最高 16 倍。本场全程最高 16 倍，练习最高 4 倍。'],
  aero:['气动分析','查看迎角、载荷和升阻力数据。','A'],
  help:['驾驶操作','暂停模拟并查看按键说明。'],
  leave:['停机离座','停稳后设置驻车并关闭发动机，从前舱下机。','J'],
  reset:['重来','重置本航段的飞行和系统状态。'],exit:['退出','结束当前航段并返回首页。'],
  assistLand:['辅助着陆','跟踪进近、拉平并预位制动，也可手动接管。','L'],
  trimLeft:['低头配平','减小模拟配平参考迎角。','['],
  trimRight:['抬头配平','增大模拟配平参考迎角。',']']
}
const axes={Comma:['左刹车','按住制动左侧主轮，低速时帮助向左转弯。',','],
  Period:['右刹车','按住制动右侧主轮，低速时帮助向右转弯。','.'],KeyW:['增加推力','按住向前推油门。','W'],KeyS:['减小推力','按住向后收油门。','S'],
  ArrowDown:['拉杆','抬高机头。','↓'],ArrowUp:['推杆','压低机头。','↑'],
  ArrowLeft:['向左','向左压杆，地面向左转向。','←'],ArrowRight:['向右','向右压杆，地面向右转向。','→'],
  Space:['刹车','按住施加人工制动。','空格'],BracketLeft:shortcuts.trimLeft,BracketRight:shortcuts.trimRight}

export function tipFor(a,code){
  const [action,key]=code.split(':')
  if(action==='rot'||action==='aux')return panelInfo(a,key)
  if(action==='control')return ['配平模式','切换姿态辅助和手动配平。切换时会断开自动驾驶。',a.direct?'手动配平':'姿态辅助']
  if(action==='pedal')return [+key?'右脚蹬':'左脚蹬','按住踩刹车，上推踏板操纵方向舵。',Math.round(a.ground.brake[+key]*100)+'%']
  if(action==='screen'){
    const body=describeDisplay(a,key)
    const title=({attitude:'备用姿态仪',compass:'备用航向仪'})[key]||body?.[0]||'飞行仪表'
    return [title,(body?.[1]||'独立显示当前飞行状态。')+' 点击切换近景。',body?.[2]||'放大']
  }
  return describeControl(a,code)
}

function buttonHelp(a,button){
  const d=button.dataset,id=button.id
  if(id==='inspectDeck'&&button.getAttribute('aria-pressed')==='true')
    return ['驾驶舱只读说明','点部件查看状态，单指拖动平移，双指缩放。再按「只读」恢复操作。','已开启']
  if(d.seat)return [button.textContent,views[d.seat]]
  if(button.id==='swapWindow')return [button.textContent,'切换至同一排另一侧的靠窗座位，并回正视线。']
  if(+d.zone>=5)return [button.textContent,'主舱靠窗座位。拖动环顾，展开面板可切换座位。']
  if(d.zone)return [button.textContent,(d.zone==='3'?(a.model==='a380'?'上层客舱独立调光，呼叫按前、中、后区响应。':'上层客舱独立调光，与前舱共用乘务呼叫。'):d.zone==='4'?'机鼻头等舱，与前舱共用照明和呼叫。':'')+'拖动环顾，重选可回正视角。']
  if(d.station)return [button.textContent,d.station==='pilot'?'全舱指示、应急灯、广播和乘务呼叫。':'在乘务面板调整分区照明、应答呼叫或开启应急灯。']
  if(d.code)return axes[d.code]
  if(id==='assistLand'&&a.touch)return describeControl(a,'brake')
  if(id==='assistLand'&&a.ap.cmd)return describeControl(a,'manual')
  if(id==='goAround')return describeControl(a,a.touch?'reverse':'ga')
  return tipFor(a,d.control||d.cabin||d.ground||id)||shortcuts[id]
}

// Projected controls move with the eye, so a fixed tooltip corner can
// cover the PFD in one view and the landing guidance in another. Try the
// nearest clear space bounded by the actual controls and HUD panels.
export function tipPosition(target,w,h,width,height,obstacles,gap=8){
  const pad=8,limitX=Math.max(pad,width-w-pad),limitY=Math.max(pad,height-h-pad)
  const x=(target.left+target.right-w)/2,y=(target.top+target.bottom-h)/2
  const xs=new Set([pad,limitX,clamp(x,pad,limitX)])
  const ys=new Set([pad,limitY,clamp(y,pad,limitY)])
  const blocks=[{rect:target,priority:12},...obstacles]
  for(const {rect:r} of blocks){
    xs.add(clamp(r.left-w-gap,pad,limitX)).add(clamp(r.right+gap,pad,limitX))
    ys.add(clamp(r.top-h-gap,pad,limitY)).add(clamp(r.bottom+gap,pad,limitY))
  }
  let best=Infinity,position
  for(const left of xs)for(const top of ys){
    let cost=Math.abs(left-x)/width+Math.abs(top-y)/height
    for(const {rect:r,priority} of blocks){
      const dx=Math.min(left+w,r.right)-Math.max(left,r.left)
      const dy=Math.min(top+h,r.bottom)-Math.max(top,r.top)
      if(dx>0&&dy>0)cost+=priority*(1+dx*dy/(w*h))
      if(cost>=best)break
    }
    if(cost<best){best=cost;position={left,top}}
  }
  return position
}

// Follow the same crop, pan and zoom as the cockpit camera. In portrait
// the ceiling occupies much of the upper view and the runway is lower.
export function forwardPane(view,width,height,wide=false){
  if(!view?.enabled)return null
  const x=u=>clamp((u*view.fullWidth-view.offsetX)*width/view.width,0,width)
  const y=v=>clamp((v*view.fullHeight-view.offsetY)*height/view.height,0,height)
  // The two-seat and close station views share the same exterior. The
  // runway is offset to the left of centre and can be entirely offscreen.
  const center=wide?.5-captainOffset/view.fullWidth:.5
  const span=wide?.125:.15
  const left=x(center-span),right=x(center+span),top=y(wide?.135:.16),bottom=y(wide?.383:.47)
  return right>left&&bottom>top?{left,right,top,bottom}:null
}

function obstacles(app,pane,placingMessages=false){
  const blocks=[]
  for(const el of app.querySelectorAll('#deckHits [data-control^="screen:"]:not([hidden]),#flight>.bar,#touch>div,#landingCoach,#departurePanel,#routeHud,#modeLine,#notice,#advice,#paCaption,#servicePanel')){
    if(placingMessages&&(el.id==='paCaption'||el.id==='notice'))continue
    const rect=el.getBoundingClientRect()
    if(!rect.width||!rect.height)continue
    const code=el.dataset.control
    const priority=code==='screen:pfd'||code==='screen:nd'?16:
      code||el.id==='landingCoach'||el.id==='departurePanel'||el.id==='notice'?8:3
    blocks.push({rect,priority})
  }
  // During a sequence like 2-4-0-0, keeping only the current key clear
  // leaves the next one hidden. Treat the projected key bank as a single
  // panel. Refit it when panning or magnifying the computer.
  if(app.dataset.seat==='fmc'){
    const keys={left:Infinity,right:-Infinity,top:Infinity,bottom:-Infinity}
    for(const button of app.querySelectorAll('#deckHits [data-control^="fmc:"]:not([hidden])')){
      const r=button.getBoundingClientRect()
      if(!r.width||!r.height)continue
      keys.left=Math.min(keys.left,r.left)
      keys.right=Math.max(keys.right,r.right)
      keys.top=Math.min(keys.top,r.top)
      keys.bottom=Math.max(keys.bottom,r.bottom)
    }
    if(keys.left<keys.right)blocks.push({priority:2,rect:keys})
  }
  if(pane)blocks.push({priority:12,rect:pane})
  return blocks
}

// Standalone notices and the PA caption can outlive a seat change. Give
// both the same sightline and instrument protection as the control tip.
// Touch guidance already stacks notices in its own reserved HUD area.
export function positionDeckMessages(app,pane,notice,caption,active){
  let blocks
  // Outside the flight deck leave the PA in its normal position. Only
  // a concurrent, standalone notice needs to move out of its way.
  for(const box of [caption,notice]){
    const separate=!active&&box===notice&&!caption.hidden
    if((!active&&!separate)||box.hidden||box.parentElement!==app){
      if(box.hasAttribute('data-deck-message'))box.removeAttribute('data-deck-message')
      continue
    }
    if(!blocks)blocks=obstacles(app,active?pane:null,true)
    if(separate)blocks.push({priority:12,rect:caption.getBoundingClientRect()})
    if(!box.hasAttribute('data-deck-message'))box.setAttribute('data-deck-message','')
    const w=box.offsetWidth,h=box.offsetHeight
    if(!w||!h)continue
    // Prefer the outer windshield post. Recalculate with the live panel
    // rectangles, including the second display bank in a two-seat view.
    const anchor={left:innerWidth-8,right:innerWidth,top:innerHeight*.3,bottom:innerHeight*.3}
    const {left,top}=tipPosition(anchor,w,h,innerWidth,innerHeight,blocks)
    box.style.setProperty('--message-x',left+'px')
    box.style.setProperty('--message-y',top+'px')
    blocks.push({priority:12,rect:{left,top,right:left+w,bottom:top+h}})
  }
}

// A magnified CDU can fill the entire phone below the toolbars. Keep
// the line and current field together in a one-line readout, with the
// correct next action for the actual scratchpad and aircraft.
export function lineReading(a,key,inspect){
  if(!a.system.bus)return '等待供电'
  const f=a.fmc,field=fmcField(f.page,key)
  if(!field)return '此行仅供查看'
  if(inspect)return cockpitText(a,'暂存后按 EXEC 确认')
  if(f.error)return '请核对输入行'
  if(f.pending?.[0]===field)return cockpitText(a,'已暂存，按 EXEC 确认')
  return f.input?'输入行 · '+f.input:'点按复制当前值'
}

export function controlHint([name,detail,value,reading],code,source,mode){
  const knob=code?.startsWith('dial:')||code?.startsWith('rot:')
  if(mode){
    detail=detail.replace(' 点击切换近景。','')
    if(value==='放大')value=''
    if(mode==='机库预览')return [name,code?.startsWith('info:')?detail:detail+' 开始飞行后可操作。',mode]
    return [name,detail+' 按「只读」恢复操作。',value?mode+' · '+value:mode]
  }
  if(reading&&source!=='keyboard')detail=reading
  if(knob&&source==='keyboard'){
    detail+=' Enter 向右转一档，Shift + Enter 向左转一档。'
  }else if(source==='touch'&&code==='dial:brightness'){
    detail='上下拖动或点按旋钮左右两侧，调节显示器和面板亮度。'
  }else if(code?.startsWith('dial:')){
    detail+=source==='touch'?' 拖动或点按旋钮左右两侧微调。':' 滚轮、拖动或点击左右两侧微调。'
  }
  return [name,detail,value]
}

export function deckTips(tip,app,get,locate,windshield){
  const heading=document.createElement('strong'),badge=document.createElement('span'),desc=document.createElement('div')
  tip.append(heading,badge,desc)
  let current=null,dismissed=null,signature='',timer
  function clear(){
    clearTimeout(timer)
    current?.button?.removeAttribute('aria-describedby')
    current=null
    tip.hidden=true
  }
  function draw(){
    const a=get()
    if(!a||!current||app.classList.contains('clean'))return clear()
    const {button,item,source,x,y}=current
    const keyboard=source==='keyboard'
    if(button&&!button.getClientRects().length)return clear()
    let info
    if(button){
      const detail=button.dataset.control?.startsWith('screen:')&&!keyboard&&locate(x,y)
      if(detail?.code?.startsWith('info:')){
        info=describeDisplay(a,detail.code.slice(5))
        if(info)info=[info[0],info[1]+' 点击切换近景。',info[2]]
      }
      info??=buttonHelp(a,button)
    }
    else if(item.code.startsWith('info:')){
      info=describeDisplay(a,item.code.slice(5))
    }else info=tipFor(a,item.code)
    if(!info)return clear()
    const mode=app.dataset.page==='hangar'?'机库预览':button?.closest('#deckHits.inspecting')?'只读':''
    const target=button?.getBoundingClientRect()||item
    const code=button?.dataset.control||item?.code
    const [name,body,status='']=controlHint(info,code,source,mode)
    const line=source==='touch'&&innerWidth<=440&&target.height>24&&app.dataset.seat==='fmc'&&/^fmc:L[123]$/.test(code)
    const detail=line?lineReading(a,code.slice(4),mode):body
    const compact=line||!mode&&!keyboard&&!!info[3]
    const key=name+status+detail+compact
    if(signature!==key){
      signature=key
      heading.textContent=name;badge.textContent=status;badge.hidden=!status;desc.textContent=detail
      tip.classList.toggle('readonly',!!mode)
      tip.classList.toggle('reading',compact)
    }
    tip.hidden=false
    const w=tip.offsetWidth,h=tip.offsetHeight
    const gap=(mode||app.dataset.seat==='fmc')&&innerWidth<=440?2:8
    const {left,top}=tipPosition(target,w,h,innerWidth,innerHeight,obstacles(app,windshield()),gap)
    tip.style.left=left+'px'
    tip.style.top=top+'px'
  }
  function pointAt(e){
    if(!get()||e.buttons&&e.target.id==='scene')return clear()
    const button=e.target.closest?.('#flight button')
    if(dismissed&&button===dismissed)return
    dismissed=null
    const item=!button&&e.target.id==='scene'?locate(e.clientX,e.clientY):null
    if(!button&&!item)return clear()
    if(current?.button!==button||current?.item!==item)clear()
    current={x:e.clientX,y:e.clientY,button,item,source:e.pointerType||'mouse'}
    if(button)button.setAttribute('aria-describedby',tip.id)
    draw()
  }
  document.addEventListener('pointerdown',e=>{
    if(e.pointerType!=='touch'){
      if(e.target.closest('#deckHits button')&&!e.target.closest('.inspecting'))pointAt(e)
      return
    }
    if(e.target.id==='scene'){
      const item=locate(e.clientX,e.clientY)
      clear()
      if(item){
        current={item,x:e.clientX,y:e.clientY,source:'touch'}
        draw()
        timer=setTimeout(clear,3600)
      }
    }else if(e.target.closest('#servicePanel button')){
      pointAt(e)
      clearTimeout(timer)
      timer=setTimeout(clear,3000)
    }else if(!e.target.closest('#deckHits button'))clear()
  })
  // The loading overlay disappearing or a new camera projection can fire
  // pointerover underneath a stationary cursor. Only intentional input
  // should open help. A wheel over the resting cursor is intentional too.
  document.addEventListener('pointermove',e=>{if(e.pointerType!=='touch')pointAt(e)})
  document.addEventListener('wheel',e=>{
    if(!e.ctrlKey&&!e.metaKey&&e.target.closest?.('#deckHits button'))pointAt(e)
  },{passive:true})
  // Once a HUD action is selected, its changed label is the feedback.
  // Keep operational readings on the deck and cabin controls available.
  document.addEventListener('click',e=>{
    const button=e.target.closest?.('#flight button')
    if(!e.detail||!button||button.closest('#deckHits,#servicePanel'))return
    clear()
    dismissed=button
  })
  document.addEventListener('pointerout',e=>{
    if(dismissed?.contains(e.target)&&!dismissed.contains(e.relatedTarget))dismissed=null
    if(e.pointerType!=='touch'&&current?.source!=='keyboard'&&
      (!e.relatedTarget||e.target===current?.button||e.target.id==='scene'))clear()
  })
  // A held inspection or slow drag must keep showing the live reading.
  // Give touch users the full reading interval after releasing the control.
  document.addEventListener('pointerup',e=>{
    if(e.pointerType==='touch'&&current?.pointerId===e.pointerId)timer=setTimeout(clear,3200)
  })
  document.addEventListener('pointercancel',clear)
  function keyboardAt(e){
    if(!e.target.matches?.('#flight button:focus-visible'))return
    dismissed=null
    clear()
    current={button:e.target,source:'keyboard'}
    e.target.setAttribute('aria-describedby',tip.id)
    draw()
  }
  document.addEventListener('focusin',keyboardAt)
  document.addEventListener('keydown',e=>{
    if((e.key==='Enter'||e.key===' ')&&current?.source!=='keyboard')keyboardAt(e)
  })
  document.addEventListener('focusout',()=>{if(current?.source==='keyboard')clear()})
  window.addEventListener('blur',clear)
  window.addEventListener('resize',clear)
  return {clear,draw,inspect(e){
    clear()
    current={button:e.currentTarget,x:e.clientX,y:e.clientY,source:e.pointerType,pointerId:e.pointerId}
    e.currentTarget.setAttribute('aria-describedby',tip.id)
    draw()
  }}
}
