// Paint and pick in the same 16:9 coordinate system. The dashboard supplies the
// real front-panel UV; there is no DOM element hovering above the 3-D viewport.
export const COCKPIT_MEDIA_WIDTH=864,COCKPIT_MEDIA_HEIGHT=486
const W=COCKPIT_MEDIA_WIDTH,H=COCKPIT_MEDIA_HEIGHT
const rect=(id,x,y,w,h)=>({id,x,y,w,h})
const back=rect('screenBack',20,10,203,76),toggle=rect('screenToggle',630,105,214,120)
const presets=[20,440].map((x,i)=>rect('screenStation'+i,x,241,404,108))
const down=rect('screenVolumeDown',20,365,104,105),up=rect('screenVolumeUp',740,365,104,105)
const slider=rect('screenVolume',130,365,604,105)
const controls=[back,toggle,...presets,down,slider,up]
const railStart=158,railEnd=707
const clamp=v=>Math.max(0,Math.min(1,v))
export const volumeFromU=u=>Number.isFinite(u)?clamp((u*W-railStart)/(railEnd-railStart)):null
export function mediaUV(u,v){
  if(!Number.isFinite(u)||!Number.isFinite(v)||u<0||u>1||v<0||v>1)return null
  const x=u*W,y=v*H
  const hit=controls.find(r=>x>=r.x&&x<=r.x+r.w&&y>=r.y&&y<=r.y+r.h)
  return hit?{id:hit.id,u,v}:null
}

const statuses={ready:'点击收听',starting:'正在连接',playing:'正在收听',buffering:'正在缓冲',paused:'已暂停',error:'直播暂不可用'}
export function mediaStatus(phase){return statuses[phase]||statuses.ready}

const ink='#e8f8f6',accent='#a6f0dc',hint='#adbfca'
const font='system-ui,"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif'
function round(c,x,y,w,h,r){
  c.beginPath()
  if(c.roundRect)c.roundRect(x,y,w,h,r)
  else c.rect(x,y,w,h)
}
function fill(c,x,y,w,h,r,color){
  round(c,x,y,w,h,r);c.fillStyle=color;c.fill()
}
function text(c,value,x,y,size,color=ink,weight=600,align='left',width){
  c.font=weight+' '+size+'px '+font;c.fillStyle=color;c.textAlign=align;c.textBaseline='middle'
  let shown=String(value)
  if(width&&c.measureText(shown).width>width){
    const chars=Array.from(shown)
    let low=0,high=chars.length
    while(low<high){
      const n=Math.ceil((low+high)/2)
      if(c.measureText(chars.slice(0,n).join('')+'…').width<=width)low=n
      else high=n-1
    }
    shown=chars.slice(0,low).join('')+'…'
  }
  c.fillText(shown,x,y)
}
function line(c,points,color,width){
  c.beginPath();c.moveTo(...points[0])
  for(const p of points.slice(1))c.lineTo(...p)
  c.strokeStyle=color;c.lineWidth=width;c.lineCap='round';c.lineJoin='round';c.stroke()
}
function circle(c,x,y,r,color){
  c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=color;c.fill()
}
function glyph(c,key,x,y,color){
  c.save();c.translate(x,y)
  if(key==='back'){line(c,[[10,-12],[-6,0],[10,12]],color,5)}
  if(key==='play'){
    c.beginPath();c.moveTo(-9,-14);c.lineTo(13,0);c.lineTo(-9,14);c.closePath();c.fillStyle=color;c.fill()
  }
  if(key==='pause'){line(c,[[-6,-12],[-6,12]],color,5);line(c,[[7,-12],[7,12]],color,5)}
  if(key==='minus'||key==='plus'){
    line(c,[[-13,0],[13,0]],color,5)
    if(key==='plus')line(c,[[0,-13],[0,13]],color,5)
  }
  c.restore()
}
function focus(c,r,active){
  if(active!==r.id)return
  round(c,r.x+3,r.y+3,r.w-6,r.h-6,14);c.strokeStyle='#ffd58d';c.lineWidth=5;c.stroke()
}
function button(c,r,label,icon,options={}){
  const {primary=false,off=false,subtle=false,focused}=options
  const color=off?'#7d929d':primary?'#0a2423':ink
  fill(c,r.x,r.y,r.w,r.h,15,off?'#192932':primary?'#a6f0dc':subtle?'#192d36':'#264551')
  if(label)text(c,label,r.x+r.w/2+(icon?15:0),r.y+r.h/2,subtle?32:40,color,subtle?570:650,'center')
  if(icon)glyph(c,icon,r.x+(label?(subtle?29:r.w/2-100):r.w/2),r.y+r.h/2,color)
  focus(c,r,focused)
}
export function drawCockpitMedia(c,state={}){
  const {phase='ready',index=0,stations=[],gain=.35,detail='',deviceGain=false,focused=null}=state
  const station=stations[index],hot=phase==='playing'||phase==='starting'||phase==='buffering'
  c.save()
  const wash=c.createLinearGradient(0,0,W,H)
  wash.addColorStop(0,'#1c313d');wash.addColorStop(.56,'#101f28');wash.addColorStop(1,'#0b171e')
  c.fillStyle=wash;c.fillRect(0,0,W,H)
  button(c,back,'驾驶画面','back',{subtle:true,focused})
  text(c,'车载收音机',432,48,41,ink,690,'center')
  text(c,'电台预设',837,49,26,hint,550,'right')
  fill(c,20,105,594,120,17,'#213944')
  fill(c,35,119,81,92,13,'#155b5e')
  for(const [i,h] of [17,38,60,32,16].entries())line(c,[[48+i*13,165-h/2],[48+i*13,165+h/2]],accent,6)
  text(c,station?.name||'无电台',134,144,39,ink,690,'left',456)
  const info=detail||[phase==='ready'?station?.genre:'',mediaStatus(phase)].filter(Boolean).join(' · ')
  text(c,info,135,190,29,hint,510,'left',460)
  button(c,toggle,hot?'暂停':phase==='error'?'重试':'收听',null,{primary:!!station,off:!station,focused})
  for(const [i,r] of presets.entries()){
    if(!stations[i])continue
    const selected=i===index
    fill(c,r.x,r.y,r.w,r.h,15,selected?'#295955':'#213944')
    text(c,'预设 '+String(i+1).padStart(2,'0'),r.x+19,r.y+30,23,selected?accent:hint,540)
    text(c,stations[i].name,r.x+19,r.y+75,37,ink,665,'left',r.w-38)
    focus(c,r,focused)
  }
  button(c,down,null,'minus',{subtle:true,focused})
  button(c,up,null,'plus',{subtle:true,focused})
  fill(c,slider.x,slider.y,slider.w,slider.h,15,'#142a33')
  const level=clamp(Number.isFinite(gain)?gain:0)
  text(c,'电台音量',railStart,391,30,hint,570)
  text(c,deviceGain?'请用设备音量键':Math.round(level*100)+'%',railEnd,391,32,accent,650,'right')
  line(c,[[railStart,439],[railEnd,439]],'#4f656d',11)
  const thumb=railStart+(railEnd-railStart)*level
  if(level>0)line(c,[[railStart,439],[thumb,439]],accent,11)
  circle(c,thumb,439,16,'#d5fff0')
  focus(c,slider,focused)
  c.restore()
}
