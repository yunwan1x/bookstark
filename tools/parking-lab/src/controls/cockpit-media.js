// Session-only car media. The native picker is not BookStark storage; nothing is uploaded or persisted.
import {mediaStatus,volumeFromU} from './cockpit-media-screen.js'
export {drawCockpitMedia,mediaUV,volumeFromU,COCKPIT_MEDIA_WIDTH,COCKPIT_MEDIA_HEIGHT} from './cockpit-media-screen.js'
const accepts = f => !!f && Number(f.size)>0 && (/^audio\//i.test(f.type||'') ||
  /^(?:application\/(?:octet-stream|ogg)|video\/mp4|)$/i.test(f.type||'') && /\.(?:mp3|m4a|aac|wav|ogg|oga|opus|flac|aif|aiff|caf)$/i.test(f.name||''))
const clamp=v=>Math.max(0,Math.min(1,v))

// Dependency injection keeps the media races testable without a browser or a bundled track.
export function localMusicPlayer({makeAudio,urls,makeGain,changed=()=>{}}){
  let audio=null,source='',fileName='',gain=.35,phase='empty',detail='',serial=0,wanted=false,mixer=null,deviceGain=false,checkedGain=false
  const state=()=>({fileName,gain,phase,detail,deviceGain})
  const emit=()=>changed(state())
  function setVolume(){
    if(!audio){deviceGain=false;return}
    audio.muted=gain===0
    if(mixer){mixer.set(gain);deviceGain=false;return}
    // Probe before first playback even if the remembered volume is exactly 100%.
    if(!checkedGain){
      checkedGain=true
      try{audio.volume=.5;deviceGain=Math.abs(audio.volume-.5)>.005}catch{deviceGain=true}
    }
    try{audio.volume=gain}catch{deviceGain=true}
    deviceGain=deviceGain||Math.abs(audio.volume-gain)>.005
  }
  function volume(delta){
    if(!Number.isFinite(delta))return
    gain=clamp(Math.round((gain+delta)*100)/100);setVolume();emit()
  }
  function disposeTrack(){
    ++serial;wanted=false
    if(audio){
      const old=audio
      audio=null
      old.onerror=old.onplaying=old.onpause=old.onended=null
      old.pause();old.removeAttribute('src');old.load();old.remove()
    }
    mixer?.dispose();mixer=null
    if(source)urls.revokeObjectURL(source)
    source='';fileName='';phase='empty';detail='';deviceGain=false;checkedGain=false
  }
  function clear(){disposeTrack();emit()}
  function select(file){
    if(!file)return false // cancelled picker keeps current track and its state
    if(!accepts(file)){detail='请选择本机的音频文件，例如 MP3、M4A 或 WAV。';emit();return false}
    disposeTrack()
    try{
      source=urls.createObjectURL(file)
      const a=audio=makeAudio()
      a.preload='metadata';fileName=file.name||'本地音乐';phase='ready'
      // Native events for an old, superseded element cannot mutate the current track.
      a.onerror=()=>{
        if(a!==audio||!a.error)return
        ++serial;wanted=false;phase='error'
        detail='无法播放此文件。请换一个浏览器支持的音频格式。';emit()
      }
      a.onplaying=()=>{
        if(a!==audio)return
        if(!wanted){a.pause();return}
        phase='playing';detail='';emit()
      }
      a.onpause=()=>{
        if(a!==audio||!a.paused||a.ended||phase==='starting'||phase==='error')return
        if(phase==='playing'){wanted=false;phase='paused';emit()}
      }
      a.onended=()=>{
        if(a!==audio||!a.ended)return
        ++serial;wanted=false;phase='ended';detail='';emit()
      }
      setVolume();a.src=source;emit();return true
    }catch{
      disposeTrack();detail='浏览器未能打开本地音频，请重新选择文件。';emit();return false
    }
  }
  function pause(){
    if(!audio||!wanted&&phase!=='playing')return false
    ++serial;wanted=false;phase='paused';detail=''
    audio.pause();emit();return true
  }
  function toggle(){
    const a=audio
    if(!a)return false
    if(wanted||phase==='playing'){pause();return true}
    if(phase==='error'&&a.error){detail='请重新选择可播放的音频文件。';emit();return false}
    const request=++serial;wanted=true
    if(a.ended){try{a.currentTime=0}catch{}}
    phase='starting';detail=''
    // Some mobile WebViews have a read-only element volume. Route only local music through
    // a gain on those platforms, lazily under the Play gesture. Never alter driving sounds.
    if(deviceGain&&!mixer&&makeGain){
      try{mixer=makeGain(a);if(mixer){setVolume()}}catch{}
    }
    function failed(e){
      if(request!==serial||a!==audio)return
      wanted=false;phase='error'
      detail=e?.name==='NotAllowedError'?'播放未获浏览器允许，请再点一次播放。':'无法播放此音频，请重试或选择其他文件。'
      a.pause();emit()
    }
    try{
      // Make both activation-sensitive calls synchronously inside the trusted click.
      const wake=mixer?.wake(),play=a.play()
      Promise.all([play,wake]).then(()=>{
        if(request===serial&&a===audio&&wanted&&!a.paused){phase='playing';detail='';emit()}
        else if(a!==audio||!wanted)a.pause()
      },failed)
    }catch(e){failed(e)}
    emit();return true
  }
  return {state,volume,select,toggle,pause,clear}
}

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

// These mirrors give keyboard and assistive-tech access to the painted controls.
// They are clipped and never receive pointer events; the driver hits the real mesh.
const focusControls={close:'screenBack',file:'screenSelect',play:'screenToggle',clear:'screenClear',
  volume:'screenVolume',down:'screenVolumeDown',up:'screenVolumeUp'}

export function bindCockpitMedia({app,notify,changed,screenChanged}){
  const doc=app.ownerDocument,win=doc.defaultView
  const panel=doc.createElement('section')
  panel.id='cockpitMedia';panel.hidden=true;panel.setAttribute('aria-label','中控媒体')
  // Fixed markup only. File names and status always go through textContent.
  panel.innerHTML='<button type="button" data-media="close">返回驾驶显示</button>'+
    '<b data-media="track"></b><span data-media="status" role="status"></span>'+
    '<label>选择本地音乐<input type="file" data-media="file" aria-label="选择本地音乐" accept="audio/*,.mp3,.m4a,.aac,.wav,.ogg,.opus,.flac"></label>'+
    '<button type="button" data-media="play">播放</button><button type="button" data-media="clear">移除音乐</button>'+
    '<button type="button" data-media="down">减小音乐音量</button>'+
    '<label>音乐音量<input data-media="volume" type="range" min="0" max="100" step="1"></label>'+
    '<button type="button" data-media="up">增大音乐音量</button><output data-media="value"></output>'
  const el=k=>panel.querySelector('[data-media="'+k+'"]')
  const fileEl=el('file'),playEl=el('play'),clearEl=el('clear'),volumeEl=el('volume'),closeEl=el('close')
  app.append(panel)
  let opened=false,opener=null,focused=null
  const player=localMusicPlayer({
    urls:win.URL,makeGain:a=>gainRoute(win,a),
    makeAudio:()=>{const a=doc.createElement('audio');a.hidden=true;panel.append(a);return a},
    changed:notifyState
  })
  const state=()=>({...player.state(),focused})
  function render(s){
    el('track').textContent=s.fileName||'未选择音乐';el('status').textContent=s.detail||mediaStatus(s.phase)
    playEl.textContent=s.phase==='playing'||s.phase==='starting'?'暂停':s.phase==='ended'?'重播':'播放'
    playEl.disabled=clearEl.disabled=!s.fileName
    volumeEl.value=String(Math.round(s.gain*100))
    const level=s.deviceGain?'请用设备音量键':volumeEl.value+'%'
    volumeEl.setAttribute('aria-valuetext',level);el('value').textContent=level
  }
  function notifyState(){const s=state();render(s);changed?.(s)}
  const toggle=()=>player.toggle()
  function choose(){
    // Synchronous with the actual click on the center screen, not after a timer.
    // File input pickers are also allowed in a cross-origin tool iframe.
    try{
      if(typeof fileEl.showPicker==='function')fileEl.showPicker()
      else fileEl.click()
    }catch{
      try{fileEl.click()}catch{notify?.('无法打开本地文件选择器');return false}
    }
    return true
  }
  function adjustTo(next){
    if(!Number.isFinite(next))return false
    const diff=clamp(next)-player.state().gain
    if(Math.abs(diff)>=.005)player.volume(diff)
    return true
  }
  function handle(id,u){
    if(!opened)return false
    switch(id){
      case 'screenBack':return close()
      case 'screenSelect':return choose()
      case 'screenToggle':return toggle()
      case 'screenClear':
        if(!player.state().fileName)return false
        fileEl.value='';player.clear();return true
      case 'screenVolume':return adjustTo(volumeFromU(u))
      case 'screenVolumeDown':player.volume(-.10);return true
      case 'screenVolumeUp':player.volume(.10);return true
      default:return false
    }
  }
  closeEl.onclick=()=>handle('screenBack')
  playEl.onclick=()=>handle('screenToggle')
  clearEl.onclick=()=>handle('screenClear')
  el('down').onclick=()=>handle('screenVolumeDown')
  el('up').onclick=()=>handle('screenVolumeUp')
  fileEl.onchange=()=>{const selected=fileEl.files?.[0];fileEl.value='';if(selected)player.select(selected)}
  volumeEl.oninput=()=>adjustTo(Number(volumeEl.value)/100)
  function open(){
    if(opened)return true
    opener=doc.activeElement;opened=true;panel.hidden=false
    // Do not move focus from the wheel when a pointer opened the screen.
    screenChanged?.(true);notifyState();return true
  }
  function close(){
    if(!opened)return false
    const restore=panel.contains(doc.activeElement)
    opened=false;panel.hidden=true;focused=null
    if(restore&&opener?.isConnected)opener.focus?.({preventScroll:true})
    opener=null;screenChanged?.(false);notifyState();return true
  }
  function reset(){close();fileEl.value='';player.clear()}
  panel.onfocusin=e=>{
    const next=focusControls[e.target?.dataset?.media]||null
    if(focused!==next){focused=next;notifyState()}
  }
  panel.onfocusout=e=>{
    if(!panel.contains(e.relatedTarget)&&focused){focused=null;notifyState()}
  }
  panel.onkeydown=e=>{
    // Stop keydown only: keyup must still release a previously pressed pedal/horn.
    if(e.key==='Escape'){e.preventDefault();close()}
    if(/^[xz]$/i.test(e.key)&&e.target?.tagName!=='INPUT')return
    if(!e.metaKey&&!e.ctrlKey&&!e.altKey)e.stopPropagation()
  }
  const visibility=()=>{if(doc.hidden)player.pause()}
  doc.addEventListener('visibilitychange',visibility)
  win.addEventListener('pagehide',reset)
  function destroy(){reset();doc.removeEventListener('visibilitychange',visibility);win.removeEventListener('pagehide',reset);panel.remove()}
  function volume(delta){player.volume(delta);if(!opened){const s=player.state();notify?.(s.deviceGain?'请使用设备音量键':'音乐音量 '+Math.round(s.gain*100)+'%')}}
  render(state())
  return {open,close,isOpen:()=>opened,toggle,volume,handle,state,reset,destroy}
}
