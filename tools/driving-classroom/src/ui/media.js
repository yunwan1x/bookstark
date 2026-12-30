import {FPS,clamp} from '../model/vehicle.js'

const files=new Map()
export function media(name){
  if(!files.has(name)){
    const part=document.querySelector('script[data-media="'+name+'"]')
    if(!part)return 'media/'+name
    const str=part.textContent.trim(),data=[]
    if(Uint8Array.fromBase64)data.push(Uint8Array.fromBase64(str))
    else for(let j=0;j<str.length;j+=65536){
      const block=atob(str.slice(j,j+65536))
      const bytes=new Uint8Array(block.length)
      for(let k=0;k<bytes.length;k++)bytes[k]=block.charCodeAt(k)
      data.push(bytes)
    }
    files.set(name,URL.createObjectURL(new Blob(data,{type:part.dataset.type})))
    part.remove()
  }
  return files.get(name)
}
// Installed BookStark assets may be complete responses without byte ranges.
// Native players then report seekable = [0, 0] even after loadeddata. Give
// the decoder an addressable local source in both online and offline tools.
function attachMedia(tag,name,fail,attached){
  const url=media(name)
  if(url.startsWith('blob:')){
    tag.src=url
    return {ready:Promise.resolve(),release(){}} // the standalone page owns this shared object URL
  }
  const controller=new AbortController()
  const {signal}=controller
  let local
  const timer=setTimeout(()=>{controller.abort();fail()},30000)
  const ready=fetch(url,{signal}).then(async response=>{
    if(!response.ok)throw Error('media unavailable')
    const blob=await response.blob()
    if(signal.aborted)return
    if(!blob.size)throw Error('empty media')
    // An offline cache may return application/octet-stream.
    const type=name.endsWith('.mp3')?'audio/mpeg':name.endsWith('.mp4')?'video/mp4':'video/webm'
    local=URL.createObjectURL(blob.type===type?blob:blob.slice(0,blob.size,type))
    tag.src=local
    attached?.()
  }).catch(()=>{if(!signal.aborted)fail()}).finally(()=>clearTimeout(timer))
  return {ready,release(){clearTimeout(timer);controller.abort();if(local)URL.revokeObjectURL(local)}}
}
export const frameAt=(source,elapsed,speed,last)=>clamp(source+Math.floor(Math.max(0,elapsed)*speed*FPS/1000+.000001),0,last)
// Only one media element owns narration at a time. A native director
// track uses the video decoder's audio clock. Live views keep the full
// standalone recording, including the portion before a partial film.
const wantsVoice=s=>s.playing&&!s.pass&&!s.pure&&!s.quiz&&!s.picking&&!s.picked&&!s.variants&&!s.mute
export function soundTrack(name,onError,onBlocked=onError){
  const tag=new Audio()
  let broken=false,attempt=0
  let measured=0,movedAt=0,disconnected=false
  function locate(i){
    tag.currentTime=i/FPS
    measured=i
    movedAt=performance.now()
    disconnected=false
  }
  tag.preload='auto'
  tag.preservesPitch=true
  tag.onerror=()=>{broken=true;onError('未能载入讲解，仍可看字幕。')}
  let pending=null
  const {ready:sourceReady,release}=attachMedia(tag,name+'.mp3',tag.onerror,()=>{if(pending)update(pending,true)})
  const stop=()=>{++attempt;pending=null;tag.pause()}
  function update(s,seek=false){
    if(broken)return
    const audible=wantsVoice(s)&&!s.filmVoice&&!s.slowVoice
    if(!audible){if(pending||!tag.paused)stop();return}
    pending=tag.hasAttribute('src')?null:s
    if(pending)return
    if(tag.playbackRate!==s.speed)tag.playbackRate=s.speed
    if(seek||tag.paused)locate(s.i)
    tag.muted=!!(s.silence||s.warming)
    if(tag.paused&&s.i>0+Math.round(tag.duration*FPS))return
    if(tag.paused){
      const id=++attempt
      tag.play().catch(e=>{if(id===attempt&&e.name!=='AbortError')onBlocked('点击声音按钮可恢复讲解。')})
    }
  }
  function gate(on){tag.muted=on}
  function adapt(s,rate){
    if(broken||tag.paused)return
    const speed=clamp(rate,Math.min(.25,s.speed),s.speed)
    if(Math.abs(speed-tag.playbackRate)>.022||rate===s.speed)tag.playbackRate=speed
  }
  function frameClock(s){
    if(broken||tag.paused||tag.ended||s.loop||s.speed<.5)return null
    // On a camera change the separate narration can take a few refreshes
    // to seek and warm up. Keep its precise requested pose until it moves.
    // Comparing to a wall clock here would permanently drop a late track.
    const now=performance.now()
    if(!tag.seeking&&tag.readyState>=2){
      const sample=tag.currentTime*FPS
      if(Math.abs(sample-measured)>.0001){
        if(disconnected&&Math.abs(sample-s.i)>1){
          locate(s.i)
          return s.i
        }
        measured=sample
        movedAt=now
        disconnected=false
      }
    }
    // A broken or indefinitely starved audio decoder must never trap the
    // learner at a frame. Resume silently and rejoin on the next progress.
    if(now-movedAt>440)disconnected=true
    return disconnected?null:measured
  }
  function follow(s){
    if(!broken&&!tag.paused&&!tag.seeking&&Math.abs(tag.currentTime-s.i/FPS)>.105)locate(s.i)
  }
  const destroy=()=>{stop();tag.onerror=null;tag.removeAttribute('src');tag.load();release()}
  return {sourceReady,stop,update,tag,gate,follow,destroy,adapt,frameClock}
}
export function movieTrack(tag,clip,onFallback,onReady){
  const none={show:()=>false,hide(){},jump(){},clock:()=>null,available:()=>false,destroy(){}}
  if(!clip)return none
  let failed=false,visible=false,ready=false,changed=true,presented=-1,watcher=0,epoch=0,hold=false
  // A newly revealed paused video can have a decoded frame and still
  // present an empty compositor layer for one refresh after orientation
  // changes. Hold that exact frame above the video while paused. No
  // canvas reads or copies on the playback path.
  const still=tag.ownerDocument.getElementById('still')
  let decoded=-1,heldFrame=-1
  function pausedFrame(i,waiting,playing){
    if(playing||tag.hidden){still.hidden=true;return}
    if(waiting)return
    if(heldFrame!==i){
      if(!tag.videoWidth||!tag.videoHeight)return
      if(still.width!==tag.videoWidth)still.width=tag.videoWidth
      if(still.height!==tag.videoHeight)still.height=tag.videoHeight
      try{
        still.getContext('2d',{alpha:false}).drawImage(tag,0,0)
        heldFrame=i
      }catch{
        still.hidden=true
        heldFrame=-1
        return
      }
    }
    still.hidden=false
  }
  const shot=i=>clip.cuts?.findLast(([first])=>first<=i)?.[1]
  const requestFrame=typeof tag.requestVideoFrameCallback==='function'
  const parse=t=>clamp(clip.first+Math.round(t*FPS),clip.first,clip.last)
  tag.preload='auto'
  tag.muted=true;tag.playsInline=true
  function watch(){
    if(watcher||!requestFrame)return
    const rev=epoch
    watcher=tag.requestVideoFrameCallback((now,meta)=>{
      watcher=0
      if(rev!==epoch)return
      if(!tag.seeking){
        decoded=presented=parse(meta.mediaTime)
        hold=false
      }
      if(visible&& !tag.paused)watch()
    })
  }
  function cancel(){
    epoch++
    if(watcher)tag.cancelVideoFrameCallback(watcher)
    watcher=0
  }
  tag.onloadeddata=()=>{ready=true;onReady()}
  tag.onseeked=()=>{
    if(visible&&tag.readyState>=2){
      hold=false
      decoded=presented=clip.first+Math.floor(tag.currentTime*FPS+.001)
      if(!tag.paused)watch()
      onReady()
    }
  }
  const fallback=()=>{
    failed=true;hide()
    onFallback('示范影片无法播放，已切换到交互画面。')
    onReady()
  }
  tag.onerror=fallback
  const {ready:sourceReady,release}=attachMedia(tag,clip.file,fallback)
  function hide(){
    if(!visible)return
    cancel()
    tag.pause();visible=false;tag.hidden=true;still.hidden=true;decoded=presented=-1;hold=false
  }
  function available(i){return !failed&&ready&&i>=clip.first&&i<=clip.last}
  function clock(){
    if(!visible||failed)return null
    if(tag.ended)return clip.last+1
    if(hold||tag.seeking)return presented
    if(requestFrame&&presented>=clip.first)return presented
    return clamp(clip.first+Math.floor(tag.currentTime*FPS+.001),clip.first,clip.last)
  }
  function show(s){
    const i=s.i
    if(!available(i)){hide();return false}
    const entering=!visible,previous=presented
    const muted=!clip.audio||!wantsVoice(s)||s.silence
    if(tag.muted!==muted)tag.muted=muted
    visible=true
    if(entering||changed||!s.playing&&i!==presented){
      cancel()
      const t=i===clip.first?0:(i-clip.first+.124)/FPS
      if(Math.abs(t-tag.currentTime)>.0008){
        hold=true
        tag.currentTime=t
      }
      presented=i;changed=false
    }
    if(tag.playbackRate!==s.speed)tag.playbackRate=s.speed
    if(s.playing&&tag.paused&&!tag.ended){
      tag.play().catch(e=>{if(e.name!=='AbortError'&&visible)fallback()})
    }
    if(!s.playing&&!tag.paused)tag.pause()
    if(s.playing)watch()
    // Never label the previous frame as the requested shot. During a
    // pending seek the caller must render the SAME pose with its live
    // camera (or the matching diagram). Keep the decoder running and
    // switch both the image and its label on the seeked paint.
    // For an adjacent step on the very same shot preserve the last
    // decoded frame until its successor arrives. This prevents alternating
    // between Cycles and the live drawing on repeated arrow presses.
    const shortStep=Math.abs(decoded-i)<=1||!s.playing&&Math.abs(previous-i)<=1
    const adjacent=!tag.hidden&&decoded>=clip.first&&shortStep&&shot(decoded)===shot(i)
    const waiting=hold||tag.seeking||tag.readyState<2
    if(tag.hidden!==(!adjacent&&waiting))tag.hidden=!adjacent&&waiting
    pausedFrame(i,waiting,s.playing)
    return !tag.hidden
  }
  function jump(){changed=true}
  function destroy(){
    hide();cancel()
    still.hidden=true;still.width=still.height=1
    tag.onseeked=tag.onerror=tag.onloadeddata=null
    tag.removeAttribute('src');tag.load();release()
  }
  return {sourceReady,available,show,hide,clip,clock,jump,destroy,get presented(){return presented},get positioning(){return visible&&hold&&Math.abs(decoded-presented)>1}}
}
