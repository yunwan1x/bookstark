// Live radio, requested only by a driver gesture. Native HLS first; Chromium
// imports the standalone radio tool's existing decoder as a local, lazy chunk.
const loadDecoder=()=>import('../../../radio/web/lib/hls.min.js').then(m=>m.default||globalThis.Hls)
const clamp=v=>Math.max(0,Math.min(1,v))
const phasesOn=new Set(['starting','playing','buffering'])
export const radioOn=phase=>phasesOn.has(phase)

export function radioPlayer({stations,makeAudio,loadHls=loadDecoder,makeGain,changed=()=>{},
  setTimer=setTimeout,clearTimer=clearTimeout,timeoutMs=18000}){
  let index=0,gain=.35,phase='ready',detail='',deviceGain=false,session=null
  const state=()=>({index,stations,gain,phase,detail,deviceGain})
  const emit=()=>changed(state())
  function disarm(s){if(s.timer!=null){clearTimer(s.timer);s.timer=null}}
  function stop(){
    const s=session;if(!s)return
    session=null;disarm(s)
    const a=s.audio
    if(a){
      a.onerror=a.onplaying=a.onpause=a.onended=a.onwaiting=a.onstalled=a.ontimeupdate=null
      s.hls?.destroy();a.pause();a.removeAttribute('src');a.load();a.remove()
    }
    s.mixer?.dispose();deviceGain=false
  }
  function fail(s,message){
    if(s!==session)return
    stop();phase='error';detail=message;emit()
  }
  function arm(s){
    if(s.timer==null)s.timer=setTimer(()=>fail(s,'连接超时，可重试或换台'),timeoutMs)
  }
  function setVolume(s){
    if(!s?.audio)return
    const a=s.audio;a.muted=gain===0
    if(s.mixer){s.mixer.set(gain);deviceGain=false;return}
    try{a.volume=gain;deviceGain=s.fixed||Math.abs(a.volume-gain)>.005}catch{deviceGain=true}
  }
  function volume(delta){
    if(!Number.isFinite(delta))return
    gain=clamp(Math.round((gain+delta)*100)/100);setVolume(session);emit()
  }
  function pause(){
    if(!session)return false
    stop();phase='paused';detail='';emit();return true
  }
  function reset(){
    stop();index=0;phase='ready';detail='';emit()
  }
  function start(i=index){
    if(!Number.isInteger(i)||!stations[i])return false
    stop();index=i;phase='starting';detail=''
    const s=session={audio:null,hls:null,mixer:null,timer:null,fixed:false}
    const failed=e=>fail(s,e?.name==='NotAllowedError'?'浏览器未允许播放，请再点一次':'电台暂不可用，可重试或换台')
    try{
      const a=s.audio=makeAudio();a.preload='none'
      try{a.volume=.5;s.fixed=Math.abs(a.volume-.5)>.005}catch{s.fixed=true}
      setVolume(s)
      if(s.fixed&&makeGain){
        // The selected catalogue sources support anonymous CORS; this path
        // is used only for WebViews which lock the element's volume.
        a.crossOrigin='anonymous'
        try{s.mixer=makeGain(a);setVolume(s)}catch{}
        Promise.resolve(s.mixer?.wake()).catch(failed)
      }
      a.onerror=()=>{if(a.error)failed()}
      a.onended=()=>fail(s,'直播已中断，可重试或换台')
      a.onplaying=()=>{if(s===session){disarm(s);phase='playing';detail='';emit()}}
      a.onwaiting=()=>{if(s===session){if(phase==='playing'){phase='buffering';emit()}arm(s)}}
      a.onstalled=()=>{if(s===session&&a.readyState<3)a.onwaiting()}
      a.onpause=()=>{if(s===session&&a.paused&&phase==='playing')pause()}
      // A real element play rejection must not be masked by the manifest.
      const play=()=>{if(s===session)try{Promise.resolve(a.play()).catch(failed)}catch(e){failed(e)}}
      const url=stations[i].url
      arm(s);emit()
      if(a.canPlayType('application/vnd.apple.mpegurl')||a.canPlayType('application/x-mpegurl')){
        a.src=url;play()
      }else{
        Promise.resolve(loadHls()).then(Hls=>{
          if(s!==session)return
          if(!Hls?.isSupported()){fail(s,'浏览器不支持直播播放');return}
          const h=s.hls=new Hls({enableWorker:false,lowLatencyMode:false,maxBufferLength:18,backBufferLength:3})
          h.on(Hls.Events.ERROR,(_event,data)=>{if(data?.fatal)failed()})
          h.on(Hls.Events.MEDIA_ATTACHED,()=>{if(s===session)h.loadSource(url)})
          h.on(Hls.Events.MANIFEST_PARSED,play)
          h.attachMedia(a)
        }).catch(failed)
      }
    }catch(e){failed(e)}
    return true
  }
  function select(i){return i===index&&!!session?true:start(i)}
  const toggle=()=>session?pause():start()
  return {state,select,toggle,pause,volume,reset}
}
