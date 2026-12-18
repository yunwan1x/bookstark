import {radioPlayer,radioOn} from './cockpit-radio-player.js'
import {mediaStatus,volumeFromU} from './cockpit-media-screen.js'
export {drawCockpitMedia,mediaUV,volumeFromU,COCKPIT_MEDIA_WIDTH,COCKPIT_MEDIA_HEIGHT} from './cockpit-media-screen.js'
function gainRoute(win,el){
  const Context=win.AudioContext||win.webkitAudioContext
  if(!Context)return null
  const ctx=new Context()
  try{
    const gain=ctx.createGain()
    gain.connect(ctx.destination)
    const input=ctx.createMediaElementSource(el)
    input.connect(gain)
    return {set:v=>{gain.gain.value=v},wake:()=>ctx.state==='running'?undefined:ctx.resume(),
      dispose:()=>{input.disconnect();gain.disconnect();ctx.close().catch(()=>{})}}
  }catch(e){ctx.close().catch(()=>{});throw e}
}

// These mirrors are clipped for keyboard/assistive technology access. The only
// pointer UI is the dashboard mesh, with its own viewport-correct texture UV.
const focusControls={close:'screenBack',play:'screenToggle',volume:'screenVolume',down:'screenVolumeDown',up:'screenVolumeUp'}
export function bindCockpitMedia({app,notify,changed,screenChanged}){
  const doc=app.ownerDocument,win=doc.defaultView
  const stations=JSON.parse(doc.getElementById('sealRadioStations')?.textContent||'[]')
  const panel=doc.createElement('section')
  panel.id='cockpitMedia';panel.hidden=true;panel.setAttribute('aria-label','车载收音机')
  // No external link, file picker, gallery or overlay. Never interpolate station strings as HTML.
  panel.innerHTML='<button type="button" data-media="close">返回驾驶显示</button>'+
    '<b data-media="track"></b><span data-media="status" role="status"></span>'+
    '<button type="button" data-media="play">收听</button>'+
    stations.map((_,i)=>'<button type="button" data-media="station'+i+'"></button>').join('')+
    '<button type="button" data-media="down">减小电台音量</button>'+
    '<label>电台音量<input data-media="volume" type="range" min="0" max="100" step="1"></label>'+
    '<button type="button" data-media="up">增大电台音量</button><output data-media="value"></output>'
  const el=k=>panel.querySelector('[data-media="'+k+'"]'),playEl=el('play'),volumeEl=el('volume')
  const presetButtons=stations.map((station,i)=>{
    const b=el('station'+i);b.textContent=station.name;b.onclick=()=>handle('screenStation'+i);return b
  })
  app.append(panel)
  let opened=false,opener=null,focused=null
  const player=radioPlayer({stations,makeGain:a=>gainRoute(win,a),
    makeAudio:()=>{const a=doc.createElement('audio');a.hidden=true;panel.append(a);return a},changed:notifyState})
  const state=()=>({...player.state(),focused})
  function render(s){
    el('track').textContent=stations[s.index]?.name||'无电台'
    el('status').textContent=s.detail||mediaStatus(s.phase)
    playEl.textContent=radioOn(s.phase)?'暂停':s.phase==='error'?'重试':'收听'
    playEl.disabled=!stations.length
    presetButtons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===s.index)))
    volumeEl.value=String(Math.round(s.gain*100))
    const level=s.deviceGain?'请用设备音量键':volumeEl.value+'%'
    volumeEl.setAttribute('aria-valuetext',level);el('value').textContent=level
  }
  function notifyState(){const s=state();render(s);changed?.(s)}
  function adjustTo(next){
    if(!Number.isFinite(next))return false
    const diff=Math.max(0,Math.min(1,next))-player.state().gain
    if(Math.abs(diff)>=.005)player.volume(diff)
    return true
  }
  function handle(id,u){
    if(!opened)return false
    if(/^screenStation[01]$/.test(id))return player.select(Number(id.at(-1)))
    switch(id){
      case 'screenBack':return close()
      case 'screenToggle':return player.toggle()
      case 'screenVolume':return adjustTo(volumeFromU(u))
      case 'screenVolumeDown':player.volume(-.10);return true
      case 'screenVolumeUp':player.volume(.10);return true
      default:return false
    }
  }
  el('close').onclick=()=>handle('screenBack')
  playEl.onclick=()=>handle('screenToggle')
  el('down').onclick=()=>handle('screenVolumeDown')
  el('up').onclick=()=>handle('screenVolumeUp')
  volumeEl.oninput=()=>adjustTo(Number(volumeEl.value)/100)
  function open(){
    if(opened)return true
    opener=doc.activeElement;opened=true;panel.hidden=false
    screenChanged?.(true);notifyState();return true
  }
  function close(){
    if(!opened)return false
    const restore=panel.contains(doc.activeElement)
    opened=false;panel.hidden=true;focused=null
    if(restore&&opener?.isConnected)opener.focus?.({preventScroll:true})
    opener=null;screenChanged?.(false);notifyState();return true
  }
  function reset(){close();player.reset()}
  panel.onfocusin=e=>{
    const key=e.target?.dataset?.media
    const next=/^station[01]$/.test(key)?'screenStation'+key.at(-1):focusControls[key]||null
    if(focused!==next){focused=next;notifyState()}
  }
  panel.onfocusout=e=>{if(!panel.contains(e.relatedTarget)&&focused){focused=null;notifyState()}}
  panel.onkeydown=e=>{
    if(e.key==='Escape'){e.preventDefault();close()}
    if(/^[xz]$/i.test(e.key)&&e.target?.tagName!=='INPUT')return
    if(!e.metaKey&&!e.ctrlKey&&!e.altKey)e.stopPropagation()
  }
  const visibility=()=>{if(doc.hidden)player.pause()}
  doc.addEventListener('visibilitychange',visibility)
  win.addEventListener('pagehide',reset)
  function destroy(){reset();doc.removeEventListener('visibilitychange',visibility);win.removeEventListener('pagehide',reset);panel.remove()}
  function volume(delta){player.volume(delta);if(!opened){const s=state();notify?.(s.deviceGain?'请使用设备音量键':'电台音量 '+Math.round(s.gain*100)+'%')}}
  render(state())
  return {open,close,isOpen:()=>opened,toggle:player.toggle,volume,handle,state,reset,destroy}
}
