// Training proxy for the stock SU7's master lighting choice and beam lever.
// Off never allows a latched high beam. No ADB, auto mode or passing flash.
export function selectHeadlamp(state,action){
  if(!state)return false
  const old=state.headlampMode??'off'
  let next=action
  if(action==='power')next=old==='off'?'low':'off'
  if(action==='dip')next=old==='high'?'low':old==='low'?'high':'off'
  if(!['off','low','high'].includes(next)||old===next||(old==='off'&&next==='high'))return false
  state.headlampMode=next
  if(next==='off'&&state.rearFog)state.rearFog=false
  return true
}

// The training vehicle has no front fog lamps. Fog is selected separately
// from low/high; turning the master lamps off clears the selection.
export function selectRearFog(state,action='toggle'){
  if(!state||!['on','off','toggle'].includes(action))return false
  const old=!!state.rearFog,on=action==='toggle'?!old:action==='on'
  if(on===old||(on&&state.headlampMode!=='low'&&state.headlampMode!=='high'))return false
  state.rearFog=on;return true
}

export function bindHeadlampPanel(el,{state,supported,changed}){
  const buttons=[...el.querySelectorAll('[data-beam]')]
  function sync(){
    el.hidden=!supported()
    if(el.hidden)return
    const mode=state()?.headlampMode??'off'
    for(const b of buttons){
      b.setAttribute('aria-pressed',String(mode===b.dataset.beam))
      b.disabled=b.dataset.beam==='high'&&mode==='off'
    }
  }
  function command(action){
    if(!supported()||!selectHeadlamp(state(),action))return false
    changed();sync();return true
  }
  for(const b of buttons)b.onclick=()=>command(b.dataset.beam)
  function key(e){
    if(e.key.toLowerCase()!=='o'||e.repeat||e.ctrlKey||e.metaKey||e.altKey||
      e.target?.isContentEditable||e.target?.closest?.('input,textarea,select,[contenteditable]'))return false
    if(!command(e.shiftKey?'dip':'power'))return false
    e.preventDefault();return true
  }
  sync()
  return {sync,key,command}
}
