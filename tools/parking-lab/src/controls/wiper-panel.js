import {setWiperMode} from './wipers.js'
const choices=[['mist','单刮'],['off','关闭'],['auto','自动'],['low','低速'],['high','高速']]

// Shared, capability-gated control for manually driven practice and the
// automated highway scene, each backed by its own simulation state/clock.
export function bindWiperPanel(el,{state,supported,now,changed}){
  el.innerHTML='<strong>前雨刷</strong><div class="wiperModes" role="group" aria-label="前雨刷">'+
    choices.map(([k,label])=>'<button type="button" data-wipe="'+k+'" '+(k==='mist'?'':'aria-pressed="false"')+'>'+label+'</button>').join('')+
    '</div><small>I 切换档位 · Shift+I 单刮。自由行驶时按 M 选小雨，自动档遇雨启动。</small>'
  const buttons=[...el.querySelectorAll('[data-wipe]')]
  function sync(){
    el.hidden=!supported()
    if(el.hidden)return
    const mode=state()?.wiperMode||'off'
    for(const b of buttons)if(b.dataset.wipe!=='mist')b.setAttribute('aria-pressed',String(mode===b.dataset.wipe))
  }
  function command(action){
    if(!supported()||!state())return false
    if(setWiperMode(state(),action,now())){changed();sync()}
    return true
  }
  for(const b of buttons)b.onclick=()=>command(b.dataset.wipe)
  function key(e){
    if(e.key.toLowerCase()!=='i'||e.repeat||e.ctrlKey||e.metaKey||e.altKey||e.target?.isContentEditable||
        e.target?.closest?.('input,textarea,select,[contenteditable]'))return false
    if(!command(e.shiftKey?'mist':'cycle'))return false
    e.preventDefault();return true
  }
  sync()
  return {key,sync,command}
}
