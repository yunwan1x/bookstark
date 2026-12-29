import {describeControl,describeDisplay} from './explain.js'
import {panelInfo} from '../sim/panel.js'
import {clamp} from '../sim/aero.js'

const views={
  pilot:'机长前视，查看跑道、主飞行仪表和自动驾驶面板。',
  wide:'双座驾驶舱全景。可操作飞行操纵器、顶板、油门杆和飞管。',
  modes:'放大自动驾驶面板，调整空速、航向、高度及升降率。',
  power:'放大中央操纵台，控制推力、扰流板、襟翼和制动。',
  ceiling:'抬头查看顶板。上部控制供电、引气、空调和增压，下部操作液压、供油、灯光与客舱信号。',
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
      // The loading overlay can re-trigger pointerover on the cabin tab.
      if(button.dataset.seat==='passenger'&&app.dataset.seat==='passenger'&&!keyboard)return clear()
      if(!button.getClientRects().length)return clear()
      if(keyboard){
        const r=button.getBoundingClientRect()
        x=r.x+r.width*.5;y=r.bottom
      }
    }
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
    const readonly=app.dataset.page==='hangar'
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
