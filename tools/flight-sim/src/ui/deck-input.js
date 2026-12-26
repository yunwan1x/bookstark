import * as T from 'three'
import { clamp } from '../sim/aero.js'
import { command, setThrottle, setTarget, ranges } from '../sim/systems.js'
import { deckTips } from './deck-tips.js'
import { enter } from '../sim/fmc.js'

export function deckInput(layer,tip,get,notify,refresh,inDeck){
  const controls=[],point=new T.Vector3()
  let pilot=null
  const inspecting=()=>layer.classList.contains('inspecting')
  const tips=deckTips(tip,document.getElementById('app'),get,(x,y)=>{
    if(!inDeck())return
    return controls.findLast(item=>item.active&&x>=item.left&&x<=item.right&&y>=item.top&&y<=item.bottom)
  })
  function hide(){
    for(const item of controls){
      item.active=false
      if(item.button)item.button.hidden=true
      item.cancel?.()
    }
    tips.clear()
    pilot=null
  }
  function adjust(a,name,delta){
    if(name==='brightness')command(a,'brightness',a.system.lamps+.05*delta)
    else if(a.system.bus)setTarget(a,name,a.ap[name]+delta*ranges[name][2])
    else notify('航电电源已断开')
  }
  function register(wide){
    return (root,x,y,z,w,h,code,title)=>{
      const item={wide,root,x,y,z,w,h,code,title,active:false}
      controls.push(item)
      if(code.startsWith('info:'))return
      const button=document.createElement('button')
      item.button=button
      button.hidden=true
      button.dataset.control=code
      button.setAttribute('aria-label',title)
      layer.append(button)
      const [action,key]=code.split(':')
      let drag
      item.cancel=()=>{drag=null}
      button.oncontextmenu=e=>e.preventDefault()
      button.onpointerdown=e=>{
        const a=get()
        if(!a||e.button!==0)return
        e.preventDefault()
        if(inspecting())return tips.inspect(e)
        const rect=button.getBoundingClientRect()
        drag={room:Math.max(16,(window.innerHeight-e.clientY)*.84),threshold:e.pointerType==='touch'?10:3,x:e.clientX,y:e.clientY,d:0,step:0,scale:rect.width/w,half:e.clientX<rect.left+rect.width/2?-1:1,
          power:a.system.levers[key],flaps:a.flapTarget}
        button.setPointerCapture(e.pointerId)
        if(e.pointerType==='touch')tips.inspect(e)
      }
      button.onpointermove=e=>{
        const a=get()
        if(!a||inspecting()||!drag||!button.hasPointerCapture(e.pointerId))return
        const dx=e.clientX-drag.x,dy=e.clientY-drag.y
        drag.d=Math.max(drag.d,Math.hypot(dx,dy))
        if(drag.d<drag.threshold)return
        if(action==='yoke'){
          const size=Math.max(50,Math.min(123,94*drag.scale))
          pilot={turn:clamp(dx/size,-1,1),pull:clamp(dy/(dy>0?Math.min(drag.room,size):size),-1,1)}
        }else if(action==='power'){
          const error=setThrottle(a,drag.power-dy/Math.max(55,108*drag.scale),Number(key))
          if(error)notify(error)
        }else if(action==='flaps'){
          const delta=Math.round(dy/Math.max(16,34*drag.scale))
          command(a,'flaps',clamp(drag.flaps+10*delta,0,30))
        }else if(action==='dial'){
          const step=Math.trunc((dx-dy)/5)
          if(step!==drag.step)adjust(a,key,step-drag.step)
          drag.step=step
        }
        tips.draw()
        refresh()
      }
      function apply(half=1){
        const a=get()
        if(!a||inspecting())return
        let msg
        if(action==='dial')adjust(a,key,half)
        else if(action==='fmc')msg=enter(a,key)
        else if(action==='power'||action==='yoke')msg=title
        else msg=command(a,action,key===undefined?undefined:Number(key))
        if(msg)notify(msg)
        refresh()
      }
      button.onpointerup=e=>{
        if(!drag||!button.hasPointerCapture(e.pointerId))return
        if(drag.d<drag.threshold)apply(drag.half)
        tips.draw()
      }
      button.onpointercancel=button.onlostpointercapture=()=>{
        drag=null
        if(action==='yoke')pilot=null
      }
      button.onclick=e=>{if(!e.detail)apply()}
      button.onwheel=e=>{
        if(!get())return
        e.preventDefault()
        if(inspecting())return
        const a=get()
        const sign=Math.sign(-e.deltaY)
        if(action==='dial')adjust(a,key,sign*(e.shiftKey?10:1))
        else if(action==='power')setThrottle(a,a.system.levers[key]+.03*sign,Number(key))
        else if(action==='flaps')command(a,'flaps',clamp(a.flapTarget-sign*10,0,30))
        else return
        refresh();tips.draw()
      }
      item.dragging=()=>!!drag
    }
  }
  function project(camera,wide,width,height){
    const live=get()
    for(const item of controls){
      const {button,root,x,y,z,w,h}=item
      if(!live||wide!==item.wide){item.active=false;if(button)button.hidden=true;continue}
      if(item.dragging?.())continue
      let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity
      for(const dx of [-.5,.5])for(const dy of [-.5,.5]){
        point.set(x+dx*w,y+dy*h,z).applyMatrix4(root.matrixWorld).project(camera)
        const px=(point.x+1)*width*.5,py=(1-point.y)*height*.5
        left=Math.min(left,px);top=Math.min(top,py)
        right=Math.max(right,px);bottom=Math.max(bottom,py)
      }
      const rw=right-left,rh=bottom-top
      Object.assign(item,{left,top,right,bottom,active:right>=0&&bottom>=0&&left<width&&top<height})
      if(!button)continue
      if(!item.active){button.hidden=true;continue}
      button.hidden=false
      const css='left:'+left.toFixed(1)+'px;top:'+top.toFixed(1)+'px;width:'+rw.toFixed(1)+'px;height:'+rh.toFixed(1)+'px'
      if(css!==item.css){button.style.cssText=css;item.css=css}
    }
  }
  window.addEventListener('blur',()=>{pilot=null})
  return {hide,project,register,update:tips.draw,axes:()=>pilot}
}
