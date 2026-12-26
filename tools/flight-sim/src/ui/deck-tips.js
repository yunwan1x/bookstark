import {describeControl,describeDisplay} from './explain.js'
import {clamp} from '../sim/aero.js'

const views={
  pilot:'机长前视，查看跑道、主飞行仪表和自动驾驶面板。',
  wide:'双座驾驶舱全景。可操作驾驶盘、顶板、油门杆和飞管。',
  modes:'放大自动驾驶面板，调整空速、航向、高度及升降率。',
  power:'放大中央操纵台，控制推力、扰流板、襟翼和制动。',
  ceiling:'放大驾驶舱顶板，控制电源、液压、供油、灯光与客舱信号。',
  fmc:'放大飞管计算机，输入目标数值或查看航程。',
  passenger:'查看主舱、头等舱及上层商务舱。区分驾驶舱信号和乘务员的分区控制。'
}
const shortcuts={
  inspectDeck:['驾驶舱只读说明','开启后，点击立体按钮只查看说明。再按一次恢复操作。'],
  foldService:['收起或展开面板','收起后拖动场景，环顾本舱座位和过道。'],
  hideDetails:['关闭气动分析','隐藏气动分析并返回外部跟随机位。'],
  pause:['暂停','暂停当前模拟，查看飞行操作或继续。','P'],
  camera:['切换机位','依次查看驾驶舱、机外、机翼、发动机及机场等角度。','C'],
  speed:['模拟时间倍率','循环切换模拟速度。全程飞行最高 16 倍，练习最高 4 倍。'],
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

const staticDetails={
  驾驶员肩部加热:'调节驾驶员肩部附近的局部加热。',
  驾驶员脚部加热:'调节驾驶员脚部的局部加热。',
  地图灯:'为图表和纸面资料提供局部照明。',
  备用姿态仪:'用于备份显示俯仰和坡度。',
  备用航向仪:'用于备份显示航向。',
  前风挡雨刷:'用于清除风挡表面的雨水。',
  主警告灯:'提醒飞行员检查警告信息。',
  无线电调谐面板:'选择通信频道和备用频率。',
  音频与无线电控制:'选择通信音源并调整收听音量。',
  显示器模式与范围选择:'选择导航显示器的显示方式和地图范围。',
  侧台通讯设备:'用于机组通话。'
}
function decorative(title){
  const detail=staticDetails[title]||(/调光|亮度/.test(title)?'用于调节面板或仪表的亮度。':'')
  return [title,detail+'此处为固定贴图，不能独立操作。','仅展示']
}

function buttonHelp(a,button){
  const d=button.dataset,id=button.id
  if(d.seat)return [button.textContent,views[d.seat]]
  if(d.zone)return [button.textContent,(d.zone==='3'?'上层商务舱独立调光，与前舱共用乘务呼叫。':d.zone==='4'?'机鼻头等舱，与前舱共用照明和呼叫。':'')+'拖动环顾，重选可回正视角。']
  if(d.station)return [button.textContent,d.station==='pilot'?'全舱指示、应急灯、广播和乘务呼叫。':'在乘务面板调整分区照明、应答呼叫或开启应急灯。']
  if(d.code)return axes[d.code]
  if(id==='assistLand'&&a.touch)return describeControl(a,'brake')
  if(id==='assistLand'&&a.ap.cmd)return describeControl(a,'manual')
  if(id==='goAround')return describeControl(a,a.touch?'reverse':'ga')
  return describeControl(a,d.control||d.cabin||d.ground||id)||shortcuts[id]
}

export function deckTips(tip,app,get,locate){
  const heading=document.createElement('strong'),badge=document.createElement('span'),desc=document.createElement('div')
  tip.append(heading,badge,desc)
  let current=null,signature='',timer
  function clear(){
    clearTimeout(timer)
    current?.button?.removeAttribute('aria-describedby')
    current=null
    tip.hidden=true
  }
  function draw(){
    const a=get()
    if(!a||!current||app.classList.contains('clean'))return clear()
    const {button,item,keyboard}=current
    let {x,y}=current
    if(button){
      if(!button.getClientRects().length)return clear()
      if(keyboard){
        const r=button.getBoundingClientRect()
        x=r.x+r.width*.5;y=r.bottom
      }
    }
    let info
    if(button)info=buttonHelp(a,button)
    else if(item.code.startsWith('info:')){
      info=describeDisplay(a,item.code.slice(5))||decorative(item.title)
    }else info=describeControl(a,item.code)
    if(!info)return clear()
    const readonly=app.dataset.page==='hangar'&&info[2]!=='仅展示'
    const status=readonly?'机库预览':info[2]||''
    const detail=readonly&&item&&!item.code.startsWith('info:')?info[1]+' 开始飞行后可操作。':info[1]
    const key=info[0]+status+detail
    if(signature!==key){
      signature=key
      heading.textContent=info[0];badge.textContent=status;badge.hidden=!status;desc.textContent=detail
    }
    tip.hidden=false
    const w=tip.offsetWidth,h=tip.offsetHeight
    let left=x+w+22<=innerWidth?x+16:x-w-16
    let top=y+h+34<innerHeight?y+18:y-h-18
    const panel=button?.closest('#servicePanel')
    if(panel){
      const r=panel.getBoundingClientRect()
      if(r.right+w+18<innerWidth){left=r.right+10;top=y-h/2}
      else if(r.top>h+16){top=r.top-h-10;left=r.left}
    }
    tip.style.left=clamp(left,8,innerWidth-w-8)+'px'
    tip.style.top=clamp(top,8,innerHeight-h-8)+'px'
  }
  function pointAt(e){
    if(!get()||e.buttons&&e.target.id==='scene')return clear()
    const button=e.target.closest?.('#flight button')
    const item=!button&&e.target.id==='scene'?locate(e.clientX,e.clientY):null
    if(!button&&!item)return clear()
    if(current?.button!==button||current?.item!==item)clear()
    current={x:e.clientX,y:e.clientY,button,item}
    if(button)button.setAttribute('aria-describedby',tip.id)
    draw()
  }
  document.addEventListener('pointerdown',e=>{
    if(e.pointerType!=='touch')return
    if(e.target.id==='scene'){
      const item=locate(e.clientX,e.clientY)
      clear()
      if(item){
        current={item,x:e.clientX,y:e.clientY}
        draw()
        timer=setTimeout(clear,3600)
      }
    }else if(e.target.closest('#servicePanel button')){
      pointAt(e)
      clearTimeout(timer)
      timer=setTimeout(clear,3000)
    }
  })
  document.addEventListener('pointermove',e=>{if(e.pointerType!=='touch')pointAt(e)})
  document.addEventListener('pointerover',e=>{if(e.pointerType!=='touch')pointAt(e)})
  document.addEventListener('pointerout',e=>{if(!e.relatedTarget&&e.pointerType!=='touch')clear()})
  document.addEventListener('focusin',e=>{
    if(!e.target.matches('#flight button:focus-visible'))return
    clear()
    current={button:e.target,keyboard:true}
    e.target.setAttribute('aria-describedby',tip.id)
    draw()
  })
  document.addEventListener('focusout',()=>{if(current?.keyboard)clear()})
  window.addEventListener('blur',clear)
  window.addEventListener('resize',clear)
  return {clear,draw,inspect(e){
    clear()
    current={button:e.currentTarget,keyboard:true}
    draw()
    timer=setTimeout(clear,3200)
  }}
}
