import {bindHeadlampPanel} from './headlamp-panel.js'
import {bindWiperPanel} from './wiper-panel.js'
import {LEFT,RIGHT,BOTH,operateSignal} from '../vehicles/turn-indicators.js'
const shortcuts={q:LEFT,e:RIGHT,x:BOTH}

// Separate from the tools menu: changing a stalk or switch while rolling
// must not invoke the menu's emergency stop or swallow pedal pointerup.
export function bindEquipment({root,state,available,wiperAvailable,headlampAvailable=()=>false,onSignal=()=>{},changed}){
  const toggle=root.querySelector('#equipmentToggle'),panel=root.querySelector('#equipmentPanel')
  const buttons=[...panel.querySelectorAll('[data-indicator]')]
  const headlamps=bindHeadlampPanel(panel.querySelector('[data-headlamps]'),{
    state,supported:()=>available()&&headlampAvailable(),changed})
  const wipers=bindWiperPanel(panel.querySelector('[data-wipers]'),{
    state,supported:()=>available()&&wiperAvailable(),now:()=>performance.now(),changed})
  function close(){
    panel.hidden=true;toggle.setAttribute('aria-expanded','false')
  }
  toggle.onclick=()=>{
    if(!available())return close()
    panel.hidden=!panel.hidden
    toggle.setAttribute('aria-expanded',String(!panel.hidden))
    sync()
  }
  function command(which,now){
    if(!available()||!operateSignal(state(),which,now))return false
    onSignal(state().indicatorBits||0);changed();sync();return true
  }
  for(const b of buttons)b.onclick=e=>command(+b.dataset.indicator,e.timeStamp)
  root.addEventListener('pointerdown',e=>{
    if(!panel.hidden&&!panel.contains(e.target)&&!toggle.contains(e.target))close()
  },true)
  function sync(){
    toggle.hidden=!available()
    if(toggle.hidden)return close()
    if(panel.hidden)return
    wipers.sync();headlamps.sync()
    const s=state()
    for(const b of buttons){
      const active=+b.dataset.indicator===BOTH?!!s.hazards:+b.dataset.indicator===s.indicatorLever
      b.setAttribute('aria-pressed',String(active))
    }
  }
  function key(e){
    const k=e.key.toLowerCase()
    if(k==='escape'&&!panel.hidden){close();toggle.focus();return true}
    if(wipers.key(e)||headlamps.key(e))return true
    const which=shortcuts[k]
    if(!which||e.repeat||e.target?.isContentEditable||e.target?.closest?.('input,textarea,select,[contenteditable]'))return false
    if(!command(which,e.timeStamp))return false
    e.preventDefault();return true
  }
  return {key,sync,close,command,headlamps,wipers}
}
