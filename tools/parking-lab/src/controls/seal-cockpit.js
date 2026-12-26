// Scene adapter for the stock Seal. The simulation state (not the widget)
// remains the source of truth for keys, painted switches, exterior and HUD.
import {selectRearFog} from './headlamp-panel.js'
import {cockpitSound} from './cockpit-sound.js'
import {bindCockpitInput,bindCockpitPicker} from './cockpit-input.js'
import {bindCockpitMedia} from './cockpit-media.js'
export function bindSealCockpit({app,world,sight,active,inside,outside,highway,beamAvailable,readingAvailable,
  equipment,gear,pedal,read,mirrors,mirrorStep,changed,refresh,notify,sound,gesture}){
  const horn=sound??cockpitSound({hint:notify,outside}),media=bindCockpitMedia({app,notify,changed:refresh,screenChanged:on=>{app.classList.toggle('sealMediaInspect',on);refresh()}})
  let selectedMirror=0,previousActive=false
  const mirrorName=()=>selectedMirror===0?'左外镜':'右外镜'
  function command(id,value){
    if(!active())return false
    if(id==='media'||id.startsWith('screen')||id==='mediaToggle'||id==='volume')gesture?.('screen')
    if(id==='media'){media.open();return true}
    if(id.startsWith('screen'))return media.handle(id,value)
    if(id==='mediaToggle')return media.toggle()
    if(id==='volume'){media.volume(value);return true}
    if(id==='mirrorSelect'){
      selectedMirror=value;notify('已选'+mirrorName()+' · 按方向键调节');return true
    }
    if(id==='mirrorStep'){
      const a={left:[-.5,0],right:[.5,0],up:[0,-.5],down:[0,.5]}[value]
      if(a){mirrorStep(selectedMirror,a);notify(mirrorName()+' · '+mirrors()[selectedMirror].map(n=>n+'°').join(' / '))}
      return !!a
    }
    const hw=highway()
    if(id==='rearFog'){
      if(!beamAvailable())return false
      const state=hw?hw.getControls():read()
      if(!state?.rearFog&&(!state?.headlampMode||state.headlampMode==='off')&&value!=='off'){
        notify('后雾灯未开启：先打开近光灯');return false
      }
      if(hw)return hw.control(id,value)
      if(!selectRearFog(state,value))return false
      changed();notify(state.rearFog?'后雾灯开启':'后雾灯关闭');return true
    }
    if(hw)return hw.control(id,value)
    if(id==='signal')return equipment().command(value,performance.now())
    if(id==='wiper')return equipment().wipers.command(value)
    if(id==='beam'){
      if(!beamAvailable())return false
      if(value==='high'&&(!read().headlampMode||read().headlampMode==='off')){notify('请先打开近光灯');return false}
      return equipment().headlamps.command(value)
    }
    if(id==='reading'&&readingAvailable()){
      read().readingLights=(read().readingLights||0)^value;changed();return true
    }
    if(id==='gear'){gear(value,performance.now());return true}
    return false
  }
  const picker=bindCockpitPicker({app,command,beamsAvailable:beamAvailable,mirrorName})
  function honk(owner,on){
    if(on)horn.press(owner)
    else horn.release(owner)
    if(on||!horn.pressed)highway()?.onHorn?.(on)
  }
  function hold(id,on,owner,time){
    if(id==='horn'){
      honk(owner,on)
      return
    }
    const hw=highway()
    if(hw)hw.hold(id,on,owner)
    else pedal(id,on,owner,time)
  }
  const physical=bindCockpitInput({world,available:()=>active()&&inside(),
    pick:(x,y)=>sight()?.control?.(x,y),mediaPoint:(x,y)=>sight()?.mediaPoint?.(x,y),mediaOpen:media.isOpen,hold,command,open:picker.open,
    canUse(id){
      if(id.startsWith('reading'))return readingAvailable()
      if(id.startsWith('cruise'))return !!highway()&&highway().getControls().mode!=='manual'
      if(highway()&&['gear','gearP'].includes(id))return false
      return true
    }})
  const soundButton=app.querySelector('#cockpitSoundEnable')
  soundButton.onclick=async()=>{const ok=await horn.enable();notify(ok?'车内声音已启用':'声音未启用，请检查浏览器声音设置')}
  function keyDown(e){
    if(e.key.toLowerCase()!=='z'||e.defaultPrevented||e.ctrlKey||e.metaKey||e.altKey||e.isComposing||
      e.target?.isContentEditable||e.target?.closest?.('input,textarea,select,[contenteditable]'))return false
    // All three city cars share the training horn. The physical steering
    // wheel button still belongs to the model that has a cockpit picker.
    const trip=highway()
    if(!active()&&(!trip?.onHorn||trip.getControls().paused))return false
    if(!e.repeat)honk('key:Z',true)
    e.preventDefault();return true
  }
  function keyUp(e){if(e.key.toLowerCase()==='z')honk('key:Z',false)}
  function clear(){physical.clear();horn.clear();highway()?.onHorn?.(false);picker.close()}
  function reset(){clear();media.reset();selectedMirror=0}
  function sync(){
    const wasActive=previousActive,on=active();previousActive=on;soundButton.hidden=!on
    if(wasActive&&!on)reset()
  }
  window.addEventListener('blur',clear)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)clear()})
  window.addEventListener('pagehide',()=>{clear();media.reset()})
  return {command,reset,clear,keyUp,keyDown,sync,screen:()=>media.isOpen()?media.state():null,indicator:bits=>horn.indicator(bits),
    enableSound:horn.enable,manualSignal:bits=>{horn.enable();horn.indicator(bits)},closePicker:picker.close,closeMedia:media.close}
}
