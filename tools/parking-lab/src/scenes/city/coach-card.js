import {byKey} from './route.js'
import {roadicon} from './icons.js'
import {plates} from './signs.js'

const badge={brake:'辅助制动',block:'操作已阻止',steer:'循迹介入'}
export function graphic(sign,speed=0){
 const marker=byKey[sign]
 let image
 if(speed)image='<strong class="coachLimit">'+speed+'</strong>'
 else if(marker.sign)image='<canvas data-sign="'+sign+'" role="img" aria-label="'+marker.name+'"></canvas>'
 else image=roadicon(marker.id)
 return '<div class="coachIcon">'+image+'</div>'
}
export function coachCard(msg){
 const {sign,level,speed,title,text,distance,action,group}=msg
 const label=level==='warn'?'提前提醒':level==='ok'?'操作正确':badge[action]||(group==='skill'?'操作提醒':'请纠正')
 return graphic(sign,speed)+'<div class="coachCopy"><div><b>'+title+
   '</b><span>'+label+(distance?' · <em>'+distance+' m</em>':'')+'</span></div><small>'+text+'</small></div>'
}

// Blit only the sign needed by this cue. Do not create or encode the
// entire 64-entry road book while driving.
export function drawPlate(canvas,atlas){
 if(!canvas||!atlas)return
 const {x,y,ratio}=plates[canvas.dataset.sign]
 canvas.width=Math.round(120*Math.min(1,ratio))
 canvas.height=Math.round(120/Math.max(1,ratio))
 const ctx=canvas.getContext('2d')
 ctx.imageSmoothingQuality='high'
 ctx.drawImage(atlas,x*256,y*256,256,256,0,0,canvas.width,canvas.height)
}
