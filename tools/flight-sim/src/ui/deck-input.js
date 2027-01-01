import * as T from 'three'
import { clamp } from '../sim/aero.js'
import { cockpitText, command, setThrottle, setTarget, ranges } from '../sim/systems.js'
import { deckTips, forwardPane, positionDeckMessages } from './deck-tips.js'
import {movePanel} from '../sim/panel.js'
import {wiperIndex,turnWiper} from '../sim/wipers.js'
import { enter } from '../sim/fmc.js'

export function deckInput(layer,tip,get,notify,refresh,inDeck,focusDisplay){
  const controls=[],point=new T.Vector3()
  let pilot=null,owner=null,model,windshield
  const throttleDrags=new Set(), pedals=new Map()
  const inspecting=()=>layer.classList.contains('inspecting')
  const tips=deckTips(tip,document.getElementById('app'),get,(x,y)=>{
    if(!inDeck())return
    return controls.findLast(item=>item.active&&x>=item.left&&x<=item.right&&y>=item.top&&y<=item.bottom)
  },()=>inDeck()?windshield:null)
  function cancelDrags(){
    throttleDrags.clear()
    pedals.clear()
    for(const item of controls)item.cancel?.()
    pilot=owner=null
  }
  function hide(){
    cancelDrags()
    for(const item of controls){
      item.active=false
      if(item.button)item.button.hidden=true
    }
    tips.clear()
  }
  function adjust(a,name,delta){
    if(name==='brightness')command(a,'brightness',a.system.lamps+.05*delta)
    else if(a.system.bus)setTarget(a,name,a.ap[name]+delta*ranges[name][2])
    else notify('航电电源已断开')
  }
  function register(wide){
    return (root,x,y,z,w,h,code,title)=>{
      let part=root
      while(part&&!part.userData?.model)part=part.parent
      const item={wide,root,x,y,z,w,h,code,title,active:false,model:part?.userData.model}
      controls.push(item)
      if(code.startsWith('info:'))return
      const button=document.createElement('button')
      item.button=button
      button.hidden=true
      button.dataset.control=code
      button.setAttribute('aria-label',title)
      layer.append(button)
      const [action,key]=code.split(':')
      const wiper=action==='rot'&&(key==='wiperL'||key==='wiperR')
      let drag
      item.cancel=()=>{
        if(drag&&button.hasPointerCapture(drag.id))button.releasePointerCapture(drag.id)
        drag=null
      }
      button.oncontextmenu=e=>e.preventDefault()
      button.onpointerdown=e=>{
        const a=get()
        if(!a||e.button!==0||drag)return
        e.preventDefault()
        if(inspecting())return tips.inspect(e)
        if(action==='power'&&a.system.linked&&throttleDrags.size)return
        if(action==='yoke'){
          if(owner)return
          owner=item
        }
        const rect=button.getBoundingClientRect()
        drag={id:e.pointerId,room:Math.max(16,(window.innerHeight-e.clientY)*.84),threshold:e.pointerType==='touch'?10:3,x:e.clientX,y:e.clientY,d:0,step:0,scale:rect.width/w,half:e.clientX<rect.left+rect.width/2?-1:1,
          power:a.system.levers[key],flaps:a.flapTarget,speedBrake:a.system.flightBrake}
        if(wiper)drag.startMode=a.system.instruments[key]
        button.setPointerCapture(e.pointerId)
        if(action==='pedal')pedals.set(item,{side:Number(key),rudder:0,toe:true})
        if(e.pointerType==='touch')tips.inspect(e)
      }
      button.onpointermove=e=>{
        const a=get()
        if(!a||inspecting()||drag?.id!==e.pointerId||!button.hasPointerCapture(e.pointerId))return
        const dx=e.clientX-drag.x,dy=e.clientY-drag.y
        drag.d=Math.max(drag.d,Math.hypot(dx,dy))
        if(drag.d<drag.threshold)return
        // A sideways swipe on a lever cancels its click without taking control.
        if((action==='power'||action==='flaps'||action==='spoilers')&&!drag.engaged){
          if(Math.abs(dy)<drag.threshold)return
          if(action==='power'){
            if(a.system.linked&&throttleDrags.size)return
            throttleDrags.add(item)
          }
          drag.engaged=true
        }
        if(action==='yoke'){
          const size=Math.max(50,Math.min(123,94*drag.scale))
          pilot={turn:clamp(dx/size,-1,1),pull:clamp(dy/(dy>0?Math.min(drag.room,size):size),-1,1)}
        }else if(action==='power'){
          const error=setThrottle(a,drag.power-dy/Math.max(55,108*drag.scale),Number(key))
          if(error)notify(error)
        }else if(action==='spoilers'){
          const detent=clamp(drag.speedBrake+Math.round(dy/Math.max(16,34*drag.scale)),0,2)
          if(drag.detent!==detent){
            const msg=command(a,'speedBrake',detent)
            if(msg)notify(msg)
            drag.detent=detent
          }
        }else if(action==='flaps'){
          const delta=Math.round(dy/Math.max(16,34*drag.scale))
          command(a,'flaps',clamp(drag.flaps+10*delta,0,30))
        }else if(action==='pedal'){
          const r=clamp(-dy/Math.max(22,62*drag.scale),-1,1)
          pedals.set(item,{side:Number(key),rudder:(Number(key)?1:-1)*r,toe:Math.abs(dy)<drag.threshold})
        }else if(wiper){
          // The two- and three-step rain selectors have stops. Reference
          // the shaft at pointerdown, so reversing after an overshoot keeps
          // it against its stop until the finger re-enters the active arc.
          const pitch=e.pointerType==='touch'?18:13
          const offset=(dx-dy)/pitch
          if(Math.abs(offset-drag.step)>.6||!drag.step&&Math.abs(offset)>=.5){
            const step=Math.sign(offset)*Math.round(Math.abs(offset))
            const to=turnWiper(a.model,drag.startMode,step)
            const delta=wiperIndex(a.model,to)-wiperIndex(a.model,a.system.instruments[key])
            // A saved Airbus INT is between detents. It can be left in
            // either direction but never reselected by returning to centre.
            if(delta&&!(a.model==='a380'&&to===1)){
              const message=movePanel(a,key,Math.sign(delta)*Math.ceil(Math.abs(delta)))
              if(message&&message!==drag.message)notify(message)
              drag.message=message
            }
            drag.step=step
          }
        }else if(action==='dial'||action==='rot'){
          const step=Math.trunc((dx-dy)/5)
          if(step!==drag.step){
            if(action==='rot'){
              const message=movePanel(a,key,step-drag.step)
              if(message&&message!==drag.message)notify(message)
              drag.message=message
            }else adjust(a,key,step-drag.step)
          }
          drag.step=step
        }
        tips.draw()
        refresh()
      }
      function apply(half=1){
        const a=get()
        if(!a||inspecting())return
        let msg
        if(action==='pedal')return
        if(action==='screen')return focusDisplay?.(key)
        if(action==='aux'||action==='rot')msg=movePanel(a,key,action==='rot'?half:1)
        else if(action==='dial')adjust(a,key,half)
        else if(action==='fmc')msg=enter(a,key)
        else if(action==='power'||action==='yoke')msg=title
        else if(action==='control'&&layer.closest('.touchDeck'))msg=command(a,action,'touch')
        else msg=command(a,action,key===undefined?undefined:Number(key))
        if(msg)notify(cockpitText(a,msg))
        refresh()
      }
      button.onpointerup=e=>{
        if(drag?.id!==e.pointerId||!button.hasPointerCapture(e.pointerId))return
        pedals.delete(item)
        if(drag.d<drag.threshold)apply(drag.half)
        tips.draw()
      }
      button.onpointercancel=button.onlostpointercapture=e=>{
        if(drag?.id!==e.pointerId)return
        drag=null
        throttleDrags.delete(item)
        pedals.delete(item)
        if(owner===item)pilot=owner=null
      }
      button.onclick=e=>{if(!e.detail)apply()}
      if(action==='dial'||action==='rot'){
        button.setAttribute('aria-keyshortcuts','Enter Shift+Enter')
        // A browser-generated click may drop modifier keys. Intercept only
        // the reverse step and leave ordinary Enter and Space to the button.
        button.onkeydown=e=>{
          if(e.key!=='Enter'||!e.shiftKey||e.altKey||e.ctrlKey||e.metaKey)return
          e.preventDefault()
          if(!e.repeat)apply(-1)
        }
      }
      button.onwheel=e=>{
        if(!get())return
        e.preventDefault()
        if(inspecting()||drag||e.ctrlKey||e.metaKey||Math.abs(e.deltaX)>Math.abs(e.deltaY))return
        const a=get()
        if(action==='power'&&a.system.linked&&throttleDrags.size)return
        const sign=Math.sign(-e.deltaY)
        if(!sign)return
        if(action==='rot'){
          const msg=movePanel(a,key,sign*(e.shiftKey?5:1))
          if(msg)notify(msg)
        }
        else if(action==='dial')adjust(a,key,sign*(e.shiftKey?10:1))
        else if(action==='power')setThrottle(a,a.system.levers[key]+.03*sign,Number(key))
        else if(action==='flaps')command(a,'flaps',clamp(a.flapTarget-sign*10,0,30))
        else return
        refresh();tips.draw()
      }
      item.dragging=()=>!!drag
    }
  }
  function showing(node){
    for(let part=node;part;part=part.parent)if(part.visible===false)return false
    return true
  }
  function project(camera,wide,width,height){
    windshield=forwardPane(camera.view,width,height,wide)
    const live=get()
    if(live?.model!==model){
      hide()
      model=live?.model
      if(live)for(const item of controls)if(item.button)
        item.button.setAttribute('aria-label',cockpitText(live,item.title))
    }
    for(const item of controls){
      const {button,root,x,y,z,w,h}=item
      if(!live||wide!==item.wide||item.model&&item.model!==live.model||!showing(root)){item.active=false;if(button)button.hidden=true;continue}
      if(item.dragging?.())continue
      let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity
      for(const dx of [-.5,.5])for(const dy of [-.5,.5]){
        point.set(x+dx*w,y+dy*h,z).applyMatrix4(root.matrixWorld).project(camera)
        const px=(point.x+1)*width*.5,py=(1-point.y)*height*.5
        left=Math.min(left,px);top=Math.min(top,py)
        right=Math.max(right,px);bottom=Math.max(bottom,py)
      }
      // The red cap is much smaller than a fingertip in the two-seat view.
      // Grow its pick area outwards. Leave the stick centre available to drag
      // and keep the upper edge below the 747 ventilation controls.
      if(item.code==='disconnect'&&right>0&&left<width&&bottom>0&&top<height){
        const dx=Math.max(0,24-(right-left)),dy=Math.max(0,24-(bottom-top))
        const out=left+right<width?.65:.35
        const up=model==='a380'?.8:.18
        left=clamp(left-dx*out,0,Math.max(0,width-24))
        top=clamp(top-dy*up,0,Math.max(0,height-24))
        right=Math.max(right,left+24)
        bottom=Math.max(bottom,top+24)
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
  window.addEventListener('blur',cancelDrags)
  // Until the first draw at the new size, there is no valid picking map.
  // Drop both the gesture and its old hit targets. project() reinstates
  // them using exactly the camera that submitted the replacement frame.
  window.addEventListener('resize',hide)
  function axes(){
    if(!pedals.size&&!throttleDrags.size)return pilot
    const active={...pilot}
    if(throttleDrags.size)active.power=0
    for(const {side,rudder,toe} of pedals.values()){
      if(toe)active[side?'rightBrake':'leftBrake']=1
      if(rudder)active.rudder=clamp((active.rudder||0)+rudder,-1,1)
    }
    return active
  }
  function messages(app,notice,caption,active){
    positionDeckMessages(app,windshield,notice,caption,active)
  }
  return {hide,cancelDrags,project,register,update:tips.draw,axes,messages}
}
