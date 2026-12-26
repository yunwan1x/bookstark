import * as T from 'three'
import { clamp } from '../sim/aero.js'
import { command, setThrottle, setTarget, ranges } from '../sim/systems.js'
import { enter } from '../sim/fmc.js'

export function deckInput(layer,tip,get,notify,refresh){
  const controls=[],point=new T.Vector3()
  let pilot=null
  function hide(){
    for(const {button} of controls)button.hidden=true
    tip.hidden=true
    pilot=null
  }
  function adjust(a,name,delta){
    if(name==='brightness')command(a,'brightness',a.system.lamps+.05*delta)
    else if(a.system.bus)setTarget(a,name,a.ap[name]+delta*ranges[name][2])
    else notify('航电电源已断开')
  }
  function register(wide){
    return (root,x,y,z,w,h,code,title)=>{
      const button=document.createElement('button')
      button.hidden=true
      button.dataset.control=code
      button.setAttribute('aria-label',title)
      layer.append(button)
      const [action,key]=code.split(':')
      let drag
      const value=()=>{
        const a=get()
        if(!a)return ''
        if(action==='dial')return '　'+(key==='brightness'?Math.round(a.system.lamps*100)+'%':a.ap[key])
        if(action==='power')return '　'+Math.round(a.system.levers[key]*100)+'%'
        return ''
      }
      const describe=()=>{
        if(!get())return
        tip.hidden=false
        tip.textContent=title+value()
      }
      button.onpointerenter=button.onfocus=describe
      button.onblur=button.onpointerleave=()=>{if(!drag)tip.hidden=true}
      button.oncontextmenu=e=>e.preventDefault()
      button.onpointerdown=e=>{
        const a=get()
        if(!a||e.button!==0)return
        e.preventDefault()
        const rect=button.getBoundingClientRect()
        drag={room:Math.max(16,(window.innerHeight-e.clientY)*.84),threshold:e.pointerType==='touch'?10:3,x:e.clientX,y:e.clientY,d:0,step:0,scale:rect.width/w,half:e.clientX<rect.left+rect.width/2?-1:1,
          power:a.system.levers[key],flaps:a.flapTarget}
        button.setPointerCapture(e.pointerId)
        describe()
      }
      button.onpointermove=e=>{
        const a=get()
        if(!a||!drag||!button.hasPointerCapture(e.pointerId))return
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
        describe()
        refresh()
      }
      function apply(half=1){
        const a=get()
        if(!a)return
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
        if(e.pointerType==='mouse')describe()
      }
      button.onpointercancel=button.onlostpointercapture=()=>{
        drag=null
        if(action==='yoke')pilot=null
        tip.hidden=true
      }
      button.onclick=e=>{if(!e.detail)apply()}
      button.onwheel=e=>{
        if(!get())return
        e.preventDefault()
        const a=get()
        const sign=Math.sign(-e.deltaY)
        if(action==='dial')adjust(a,key,sign*(e.shiftKey?10:1))
        else if(action==='power')setThrottle(a,a.system.levers[key]+.03*sign,Number(key))
        else if(action==='flaps')command(a,'flaps',clamp(a.flapTarget-sign*10,0,30))
        else return
        refresh();describe()
      }
      controls.push({button,wide,root,x,y,z,w,h,dragging:()=>!!drag})
    }
  }
  function project(camera,wide,width,height){
    const live=get()
    for(const item of controls){
      const {button,root,x,y,z,w,h}=item
      if(!live||wide!==item.wide){button.hidden=true;continue}
      if(item.dragging())continue
      let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity
      for(const dx of [-.5,.5])for(const dy of [-.5,.5]){
        point.set(x+dx*w,y+dy*h,z).applyMatrix4(root.matrixWorld).project(camera)
        const px=(point.x+1)*width*.5,py=(1-point.y)*height*.5
        left=Math.min(left,px);top=Math.min(top,py)
        right=Math.max(right,px);bottom=Math.max(bottom,py)
      }
      const rw=right-left,rh=bottom-top
      if(left+rw<0||top+rh<0||left>width||top>height){button.hidden=true;continue}
      button.hidden=false
      const css='left:'+left.toFixed(1)+'px;top:'+top.toFixed(1)+'px;width:'+rw.toFixed(1)+'px;height:'+rh.toFixed(1)+'px'
      if(css!==item.css){button.style.cssText=css;item.css=css}
    }
  }
  window.addEventListener('blur',()=>{pilot=null})
  return {hide,project,register,axes:()=>pilot}
}
